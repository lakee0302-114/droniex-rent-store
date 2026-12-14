// POST /api/booking -> { booking }. The only way a visitor can write a reservation: the server picks the
// reference, the price and the payment state, and cleans every text field.
const crypto = require('crypto');
const { db, createOnce } = require('./_firebase');
const { clean, sriLankaToday, unitsOf, clashes } = require('./_booking');
const { priceBooking, fail } = require('./_payments');

const TITLES = {
  'dji-mini-4-pro-combo': 'DJI Mini 4 Pro Drone — Fly More Combo',
  'dji-osmo-mobile-se': 'DJI Osmo Mobile SE — Smartphone Gimbal',
  'dji-osmo-mobile-7p': 'DJI Osmo Mobile 7P — Pro Smartphone Gimbal',
  'jbl-partybox-320': 'JBL PartyBox Stage 320 — Party Speaker',
  'jbl-partybox-320-combo': 'JBL PartyBox 320 + Dual Wireless Mics (Combo)',
  'jbl-wireless-mic': 'JBL Dual Wireless Microphones'
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86400000;

function invalid(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

const TAKEN = 'These dates are already booked for this equipment. Please choose other dates.';
const allBookings = async () => Object.values((await db('reservations')) || {}).filter(Boolean);

// Refuse dates another booking holds, or equipment the store has marked as out
async function checkFree(booking) {
  if (clashes(booking, await allBookings()).length) throw invalid(TAKEN, 409);
  const inventory = Object.values((await db('inventory')) || {}).filter(Boolean);
  const out = unitsOf(booking).some((unit) => inventory.some((i) => i.id === unit && i.available === false &&
    (!i.reservedUntilDate || booking.pickupDate <= i.reservedUntilDate)));
  if (out) throw invalid('This equipment is out on rental for these dates. Please choose other dates.', 409);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const input = req.body || {};
    const itemId = String(input.itemId || '');
    if (!Object.prototype.hasOwnProperty.call(TITLES, itemId)) throw invalid('This item cannot be booked online. Please call 070 187 5455.');
    const sound = input.gearType === 'sound' && itemId.startsWith('jbl-');

    const customerName = clean(input.customerName, 80);
    const phone = clean(input.phone, 20);
    const nic = clean(input.nic, 30);
    const email = clean(input.email, 120);
    if (customerName.length < 2) throw invalid('Please enter your full name.');
    if (!/^\+?[\d\s()-]{9,20}$/.test(phone)) throw invalid('Please enter a valid phone number.');
    if (nic.length < 5) throw invalid('Please enter your NIC or passport number.');
    if (email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) throw invalid('Please enter a valid email address.');

    const pickupDate = String(input.pickupDate || '');
    const returnDate = String(input.returnDate || '');
    const from = Date.parse(pickupDate);
    const to = Date.parse(returnDate);
    const today = Date.parse(sriLankaToday());
    if (!DATE.test(pickupDate) || !DATE.test(returnDate) || !(from >= today) || !(to >= from) || to - from > 90 * DAY || from - today > 365 * DAY) {
      throw invalid('Please select valid pickup and return dates.');
    }

    const now = new Date();
    const booking = {
      itemId,
      customerName,
      phone,
      whatsapp: clean(input.whatsapp, 20) || phone,
      nic,
      email,
      address: clean(input.address, 250),
      emergencyPhone: clean(input.emergencyPhone, 20),
      paymentMethod: clean(input.paymentMethod, 40) || 'Pay on Store',
      packageName: clean(input.packageName, 120),
      itemsSummary: `${TITLES[itemId]} (x1)`,
      pickupDate,
      pickupTime: clean(input.pickupTime, 12),
      returnDate,
      returnTime: clean(input.returnTime, 12),
      rentalDays: Math.max(1, Math.round((to - from) / DAY)),
      serialNo: clean(input.serialNo, 40),
      rcSerialNo: clean(input.rcSerialNo, 40),
      depositLkr: 0,
      phoneVerified: true,
      verificationMethod: 'Direct Booking',
      verifiedAt: now.toISOString(),
      createdAt: now.toISOString(),
      bookingState: 'pending',
      status: 'Awaiting Booking Advance',
      paymentStatus: 'awaiting_advance',
      paymentExpiresAt: new Date(now.getTime() + 30 * 60000).toISOString()
    };
    if (sound) {
      booking.gearType = 'sound';
      booking.category = 'Music & Sound Equipment';
      booking.eventLocation = clean(input.eventLocation, 120) || 'Galle District';
    }
    booking.schedule = `${pickupDate} (${booking.pickupTime}) to ${returnDate} (${booking.returnTime}) · ${booking.rentalDays} Day${booking.rentalDays > 1 ? 's' : ''}`;

    const prefix = `${sound ? 'DX-SND' : 'DX'}-${sriLankaToday().slice(0, 4)}-`;
    booking.orderId = prefix + crypto.randomInt(100000, 1000000);
    const price = await priceBooking(booking);
    booking.totalLkr = price.total;
    booking.discount = price.discount;
    booking.advanceDueLkr = price.advance;
    await checkFree(booking);

    let saved = await createOnce(`reservations/${booking.orderId}`, booking);
    for (let tries = 0; !saved && tries < 3; tries++) {
      booking.orderId = prefix + crypto.randomInt(100000, 1000000);
      saved = await createOnce(`reservations/${booking.orderId}`, booking);
    }
    if (!saved) throw new Error('Could not allocate a booking reference.');

    // Two people can pass the check at the same moment: whoever was recorded later steps back
    const earlier = clashes(booking, await allBookings()).some((b) =>
      `${b.createdAt} ${b.orderId}` < `${booking.createdAt} ${booking.orderId}`);
    if (earlier) {
      await db(`reservations/${booking.orderId}`, 'DELETE');
      throw invalid(TAKEN, 409);
    }

    res.status(200).json({ booking });
  } catch (err) {
    fail(res, err);
  }
};

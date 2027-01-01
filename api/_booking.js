// What may enter a booking record, server-side pricing, and safe public summaries.
const { db } = require('./_firebase');

const PROMO_END_DATE = '2026-12-31';
const PROMO_DISCOUNT_RATE = 0.25;

const PRICE_LIST_VERSION = '2027-v2';

const RATES = {
  'dji-mini-4-pro-combo': { daily: 9500, pack2: 18000, pack7: 65000 },
  'dji-osmo-mobile-se': { daily: 1100, pack2: 2000, pack7: 6000, gimbal: true },
  'dji-osmo-mobile-7p': { daily: 1500, pack2: 2800, pack7: 9000, gimbal: true },
  'insta360-x4': { daily: 2500, pack2: 5000, pack7: 17500 },
  'jbl-partybox-320-combo': { daily: 3700, pack2: 7400, pack7: 25900 },
  'jbl-partybox-320': { daily: 3200, pack2: 6400, pack7: 22400 },
  'jbl-wireless-mic': { daily: 1000, pack2: 2000, pack7: 7000 },
  'yamaha-f310': { daily: 1000, pack2: 2000, pack7: 7000 }
};
const ALIASES = { 'jbl-partybox-320-solo': 'jbl-partybox-320', 'jbl-dual-mics-only': 'jbl-wireless-mic' };

const isOrderId = (id) => /^DX-(SND-)?\d{4}-\d{3,8}$/.test(id || '');

// Customer text is shown again in the admin page, the slips and the emails, so characters that could
// turn it into HTML or script are swapped for look-alikes. Leading = and @ would run as formulas in Excel.
function clean(value, max = 120) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .replace(/</g, '‹').replace(/>/g, '›')
    .replace(/"/g, '”').replace(/'/g, '’').replace(/`/g, '‘')
    .replace(/\\/g, '/')
    .replace(/&(?=[#a-z0-9])/gi, '＆')
    .replace(/^[=@\s]+/, '')
    .trim()
    .slice(0, max);
}

const sriLankaToday = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

// Does this booking still hold its dates? Returned, cancelled and legacy abandoned-unpaid ones do not.
function holdsDates(b) {
  if (!b) return false;
  const state = String(b.bookingState || b.status || '').toLowerCase();
  if (state.includes('picked_up') || state.includes('picked up') || state.includes('out on rental')) return true;
  if (state.includes('cancel') || state.includes('return') || state === 'completed') return false;
  const abandoned = b.paymentStatus === 'awaiting_advance' && b.bookingState === 'pending' && Date.parse(b.paymentExpiresAt || 0) < Date.now();
  return !abandoned && Boolean(b.pickupDate && b.returnDate) && String(b.returnDate) >= sriLankaToday();
}

// Dates only, for the public calendar: no names, contacts or booking references.
function availabilityEntries(bookings) {
  const fields = ['itemId', 'gearType', 'pickupDate', 'returnDate', 'bookingState', 'status', 'itemsSummary', 'packageName'];
  return bookings.filter(holdsDates).map((b) => Object.fromEntries(fields.filter((f) => b[f] !== undefined).map((f) => [f, b[f]])));
}

// The physical things a booking takes off the shelf (the combo takes both the speaker and the mics)
const SAME_UNIT = {
  'jbl-partybox-320-solo': ['jbl-partybox-320'],
  'jbl-dual-mics-only': ['jbl-wireless-mic'],
  'jbl-partybox-320-combo': ['jbl-partybox-320', 'jbl-wireless-mic']
};
function unitsOf(b) {
  const id = String(b.itemId || '');
  if (id) return SAME_UNIT[id] || [id];
  const gear = String(b.itemsSummary || b.packageName || '').toLowerCase().replace(/fly more combo/g, '');
  const units = [];
  if (/drone|mini 4/.test(gear)) units.push('dji-mini-4-pro-combo');
  if (/mobile se/.test(gear)) units.push('dji-osmo-mobile-se');
  if (/7p/.test(gear)) units.push('dji-osmo-mobile-7p');
  if (/insta360/.test(gear)) units.push('insta360-x4');
  if (/partybox|speaker|combo/.test(gear)) units.push('jbl-partybox-320');
  if (/mic|combo/.test(gear)) units.push('jbl-wireless-mic');
  if (/yamaha|f310|guitar/.test(gear)) units.push('yamaha-f310');
  return units;
}

function clashes(wanted, bookings) {
  const units = unitsOf(wanted);
  return bookings.filter((b) => {
    if (!holdsDates(b) || b.orderId === wanted.orderId) return false;
    if (!(wanted.pickupDate <= b.returnDate && wanted.returnDate >= b.pickupDate)) return false;
    return unitsOf(b).some((u) => units.includes(u));
  });
}

const maskName = (name) => {
  const [first = 'Customer', ...rest] = String(name || '').trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

// Order tracking: anyone holding (or guessing) a reference gets this much and no more.
function trackingSummary(b) {
  const fields = ['orderId', 'status', 'bookingState', 'itemsSummary', 'packageName', 'schedule', 'pickupDate', 'returnDate', 'totalLkr', 'paymentMethod'];
  const out = Object.fromEntries(fields.filter((f) => b[f] !== undefined).map((f) => [f, typeof b[f] === 'string' ? clean(b[f], 200) : b[f]]));
  out.customerName = clean(maskName(b.customerName), 80);
  return out;
}

function rentalDays(booking) {
  const span = Math.round((Date.parse(booking.returnDate) - Date.parse(booking.pickupDate)) / 86400000);
  return Math.max(1, Number(booking.rentalDays) || 0, Number.isFinite(span) ? span : 0);
}

// Same pricing rules as the storefront, recalculated server-side.
async function priceBooking(booking) {
  const id = ALIASES[booking.itemId] || booking.itemId;
  const inventory = Object.values((await db('inventory')) || {}).filter(Boolean);
  const cloud = inventory.find((i) => i.id === id);
  let rate = RATES[id];
  if (id === 'jbl-partybox-320-combo') {
    const speaker = inventory.find((i) => i.id === 'jbl-partybox-320');
    const combo = Number(speaker && speaker.priceListVersion === PRICE_LIST_VERSION && speaker.comboRateLkr);
    if (combo > 0) rate = { daily: combo, pack2: combo * 2, pack7: combo * 7 };
  } else if (cloud && cloud.priceListVersion === PRICE_LIST_VERSION && Number(cloud.dailyRateLkr) > 0) {
    const daily = Number(cloud.dailyRateLkr);
    rate = {
      ...(rate || {}),
      daily,
      pack2: Number(cloud.pack2DaysLkr) || daily * 2,
      pack7: Number(cloud.pack7DaysLkr) || daily * 7
    };
  }
  if (!rate) {
    const err = new Error('This item cannot be booked online. Please contact the store.');
    err.statusCode = 422;
    throw err;
  }

  const days = rentalDays(booking);
  const today = sriLankaToday();
  const promo = (lkr) => (today <= PROMO_END_DATE ? Math.round(lkr * (1 - PROMO_DISCOUNT_RATE)) : lkr);

  let base = rate.daily * days;
  if (days === 2) base = rate.pack2;
  else if (days === 7) base = rate.pack7;
  else if (days > 7) base = rate.pack7 + (days - 7) * Math.round(rate.pack7 / 7);
  else if (days > 2 && rate.gimbal) base = rate.pack2 + (days - 2) * rate.daily;
  if (days < 7) base = Math.min(base, rate.pack7);
  const total = promo(base);
  return { total, days, discount: Math.max(0, base - total) };
}

function fail(res, err) {
  console.error(err);
  res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Something went wrong. Please try again.' });
}

module.exports = { isOrderId, clean, sriLankaToday, availabilityEntries, trackingSummary, unitsOf, clashes, priceBooking, fail };

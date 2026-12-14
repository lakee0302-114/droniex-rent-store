// POST /api/create-checkout { orderId } -> { url } of the payments.lk page for the booking advance.
const { CHECKOUT_MINUTES, isOrderId, db, paymentsApi, priceBooking, fail } = require('./_payments');
const { clashes } = require('./_booking');

const ALLOWED_HOSTS = /^(www\.)?droniex\.lk$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$|\.vercel\.app$/i;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const orderId = String((req.body || {}).orderId || '').trim().toUpperCase();
    if (!isOrderId(orderId)) return res.status(400).json({ error: 'Invalid booking reference.' });

    const booking = await db(`reservations/${orderId}`);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (booking.paymentStatus === 'advance_paid') return res.status(409).json({ error: 'The advance for this booking is already paid.' });
    // The checkout page shows the customer's details, so only a new booking still waiting for its advance gets one
    if (booking.paymentStatus !== 'awaiting_advance' || booking.bookingState !== 'pending') {
      return res.status(409).json({ error: 'This booking cannot be paid online. Please contact the store.' });
    }

    const others = Object.values((await db('reservations')) || {}).filter(Boolean);
    if (clashes(booking, others).length) {
      return res.status(409).json({ error: 'These dates have since been booked by someone else. Please make a new booking with other dates.' });
    }

    const { total, advance, days } = await priceBooking(booking);
    const host = ALLOWED_HOSTS.test(req.headers.host || '') ? req.headers.host : 'www.droniex.lk';
    const origin = (/^(localhost|127\.)/.test(host) ? 'http://' : 'https://') + host;
    const page = orderId.startsWith('DX-SND-') ? '/jbl-partybox-rent-galle' : '/';
    const back = `${origin}${page}?order=${orderId}`;

    const body = {
      amountCents: advance * 100,
      currency: 'LKR',
      description: `Booking advance for ${orderId}`,
      reference: orderId,
      successUrl: back,
      cancelUrl: `${back}&cancelled=1`,
      expiresInMinutes: CHECKOUT_MINUTES
    };
    const name = String(booking.customerName || '').trim().slice(0, 80);
    const email = String(booking.email || '').trim();
    if (name.length >= 2 && /^\S+@\S+\.\S+$/.test(email)) body.customer = { name, email, phone: String(booking.phone || '') };

    const checkout = await paymentsApi('/v1/checkouts', {
      method: 'POST',
      // Same key within a minute, so a double click cannot open two charges
      headers: { 'Idempotency-Key': `${orderId}:${body.amountCents}:${Math.floor(Date.now() / 60000)}` },
      body: JSON.stringify(body)
    });

    await db(`reservations/${orderId}`, 'PATCH', {
      totalLkr: total,
      rentalDays: days,
      advanceDueLkr: advance,
      checkoutId: checkout.id,
      paymentStatus: 'awaiting_advance',
      paymentExpiresAt: new Date(Date.now() + CHECKOUT_MINUTES * 60000).toISOString()
    });

    res.status(200).json({ url: checkout.url, advanceLkr: advance, totalLkr: total });
  } catch (err) {
    fail(res, err);
  }
};

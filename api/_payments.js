// Shared helpers for the advance-payment functions. Files starting with "_" are not exposed as routes on Vercel.
// Fixed booking advance per item in LKR (keep the same list in /advance-payment.js)
const ADVANCE_LKR = {
  'dji-mini-4-pro-combo': 2500,
  'dji-osmo-mobile-se': 200,
  'dji-osmo-mobile-7p': 800,
  'jbl-partybox-320': 1000,
  'jbl-partybox-320-combo': 1500,
  'jbl-wireless-mic': 500
};
const PROMO_END_DATE = '2026-12-31';
const PROMO_DISCOUNT_RATE = 0.25;
const CHECKOUT_MINUTES = 30;

const API_BASE = () => process.env.PAYMENTS_LK_API_BASE || 'https://api.payments.lk';
const { db, createOnce } = require('./_firebase');
const { notifyPaidBooking } = require('./_notify');

// Store rates in LKR. Rates edited in the admin portal (cloud inventory) take priority.
const RATES = {
  'dji-mini-4-pro-combo': { daily: 10000, pack2: 18000, pack7: 65000 },
  'dji-osmo-mobile-se': { daily: 1200, pack2: 2200, pack7: 6000, gimbal: true },
  'dji-osmo-mobile-7p': { daily: 1800, pack2: 3200, pack7: 9000, gimbal: true },
  'jbl-partybox-320-combo': { daily: 5000, pack2: 10000, pack7: 35000 },
  'jbl-partybox-320': { daily: 4000, pack2: 8000, pack7: 28000 },
  'jbl-wireless-mic': { daily: 2000, pack2: 4000, pack7: 14000 }
};
const ALIASES = { 'jbl-partybox-320-solo': 'jbl-partybox-320', 'jbl-dual-mics-only': 'jbl-wireless-mic' };

const isOrderId = (id) => /^DX-(SND-)?\d{4}-\d{3,8}$/.test(id || '');

async function paymentsApi(path, options = {}) {
  const key = process.env.PAYMENTS_LK_SECRET_KEY;
  if (!key) {
    const err = new Error('Online payment is not configured yet (PAYMENTS_LK_SECRET_KEY is missing).');
    err.statusCode = 503;
    throw err;
  }
  const res = await fetch(API_BASE() + path, {
    ...options,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('payments.lk error', res.status, JSON.stringify(data));
    const err = new Error('The payment gateway rejected the request.');
    err.statusCode = 502;
    throw err;
  }
  return data;
}

function rentalDays(booking) {
  const span = Math.round((Date.parse(booking.returnDate) - Date.parse(booking.pickupDate)) / 86400000);
  return Math.max(1, Number(booking.rentalDays) || 0, Number.isFinite(span) ? span : 0);
}

// Same pricing rules as the pages, recalculated here so the browser never decides what is charged.
async function priceBooking(booking) {
  const id = ALIASES[booking.itemId] || booking.itemId;
  const inventory = Object.values((await db('inventory')) || {}).filter(Boolean);
  const cloud = inventory.find((i) => i.id === id);
  let rate = RATES[id];
  if (id === 'jbl-partybox-320-combo') {
    const speaker = inventory.find((i) => i.id === 'jbl-partybox-320');
    const combo = Number(speaker && speaker.comboRateLkr);
    if (combo > 0) rate = { daily: combo, pack2: combo * 2, pack7: combo * 7 };
  } else if (cloud && Number(cloud.dailyRateLkr) > 0) {
    const daily = Number(cloud.dailyRateLkr);
    rate = {
      ...(rate || {}),
      daily,
      pack2: Number(cloud.pack2DaysLkr) || daily * 2,
      pack7: Number(cloud.pack7DaysLkr) || daily * 7
    };
  }
  if (!rate || !ADVANCE_LKR[id]) { // items without a set advance are booked through the store
    const err = new Error('This item cannot be paid for online. Please contact the store.');
    err.statusCode = 422;
    throw err;
  }

  const days = rentalDays(booking);
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10); // Sri Lanka date
  const promo = (lkr) => (today <= PROMO_END_DATE ? Math.round(lkr * (1 - PROMO_DISCOUNT_RATE)) : lkr);

  let total;
  let base;
  if (booking.orderId.startsWith('DX-SND-')) {
    base = rate.daily * days; // JBL page charges per day
    total = promo(rate.daily) * days;
  } else {
    base = rate.daily * days;
    if (days === 2) base = rate.pack2;
    else if (days === 7) base = rate.pack7;
    else if (days > 7) base = rate.pack7 + (days - 7) * Math.round(rate.pack7 / 7);
    else if (days > 2 && rate.gimbal) base = rate.pack2 + (days - 2) * rate.daily;
    if (days < 7) base = Math.min(base, rate.pack7); // a few days never cost more than the weekly pack
    total = promo(base);
  }
  const advance = Math.min(total, ADVANCE_LKR[id]);
  return { total, advance, days, discount: Math.max(0, base - total) };
}

// Ask the gateway (not the browser, not the webhook body) whether this was paid, then record it.
async function confirmPayment(payment, mode) {
  const orderId = payment && payment.reference;
  if (!isOrderId(orderId)) return null;
  const booking = await db(`reservations/${orderId}`);
  if (!booking) return null;

  const paidLkr = Number(payment.amountCents || 0) / 100;
  const paid = payment.status === 'succeeded' && paidLkr > 0 && paidLkr >= Number(booking.advanceDueLkr || 0);

  if (paid && booking.paymentStatus !== 'advance_paid') {
    Object.assign(booking, {
      paymentStatus: 'advance_paid',
      advancePaidLkr: paidLkr,
      balanceLkr: Math.max(0, Number(booking.totalLkr || 0) - paidLkr),
      paymentId: payment.id || '',
      paymentMode: mode || '',
      paidAt: new Date().toISOString(),
      status: 'Booking Advance Paid · Pending Store Pickup' + (mode === 'test' ? ' (TEST PAYMENT)' : '')
    });
    await db(`reservations/${orderId}`, 'PATCH', booking);
  }
  // Confirmation messages go out from here, once, whether the browser or the webhook got here first
  if (booking.paymentStatus === 'advance_paid') {
    try {
      if (await createOnce(`reservations/${orderId}/notifiedAt`, new Date().toISOString())) await notifyPaidBooking(booking);
    } catch (err) {
      console.error('Booking notification failed:', err.message);
    }
  }
  return {
    orderId,
    paid: booking.paymentStatus === 'advance_paid',
    advanceLkr: Number(booking.advancePaidLkr || booking.advanceDueLkr || 0),
    balanceLkr: Number(booking.balanceLkr || 0),
    mode: mode || '',
    booking
  };
}

function fail(res, err) {
  console.error(err);
  res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Something went wrong. Please try again.' });
}

module.exports = { CHECKOUT_MINUTES, isOrderId, db, paymentsApi, priceBooking, confirmPayment, fail };

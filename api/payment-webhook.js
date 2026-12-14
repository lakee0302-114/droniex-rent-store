// POST /api/payment-webhook — payments.lk calls this, so a booking is marked paid even if the
// customer closes the browser. The body is only used to learn which payment to look up.
const crypto = require('crypto');
const { paymentsApi, confirmPayment, fail } = require('./_payments');

async function readRaw(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function validSignature(header, raw, secret) {
  const parts = String(header || '').split(',').map((p) => p.trim().split('='));
  const t = (parts.find(([k]) => k === 't') || [])[1];
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest();
  return parts.some(([k, v]) => {
    if (k !== 'v1' || !v) return false;
    const given = Buffer.from(v, 'hex');
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const raw = await readRaw(req);
    const secret = process.env.PAYMENTS_LK_WEBHOOK_SECRET;
    if (secret && raw && !validSignature(req.headers['payments-signature'], raw, secret)) {
      return res.status(400).json({ error: 'Bad signature' });
    }
    const event = raw ? JSON.parse(raw) : req.body || {};
    const object = (event.data && (event.data.object && typeof event.data.object === 'object' ? event.data.object : event.data)) || {};
    const id = String(object.id || '');

    if (/^chk_[\w-]+$/.test(id)) {
      const checkout = await paymentsApi(`/v1/checkouts/${id}`);
      await confirmPayment(checkout.payment, checkout.mode);
    } else if (/^pay_[\w-]+$/.test(id)) {
      const payment = await paymentsApi(`/v1/payments/${id}`);
      await confirmPayment(payment, event.mode);
    }
    res.status(200).json({ received: true });
  } catch (err) {
    fail(res, err);
  }
};

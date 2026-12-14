// GET /api/track?id=DX-2026-123456 -> { booking: status summary without contact details }
const { db } = require('./_firebase');
const { trackingSummary } = require('./_booking');
const { isOrderId, fail } = require('./_payments');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const id = String((req.query || {}).id || '').trim().toUpperCase();
    if (!isOrderId(id)) return res.status(400).json({ error: 'Invalid booking reference.' });
    const booking = await db(`reservations/${id}`);
    if (!booking || !booking.orderId) return res.status(404).json({ error: 'Booking not found.' });
    res.status(200).json({ booking: trackingSummary(booking) });
  } catch (err) {
    fail(res, err);
  }
};

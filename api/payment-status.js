// GET /api/payment-status?checkout=chk_... -> { orderId, paid, advanceLkr, balanceLkr }
const { paymentsApi, confirmPayment, fail } = require('./_payments');

module.exports = async (req, res) => {
  try {
    const id = String((req.query || {}).checkout || '');
    if (!/^chk_[\w-]+$/.test(id)) return res.status(400).json({ error: 'Invalid checkout.' });

    const checkout = await paymentsApi(`/v1/checkouts/${id}`);
    const result = await confirmPayment(checkout.payment, checkout.mode);
    if (!result) return res.status(404).json({ error: 'Booking not found for this payment.' });
    res.status(200).json(result);
  } catch (err) {
    fail(res, err);
  }
};

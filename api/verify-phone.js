// Phone OTP verification is switched off: no page calls it, and left open it let anyone send SMS
// (with their own wording as the "code") on the store's Brevo account. The old version is in git history.
// Path: /api/verify-phone
module.exports = async (req, res) => {
  res.status(410).json({ success: false, error: 'Phone verification is no longer available.' });
};

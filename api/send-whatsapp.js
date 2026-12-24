// Vercel Serverless Function: staff-only tests of the notification channels (ntfy, Brevo).
// Path: /api/send-whatsapp
// Customers never call this: booking confirmations are sent by the server when a reservation is saved (_notify.js).
// Every POST needs "Authorization: Bearer <Firebase ID token>" of an account listed under /admins.
const { verifyAdmin, db } = require('./_firebase');
const { sendPush, sendEmail, sendReminderEmail } = require('./_notify');
const { fail } = require('./_booking');

module.exports = async (req, res) => {
  if (req.method === 'GET') return res.status(200).json({ status: 'ok', service: 'DronieX Notification API' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    if (!(await verifyAdmin(req))) return res.status(401).json({ success: false, error: 'Please sign in to the admin portal again.' });
    const { testNtfy, testEmail, remindOrderId } = req.body || {};

    if (remindOrderId) {
      const id = String(remindOrderId).trim();
      if (!/^[A-Za-z0-9_-]{3,40}$/.test(id)) return res.status(400).json({ success: false, error: 'Invalid booking reference.' });
      const booking = await db(`reservations/${id}`);
      if (!booking) return res.status(404).json({ success: false, error: 'Reservation not found.' });
      if (!booking.email) return res.status(400).json({ success: false, error: 'No email address saved for this customer.' });
      const result = await sendReminderEmail({ ...booking, orderId: booking.orderId || id });
      return res.status(200).json({ success: result.sent, emailSent: result.sent, emailError: result.error, sentTo: booking.email });
    }

    if (testNtfy) {
      const result = await sendPush({
        title: 'DronieX Phone Alert Test',
        body: 'Your ntfy phone notification system is connected to the DronieX Store. You will receive an alert for every booking.',
        force: true
      });
      return res.status(200).json({ success: result.sent, ntfySent: result.sent, ntfyTopic: result.topic, ntfyError: result.error });
    }
    if (testEmail) {
      const result = await sendEmail({ subject: '✈️ DronieX Email Service Test', html: '<p>The DronieX booking email service is working.</p>' });
      return res.status(200).json({ success: result.sent, emailSent: result.sent, emailError: result.error });
    }
    return res.status(400).json({ success: false, error: 'Nothing to send.' });
  } catch (err) {
    fail(res, err);
  }
};

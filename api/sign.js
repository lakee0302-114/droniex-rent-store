// Vercel Serverless Function: Secure remote customer agreement signing (/api/sign)
// - POST { action: 'create', orderId } (Admin-only): generates a signed URL for the customer.
// - GET  ?id=<orderId>&t=<token>       (Public with valid token): returns agreement details.
// - POST { id, t, customerSignature }  (Public with valid token): saves customer signature to Firebase.
const crypto = require('crypto');
const { db, verifyAdmin } = require('./_firebase');
const { clean, fail } = require('./_booking');
const { agreementDetails } = require('./_agreement_pdf');

const SITE = 'https://www.droniex.lk';
const ORDER_RE = /^[A-Za-z0-9_-]{3,40}$/;

function signToken(orderId) {
  const secret = String(process.env.SIGN_LINK_SECRET || process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!secret) throw new Error('Server signing secret is not configured.');
  return crypto.createHmac('sha256', secret).update('droniex-sign:' + orderId).digest('hex').slice(0, 24);
}

function validToken(orderId, token) {
  const t = String(token || '').trim();
  if (!/^[a-f0-9]{24}$/.test(t)) return false;
  const expected = signToken(orderId);
  return crypto.timingSafeEqual(Buffer.from(t, 'utf8'), Buffer.from(expected, 'utf8'));
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const id = String(req.query?.id || '').trim();
      const t = String(req.query?.t || '').trim();
      if (!ORDER_RE.test(id) || !validToken(id, t)) {
        return res.status(403).json({ error: 'Invalid or expired signing link.' });
      }
      const b = await db(`reservations/${id}`);
      if (!b) return res.status(404).json({ error: 'Reservation not found.' });
      const booking = { ...b, orderId: b.orderId || id };
      const agr = agreementDetails(booking);
      return res.status(200).json({
        orderId: booking.orderId,
        agreementNo: clean(booking.agreementNo || booking.orderId, 40),
        customerName: clean(booking.customerName, 80),
        nic: clean(booking.nic, 40),
        phone: clean(booking.phone || booking.whatsapp, 25),
        address: clean(booking.address, 250),
        itemsSummary: clean(booking.itemsSummary, 200),
        schedule: clean(booking.schedule || `${booking.pickupDate || ''} to ${booking.returnDate || ''}`, 200),
        pickupDate: clean(booking.pickupDate, 20),
        pickupTime: clean(booking.pickupTime, 20),
        returnDate: clean(booking.returnDate, 20),
        returnTime: clean(booking.returnTime, 20),
        totalLkr: Number(booking.totalLkr || 0),
        title: agr.title,
        serialNo: agr.serialNo,
        rcSerialNo: agr.rcSerialNo,
        batterySerials: agr.batterySerials,
        terms: agr.terms,
        alreadySigned: Boolean(booking.customerSignature && String(booking.customerSignature).startsWith('data:image/')),
        signedAt: clean(booking.signedAt, 40),
        customerSignature: booking.customerSignature && String(booking.customerSignature).startsWith('data:image/') ? booking.customerSignature : ''
      });
    }

    if (req.method === 'POST') {
      const body = req.body || {};

      // Admin action: generate secure signing link
      if (body.action === 'create') {
        if (!(await verifyAdmin(req))) {
          return res.status(401).json({ error: 'Please sign in to the admin portal again.' });
        }
        const orderId = String(body.orderId || '').trim();
        if (!ORDER_RE.test(orderId)) return res.status(400).json({ error: 'Invalid booking reference.' });
        const b = await db(`reservations/${orderId}`);
        if (!b) return res.status(404).json({ error: 'Reservation not found.' });
        const token = signToken(orderId);
        const url = `${SITE}/sign?id=${encodeURIComponent(orderId)}&t=${token}`;
        return res.status(200).json({ success: true, url, token });
      }

      // Customer action: submit signature using verified link token
      const id = String(body.id || '').trim();
      const t = String(body.t || '').trim();
      if (!ORDER_RE.test(id) || !validToken(id, t)) {
        return res.status(403).json({ error: 'Invalid or expired signing link.' });
      }
      const rawSig = typeof body.customerSignature === 'string' ? body.customerSignature.trim() : '';
      if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(rawSig) || rawSig.length > 80000) {
        return res.status(400).json({ error: 'Please draw a valid signature before submitting.' });
      }
      const b = await db(`reservations/${id}`);
      if (!b) return res.status(404).json({ error: 'Reservation not found.' });

      const signedAt = new Date().toISOString();
      await db(`reservations/${id}`, 'PATCH', {
        customerSignature: rawSig,
        signedAt
      });
      return res.status(200).json({ success: true, signedAt });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    fail(res, err);
  }
};

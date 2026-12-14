// GET /api/availability -> { bookings: [dates and equipment only] } for the public calendars.
const { db } = require('./_firebase');
const { availabilityEntries } = require('./_booking');
const { fail } = require('./_payments');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    res.status(200).json({ bookings: availabilityEntries(Object.values((await db('reservations')) || {})) });
  } catch (err) {
    fail(res, err);
  }
};

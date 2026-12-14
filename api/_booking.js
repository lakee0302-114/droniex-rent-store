// What may enter a booking record, and how much of one each kind of visitor gets back.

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

// Does this booking still hold its dates? Returned, cancelled and abandoned-unpaid ones do not.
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
  const fields = ['itemId', 'gearType', 'pickupDate', 'returnDate', 'bookingState', 'status', 'paymentStatus', 'paymentExpiresAt', 'itemsSummary', 'packageName'];
  return bookings.filter(holdsDates).map((b) => Object.fromEntries(fields.filter((f) => b[f] !== undefined).map((f) => [f, b[f]])));
}

// The physical things a booking takes off the shelf (the combo takes both the speaker and the mics)
const SAME_UNIT = { 'jbl-partybox-320-solo': ['jbl-partybox-320'], 'jbl-dual-mics-only': ['jbl-wireless-mic'],
  'jbl-partybox-320-combo': ['jbl-partybox-320', 'jbl-wireless-mic'] };
function unitsOf(b) {
  const id = String(b.itemId || '');
  if (id) return SAME_UNIT[id] || [id];
  // Older records have no item id, only the equipment text
  const gear = String(b.itemsSummary || b.packageName || '').toLowerCase().replace(/fly more combo/g, '');
  const units = [];
  if (/drone|mini 4/.test(gear)) units.push('dji-mini-4-pro-combo');
  if (/mobile se/.test(gear)) units.push('dji-osmo-mobile-se');
  if (/7p/.test(gear)) units.push('dji-osmo-mobile-7p');
  if (/partybox|speaker|combo/.test(gear)) units.push('jbl-partybox-320');
  if (/mic|combo/.test(gear)) units.push('jbl-wireless-mic');
  return units;
}

const digits = (v) => String(v || '').replace(/\D/g, '');

// Other bookings that hold the same equipment on any of the same days. A customer's own unpaid
// attempt is not counted, so backing out of the payment page does not lock them out of their dates.
function clashes(wanted, bookings) {
  const units = unitsOf(wanted);
  return bookings.filter((b) => {
    if (!holdsDates(b) || b.orderId === wanted.orderId) return false;
    if (!(wanted.pickupDate <= b.returnDate && wanted.returnDate >= b.pickupDate)) return false;
    if (b.paymentStatus === 'awaiting_advance' && digits(b.phone) === digits(wanted.phone) && b.nic === wanted.nic) return false;
    return unitsOf(b).some((u) => units.includes(u));
  });
}

const maskName = (name) => {
  const [first = 'Customer', ...rest] = String(name || '').trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

// Order tracking: anyone holding (or guessing) a reference gets this much and no more.
function trackingSummary(b) {
  const fields = ['orderId', 'status', 'bookingState', 'paymentStatus', 'itemsSummary', 'packageName', 'schedule', 'pickupDate', 'returnDate', 'totalLkr', 'paymentMethod'];
  const out = Object.fromEntries(fields.filter((f) => b[f] !== undefined).map((f) => [f, typeof b[f] === 'string' ? clean(b[f], 200) : b[f]]));
  out.customerName = clean(maskName(b.customerName), 80);
  return out;
}

module.exports = { clean, sriLankaToday, availabilityEntries, trackingSummary, unitsOf, clashes };

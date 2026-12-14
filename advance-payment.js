// Customer side of the mandatory booking advance, shared by the homepage and the JBL page.
(function () {
  // Fixed booking advance per item in LKR. Display only: the server (api/_payments.js) decides the charge.
  const ADVANCE_LKR = {
    'dji-mini-4-pro-combo': 2500,
    'dji-osmo-mobile-se': 200,
    'dji-osmo-mobile-7p': 800,
    'jbl-partybox-320': 1000,
    'jbl-partybox-320-combo': 1500,
    'jbl-wireless-mic': 500
  };
  const rs = (n) => 'Rs. ' + Math.round(n).toLocaleString('en-LK');

  // An unpaid booking stops blocking its dates once its payment window has passed.
  function isAbandoned(b) {
    // Once the admin moves the booking on (handover etc.) it blocks again, paid online or not
    return !!b && b.paymentStatus === 'awaiting_advance' && b.bookingState === 'pending' &&
      Date.parse(b.paymentExpiresAt || 0) < Date.now();
  }

  // Fields a new booking carries until the gateway confirms payment
  function pendingFields() {
    return {
      paymentStatus: 'awaiting_advance',
      paymentExpiresAt: new Date(Date.now() + 30 * 60000).toISOString(),
      status: 'Awaiting Booking Advance'
    };
  }

  function notice(title, text, buttonLabel, onButton) {
    document.getElementById('dxPayNotice')?.remove();
    const box = document.createElement('div');
    box.id = 'dxPayNotice';
    box.className = 'fixed inset-0 z-[70] bg-slate-900/70 flex items-center justify-center p-4';
    box.innerHTML = '<div class="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-center shadow-2xl">' +
      '<h3 class="text-base font-black text-slate-900 dark:text-white"></h3>' +
      '<p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed"></p>' +
      '<div class="flex gap-2 justify-center"></div></div>';
    box.querySelector('h3').textContent = title;
    box.querySelector('p').textContent = text;
    const row = box.querySelector('div > div');
    const add = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer ' + cls;
      b.textContent = label;
      b.onclick = () => { box.remove(); if (fn) fn(); };
      row.appendChild(b);
    };
    if (buttonLabel) add(buttonLabel, 'bg-blue-600 text-white', onButton);
    add('Close', 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200');
    document.body.appendChild(box);
  }

  const STORE_ONLY = 'Online booking is not available for this item. Please call 070 187 5455.';

  // Call before saving a booking: items without a set advance cannot be booked online
  function blocked(itemId) {
    if (ADVANCE_LKR[itemId]) return false;
    notice('Book through the store', STORE_ONLY);
    return true;
  }

  // Creates the checkout for a saved booking and sends the customer to payments.lk
  async function start(orderId) {
    try {
      const res = await fetch('/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || 'Online payment is unavailable right now.');
      window.location.assign(data.url);
      return true;
    } catch (err) {
      notice('Payment could not start', `${err.message} Your booking ${orderId} is NOT confirmed yet. Try again, or call 070 187 5455.`,
        'Try again', () => start(orderId));
      return false;
    }
  }

  // The server saves the booking and picks its reference and price; the page never writes to the database
  async function createBooking(details) {
    const res = await fetch('/api/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(details)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.booking) throw new Error(data.error || 'Could not save your booking. Please try again.');
    return data.booking;
  }

  // Booked dates for the public calendars (no customer details). null if they could not be loaded.
  async function availability() {
    try {
      const res = await fetch('/api/availability', { cache: 'no-store' });
      const data = res.ok ? await res.json() : null;
      return data && Array.isArray(data.bookings) ? data.bookings : null;
    } catch {
      return null;
    }
  }

  // Status of a booking by its reference. null if not found.
  async function track(orderId) {
    const res = await fetch(`/api/track?id=${encodeURIComponent(orderId)}`, { cache: 'no-store' });
    if (res.status === 400 || res.status === 404) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.booking) throw new Error(data.error || 'Unable to check the booking right now.');
    return data.booking;
  }

  // Runs when payments.lk sends the customer back to the page
  async function handleReturn(onPaid) {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('order');
    if (!orderId) return;
    const checkout = params.get('checkout');
    const cancelled = params.has('cancelled');
    window.history.replaceState({}, '', window.location.pathname);

    const retry = () => notice('Booking not confirmed',
      `The booking advance for ${orderId} was not paid, so this booking is not confirmed.`, 'Pay now', () => start(orderId));
    if (cancelled || !checkout) return retry();

    try {
      const res = await fetch(`/api/payment-status?checkout=${encodeURIComponent(checkout)}`);
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'Could not check the payment.');
      if (!result.paid) return retry();

      if (result.booking) await onPaid(result.booking, result);
      notice('Booking confirmed', `${result.orderId}: advance of ${rs(result.advanceLkr)} received. Balance ${rs(result.balanceLkr)} is payable at the store.` +
        (result.mode === 'test' ? ' (Test payment, no real money.)' : ''));
    } catch (err) {
      notice('Payment check failed', `${err.message} If money left your account, do not pay again. Call 070 187 5455 with ${orderId}.`,
        'Check again', () => { window.location.search = `?order=${orderId}&checkout=${checkout}`; });
    }
  }

  // Keeps the "pay now / pay at store" line in step with whatever total the form is showing
  function watchTotal(totalId, lineId, getItemId) {
    const total = document.getElementById(totalId);
    const line = document.getElementById(lineId);
    if (!total || !line) return;
    const update = () => {
      const lkr = Number((total.textContent.match(/[\d,]+/) || ['0'])[0].replace(/,/g, ''));
      const fixed = ADVANCE_LKR[getItemId()];
      const advance = Math.min(lkr, fixed);
      line.textContent = !lkr ? '' : !fixed ? STORE_ONLY : `Pay now (booking advance): ${rs(advance)} · Balance at store: ${rs(lkr - advance)}`;
    };
    new MutationObserver(update).observe(total, { childList: true, characterData: true, subtree: true });
    update();
  }

  window.DXAdvance = { isAbandoned, pendingFields, blocked, start, createBooking, availability, track, handleReturn, watchTotal };
})();

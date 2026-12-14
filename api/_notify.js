// Booking notifications: ntfy phone push and Brevo email.
// Keys come from environment variables only; the database just holds on/off switches and addresses.
const { db } = require('./_firebase');
const { clean } = require('./_booking');

const SITE = 'https://www.droniex.lk';

const rupees = (n) => (n ? Number(n).toLocaleString('en-LK') : '—');

async function setting(name) {
  try {
    return (await db(`config/${name}`)) || {};
  } catch (err) {
    console.warn(`Could not read config/${name}:`, err.message);
    return {};
  }
}

const isSound = (b) => String(b.orderId || '').startsWith('DX-SND-') || /jbl|partybox|speaker|sound|\bmics?\b/i.test(b.itemsSummary || '');

const DEFAULT_NTFY_TOPIC = 'droniex_orders_0740309322';

async function sendPush({ title, body, sound, force = false }) {
  const config = await setting('ntfy');
  const topic = String(process.env.NTFY_TOPIC || config.topic || DEFAULT_NTFY_TOPIC).trim();
  if (!topic) return { sent: false, topic: '', error: 'No ntfy topic is set.' };
  if (!force && config.enabled === false) return { sent: false, topic, error: 'Phone alerts are switched off.' };
  try {
    const safeTitle = String(title || 'DronieX Order Alert').replace(/[^\x20-\x7E]/g, '').trim() || 'DronieX Order Alert';
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers: {
        Title: safeTitle,
        Priority: config.silent === true ? 'low' : 'default',
        Tags: sound ? 'loudspeaker' : 'package',
        Click: `${SITE}/admin`
      },
      body
    });
    return { sent: res.ok, topic, error: res.ok ? null : `ntfy HTTP ${res.status}` };
  } catch (err) {
    return { sent: false, topic, error: err.message };
  }
}

async function sendEmail({ to, subject, html }) {
  const apiKey = String(process.env.EMAIL_API_KEY || process.env.BREVO_API_KEY || '').trim();
  if (!apiKey) return { sent: false, error: 'EMAIL_API_KEY is not set.' };
  const config = await setting('email');
  if (config.enabled === false) return { sent: false, error: 'Email is switched off.' };
  const storeEmail = String(config.storeEmail || 'rentstore@droniex.lk').trim();
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'DronieX Rent Store', email: storeEmail },
        to: [to || { email: storeEmail, name: 'Store Owner' }],
        subject,
        htmlContent: html
      })
    });
    return { sent: res.ok, error: res.ok ? null : JSON.stringify(await res.json().catch(() => ({ status: res.status }))) };
  } catch (err) {
    return { sent: false, error: err.message };
  }
}

const paymentMethodLabel = (b) => (b.paymentMethod === 'Online Transfer' ? 'Online Bank Transfer' : 'Pay at Store Pickup');

function confirmationHtml(b) {
  const trackUrl = `${SITE}/?track=${encodeURIComponent(b.orderId)}`;
  const cancelUrl = `https://wa.me/94701875455?text=${encodeURIComponent(`Hello DronieX, I would like to cancel or modify my reservation (${b.orderId}).`)}`;
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; color: #1e293b;">
      <div style="text-align: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px;">
        <img src="${SITE}/invoice-logo.png?v=2" alt="DronieX Rent Store" width="175" style="display: block; margin: 0 auto 10px auto; width: 175px; max-width: 100%; height: auto;" />
        <h1 style="color: #0284c7; font-size: 20px; font-weight: 800; margin: 0;">DronieX Rent Store — Galle</h1>
        <p style="color: #64748b; font-size: 12px; margin-top: 4px; margin-bottom: 0;">Official Equipment Booking Confirmation</p>
      </div>
      <p style="font-size: 14px; line-height: 1.6;">Dear <strong>${clean(b.customerName, 80) || 'Valued Customer'}</strong>,</p>
      <p style="font-size: 13px; line-height: 1.6; color: #475569;">Thank you for choosing DronieX! Your equipment reservation is confirmed. Please inspect your gear and settle payment upon pickup at our Galle store.</p>
      <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin: 20px 0; font-size: 13px; line-height: 1.8;">
        <div><strong>📋 Tracking Reference ID:</strong> <span style="font-family: monospace; color: #0284c7; font-weight: bold;">${clean(b.orderId, 30)}</span></div>
        <div><strong>📦 Equipment Reserved:</strong> ${clean(b.itemsSummary, 200)}</div>
        <div><strong>📅 Rental Period:</strong> ${clean(b.schedule, 200)}</div>
        <div><strong>💰 Total Rental Fee:</strong> <span style="color: #059669; font-weight: bold;">Rs. ${rupees(b.totalLkr)}</span></div>
        <div><strong>💳 Payment Method:</strong> ${paymentMethodLabel(b)}</div>
      </div>
      <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 14px; margin: 20px 0; font-size: 12px; line-height: 1.6; color: #166534;">
        <strong>📍 Store Pickup Location:</strong><br />
        No. 131, Humes Road, Galle 80000.<br />
        <div style="margin: 8px 0;">
          <a href="https://maps.app.goo.gl/uDF84DTuVNTLxa6w9" target="_blank" style="display: inline-block; background-color: #16a34a; color: #ffffff; font-size: 12px; font-weight: 700; text-decoration: none; padding: 8px 14px; border-radius: 8px;">🗺️ Open Store Location on Google Maps</a>
        </div>
        <strong>📞 Store Hotline:</strong> 070 187 5455<br />
        <em>Please present your Tracking ID and original NIC/Passport upon store pickup.</em>
      </div>
      <div style="text-align: center; margin: 22px 0 18px 0;">
        <a href="${trackUrl}" style="display: inline-block; background-color: #0284c7; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; padding: 12px 24px; border-radius: 10px;">🔍 Track Your Order (${clean(b.orderId, 30)})</a>
      </div>
      <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 14px; margin: 16px 0; font-size: 12px; line-height: 1.6; color: #92400e;">
        <strong>Need to Cancel or Reschedule?</strong><br />
        Please contact us as soon as possible via
        <a href="${cancelUrl}" style="color: #059669; font-weight: 700; text-decoration: underline;">WhatsApp (070 187 5455)</a>,
        phone (<strong>070 187 5455</strong>), or email <a href="mailto:rentstore@droniex.lk" style="color: #0284c7; text-decoration: none;">rentstore@droniex.lk</a>.
      </div>
    </div>`;
}

// Everything is taken from the stored booking, never from what a browser sends.
async function notifyBooking(b) {
  const sound = isSound(b);

  const [push, mail] = await Promise.all([
    sendPush({
      title: `${sound ? 'New Sound Order' : 'New Order'}: ${b.orderId}`,
      body: `📋 Order: ${b.orderId}\n👤 Customer: ${b.customerName}\n📞 Contact: ${b.phone}\n📦 Gear: ${b.itemsSummary}\n💰 Fee: Rs. ${rupees(b.totalLkr)}\n💳 Payment: ${paymentMethodLabel(b)}\n📅 Dates: ${b.schedule}`,
      sound
    }),
    sendEmail({
      to: b.email ? { email: b.email, name: b.customerName || 'Customer' } : null,
      subject: `DronieX Equipment Rental Confirmation [${b.orderId}]`,
      html: confirmationHtml(b)
    })
  ]);
  for (const [name, result] of [['push', push], ['email', mail]]) {
    if (!result.sent) console.warn(`Booking ${b.orderId}: ${name} not sent: ${result.error}`);
  }
}

module.exports = { notifyBooking, sendPush, sendEmail };

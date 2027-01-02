// Zero-dependency A4 PDF generator for the DronieX Rental Agreement copy.
// Attached to customer booking confirmation emails via Brevo.

const { clean } = require('./_booking');

function agreementDetails(b) {
  const s = String(b.itemsSummary || b.packageName || '').toLowerCase();
  const isGuitar = b.itemId === 'yamaha-f310' || /yamaha|f310|guitar/i.test(s);
  const isAudio = b.gearType === 'sound' || /jbl|partybox|speaker|mic|sound/i.test(s);
  const isCamera = b.itemId === 'insta360-x4' || s.includes('insta360');
  const isGimbal = b.itemId === 'dji-osmo-mobile-se' || b.itemId === 'dji-osmo-mobile-7p' || s.includes('osmo') || s.includes('gimbal');

  if (isGuitar) {
    return {
      title: 'MUSICAL INSTRUMENT RENTAL AGREEMENT',
      equip1: 'YAMAHA F310 ACOUSTIC GUITAR',
      equip2: '',
      checked1: true,
      checked2: false,
      serialNo: clean(b.serialNo || '', 50) || '________________',
      rcSerialNo: clean(b.rcSerialNo || '', 50) || '________________',
      batterySerials: clean(b.batterySerials || '', 50) || '________________',
      rcLabel: 'ACCESSORY S/N',
      terms: [
        '01 Inspection & Full Liability: Guitar body, neck, frets, tuning pegs & strings are inspected at pickup. Renter bears 100% liability for cracks, dents, scratches, water/rain damage, heat damage, theft, or loss during the rental period.',
        '02 Proper Care & No Sub-Renting: Keep away from rain, seawater, direct sunlight, and moisture. Do not apply stickers, modify, or sub-rent to third parties. Renter covers replacement cost for damaged/broken strings or missing accessories.',
        '03 Return Condition & Late Fee: Return clean, intact, and complete with all accessories by the agreed return date & time. Late returns incur additional daily rental charges; legal action applies for non-return.',
        '04 Agreement Confirmation: By signing below, the renter confirms they have read, understood, and fully agreed to all terms stated in this rental agreement.'
      ]
    };
  }

  if (isAudio) {
    const isCombo = b.itemId === 'jbl-partybox-320-combo' || s.includes('combo') || ((s.includes('partybox') || s.includes('320')) && s.includes('mic'));
    const hasSpeaker = isCombo || b.itemId === 'jbl-partybox-320' || s.includes('partybox') || s.includes('320') || s.includes('speaker');
    const hasMics = isCombo || b.itemId === 'jbl-wireless-mic' || s.includes('mic');
    return {
      title: 'AUDIO EQUIPMENT RENTAL AGREEMENT',
      equip1: 'JBL PARTYBOX STAGE 320',
      equip2: 'JBL WIRELESS DUAL MICS + RECEIVER',
      checked1: hasSpeaker,
      checked2: hasMics,
      serialNo: clean(b.serialNo || (hasSpeaker ? 'TL1582-CP0065668' : ''), 50) || '________________',
      rcSerialNo: clean(b.rcSerialNo || (hasMics ? 'SL0001-EP0526767' : ''), 50) || '________________',
      batterySerials: clean(b.batterySerials || (hasSpeaker ? 'GP0087-AP1107784' : ''), 50) || '________________',
      rcLabel: 'MIC RECEIVER S/N',
      terms: [
        '01 Inspection & Liability: Speaker, wireless mics & cables are tested at pickup. Client is 100% liable for speaker damage, water/rain damage, loss, or theft during the rental period.',
        '02 Proper Use & Noise Rules: Keep away from rain, pools, and heat; do not open, modify, or sub-rent to third parties. Client must comply with local noise regulations.',
        '03 Return Condition & Late Fee: Return clean and complete with all mics/cables by the agreed return time. Late returns incur additional daily charges; legal action applies for non-return.',
        '04 Agreement Confirmation: By signing below, the client confirms they have read, understood, and fully agreed to all terms stated in this rental agreement.'
      ]
    };
  }

  if (isCamera) {
    return {
      title: '360 CAMERA RENTAL AGREEMENT',
      equip1: 'INSTA360 X4 8K 360 CAMERA',
      equip2: 'SELFIE STICK & ACCESSORIES',
      checked1: true,
      checked2: true,
      serialNo: clean(b.serialNo || '', 50) || '________________',
      rcSerialNo: clean(b.rcSerialNo || '', 50) || '________________',
      batterySerials: clean(b.batterySerials || '', 50) || '________________',
      rcLabel: 'ACCESSORY S/N',
      terms: [
        '01 Inspection & Liability: Camera, lenses & accessories are verified at pickup. Client is 100% liable for lens scratches, drop or water damage, loss, theft, or malfunction during the rental period. Close battery and USB covers fully before water use.',
        '02 No Sub-Renting & Return Condition: Must not be sub-rented to third parties. Return clean and complete with all accessories by the agreed return time.',
        '03 Late Return Penalties: Failure to return equipment on time will result in additional daily charges. DronieX reserves the right to take legal action for non-return.',
        '04 Agreement Confirmation: By signing below, the client confirms they have read, understood, and fully agreed to all terms stated in this document.'
      ]
    };
  }

  if (isGimbal) {
    return {
      title: 'MOBILE GIMBAL RENTAL AGREEMENT',
      equip1: 'DJI OSMO MOBILE SE',
      equip2: 'DJI OSMO MOBILE 7P',
      checked1: b.itemId === 'dji-osmo-mobile-se' || s.includes('mobile se'),
      checked2: b.itemId === 'dji-osmo-mobile-7p' || s.includes('7p'),
      serialNo: clean(b.serialNo || '', 50) || '________________',
      rcSerialNo: clean(b.rcSerialNo || '', 50) || '________________',
      batterySerials: clean(b.batterySerials || '', 50) || '________________',
      rcLabel: 'CONTROLLER / CLAMP S/N',
      terms: [
        '01 Inspection & Liability: Gimbal & accessories are verified at pickup. Client is 100% liable for drop/water damage, loss, theft, or malfunction during the rental period.',
        '02 No Sub-Renting & Return Condition: Must not be sub-rented to third parties. Return clean and complete with clamp/tripod/cable by the agreed return time.',
        '03 Late Return Penalties: Failure to return equipment on time will result in additional daily charges. DronieX reserves the right to take legal action for non-return.',
        '04 Agreement Confirmation: By signing below, the client confirms they have read, understood, and fully agreed to all terms stated in this document.'
      ]
    };
  }

  const savedDroneSn = (b.serialNo && b.serialNo !== '1581F6Z9C24010082') ? b.serialNo : '';
  const savedRcSn = (b.rcSerialNo && b.rcSerialNo !== 'RC2-77412098') ? b.rcSerialNo : '';
  return {
    title: 'DRONE RENTAL AGREEMENT',
    equip1: 'DJI MINI 4 PRO 4K DRONE',
    equip2: 'DJI RC 2 + 3 BATTERIES + HUB & 128GB SD',
    checked1: true,
    checked2: true,
    serialNo: clean(savedDroneSn || '1581F6Z9C23BM003GJG8', 50),
    rcSerialNo: clean(savedRcSn || '1581F6Z9C23BM003GJG8', 50),
    batterySerials: clean(b.batterySerials || 'B1: 5LRXLB7DG108AQ | B2: 5LRXLB4DG104KO | B3: 5LRXLB4DG103NQ | Hub: 52WKLBN0130277', 120),
    rcLabel: 'RC 2 REMOTE S/N',
    terms: [
      '01 Inspection & Liability: Drone, RC 2, 3 batteries & accessories are verified at pickup. Client is 100% liable for crash, water/salt damage, impact, loss, or theft during the rental period.',
      '02 CAASL & Galle Fort No-Fly Zones: Must operate strictly under CAASL & MOD rules. Unauthorized flying inside Galle Fort, military zones, prisons, and airports is prohibited.',
      '03 No Sub-Renting & Return Condition: Must not be sub-rented to third parties. Return clean and complete with all batteries, SD card, and bag by the agreed return time.',
      '04 Late Return & Agreement Confirmation: Late returns incur daily charges. By signing below, the client confirms they have read and agreed to all terms stated in this document.'
    ]
  };
}

function pdfSafe(str) {
  return String(str || '')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapLines(text, maxChars) {
  const words = pdfSafe(text).split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function buildAgreementPdfBuffer(b) {
  const agr = agreementDetails(b);
  const ops = [];
  const txt = (font, size, x, y, str) => {
    ops.push(`BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfSafe(str)}) Tj ET`);
  };
  const line = (x1, y1, x2, y2, w = 1) => {
    ops.push(`${w} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  };
  const rect = (x, y, w, h, fill = false, lw = 1) => {
    ops.push(`${lw} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${fill ? 'B' : 'S'}`);
  };
  const fillRect = (x, y, w, h) => {
    ops.push(`0 0 0 rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };

  const L = 40;
  const R = 555;
  const W = R - L;

  // Header
  txt('F2', 18, L, 792, 'DRONIEX RENT STORE');
  txt('F2', 8.5, L, 777, 'DronieX Rent Store - Galle | Proprietor: Lakditha Abeysinghe');
  txt('F1', 8, L, 765, 'No. 131, Humes Road, Galle 80000, Sri Lanka');
  txt('F1', 8, L, 753, 'Hotline / WhatsApp: +94 70 187 5455 | Email: rentstore@droniex.lk | Web: www.droniex.lk');

  fillRect(435, 783, 120, 17);
  ops.push('1 1 1 rg');
  txt('F2', 8, 446, 788, 'CUSTOMER COPY');
  ops.push('0 0 0 rg');
  txt('F2', 11, 330, 766, agr.title);
  line(L, 742, R, 742, 2);

  // Agreement No & Date Issued
  const issuedDate = String(b.pickupDate || (b.createdAt || '').slice(0, 10) || '—');
  txt('F2', 9.5, L, 724, `Agreement No: ${b.orderId || '—'}`);
  txt('F2', 9.5, 400, 724, `Date Issued: ${issuedDate}`);
  line(L, 714, R, 714, 1.2);

  // Section 1: Renter Information
  fillRect(L, 691, 4, 13);
  txt('F2', 10, L + 9, 694, 'RENTER INFORMATION');

  const field = (label, val, x, y, w) => {
    txt('F2', 7.5, x, y, label);
    txt('F2', 9.5, x, y - 12, val || '-');
    line(x, y - 16, x + w, y - 16, 0.7);
  };
  field('FULL NAME', b.customerName, L, 675, 245);
  field('NIC / PASSPORT NO.', b.nic, 310, 675, 245);
  field('MOBILE / WHATSAPP', b.phone || b.whatsapp, L, 643, 245);
  field('EMERGENCY CONTACT', b.emergencyPhone || '-', 310, 643, 245);
  field('ADDRESS', b.address || '-', L, 611, W);

  // Section 2: Equipment, Serial Numbers & Schedule
  fillRect(L, 567, 4, 13);
  txt('F2', 10, L + 9, 570, 'EQUIPMENT, SERIAL NUMBERS & SCHEDULE');

  rect(L, 534, agr.equip2 ? 248 : (R - L), 22, false, 1.2);
  txt('F2', 8.5, L + 8, 542, `[${agr.checked1 ? 'X' : ' '}] ${agr.equip1}`);
  if (agr.equip2) {
    rect(307, 534, 248, 22, false, 1.2);
    txt('F2', 8.5, 315, 542, `[${agr.checked2 ? 'X' : ' '}] ${agr.equip2}`);
  }

  field('EQUIPMENT SERIAL NO.', agr.serialNo, L, 517, 160);
  field(agr.rcLabel, agr.rcSerialNo, 218, 517, 160);
  field('BATTERY / ACCESSORY S/Ns', agr.batterySerials, 395, 517, 160);

  const feeStr = b.totalLkr ? `LKR ${Number(b.totalLkr).toLocaleString('en-LK')}.00` : '-';
  field('PICKUP DATE & TIME', `${b.pickupDate || '-'} ${b.pickupTime || ''}`.trim(), L, 483, 160);
  field('RETURN DATE & TIME', `${b.returnDate || '-'} ${b.returnTime || ''}`.trim(), 218, 483, 160);
  field('RENTAL FEE (LKR)', feeStr, 395, 483, 160);

  // Section 3: Terms & Conditions
  fillRect(L, 439, 4, 13);
  txt('F2', 10, L + 9, 442, 'TERMS & CONDITIONS');

  let ty = 423;
  const termStartY = 433;
  for (const t of agr.terms) {
    const wrapped = wrapLines(t, 102);
    for (let i = 0; i < wrapped.length; i++) {
      txt(i === 0 ? 'F2' : 'F1', 8.2, L + 8, ty, wrapped[i]);
      ty -= 11.5;
    }
    ty -= 4;
  }
  const termBoxBottom = Math.min(ty + 4, 275);
  rect(L, termBoxBottom, W, termStartY - termBoxBottom, false, 0.9);

  // Section 4: Handover Checklist
  const chkTitleY = termBoxBottom - 20;
  fillRect(L, chkTitleY, 4, 12);
  txt('F2', 9.5, L + 9, chkTitleY + 2, 'HANDOVER VERIFICATION CHECKLIST (Staff Use at Store Pickup)');
  const chkBoxY = chkTitleY - 26;
  rect(L, chkBoxY, 165, 19, false, 1);
  txt('F2', 8.2, L + 8, chkBoxY + 6, `[${b.agrChkIdVerified ? 'X' : ' '}] Original ID Verified`);
  rect(215, chkBoxY, 165, 19, false, 1);
  txt('F2', 8.2, 223, chkBoxY + 6, `[${b.agrChkIdCopy ? 'X' : ' '}] ID Copy Attached`);
  rect(390, chkBoxY, 165, 19, false, 1);
  txt('F2', 8.2, 398, chkBoxY + 6, `[${b.agrChkTested ? 'X' : ' '}] Equipment Tested & Checked`);

  // Signatures & Footer
  const sigLineY = 105;
  if (b.customerSignature) {
    txt('F3', 9, L, sigLineY + 6, `[Signed Online by ${clean(b.customerName, 40)}]`);
  }
  line(L, sigLineY, 265, sigLineY, 1.2);
  txt('F2', 8.5, L, sigLineY - 12, b.customerSignature ? 'RENTER SIGNATURE (SIGNED ONLINE)' : 'RENTER SIGNATURE (WET SIGNATURE AT PICKUP)');
  txt('F1', 8, L, sigLineY - 26, b.signedAt ? `Date: ${String(b.signedAt).slice(0, 10)}` : 'Date: ___________________________');

  line(330, sigLineY, R, sigLineY, 1.2);
  txt('F2', 8.5, 330, sigLineY - 12, 'AUTHORIZED OWNER SIGNATURE - DRONIEX');
  txt('F1', 8, 330, sigLineY - 26, 'Date: ___________________________');

  line(L, 52, R, 52, 1.2);
  txt('F2', 8, L, 38, 'DRONIEX RENT STORE');
  txt('F1', 8, 190, 38, 'No. 131, Humes Road, Galle | 070 187 5455 | www.droniex.lk');
  txt('F3', 8, 445, 38, 'Thank you for choosing DronieX!');

  const stream = ops.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>\nendobj\n',
    `7 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

module.exports = { agreementDetails, buildAgreementPdfBuffer };

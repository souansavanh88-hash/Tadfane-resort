/**
 * Generates a high-resolution, beautifully styled Booking Confirmation Voucher image (PNG)
 * using HTML5 Canvas. Works completely offline on all mobile browsers (Safari, Chrome, LINE, WhatsApp).
 * Designed with safe margins and explicit left-alignment to eliminate WebKit / iOS font-metric bugs.
 */

const FONT_FAMILY = '"Noto Sans Lao", "Lao Sangam MN", "Lao MN", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export async function generateVoucherCanvas(booking = {}, room = {}, hotelInfo = {}) {
  // Ensure web fonts are ready if browser supports document.fonts
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const canvas = document.createElement('canvas');
  const width = 1000;
  const height = 1260;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Outer Background
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, width, height);

  // Main Card Sizing
  const cardMargin = 36;
  const cardW = width - cardMargin * 2; // 928
  const cardH = height - cardMargin * 2; // 1188
  const radius = 22;

  // Card Background with smooth drop shadow
  ctx.save();
  roundRect(ctx, cardMargin, cardMargin, cardW, cardH, radius);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.1)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fill();
  ctx.restore();

  // Content safe boundaries (inside card)
  const padX = 28;
  const contentX = cardMargin + padX; // 64
  const contentW = cardW - padX * 2; // 872

  // ================= 1. TOP BANNER (Emerald Gradient) =================
  const bannerH = 220;
  ctx.save();
  roundRectTop(ctx, cardMargin, cardMargin, cardW, bannerH, radius);
  const grad = ctx.createLinearGradient(cardMargin, cardMargin, cardMargin + cardW, cardMargin + bannerH);
  grad.addColorStop(0, '#133926');
  grad.addColorStop(0.5, '#1b4a32');
  grad.addColorStop(1, '#255e3e');
  ctx.fillStyle = grad;
  ctx.fill();

  // Decorative subtle circle pattern in header
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.beginPath();
  ctx.arc(cardMargin + cardW - 40, cardMargin + 20, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Gold accent line separating banner
  ctx.fillStyle = '#c99a55';
  ctx.fillRect(cardMargin, cardMargin + bannerH - 4, cardW, 4);

  // Logo / Crest Box
  const logoBoxX = contentX + 4;
  const logoBoxY = cardMargin + 24;
  const logoBoxSize = 64;
  ctx.save();
  roundRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 14);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fill();

  // Draw TF Monogram inside logo box
  ctx.fillStyle = '#1b4332';
  ctx.font = `bold 28px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TF', logoBoxX + logoBoxSize / 2, logoBoxY + logoBoxSize / 2 + 2);
  ctx.restore();

  // Hotel Name & Meta (Left Aligned for 100% reliable rendering)
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const hotelName = hotelInfo.name || 'ຣີສອດຕາດຟານ';
  const hotelNameEn = hotelInfo.nameEn || 'Tad Fane Resort';
  const address = hotelInfo.address || 'ບ້ານ ໜອງກົກ (Km 38), ເມືອງ ປາກຊ່ອງ, ແຂວງ ຈຳປາສັກ';
  const phone = hotelInfo.phone ? ` · ໂທ: ${hotelInfo.phone}` : '';

  // Hotel Name in Lao
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 32px ${FONT_FAMILY}`;
  ctx.fillText(`${hotelName}`, logoBoxX + logoBoxSize + 16, logoBoxY + 30);

  // Hotel Name in English
  ctx.fillStyle = '#86efac';
  ctx.font = `bold 16px ${FONT_FAMILY}`;
  ctx.fillText(`${hotelNameEn.toUpperCase()} · ECO NATURE RESORT`, logoBoxX + logoBoxSize + 16, logoBoxY + 54);

  // Address line
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `15px ${FONT_FAMILY}`;
  ctx.fillText(`${address}${phone}`, contentX + 4, cardMargin + 118);

  // Booking Confirmation Pill Badge
  const badgeY = cardMargin + 146;
  const badgeH = 46;
  ctx.save();
  roundRect(ctx, contentX + 2, badgeY, contentW - 4, badgeH, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 18px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('📄  ໃບຢືນຢັນການຈອງຫ້ອງພັກ · RESORT BOOKING CONFIRMATION', contentX + 22, badgeY + 29);

  // ================= 2. BOOKING REFERENCE & CHANNEL =================
  const refY = cardMargin + bannerH + 18;
  const refH = 82;
  ctx.save();
  roundRect(ctx, contentX, refY, contentW, refH, 14);
  ctx.fillStyle = '#f0fdf4';
  ctx.fill();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Booking Ref (Left)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#166534';
  ctx.font = `14px ${FONT_FAMILY}`;
  ctx.fillText('ລະຫັດການຈອງ / BOOKING REF:', contentX + 22, refY + 30);

  const bookingId = booking.id || 'BK-ONLINE';
  ctx.fillStyle = '#14532d';
  ctx.font = `bold 32px ${FONT_FAMILY}`;
  ctx.fillText(bookingId, contentX + 22, refY + 65);

  // Channel (Right Side of Ref Box)
  const channelX = contentX + 480;
  ctx.fillStyle = '#166534';
  ctx.font = `14px ${FONT_FAMILY}`;
  ctx.fillText('ຊ່ອງທາງການຈອງ / CHANNEL:', channelX, refY + 30);

  const channelName = (booking.bookingChannel || 'Walk-in').toUpperCase();
  // Channel pill badge
  ctx.save();
  roundRect(ctx, channelX, refY + 38, 180, 32, 8);
  ctx.fillStyle = '#dcfce7';
  ctx.fill();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#15803d';
  ctx.font = `bold 16px ${FONT_FAMILY}`;
  ctx.fillText(channelName, channelX + 16, refY + 60);

  // ================= 3. SECTION 1: BOOKING & GUEST DETAILS =================
  const sec1Y = refY + refH + 20;
  ctx.fillStyle = '#1e293b';
  ctx.font = `bold 19px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('1. ຂໍ້ມູນການຈອງ ແລະ ລູກຄ້າ / Booking & Guest Information', contentX, sec1Y);

  const roomNum = room.number || booking.roomNumber || booking.roomId || '—';
  const rawRoomType = room.type || booking.roomType || 'standard';
  const roomType = rawRoomType.charAt(0).toUpperCase() + rawRoomType.slice(1);
  const guest = booking.guestName || booking.guestFirstName || 'ແຂກຜູ້ມີກຽດ';
  const checkIn = booking.checkIn || '—';
  const checkOut = booking.checkOut || '—';
  const nights = Number(booking.nights || 1);
  const adults = Number(booking.adults || 2);
  const children = Number(booking.children || 0);
  const phoneVal = booking.guestPhone || '—';

  const rows = [
    { label: 'ຊື່ລູກຄ້າ / Guest Name', val: guest, bold: true },
    { label: 'ຫ້ອງພັກ / Room Assigned', val: `ຫ້ອງ ${roomNum} (${roomType} Room)`, bold: true },
    { label: 'ວັນເຂົ້າພັກ / Arrival Date', val: `${checkIn} (Check-in 14:00)` },
    { label: 'ວັນອອກ / Departure Date', val: `${checkOut} (Check-out 11:00)` },
    { label: 'ຈຳນວນຄືນ / Duration', val: `${nights} ຄືນ / ${nights} Night(s)` },
    { label: 'ຈຳນວນແຂກ / Guests', val: `${adults} ຜູ້ໃຫຍ່ ${children > 0 ? `/ ${children} ເດັກ` : ''}` },
    { label: 'ເບີໂທຕິດຕໍ່ / Telephone', val: phoneVal },
    { label: 'ສະຖານະ / Booking Status', val: 'ຢືນຢັນແລ້ວ / Confirmed' },
  ];

  const tableY = sec1Y + 12;
  const rowH = 42;
  const tableH = rows.length * rowH;

  // Table Outer Border
  ctx.save();
  roundRect(ctx, contentX, tableY, contentW, tableH, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Column positions (2-column layout with fixed left alignments)
  const colLabelX = contentX + 20;
  const colValX = contentX + 380; // Plenty of room for value to flow rightwards safely

  rows.forEach((r, idx) => {
    const rowY = tableY + idx * rowH;

    // Alternating zebra stripe
    if (idx % 2 === 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(contentX + 1, rowY, contentW - 2, rowH);
    }

    // Divider line between rows
    if (idx > 0) {
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(contentX, rowY);
      ctx.lineTo(contentX + contentW, rowY);
      ctx.stroke();
    }

    // Label
    ctx.fillStyle = '#64748b';
    ctx.font = `16px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.fillText(r.label, colLabelX, rowY + 27);

    // Value
    ctx.fillStyle = r.bold ? '#0f172a' : '#334155';
    ctx.font = r.bold ? `bold 17px ${FONT_FAMILY}` : `16px ${FONT_FAMILY}`;
    ctx.fillText(r.val, colValX, rowY + 27);
  });

  // ================= 4. SECTION 2: PAYMENT SUMMARY =================
  const sec2Y = tableY + tableH + 20;
  ctx.fillStyle = '#1e293b';
  ctx.font = `bold 19px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('2. ສະຫຼຸບຍອດຊຳລະ / Payment Summary', contentX, sec2Y);

  const totalAmount = Number(booking.totalAmount || 0).toLocaleString();
  const deposit = Number(booking.deposit || 0).toLocaleString();
  const dueNum = Math.max(0, Number(booking.totalAmount || 0) - Number(booking.deposit || 0));
  const due = dueNum.toLocaleString();

  const payCardsY = sec2Y + 12;
  const payCardH = 100;
  const payGap = 14;
  const payCardW = (contentW - payGap * 2) / 3; // 278px each

  const payCols = [
    {
      title: 'ຍອດລວມທັງໝົດ / Total',
      amount: `${totalAmount} ₭`,
      sub: 'ລາຄາຫ້ອງພັກລວມທັງໝົດ',
      bg: '#f8fafc',
      border: '#cbd5e1',
      amtColor: '#0f172a',
    },
    {
      title: 'ມັດຈຳແລ້ວ / Deposit Paid',
      amount: `${deposit} ₭`,
      sub: 'ຊຳລະຮຽບຮ້ອຍແລ້ວ',
      bg: '#f0fdf4',
      border: '#86efac',
      amtColor: '#166534',
    },
    {
      title: 'ຍອດຄ້າງຊຳລະ / Balance Due',
      amount: `${due} ₭`,
      sub: dueNum === 0 ? 'ຊຳລະຄົບຖ້ວນ (Paid)' : 'ຊຳລະຕອນ Check-in',
      bg: dueNum === 0 ? '#f0fdf4' : '#fef2f2',
      border: dueNum === 0 ? '#86efac' : '#fca5a5',
      amtColor: dueNum === 0 ? '#166534' : '#b91c1c',
    },
  ];

  payCols.forEach((col, i) => {
    const cx = contentX + i * (payCardW + payGap);
    ctx.save();
    roundRect(ctx, cx, payCardsY, payCardW, payCardH, 12);
    ctx.fillStyle = col.bg;
    ctx.fill();
    ctx.strokeStyle = col.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // Inside card: Left-aligned for reliable mobile canvas rendering
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = `14px ${FONT_FAMILY}`;
    ctx.fillText(col.title, cx + 16, payCardsY + 28);

    ctx.fillStyle = col.amtColor;
    ctx.font = `bold 22px ${FONT_FAMILY}`;
    ctx.fillText(col.amount, cx + 16, payCardsY + 60);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `13px ${FONT_FAMILY}`;
    ctx.fillText(col.sub, cx + 16, payCardsY + 84);
  });

  // ================= 5. SECTION 3: RESORT POLICIES =================
  const sec3Y = payCardsY + payCardH + 20;
  ctx.fillStyle = '#1e293b';
  ctx.font = `bold 19px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('3. ຂໍ້ກຳນົດ ແລະ ຂໍ້ຄວນຊາບ / Resort Policies', contentX, sec3Y);

  const rulesBoxY = sec3Y + 12;
  const rulesBoxH = 110;
  ctx.save();
  roundRect(ctx, contentX, rulesBoxY, contentW, rulesBoxH, 12);
  ctx.fillStyle = '#fffbeb';
  ctx.fill();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#92400e';
  ctx.font = `15px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('• ເວລາເຂົ້າພັກ Check-in 14:00 ເປັນຕົ້ນໄປ / ເວລາອອກ Check-out ກ່ອນ 11:00 ໂມງທ່ຽງ', contentX + 18, rulesBoxY + 32);
  ctx.fillText('• ກະລຸນາສະແດງບັດປະຈຳຕົວ ຫຼື ພາສປອດເມື່ອເຂົ້າພັກ ເພື່ອລົງທະບຽນ', contentX + 18, rulesBoxY + 62);
  ctx.fillText('• ຫ້າມສູບຢາໃນຫ້ອງພັກ ແລະ ຮັກສາຄວາມສະຫງົບຊ່ວງເວລາ 22:00–07:00 ໂມງ', contentX + 18, rulesBoxY + 92);

  // ================= 6. SECTION 4: SIGNATURES & VERIFICATION =================
  const sigY = rulesBoxY + rulesBoxH + 16;
  const sigBoxW = (contentW - 16) / 2;
  const sigBoxH = 88;

  // Guest Signature Box (Left)
  ctx.save();
  roundRect(ctx, contentX, sigY, sigBoxW, sigBoxH, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#64748b';
  ctx.font = `13px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('ລາຍເຊັນລູກຄ້າ / Guest Signature', contentX + 14, sigY + 22);

  // If customer has signed, draw signature image
  if (booking.signatureDataUrl) {
    try {
      const sigImg = new Image();
      sigImg.src = booking.signatureDataUrl;
      await new Promise((res) => {
        sigImg.onload = res;
        sigImg.onerror = res;
      });
      ctx.drawImage(sigImg, contentX + 14, sigY + 26, 140, 40);
    } catch {
      // fallback
    }
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `italic 14px ${FONT_FAMILY}`;
    ctx.fillText('(ເຊັນຊື່ເມື່ອເຂົ້າພັກ / Sign upon Check-in)', contentX + 14, sigY + 52);
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = `bold 14px ${FONT_FAMILY}`;
  ctx.fillText(guest, contentX + 14, sigY + 76);

  // Staff / Resort Stamp Box (Right)
  const stampX = contentX + sigBoxW + 16;
  ctx.save();
  roundRect(ctx, stampX, sigY, sigBoxW, sigBoxH, 10);
  ctx.fillStyle = '#f0fdf4';
  ctx.fill();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#166534';
  ctx.font = `13px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('ການຢັ້ງຢືນ / Verified & Approved', stampX + 14, sigY + 22);

  ctx.fillStyle = '#15803d';
  ctx.font = `bold 16px ${FONT_FAMILY}`;
  ctx.fillText('✓ Tad Fane Resort Official', stampX + 14, sigY + 50);

  ctx.fillStyle = '#166534';
  ctx.font = `13px ${FONT_FAMILY}`;
  ctx.fillText(`ວັນທີອອກໃບ: ${checkIn || new Date().toISOString().split('T')[0]}`, stampX + 14, sigY + 76);

  // ================= 7. FOOTER =================
  const footerY = sigY + sigBoxH + 20;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(contentX, footerY);
  ctx.lineTo(contentX + contentW, footerY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#166534';
  ctx.font = `bold 15px ${FONT_FAMILY}`;
  ctx.fillText('ຂອບໃຈທີ່ເລືອກພັກຜ່ອນກັບ ຣີສອດຕາດຟານ · Thank you for staying with us', contentX, footerY + 24);

  ctx.fillStyle = '#64748b';
  ctx.font = `13px ${FONT_FAMILY}`;
  ctx.fillText('ພູພຽງບໍລະເວນ, ເມືອງປາກຊ່ອງ, ແຂວງຈຳປາສັກ · www.tadfane-resort.com', contentX, footerY + 44);

  return canvas;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function roundRectTop(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

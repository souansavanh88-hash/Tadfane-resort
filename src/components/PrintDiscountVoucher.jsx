import { useState } from 'react';
import { formatCurrency, formatDate } from '../data/initialData';

export function getVoucherPrintHtml(voucher, hotelInfo) {
  if (!voucher) return '';
  const voucherId = voucher.id || 'DC-VOUCHER';
  const issueDate = voucher.date || voucher.createdAt
    ? formatDate(voucher.date || voucher.createdAt)
    : formatDate(new Date().toISOString().slice(0, 10));
  const validUntil = voucher.validUntil ? formatDate(voucher.validUntil) : issueDate;
  const isPercent = voucher.discountType === 'percent';
  const discountDisplay = isPercent
    ? `-${voucher.percentValue || voucher.amount}%`
    : `-${formatCurrency(voucher.amount)}`;

  return `<!DOCTYPE html>
<html>
<head>
  <title>ບິນສ່ວນຫຼຸດ - ${voucherId}</title>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    @page { size: auto; margin: 6mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      font-family: 'Noto Sans Lao', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      margin: 0;
      padding: 12px;
      color: #1e293b;
      background: #fff;
    }
    .voucher-card {
      max-width: 380px;
      margin: 0 auto;
      border: 2px dashed #059669;
      border-radius: 12px;
      padding: 18px 16px;
      background: #fff;
    }
    .header { text-align: center; margin-bottom: 12px; }
    .resort-name { font-size: 20px; font-weight: 800; color: #166534; line-height: 1.2; }
    .resort-en { font-size: 13px; font-weight: 700; color: #334155; }
    .resort-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
    .badge {
      background: #ecfdf5 !important;
      border: 2px solid #059669;
      border-radius: 8px;
      padding: 8px 10px;
      text-align: center;
      margin: 12px 0;
    }
    .badge-title { font-size: 16px; font-weight: 900; color: #065f46; }
    .badge-sub { font-size: 10px; color: #047857; font-weight: 600; margin-top: 2px; }
    .info-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 12px; }
    .info-label { color: #64748b; }
    .info-val { font-weight: 700; color: #0f172a; }
    .divider { border-top: 1px dashed #cbd5e1; margin: 8px 0; }
    .discount-banner {
      background: #166534 !important;
      color: #ffffff !important;
      border-radius: 8px;
      padding: 14px;
      text-align: center;
      margin: 12px 0;
    }
    .discount-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #dcfce7; }
    .discount-amount { font-size: 30px; font-weight: 900; color: #ffffff !important; margin: 4px 0; letter-spacing: 0.5px; }
    .discount-note { font-size: 10px; color: #bbf7d0; }
    .terms {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 10px;
      color: #475569;
      line-height: 1.5;
      margin-bottom: 12px;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #475569;
      border-top: 1px dashed #cbd5e1;
      padding-top: 10px;
      margin-top: 10px;
    }
    .sig-col { text-align: center; flex: 1; }
    .sig-line { border-top: 1px dotted #94a3b8; margin-top: 24px; padding-top: 4px; font-weight: 600; }
    .footer { text-align: center; margin-top: 10px; font-size: 9px; color: #94a3b8; }
    @media print {
      body { padding: 0; background: #fff; }
      .voucher-card { border: none; padding: 6px; }
    }
  </style>
</head>
<body>
  <div class="voucher-card">
    <div class="header">
      <div class="resort-name">ຣີສອດ ຕາດຟານ</div>
      <div class="resort-en">TAD FANE RESORT</div>
      <div class="resort-sub">${hotelInfo?.address || 'ບ້ານ ຫຼັກ 38, ເມືອງ ປາກຊ່ອງ, ແຂວງ ຈຳປາສັກ'}</div>
      <div class="resort-sub">ໂທ: ${hotelInfo?.phone || '020 5553 4000'} · tadfane-resort.com</div>
    </div>

    <div class="badge">
      <div class="badge-title">🏷️ ບິນສ່ວນຫຼຸດ / DISCOUNT VOUCHER</div>
      <div class="badge-sub">ສຳລັບແຂກທີ່ພັກຢູ່ຣີສອດຕາດຟານ</div>
    </div>

    <div class="info-row">
      <span class="info-label">ເລກທີບິນ (Voucher No):</span>
      <span class="info-val">${voucherId}</span>
    </div>
    <div class="info-row">
      <span class="info-label">ວັນທີອອກບິນ (Date):</span>
      <span class="info-val">${issueDate}</span>
    </div>
    <div class="info-row">
      <span class="info-label">ໃຊ້ໄດ້ຮອດ (Valid Until):</span>
      <span class="info-val" style="color: #b91c1c;">${validUntil}</span>
    </div>

    <div class="divider"></div>

    ${voucher.roomNumber ? `
    <div class="info-row">
      <span class="info-label">ຫ້ອງພັກ (Room):</span>
      <span class="info-val" style="color: #1e3a8a; font-size: 14px;">ຫ້ອງ ${voucher.roomNumber}</span>
    </div>` : ''}
    ${voucher.guestName ? `
    <div class="info-row">
      <span class="info-label">ຊື່ແຂກ (Guest Name):</span>
      <span class="info-val">${voucher.guestName}</span>
    </div>` : ''}
    ${voucher.paxCount ? `
    <div class="info-row">
      <span class="info-label">ຈຳນວນຄົນ (Pax / Guests):</span>
      <span class="info-val" style="color: #047857; font-weight: 800;">👥 ${voucher.paxCount} ຄົນ</span>
    </div>` : ''}
    <div class="info-row">
      <span class="info-label">ລາຍການສ່ວນຫຼຸດ:</span>
      <span class="info-val" style="color: #047857;">${voucher.categoryLabel || voucher.category || 'ສ່ວນຫຼຸດກິດຈະກຳ'}</span>
    </div>
    ${voucher.description ? `
    <div style="font-size: 10px; color: #64748b; font-style: italic; margin-top: 2px;">
      *${voucher.description}
    </div>` : ''}

    <div class="discount-banner">
      <div class="discount-label">ມູນຄ່າສ່ວນຫຼຸດ / DISCOUNT</div>
      <div class="discount-amount">${discountDisplay}</div>
      <div class="discount-note">ຍື່ນບິນນີ້ເພື່ອຮັບສ່ວນຫຼຸດທັນທີ</div>
    </div>

    <div class="terms">
      <b>📌 ເງື່ອນໄຂການນຳໃຊ້:</b><br/>
      • ໃຊ້ໄດ້ສະເພາະແຂກທີ່ພັກຢູ່ຣີສອດຕາດຟານເທົ່ານັ້ນ<br/>
      • ກະລຸນາຍື່ນໃບບິນນີ້ໃຫ້ພະນັກງານກ່ອນຊຳລະຄ່າບໍລິການ<br/>
      • ບໍ່ສາມາດປ່ຽນເປັນເງິນສົດໄດ້
    </div>

    <div class="signatures">
      <div class="sig-col">
        <div>ພະນັກງານອອກບິນ</div>
        <div class="sig-line">${voucher.issuedBy || 'Staff'}</div>
      </div>
      <div class="sig-col">
        <div>ລາຍເຊັນ / ຕາປະທັບ</div>
        <div class="sig-line">Tad Fane Resort</div>
      </div>
    </div>

    <div class="footer">
      🙏 ຂໍຂອບໃຈທີ່ເລືອກພັກຜ່ອນກັບ ຣີສອດຕາດຟານ<br/>
      Printed via Tad Fane Resort RMS
    </div>
  </div>
</body>
</html>`;
}

export function openPrintWindow(voucher, hotelInfo) {
  if (!voucher) return;
  const html = getVoucherPrintHtml(voucher, hotelInfo);
  const pw = window.open('', '_blank', 'width=460,height=680');
  if (!pw) {
    printVoucherDirectly(voucher, hotelInfo);
    return;
  }
  try {
    pw.document.open();
    pw.document.write(html);
    pw.document.close();
    setTimeout(() => {
      try {
        pw.focus();
        pw.print();
      } catch {}
    }, 250);
  } catch (err) {
    console.error('Popup print failed:', err);
    window.print();
  }
}

export function printVoucherDirectly(voucher, hotelInfo) {
  if (!voucher) return;
  const html = getVoucherPrintHtml(voucher, hotelInfo);

  // Create clean invisible iframe for Safari macOS/iOS & Chrome compatibility
  const iframe = document.createElement('iframe');
  iframe.setAttribute(
    'style',
    'position:fixed;right:0;bottom:0;width:10px;height:10px;border:none;opacity:0.01;z-index:-9999;pointer-events:none;'
  );
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        console.warn('Iframe print error, falling back to popup window', err);
        openPrintWindow(voucher, hotelInfo);
      }
      setTimeout(() => {
        try {
          if (iframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
        } catch {}
      }, 4000);
    }, 200);
  } catch (err) {
    console.warn('Iframe creation error, falling back to popup window', err);
    openPrintWindow(voucher, hotelInfo);
  }
}

export default function PrintDiscountVoucher({ voucher, hotelInfo, onClose }) {
  const [langMode, setLangMode] = useState('bi'); // 'bi' | 'lo' | 'en'

  if (!voucher) return null;

  const voucherId = voucher.id || 'DC-VOUCHER';
  const issueDate = voucher.date || voucher.createdAt ? formatDate(voucher.date || voucher.createdAt) : formatDate(new Date().toISOString().slice(0, 10));
  const validUntil = voucher.validUntil ? formatDate(voucher.validUntil) : issueDate;
  const isPercent = voucher.discountType === 'percent';
  const discountDisplay = isPercent ? `-${voucher.percentValue || voucher.amount}%` : `-${formatCurrency(voucher.amount)}`;

  const shareText = `🎟️ *ບິນສ່ວນຫຼຸດ ຣີສອດຕາດຟານ (Tad Fane Resort)*
━━━━━━━━━━━━━━━━━━━━
• ເລກທີບິນ: ${voucherId}
• ຫ້ອງພັກ: ${voucher.roomNumber ? `ຫ້ອງ ${voucher.roomNumber}` : 'ແຂກທົ່ວໄປ'}
• ຊື່ແຂກ: ${voucher.guestName || '-'}
${voucher.paxCount ? `• ຈຳນວນຄົນ: ${voucher.paxCount} ຄົນ\n` : ''}• ລາຍການ: ${voucher.categoryLabel || voucher.category || 'ສ່ວນຫຼຸດພິເສດ'}
• ມູນຄ່າສ່ວນຫຼຸດ: *${discountDisplay}*
• ໃຊ້ໄດ້ຮອດ: ${validUntil}
━━━━━━━━━━━━━━━━━━━━
*ກະລຸນາຍື່ນບິນນີ້ກ່ອນຊຳລະເງິນ ທີ່ຣີສອດຕາດຟານ*`;

  const handleShareWhatsApp = () => {
    const phone = voucher.guestPhone ? voucher.guestPhone.replace(/\D/g, '') : '';
    const cleanPhone = phone.startsWith('020') ? `85620${phone.slice(3)}` : phone;
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(shareText)}`
      : `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(url, '_blank');
  };

  const handlePrint = () => {
    printVoucherDirectly(voucher, hotelInfo);
  };

  const handleOpenWindow = () => {
    openPrintWindow(voucher, hotelInfo);
  };

  const txt = (lo, en) => {
    if (langMode === 'en') return en;
    if (langMode === 'lo') return lo;
    return `${lo} / ${en}`;
  };

  return (
    <div className="receipt-printable voucher-printable" style={{
      maxWidth: '420px',
      margin: '0 auto',
      background: '#fff',
      padding: '24px 20px',
      borderRadius: '12px',
      border: '1px solid #e2e8f0',
      boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
      fontFamily: "'Noto Sans Lao', system-ui, sans-serif",
      color: '#1e293b'
    }}>
      {/* Top action bar (hidden when printing) */}
      <div className="no-print" style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        marginBottom: '18px',
        padding: '12px',
        background: '#f8fafc',
        borderRadius: '8px',
        border: '1px solid #cbd5e1'
      }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${langMode === 'bi' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setLangMode('bi')}
          >
            🇱🇦+🇬🇧 2 ພາສາ
          </button>
          <button
            type="button"
            className={`btn btn-sm ${langMode === 'lo' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setLangMode('lo')}
          >
            🇱🇦 ລາວ
          </button>
          <button
            type="button"
            className={`btn btn-sm ${langMode === 'en' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setLangMode('en')}
          >
            🇬🇧 English
          </button>
        </div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ flex: 1, padding: '8px 12px', fontWeight: 700 }}
            onClick={handlePrint}
          >
            🖨️ ສັ່ງພິມບິນສ່ວນຫຼຸດ
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ padding: '8px 10px', fontSize: '0.78rem' }}
            onClick={handleOpenWindow}
            title="ເປີດໜ້າຕ່າງພິມໃໝ່ແຍກຕ່າງຫາກ"
          >
            📄 ເປີດໜ້າພິມ
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ background: '#25D366', color: '#fff', fontWeight: 600 }}
            onClick={handleShareWhatsApp}
            title="ສົ່ງຜ່ານ WhatsApp"
          >
            💬 WhatsApp
          </button>
          {onClose && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              ✕ ປິດ
            </button>
          )}
        </div>
      </div>

      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '14px' }}>
        <img
          src="/logo-icon.jpg"
          alt="Tad Fane"
          style={{ width: '48px', height: '48px', objectFit: 'contain', margin: '0 auto 6px' }}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#166534', letterSpacing: '0.5px' }}>
          ຣີສອດ ຕາດຟານ
        </div>
        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>
          TAD FANE RESORT
        </div>
        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
          {hotelInfo?.address || 'ບ້ານ ຫຼັກ 38, ເມືອງ ປາກຊ່ອງ, ແຂວງ ຈຳປາສັກ'}
        </div>
        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
          ໂທ: {hotelInfo?.phone || '020 5553 4000'} · tadfane-resort.com
        </div>
      </div>

      {/* Title Badge */}
      <div style={{
        background: '#ecfdf5',
        border: '2px solid #059669',
        borderRadius: '8px',
        padding: '8px 12px',
        textAlign: 'center',
        margin: '12px 0 16px'
      }}>
        <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#065f46', letterSpacing: '0.5px' }}>
          🏷️ {txt('ບິນສ່ວນຫຼຸດ', 'DISCOUNT VOUCHER')}
        </div>
        <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#047857', marginTop: '2px' }}>
          {txt('ສຳລັບແຂກທີ່ພັກຢູ່ຣີສອດຕາດຟານ', 'Exclusive for Tad Fane In-House Guests')}
        </div>
      </div>

      {/* Meta info */}
      <div style={{ fontSize: '0.78rem', marginBottom: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
          <span style={{ color: '#64748b' }}>{txt('ເລກທີບິນ', 'Voucher No.')}:</span>
          <span style={{ fontWeight: 800, color: '#0f172a' }}>{voucherId}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
          <span style={{ color: '#64748b' }}>{txt('ວັນທີອອກບິນ', 'Issued Date')}:</span>
          <span>{issueDate}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
          <span style={{ color: '#64748b' }}>{txt('ໃຊ້ໄດ້ຮອດ', 'Valid Until')}:</span>
          <span style={{ fontWeight: 700, color: '#b91c1c' }}>{validUntil}</span>
        </div>
      </div>

      <div style={{ borderTop: '1px dashed #cbd5e1', margin: '10px 0' }} />

      {/* Guest & Room Details */}
      <div style={{ fontSize: '0.82rem', marginBottom: '14px' }}>
        {voucher.roomNumber && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ color: '#64748b' }}>{txt('ຫ້ອງພັກ', 'Room')}:</span>
            <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#1e3a8a' }}>
              ຫ້ອງ {voucher.roomNumber}
            </span>
          </div>
        )}
        {voucher.guestName && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ color: '#64748b' }}>{txt('ຊື່ແຂກພັກ', 'Guest Name')}:</span>
            <span style={{ fontWeight: 700 }}>{voucher.guestName}</span>
          </div>
        )}
        {voucher.paxCount && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ color: '#64748b' }}>{txt('ຈຳນວນຄົນ', 'No. of Guests / Pax')}:</span>
            <span style={{ fontWeight: 800, color: '#047857' }}>
              👥 {voucher.paxCount} {txt('ຄົນ', 'Pax')}
            </span>
          </div>
        )}
        {voucher.guestPhone && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
            <span style={{ color: '#64748b' }}>{txt('ເບີໂທ', 'Phone')}:</span>
            <span>{voucher.guestPhone}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
          <span style={{ color: '#64748b' }}>{txt('ລາຍການສ່ວນຫຼຸດ', 'Discount For')}:</span>
          <span style={{ fontWeight: 700, color: '#047857' }}>
            {voucher.categoryLabel || voucher.category || 'ສ່ວນຫຼຸດກິດຈະກຳ'}
          </span>
        </div>
        {voucher.description && (
          <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px', fontStyle: 'italic' }}>
            *{voucher.description}
          </div>
        )}
      </div>

      {/* BIG DISCOUNT AMOUNT BOX */}
      <div style={{
        background: 'linear-gradient(135deg, #166534 0%, #15803d 100%)',
        color: '#fff',
        borderRadius: '10px',
        padding: '16px',
        textAlign: 'center',
        margin: '16px 0',
        boxShadow: '0 4px 12px rgba(22, 101, 52, 0.25)',
      }}>
        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.9 }}>
          {txt('ມູນຄ່າສ່ວນຫຼຸດ', 'DISCOUNT VALUE')}
        </div>
        <div style={{ fontSize: '2rem', fontWeight: 900, letterSpacing: '0.5px', margin: '4px 0' }}>
          {discountDisplay}
        </div>
        <div style={{ fontSize: '0.74rem', opacity: 0.95 }}>
          {txt('ຍື່ນບິນນີ້ເພື່ອຮັບສ່ວນຫຼຸດທັນທີ', 'Present this voucher to redeem discount')}
        </div>
      </div>

      {/* Conditions */}
      <div style={{
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '6px',
        padding: '8px 10px',
        fontSize: '0.7rem',
        color: '#475569',
        lineHeight: 1.5,
        marginBottom: '16px'
      }}>
        <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>
          📌 {txt('ເງື່ອນໄຂການນຳໃຊ້', 'Terms & Conditions')}:
        </div>
        <div>• {txt('ໃຊ້ໄດ້ສະເພາະແຂກທີ່ພັກຢູ່ຣີສອດຕາດຟານເທົ່ານັ້ນ', 'Valid only for registered in-house resort guests.')}</div>
        <div>• {txt('ກະລຸນາຍື່ນໃບບິນນີ້ໃຫ້ພະນັກງານກ່ອນຊຳລະຄ່າບໍລິການ', 'Please present this bill prior to billing/payment.')}</div>
        <div>• {txt('ບໍ່ສາມາດປ່ຽນ ຫຼື ທອນເປັນເງິນສົດໄດ້', 'Cannot be exchanged or redeemed for cash.')}</div>
      </div>

      {/* Signatures & Staff */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        fontSize: '0.72rem',
        color: '#475569',
        borderTop: '1px dashed #cbd5e1',
        paddingTop: '12px'
      }}>
        <div style={{ textAlign: 'center', flex: 1 }}>
          <div style={{ marginBottom: '28px' }}>
            {txt('ພະນັກງານອອກບິນ', 'Issued By')}
          </div>
          <div style={{ borderTop: '1px dotted #94a3b8', paddingTop: '4px', fontWeight: 600 }}>
            {voucher.issuedBy || 'Staff'}
          </div>
        </div>

        <div style={{ textAlign: 'center', flex: 1 }}>
          <div style={{ marginBottom: '28px' }}>
            {txt('ລາຍເຊັນ / ຕາປະທັບ', 'Authorized Signature')}
          </div>
          <div style={{ borderTop: '1px dotted #94a3b8', paddingTop: '4px' }}>
            Tad Fane Resort
          </div>
        </div>
      </div>

      {/* Footer thank you */}
      <div style={{ textAlign: 'center', marginTop: '14px', fontSize: '0.68rem', color: '#94a3b8' }}>
        <div>🙏 {txt('ຂໍຂອບໃຈທີ່ເລືອກພັກຜ່ອນກັບ ຣີສອດຕາດຟານ', 'Thank you for staying at Tad Fane Resort')}</div>
        <div style={{ fontSize: '0.62rem', marginTop: '2px' }}>Printed via Tad Fane Resort RMS</div>
      </div>
    </div>
  );
}

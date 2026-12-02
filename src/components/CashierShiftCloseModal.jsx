import { useState, useMemo } from 'react';
import { useHotel } from '../context/HotelContext';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDateTime, formatDate, todayStr, toLocalDateStr } from '../data/initialData';
import { useToast } from './ToastProvider';
import { printHtmlDocument, escHtml } from '../utils/printHtml';

/** ວັນທີທ້ອງຖິ່ນ 'YYYY-MM-DD' ຂອງ ISO timestamp (ຫຼື ວັນທີທີ່ເປັນ 'YYYY-MM-DD' ຢູ່ແລ້ວ) */
const localDayOf = (v) => {
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return toLocalDateStr(v);
};

const normMethod = (m) => {
  const k = String(m || 'cash').toLowerCase();
  return ['cash', 'transfer', 'qr', 'card'].includes(k) ? k : 'cash';
};

const METHOD_BADGE = {
  cash: { bg: '#dcfce7', color: '#166534', label: '💵 ເງິນສົດ' },
  transfer: { bg: '#dbeafe', color: '#1e40af', label: '📲 ເງິນໂອນ' },
  qr: { bg: '#fef3c7', color: '#92400e', label: '📱 QR Code' },
  card: { bg: '#f3e8ff', color: '#6b21a8', label: '💳 ບັດ' },
};

const STATUS_LABEL = {
  checked_in: 'ກຳລັງພັກ',
  checked_out: 'ອອກແລ້ວ',
  cancelled: 'ຍົກເລີກ',
  no_show: 'No-Show',
  booked: 'ຈອງແລ້ວ',
  pending: 'ລໍຢືນຢັນ',
};

/** ຈຳແນກວ່າລາຍການຮັບ/ຄືນເງິນນີ້ ເປັນ "ເງິນການຈ່ອງ" ຫຼື "ເງິນວັນ" */
const isBookingAccountPayment = (p, b, targetDate) => {
  const type = String(p?.type || '').toLowerCase();
  if (type === 'deposit') return true;
  if (type === 'adjust') {
    if (!b.checkedInAt || localDayOf(b.checkedInAt) > targetDate) return true;
    if (['booked', 'pending'].includes(b.status)) return true;
    if (b.checkIn && b.checkIn > targetDate) return true;
    return false;
  }
  if (type === 'refund') {
    return !b.checkedInAt;
  }
  if (type === 'legacy') {
    if (['booked', 'pending'].includes(b.status)) return true;
    if (b.checkIn && b.checkIn > targetDate) return true;
    return false;
  }
  return false;
};

const emptyAccountTotals = () => ({ cash: 0, transfer: 0, qr: 0, card: 0, total: 0, refund: 0 });

function AccountMethodCards({ accent, title, badgeText, total, billCountLabel, cash, cashSub, transferQr, transferSub, card, refund }) {
  return (
    <div style={{
      background: accent.bg,
      border: `1.5px solid ${accent.border}`,
      borderRadius: '12px',
      padding: '14px',
      marginBottom: '14px',
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '6px',
        marginBottom: '10px',
      }}>
        <div style={{ fontSize: '0.94rem', fontWeight: 800, color: accent.titleColor }}>
          {title}
        </div>
        {badgeText && (
          <span style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            padding: '2px 8px',
            borderRadius: '999px',
            background: accent.badgeBg,
            color: accent.titleColor,
            border: `1px solid ${accent.border}`,
          }}>
            {badgeText}
          </span>
        )}
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '8px',
      }}>
        <div style={{ background: '#fff', border: `1px solid ${accent.border}`, padding: '10px 12px', borderRadius: '8px' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>💰 ຍອດລວມບັນຊີນີ້</div>
          <div style={{ fontSize: '1.18rem', fontWeight: 800, color: accent.titleColor, marginTop: '2px' }}>
            {formatCurrency(total)}
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{billCountLabel}</div>
        </div>

        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '10px 12px', borderRadius: '8px' }}>
          <div style={{ fontSize: '0.72rem', color: '#166534' }}>💵 ເງິນສົດ (Cash)</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#15803d', marginTop: '2px' }}>
            {formatCurrency(cash)}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#166534' }}>{cashSub}</div>
        </div>

        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: '10px 12px', borderRadius: '8px' }}>
          <div style={{ fontSize: '0.72rem', color: '#1e40af' }}>📲 ເງິນໂອນ / QR</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#2563eb', marginTop: '2px' }}>
            {formatCurrency(transferQr)}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#1e40af' }}>{transferSub}</div>
        </div>

        <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', padding: '10px 12px', borderRadius: '8px' }}>
          <div style={{ fontSize: '0.72rem', color: '#6b21a8' }}>💳 ບັດຮູດ (Card)</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#7e22ce', marginTop: '2px' }}>
            {formatCurrency(card)}
          </div>
          <div style={{ fontSize: '0.68rem', color: '#6b21a8' }}>EDC Terminal</div>
        </div>

        {refund > 0 && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '10px 12px', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.72rem', color: '#991b1b' }}>↩️ ຄືນເງິນລູກຄ້າ</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#b91c1c', marginTop: '2px' }}>
              − {formatCurrency(refund)}
            </div>
            <div style={{ fontSize: '0.68rem', color: '#991b1b' }}>ຫັກອອກແລ້ວ</div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CashierShiftCloseModal({ onClose, viewDate, onShiftClosed, onShiftReopened }) {
  const { toast } = useToast();
  const {
    bookings = [],
    rooms = [],
    activitySales = [],
    hotelInfo,
    shiftCloses = [],
    addShiftClose,
    reopenShift,
    isShiftClosedOnDate,
    getBookingPayments,
  } = useHotel();
  const { currentUser } = useAuth();
  const targetDate = viewDate || todayStr();

  // Closing cash count state (for Daily Cash Drawer by default; booking cash is separated)
  const [openingFloat, setOpeningFloat] = useState(0);
  const [countedCash, setCountedCash] = useState('');
  const [includeBookingCashInDrawer, setIncludeBookingCashInDrawer] = useState(false);
  const [notes, setNotes] = useState('');

  const savedRecords = useMemo(
    () => [...shiftCloses].sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || ''))),
    [shiftCloses]
  );
  const activeClosedRecord = isShiftClosedOnDate ? isShiftClosedOnDate(targetDate) : null;
  const [isClosedSuccess, setIsClosedSuccess] = useState(false);

  // ສະຫຼຸບເງິນທີ່ຮັບແທ້ໃນວັນທີ targetDate ໂດຍແຍກເປັນ 2 ບັນຊີ:
  // 1) ບັນຊີເງິນວັນ (Daily): ຂາຍຫ້ອງໜ້າຮ້ານ, Check-in, Check-out, ກິດຈະກຳ
  // 2) ບັນຊີເງິນການຈ່ອງ (Booking): ເງິນມັດຈຳ / ຈອງຫ້ອງລ່ວງໜ້າ / ຢືນຢັນໂອນຈອງ
  const summary = useMemo(() => {
    const daily = emptyAccountTotals();
    const bookingAcc = emptyAccountTotals();
    const dailyRoomItems = [];
    const bookingItems = [];

    let dailyRoomTotal = 0;

    bookings.forEach(b => {
      const pays = (getBookingPayments ? getBookingPayments(b) : (b.payments || []))
        .filter(p => p && p.at && localDayOf(p.at) === targetDate);
      if (!pays.length) return;

      let dPaid = 0;
      let dRefund = 0;
      const dMethods = [];

      let bPaid = 0;
      let bRefund = 0;
      const bMethods = [];

      pays.forEach(p => {
        const amt = Number(p.amount || 0);
        const m = normMethod(p.method);
        if (isBookingAccountPayment(p, b, targetDate)) {
          bookingAcc[m] += amt;
          bookingAcc.total += amt;
          bPaid += amt;
          if (amt < 0) {
            bookingAcc.refund += -amt;
            bRefund += -amt;
          }
          if (!bMethods.includes(m)) bMethods.push(m);
        } else {
          daily[m] += amt;
          daily.total += amt;
          dailyRoomTotal += amt;
          dPaid += amt;
          if (amt < 0) {
            daily.refund += -amt;
            dRefund += -amt;
          }
          if (!dMethods.includes(m)) dMethods.push(m);
        }
      });

      if (dMethods.length > 0) {
        dailyRoomItems.push({ ...b, paidInAcc: dPaid, refundInAcc: dRefund, accMethods: dMethods });
      }
      if (bMethods.length > 0) {
        bookingItems.push({ ...b, paidInAcc: bPaid, refundInAcc: bRefund, accMethods: bMethods });
      }
    });

    // ກິດຈະກຳ (ຂາຍແຍກ) ທີ່ຮັບເງິນໃນວັນນີ້ -> ເຂົ້າບັນຊີເງິນວັນ
    const dayActs = activitySales.filter(s => {
      if (s.status && s.status !== 'paid') return false;
      if (s.chargeToBookingId) return false;
      return localDayOf(s.paidAt || s.createdAt || s.date) === targetDate;
    });

    let actTotal = 0;
    dayActs.forEach(a => {
      const amt = Number(a.totalAmount || 0);
      const m = normMethod(a.paymentMethod);
      actTotal += amt;
      daily[m] += amt;
      daily.total += amt;
    });

    const dailyBillCount = dailyRoomItems.length + dayActs.length;
    const bookingBillCount = bookingItems.length;
    const grandTotal = daily.total + bookingAcc.total;

    const totalCash = daily.cash + bookingAcc.cash;
    const totalTransfer = daily.transfer + bookingAcc.transfer;
    const totalQr = daily.qr + bookingAcc.qr;
    const totalCard = daily.card + bookingAcc.card;
    const refundTotal = daily.refund + bookingAcc.refund;

    const expectedDailyCash = Number(openingFloat || 0) + daily.cash;
    const expectedCashInDrawer = Number(openingFloat || 0) + daily.cash + (includeBookingCashInDrawer ? bookingAcc.cash : 0);

    return {
      billCount: dailyBillCount + bookingBillCount,
      grandTotal,
      roomTotal: dailyRoomTotal + bookingAcc.total,
      actTotal,
      refundTotal,
      cashTotal: totalCash,
      transferTotal: totalTransfer,
      qrTotal: totalQr,
      cardTotal: totalCard,
      expectedDailyCash,
      expectedCashInDrawer,
      daily: {
        ...daily,
        roomTotal: dailyRoomTotal,
        actTotal,
        billCount: dailyBillCount,
        roomItems: dailyRoomItems,
        actItems: dayActs,
      },
      booking: {
        ...bookingAcc,
        billCount: bookingBillCount,
        items: bookingItems,
      },
    };
  }, [bookings, activitySales, targetDate, openingFloat, includeBookingCashInDrawer, getBookingPayments]);

  const countedCashNum = countedCash === '' ? summary.expectedCashInDrawer : Number(countedCash);
  const diff = countedCashNum - summary.expectedCashInDrawer;

  const handleConfirmCloseShift = () => {
    const record = {
      id: `SHIFT-${Date.now()}`,
      date: targetDate,
      closedAt: new Date().toISOString(),
      closedBy: currentUser?.name || 'Cashier',
      openingFloat: Number(openingFloat || 0),
      // Combined totals (legacy compatible)
      roomTotal: summary.roomTotal,
      actTotal: summary.actTotal,
      refundTotal: summary.refundTotal,
      grandTotal: summary.grandTotal,
      cashTotal: summary.cashTotal,
      transferTotal: summary.transferTotal,
      qrTotal: summary.qrTotal,
      cardTotal: summary.cardTotal,
      // ☀️ ບັນຊີເງິນວັນ (Daily Account)
      dailyTotal: summary.daily.total,
      dailyRoomTotal: summary.daily.roomTotal,
      dailyActTotal: summary.daily.actTotal,
      dailyCashTotal: summary.daily.cash,
      dailyTransferTotal: summary.daily.transfer,
      dailyQrTotal: summary.daily.qr,
      dailyCardTotal: summary.daily.card,
      dailyRefundTotal: summary.daily.refund,
      // 📅 ບັນຊີເງິນການຈ່ອງ (Booking Account)
      bookingTotal: summary.booking.total,
      bookingCashTotal: summary.booking.cash,
      bookingTransferTotal: summary.booking.transfer,
      bookingQrTotal: summary.booking.qr,
      bookingCardTotal: summary.booking.card,
      bookingRefundTotal: summary.booking.refund,
      includeBookingCashInDrawer,
      expectedCash: summary.expectedCashInDrawer,
      countedCash: countedCashNum,
      difference: diff,
      notes,
    };

    const saved = addShiftClose ? addShiftClose(record) : record;
    toast('🔒 ປິດກະ ແລະ ບັນທຶກແຍກບັນຊີເງິນວັນ / ເງິນການຈ່ອງ ສຳເລັດ!', 'success');
    if (onShiftClosed) {
      onShiftClosed(saved, targetDate);
    } else {
      setIsClosedSuccess(saved);
    }
  };

  const handleReopenShift = () => {
    if (reopenShift) reopenShift(targetDate);
    toast(`🔓 ເປີດກະແຄັດເຊຍວັນທີ ${formatDate(targetDate)} ແລ້ວ!`, 'success');
    onShiftReopened?.(targetDate);
    onClose?.();
  };

  const printFromElement = () => {
    const el = document.getElementById('shift-close-printable');
    if (!el) {
      window.print();
      return;
    }
    const clone = el.cloneNode(true);
    const origInputs = el.querySelectorAll('input');
    const cloneInputs = clone.querySelectorAll('input');
    origInputs.forEach((inp, i) => {
      const target = cloneInputs[i];
      if (!target) return;
      if (inp.type === 'checkbox') {
        target.checked = inp.checked;
        if (inp.checked) target.setAttribute('checked', 'checked');
      } else {
        const valSpan = document.createElement('div');
        valSpan.style.cssText = 'padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-weight:800;font-size:13px;';
        valSpan.textContent = inp.value || inp.placeholder || '-';
        target.parentNode?.replaceChild(valSpan, target);
      }
    });
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>ໃບສະຫຼຸບປິດກະ - ${escHtml(targetDate)}</title>
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: 'Noto Sans Lao', system-ui, -apple-system, sans-serif; color: #1e293b; background: #fff; margin: 0; padding: 4px; }
    .shift-printable { border: none !important; padding: 0 !important; margin: 0 !important; background: #fff !important; }
    table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td { border-bottom: 1px solid #cbd5e1; }
  </style>
</head>
<body>${clone.outerHTML}</body>
</html>`;
    printHtmlDocument(html);
  };

  const handlePrint = () => {
    if (isClosedSuccess) {
      setIsClosedSuccess(false);
      setTimeout(() => printFromElement(), 150);
      return;
    }
    printFromElement();
  };

  const getRoomLabel = (b) => {
    const rm = rooms.find(r => r.id === b.roomId);
    return b.groupRooms?.length > 1
      ? b.groupRooms.map(g => g.number).join(', ')
      : (rm?.number || b.roomNumber || b.roomId);
  };

  if (isClosedSuccess) {
    const rec = typeof isClosedSuccess === 'object' ? isClosedSuccess : (savedRecords[0] || {});
    return (
      <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
        <div
          className="modal"
          onClick={e => e.stopPropagation()}
          style={{ maxWidth: '640px', width: '92%', padding: '0', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)' }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #15803d 0%, #166534 100%)',
              color: '#fff',
              padding: '24px 20px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '3.2rem', marginBottom: '8px' }}>🎉</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>ປິດກະ ແລະ ບັນທຶກຍອດເງິນສຳເລັດແລ້ວ!</div>
            <div style={{ fontSize: '0.88rem', opacity: 0.9, marginTop: '4px' }}>
              ວັນທີ: <strong>{formatDate(targetDate)}</strong> · ພະນັກງານ: <strong>{rec.closedBy || currentUser?.name || 'admin'}</strong>
            </div>
          </div>

          <div style={{ padding: '24px' }}>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px dashed #cbd5e1', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>ເລກທີໃບປິດກະ:</span>
                <strong style={{ fontFamily: 'monospace' }}>{rec.id || 'SHIFT-RECORD'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px dashed #cbd5e1', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>ເວລາປິດກະ:</span>
                <strong>{formatDateTime(rec.closedAt || new Date().toISOString())}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px dashed #cbd5e1', fontSize: '0.9rem' }}>
                <span style={{ color: '#15803d', fontWeight: 700 }}>☀️ ຍອດບັນຊີເງິນວັນ (Daily):</span>
                <strong style={{ color: '#15803d', fontSize: '1rem' }}>{formatCurrency(rec.dailyTotal ?? summary.daily.total)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px dashed #cbd5e1', fontSize: '0.9rem' }}>
                <span style={{ color: '#1d4ed8', fontWeight: 700 }}>📅 ຍອດບັນຊີເງິນການຈ່ອງ (Booking):</span>
                <strong style={{ color: '#1d4ed8', fontSize: '1rem' }}>{formatCurrency(rec.bookingTotal ?? summary.booking.total)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px dashed #cbd5e1', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>ຍອດຮັບລວມທັງໝົດ (ທຸກບັນຊີ):</span>
                <strong style={{ color: '#0f172a', fontSize: '1.05rem' }}>{formatCurrency(rec.grandTotal ?? summary.grandTotal)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px dashed #cbd5e1', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>ເງິນສົດນັບຕົວຈິງໃນລິ້ນຊັກ:</span>
                <strong style={{ color: '#0f172a' }}>{formatCurrency(rec.countedCash !== undefined ? rec.countedCash : countedCashNum)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', fontSize: '0.9rem' }}>
                <span style={{ color: '#64748b' }}>ສະພາບຍອດເງິນສົດ:</span>
                <strong style={{ color: (rec.difference || diff) === 0 ? '#15803d' : '#b91c1c' }}>
                  {(rec.difference || diff) === 0 ? '✓ ກົງກັນພໍດີ (Balanced)' : `ຜົນຕ່າງ: ${formatCurrency(rec.difference || diff)}`}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1, minWidth: '140px', fontWeight: 700, padding: '12px' }}
                onClick={() => setIsClosedSuccess(false)}
              >
                📋 ເບິ່ງໃບສະຫຼຸບລະອຽດ
              </button>
              <button
                type="button"
                className="btn btn-outline-primary"
                style={{ flex: 1, minWidth: '140px', fontWeight: 700, padding: '12px' }}
                onClick={handlePrint}
              >
                🖨️ ພິມໃບສະຫຼຸບປິດກະ
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1.2, minWidth: '160px', fontWeight: 800, background: '#15803d', border: 'none', padding: '12px' }}
                onClick={onClose}
              >
                ✅ ສຳເລັດ & ອອກຈາກໜ້າປິດກະ
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal modal-lg"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '860px', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Modal Header */}
        <div className="modal-header" style={{ borderBottom: '1px solid var(--border)', padding: '16px 20px' }}>
          <div>
            <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.2rem' }}>
              <span>🔒 ປິດກະ & ໄລ່ເງິນປະຈຳວັນ (Daily Shift Closing)</span>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              ວັນທີ: <strong>{formatDate(targetDate)}</strong> · ພະນັກງານ: <strong>{currentUser?.name || 'Cashier'}</strong> · ແຍກບັນຊີເງິນວັນ ແລະ ເງິນການຈ່ອງ
            </div>
          </div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {/* Modal Body */}
        <div className="modal-body" style={{ overflowY: 'auto', padding: '20px' }}>
          {/* Printable Report Section */}
          <div id="shift-close-printable" className="shift-printable" style={{
            background: 'var(--bg-card2)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '20px',
            marginBottom: '20px',
          }}>
            {/* Header info for printable receipt */}
            <div style={{ textAlign: 'center', borderBottom: '2px dashed var(--border)', paddingBottom: '14px', marginBottom: '14px' }}>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>
                {hotelInfo?.name || 'ຣີສອດຕາດຟານ'}
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, marginTop: '2px' }}>
                ໃບສະຫຼຸບປິດກະ & ໄລ່ເງິນປະຈຳວັນ (ແຍກບັນຊີເງິນວັນ / ເງິນການຈ່ອງ)
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                ວັນທີ: {formatDate(targetDate)} · ເວລາພິມ: {formatDateTime(new Date().toISOString())}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                ແຄັດເຊຍ / ຜູ້ປິດກະ: <strong>{currentUser?.name || 'Receptionist'}</strong> ({currentUser?.role || 'staff'})
              </div>
            </div>

            {/* ☀️ ບັນຊີ 1: ເງິນວັນ (Daily Sales Account) */}
            <AccountMethodCards
              accent={{ bg: '#f0fdf4', border: '#86efac', titleColor: '#15803d', badgeBg: '#dcfce7' }}
              title="☀️ ບັນຊີ 1: ເງິນວັນ (Daily Sales Account)"
              badgeText="ຂາຍຫ້ອງໜ້າຮ້ານ / Check-in / Check-out / ກິດຈະກຳ"
              total={summary.daily.total}
              billCountLabel={`${summary.daily.billCount} ລາຍການບິນ`}
              cash={summary.daily.cash}
              cashSub="ຕ້ອງມີໃນລິ້ນຊັກປະຈຳວັນ"
              transferQr={summary.daily.transfer + summary.daily.qr}
              transferSub="ເຂົ້າບັນຊີລາຍວັນ"
              card={summary.daily.card}
              refund={summary.daily.refund}
            />

            {/* 📅 ບັນຊີ 2: ເງິນການຈ່ອງ (Booking Account) */}
            <AccountMethodCards
              accent={{ bg: '#eff6ff', border: '#93c5fd', titleColor: '#1d4ed8', badgeBg: '#dbeafe' }}
              title="📅 ບັນຊີ 2: ເງິນການຈ່ອງ (Booking Account)"
              badgeText="🔒 ແຍກເຂົ້າບັນຊີເງິນຈ່ອງ (ບໍ່ປົນກັບເງິນວັນ)"
              total={summary.booking.total}
              billCountLabel={`${summary.booking.billCount} ລາຍການຈອງ`}
              cash={summary.booking.cash}
              cashSub="ເກັບແຍກເຂົ້າບັນຊີຈ່ອງ"
              transferQr={summary.booking.transfer + summary.booking.qr}
              transferSub="ເຂົ້າບັນຊີເງິນຈ່ອງ"
              card={summary.booking.card}
              refund={summary.booking.refund}
            />

            {/* Combined Grand Summary Bar */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '10px 14px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              fontSize: '0.84rem',
            }}>
              <span style={{ fontWeight: 700, color: '#334155' }}>
                📊 ສະຫຼຸບລວມທຸກບັນຊີ ({summary.billCount} ບິນ):
                {' '}☀️ ເງິນວັນ <strong>{formatCurrency(summary.daily.total)}</strong>
                {' + '}📅 ເງິນການຈ່ອງ <strong>{formatCurrency(summary.booking.total)}</strong>
              </span>
              <span style={{ fontSize: '1.05rem', fontWeight: 900, color: 'var(--primary)' }}>
                ລວມທັງໝົດ: {formatCurrency(summary.grandTotal)}
              </span>
            </div>

            {/* Shift Cash Balancing Calculator Table */}
            <div style={{
              background: 'var(--bg-base)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '14px 16px',
              marginBottom: '16px',
            }}>
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <span>⚖️ ຕາຕະລາງກວດໄລ່ເງິນສົດໃນລິ້ນຊັກ (Cash Reconciliation)</span>
                {summary.booking.cash !== 0 && (
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: '#1e40af', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={includeBookingCashInDrawer}
                      onChange={e => setIncludeBookingCashInDrawer(e.target.checked)}
                    />
                    ລວມເງິນສົດການຈ່ອງ ({formatCurrency(summary.booking.cash)}) ໃນລິ້ນຊັກດຽວກັນ
                  </label>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>
                    1. ເງິນທອນເລີ່ມຕົ້ນ (Opening Float)
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    value={openingFloat}
                    onChange={e => setOpeningFloat(e.target.value)}
                    placeholder="0 ₭"
                    style={{ fontSize: '0.9rem', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>
                    2. ເງິນສົດບັນຊີເງິນວັນ (Daily Cash)
                  </label>
                  <div style={{ padding: '8px 12px', background: '#fff', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontWeight: 800, color: '#15803d' }}>
                    + {formatCurrency(summary.daily.cash)}
                  </div>
                </div>
              </div>

              {summary.booking.cash !== 0 && (
                <div style={{
                  marginTop: '10px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  fontSize: '0.78rem',
                  color: '#1e40af',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '6px',
                }}>
                  <span>
                    📅 <strong>ເງິນສົດຈາກການຈ່ອງ (Booking Cash):</strong>{' '}
                    {includeBookingCashInDrawer ? 'ລວມໄວ້ໃນຍອດລິ້ນຊັກດ້ານລຸ່ມແລ້ວ' : 'ແຍກເກັບເຂົ້າບັນຊີເງິນຈ່ອງຕ່າງຫາກ (ບໍ່ລວມໃນລິ້ນຊັກເງິນວັນ)'}
                  </span>
                  <strong>{formatCurrency(summary.booking.cash)}</strong>
                </div>
              )}

              <div style={{
                marginTop: '12px',
                paddingTop: '10px',
                borderTop: '1px dashed var(--border)',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
                alignItems: 'center',
              }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    👉 ຍອດເງິນສົດທີ່ຄວນມີໃນລິ້ນຊັກ ({includeBookingCashInDrawer ? 'ລວມເງິນວັນ + ຈ່ອງ' : 'ສະເພາະເງິນວັນ'}):
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--primary)' }}>
                    {formatCurrency(summary.expectedCashInDrawer)}
                  </div>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.78rem', color: 'var(--primary)' }}>
                    3. ເງິນສົດນັບຕົວຈິງໃນລິ້ນຊັກ (Actual Counted Cash) <span style={{ color: 'red' }}>*</span>
                  </label>
                  <input
                    type="number"
                    className="form-input"
                    value={countedCash}
                    onChange={e => setCountedCash(e.target.value)}
                    placeholder={`${summary.expectedCashInDrawer}`}
                    style={{ fontSize: '1.05rem', fontWeight: 900, borderColor: diff === 0 ? '#86efac' : diff < 0 ? '#fca5a5' : '#93c5fd' }}
                  />
                </div>
              </div>

              {/* Difference Status */}
              <div style={{
                marginTop: '12px',
                padding: '8px 12px',
                borderRadius: '8px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: diff === 0 ? '#ecfdf5' : diff < 0 ? '#fef2f2' : '#eff6ff',
                border: `1px solid ${diff === 0 ? '#86efac' : diff < 0 ? '#fca5a5' : '#bfdbfe'}`,
              }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: diff === 0 ? '#15803d' : diff < 0 ? '#b91c1c' : '#1d4ed8' }}>
                  {diff === 0 ? '✨ ຍອດເງິນສົດກົງກັນພໍດີ (Balanced)' : diff < 0 ? `⚠️ ເງິນຂາດ (Shortage): ${formatCurrency(Math.abs(diff))}` : `⚠️ ເງິນເກີນ (Overage): ${formatCurrency(diff)}`}
                </span>
                <span style={{ fontSize: '0.92rem', fontWeight: 800 }}>
                  ຜົນຕ່າງ: {formatCurrency(diff)}
                </span>
              </div>

              <div style={{ marginTop: '12px' }}>
                <label className="form-label" style={{ fontSize: '0.78rem' }}>
                  ໝາຍເຫດ / ລາຍລະອຽດເພີ່ມເຕີມ
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="ເຊັ່ນ: ເງິນທອນຄົບຖ້ວນ, ໂອນເງິນວັນ ແລະ ແຍກບັນຊີເງິນຈ່ອງແລ້ວ..."
                />
              </div>
            </div>

            {/* Table 1: Daily Account Breakdown */}
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#15803d', marginBottom: '6px' }}>
              ☀️ ຕາຕະລາງ 1: ລາຍການບັນຊີເງິນວັນ ({summary.daily.billCount} ລາຍການ)
            </div>
            <div className="shift-table-wrap" style={{ border: '1px solid #86efac', borderRadius: 'var(--radius-sm)', marginBottom: '18px' }}>
              <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                <thead style={{ background: '#f0fdf4', borderBottom: '2px solid #86efac' }}>
                  <tr>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>ລ/ດ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>ເລກບິນ / ຫ້ອງ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>ຊື່ລູກຄ້າ & ເບີໂທ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center' }}>ວັນທີພັກ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center' }}>ຊ່ອງທາງຈ່າຍ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>ຍອດເງິນວັນ (₭)</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.daily.roomItems.map((b, idx) => (
                    <tr key={`d-${b.id}`} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#fafaf9' }}>
                      <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 800 }}>
                        <div>{b.id}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--primary-light)', fontWeight: 600 }}>
                          🏨 ຫ້ອງ {getRoomLabel(b)}
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ fontWeight: 700 }}>{b.guestName || 'ລູກຄ້າ Walk-in'}</div>
                        {b.guestPhone && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>📞 {b.guestPhone}</div>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', fontSize: '0.75rem' }}>
                        <div>{b.checkIn} ຫາ {b.checkOut}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                          ({STATUS_LABEL[b.status] || b.status})
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        {b.accMethods.map(method => {
                          const badge = METHOD_BADGE[method] || METHOD_BADGE.cash;
                          return (
                            <span key={method} style={{
                              display: 'inline-block', margin: '1px 2px',
                              padding: '3px 8px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 700,
                              background: badge.bg, color: badge.color,
                            }}>
                              {badge.label}
                            </span>
                          );
                        })}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800, color: b.paidInAcc < 0 ? '#b91c1c' : '#15803d', fontSize: '0.88rem' }}>
                        {formatCurrency(b.paidInAcc)}
                        {b.refundInAcc > 0 && (
                          <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#b91c1c' }}>
                            (ຄືນເງິນ {formatCurrency(b.refundInAcc)})
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {summary.daily.actItems.map((a, idx) => (
                    <tr key={a.id} style={{ borderBottom: '1px solid #e2e8f0', background: '#fffbeb' }}>
                      <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>{summary.daily.roomItems.length + idx + 1}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 800 }}>
                        <div>🎟️ {a.id}</div>
                        <div style={{ fontSize: '0.74rem', color: '#b45309' }}>ປີ້ກິດຈະກຳ</div>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ fontWeight: 700 }}>{a.activityName || 'ກິດຈະກຳ'}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>ລູກຄ້າ: {a.customerName || '-'}</div>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', fontSize: '0.75rem' }}>
                        {a.quantity} ປີ້
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        <span style={{ padding: '3px 8px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 700, background: '#fef3c7', color: '#92400e' }}>
                          {(a.paymentMethod || 'cash').toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800, color: '#b45309', fontSize: '0.88rem' }}>
                        {formatCurrency(a.totalAmount)}
                      </td>
                    </tr>
                  ))}
                  {summary.daily.billCount === 0 && (
                    <tr>
                      <td colSpan="6" style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        ບໍ່ມີລາຍການບັນຊີເງິນວັນໃນວັນທີ {formatDate(targetDate)}
                      </td>
                    </tr>
                  )}
                </tbody>
                {summary.daily.billCount > 0 && (
                  <tfoot>
                    <tr style={{ background: '#f0fdf4', borderTop: '2px solid #86efac', fontWeight: 800 }}>
                      <td colSpan="5" style={{ padding: '8px 10px', textAlign: 'right', color: '#166534' }}>
                        ລວມບັນຊີເງິນວັນ:
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: '#15803d', fontSize: '0.92rem' }}>
                        {formatCurrency(summary.daily.total)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Table 2: Booking Account Breakdown */}
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#1d4ed8', marginBottom: '6px' }}>
              📅 ຕາຕະລາງ 2: ລາຍການບັນຊີເງິນການຈ່ອງ ({summary.booking.billCount} ລາຍການ — ແຍກບັນຊີຕ່າງຫາກ)
            </div>
            <div className="shift-table-wrap" style={{ border: '1px solid #93c5fd', borderRadius: 'var(--radius-sm)' }}>
              <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                <thead style={{ background: '#eff6ff', borderBottom: '2px solid #93c5fd' }}>
                  <tr>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>ລ/ດ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>ເລກບິນຈອງ / ຫ້ອງ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left' }}>ຊື່ລູກຄ້າ & ເບີໂທ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center' }}>ວັນທີຈອງເຂົ້າພັກ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center' }}>ຊ່ອງທາງຈ່າຍ</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>ຍອດເງິນຈ່ອງ (₭)</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.booking.items.map((b, idx) => (
                    <tr key={`b-${b.id}`} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                      <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 800 }}>
                        <div style={{ color: '#1d4ed8' }}>{b.id}</div>
                        <div style={{ fontSize: '0.74rem', color: '#3b82f6', fontWeight: 600 }}>
                          🏨 ຫ້ອງ {getRoomLabel(b)}
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ fontWeight: 700 }}>{b.guestName || 'ລູກຄ້າຈອງ'}</div>
                        {b.guestPhone && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>📞 {b.guestPhone}</div>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', fontSize: '0.75rem' }}>
                        <div>{b.checkIn} ຫາ {b.checkOut}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                          ({STATUS_LABEL[b.status] || b.status})
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        {b.accMethods.map(method => {
                          const badge = METHOD_BADGE[method] || METHOD_BADGE.cash;
                          return (
                            <span key={method} style={{
                              display: 'inline-block', margin: '1px 2px',
                              padding: '3px 8px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 700,
                              background: badge.bg, color: badge.color,
                            }}>
                              {badge.label}
                            </span>
                          );
                        })}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800, color: b.paidInAcc < 0 ? '#b91c1c' : '#1d4ed8', fontSize: '0.88rem' }}>
                        {formatCurrency(b.paidInAcc)}
                        {b.refundInAcc > 0 && (
                          <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#b91c1c' }}>
                            (ຄືນເງິນຈ່ອງ {formatCurrency(b.refundInAcc)})
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {summary.booking.billCount === 0 && (
                    <tr>
                      <td colSpan="6" style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        ບໍ່ມີລາຍການເງິນການຈ່ອງໃນວັນທີ {formatDate(targetDate)}
                      </td>
                    </tr>
                  )}
                </tbody>
                {summary.booking.billCount > 0 && (
                  <tfoot>
                    <tr style={{ background: '#eff6ff', borderTop: '2px solid #93c5fd', fontWeight: 800 }}>
                      <td colSpan="5" style={{ padding: '8px 10px', textAlign: 'right', color: '#1e40af' }}>
                        ລວມບັນຊີເງິນການຈ່ອງ:
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: '#1d4ed8', fontSize: '0.92rem' }}>
                        {formatCurrency(summary.booking.total)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Signature Area for Print */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px', marginTop: '24px', paddingTop: '16px', borderTop: '1px dashed var(--border)' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>ລາຍເຊັນພະນັກງານແຄັດເຊຍ</div>
                <div style={{ height: '50px' }}></div>
                <div style={{ borderTop: '1px solid #94a3b8', width: '160px', margin: '0 auto', paddingTop: '4px', fontSize: '0.75rem' }}>
                  ({currentUser?.name || 'ພະນັກງານແຄັດເຊຍ'})
                </div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>ລາຍເຊັນຫົວໜ້າ / ຜູ້ກວດຮັບເງິນ</div>
                <div style={{ height: '50px' }}></div>
                <div style={{ borderTop: '1px solid #94a3b8', width: '160px', margin: '0 auto', paddingTop: '4px', fontSize: '0.75rem' }}>
                  (........................................)
                </div>
              </div>
            </div>
          </div>

          {/* Past Closing History */}
          {savedRecords.length > 0 && (
            <div style={{ marginTop: '12px' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
                📜 ປະຫວັດການປິດກະທີ່ຜ່ານມາ ({savedRecords.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '160px', overflowY: 'auto' }}>
                {savedRecords.slice(0, 5).map(rec => (
                  <div
                    key={rec.id}
                    style={{
                      background: '#fff',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '8px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.78rem',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <strong>{formatDate(rec.date)}</strong>{' '}
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: rec.status === 'reopened' ? '#fef3c7' : '#dcfce7',
                        color: rec.status === 'reopened' ? '#92400e' : '#166534',
                      }}>
                        {rec.status === 'reopened' ? '🔓 ເປີດຄືນແລ້ວ' : '🔒 ປິດຢູ່'}
                      </span>{' '}
                      · ປິດໂດຍ: {rec.closedBy} · {formatDateTime(rec.closedAt)}
                      <div style={{ color: 'var(--text-muted)', marginTop: '2px' }}>
                        {rec.dailyTotal !== undefined ? (
                          <>
                            ☀️ ເງິນວັນ: <strong style={{ color: '#15803d' }}>{formatCurrency(rec.dailyTotal)}</strong>
                            {' | '}📅 ເງິນຈ່ອງ: <strong style={{ color: '#1d4ed8' }}>{formatCurrency(rec.bookingTotal || 0)}</strong>
                            {' | '}ລວມ: {formatCurrency(rec.grandTotal)}
                          </>
                        ) : (
                          <>ຍອດລວມ: {formatCurrency(rec.grandTotal)} | ເງິນສົດ: {formatCurrency(rec.cashTotal)}</>
                        )}
                      </div>
                    </div>
                    <span style={{
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      color: rec.difference === 0 ? '#15803d' : rec.difference < 0 ? '#b91c1c' : '#1d4ed8'
                    }}>
                      {rec.difference === 0 ? '✓ ຄົບຖ້ວນ' : `ຜົນຕ່າງ: ${formatCurrency(rec.difference)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="modal-footer" style={{ borderTop: '1px solid var(--border)', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            ✕ ປິດໜ້າຕ່າງ
          </button>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-outline-primary"
              onClick={handlePrint}
            >
              🖨️ ພິມໃບສະຫຼຸບປິດກະ
            </button>
            {activeClosedRecord ? (
              <button
                type="button"
                className="btn btn-warning"
                style={{ fontWeight: 800 }}
                onClick={handleReopenShift}
              >
                🔓 ເປີດກະຂາຍຫ້ອງໃໝ່ (Reopen Shift)
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                style={{ fontWeight: 800, background: '#15803d' }}
                onClick={handleConfirmCloseShift}
              >
                🔒 ຢືນຢັນປິດກະ & ບັນທຶກຍອດເງິນ
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

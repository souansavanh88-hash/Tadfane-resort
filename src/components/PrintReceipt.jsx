import { useState } from 'react';
import { useHotel } from '../context/HotelContext';
import { ROOM_TYPES } from '../data/initialData';

const ROOM_TYPES_EN = {
  single: 'Single Room',
  double: 'Double Room',
  twin: 'Twin Room',
  triple: 'Triple Room',
  standard: 'Standard Room',
  superior: 'Superior Room',
  deluxe: 'Deluxe Room',
  suite: 'Suite Room',
  family: 'Family Room',
};

const NATIONALITIES_EN = {
  'ລາວ': 'Lao',
  'ໄທ': 'Thai',
  'ຈີນ': 'Chinese',
  'ຫວຽດນາມ': 'Vietnamese',
  'ເກົາຫຼີ': 'Korean',
  'ຍີ່ປຸ່ນ': 'Japanese',
  'ຝຣັ່ງ': 'French',
  'ອາເມຣິກາ': 'American',
  'ອື່ນໆ': 'Other',
};

const PAY_METHOD_LABELS = {
  cash: { lo: 'ເງິນສົດ', en: 'Cash' },
  transfer: { lo: 'ໂອນເງິນ', en: 'Bank Transfer' },
  qr: { lo: 'QR Code', en: 'QR Code' },
  card: { lo: 'ບັດ', en: 'Card' },
};

const FX_STORAGE_KEY = 'tadfane_fx_rates';

function loadFxRates() {
  try {
    const raw = localStorage.getItem(FX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        thb: Number(parsed.thb) > 0 ? Number(parsed.thb) : 700,
        usd: Number(parsed.usd) > 0 ? Number(parsed.usd) : 21500,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { thb: 700, usd: 21500 };
}

function formatDateEn(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateLoShort(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('lo-LA', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function PrintReceipt({
  booking,
  room,
  type = 'checkin',
  paidAmount,
  payMethod,
  cashReceived,
  changeAmount,
}) {
  const { hotelInfo, lang } = useHotel();
  const [receiptMode, setReceiptMode] = useState(() => (lang === 'en' ? 'en' : 'bi')); // 'bi' | 'en' | 'lo'
  const [currency, setCurrency] = useState('lak'); // 'lak' | 'thb' | 'usd' | 'all'
  const [fxRates, setFxRates] = useState(loadFxRates);
  const [showFxEdit, setShowFxEdit] = useState(false);

  const thbRate = Number(fxRates.thb) > 0 ? Number(fxRates.thb) : 700;
  const usdRate = Number(fxRates.usd) > 0 ? Number(fxRates.usd) : 21500;

  const updateFx = (key, val) => {
    const num = Number(val);
    setFxRates(prev => {
      const next = { ...prev, [key]: Number.isFinite(num) && num > 0 ? num : prev[key] };
      try {
        localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const txt = (lo, en) => {
    if (receiptMode === 'en') return en;
    if (receiptMode === 'lo') return lo;
    return `${lo} / ${en}`;
  };

  const renderMoney = (lakAmount, isNegative = false) => {
    const rawNum = Number(lakAmount) || 0;
    const isNeg = isNegative || rawNum < 0;
    const amt = Math.abs(rawNum);
    const sign = isNeg && amt > 0 ? '-' : '';

    if (currency === 'thb') {
      const thbVal = Math.round(amt / thbRate);
      return `${sign}${new Intl.NumberFormat('en-US').format(thbVal)} ฿`;
    }
    if (currency === 'usd') {
      const usdVal = (amt / usdRate).toFixed(2);
      return `${sign}$${usdVal}`;
    }
    if (currency === 'all') {
      const thbVal = Math.round(amt / thbRate);
      const usdVal = (amt / usdRate).toFixed(2);
      return (
        <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.25 }}>
          <span>{sign}{new Intl.NumberFormat('lo-LA').format(amt)} ₭</span>
          <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 500 }}>
            ≈ {sign}{new Intl.NumberFormat('en-US').format(thbVal)} ฿ | {sign}${usdVal}
          </span>
        </span>
      );
    }
    return `${sign}${new Intl.NumberFormat('lo-LA').format(amt)} ₭`;
  };

  const now = new Date();
  const dateTimeStr = receiptMode === 'lo'
    ? now.toLocaleString('lo-LA', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : now.toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

  const formatReceiptDate = (dateStr) => {
    if (receiptMode === 'en') return formatDateEn(dateStr);
    if (receiptMode === 'lo') return formatDateLoShort(dateStr);
    return `${formatDateEn(dateStr)} (${formatDateLoShort(dateStr)})`;
  };

  const isCheckout = type === 'checkout';
  const isBooking = type === 'booking';
  const isSale = type === 'sale';
  const isCheckin = !isCheckout && !isBooking && !isSale;

  const titleMap = {
    checkout: { lo: 'ໃບບິນ Check-out', en: 'CHECK-OUT RECEIPT' },
    booking: { lo: 'ໃບຢືນຢັນຈອງ & ມັດຈຳ', en: 'BOOKING CONFIRMATION' },
    sale: { lo: 'ໃບບິນຂາຍຫ້ອງພັກ (Cashier)', en: 'OFFICIAL ROOM RECEIPT' },
    checkin: { lo: 'ໃບຮັບເງິນ Check-in', en: 'CHECK-IN RECEIPT' },
  };
  const activeTitle = titleMap[isCheckout ? 'checkout' : isBooking ? 'booking' : isSale ? 'sale' : 'checkin'];

  const groupRooms = booking?.groupRooms?.length > 1 ? booking.groupRooms : null;
  const validExtras = (booking?.extraCharges || []).filter(e => e?.desc && Number(e?.amount) > 0);
  const extraSum = validExtras.reduce((s, e) => s + Number(e.amount || 0), 0);
  const nights = booking?.nights || 1;
  const unitPrice = booking?.roomPrice ?? room?.price ?? 0;
  const baseTotal = groupRooms
    ? Number(booking?.groupTotalAmount ?? groupRooms.reduce((s, gr) => s + Number(gr.subtotal || (gr.price * nights)), 0))
    : Number(booking?.totalAmount || 0);
  const displayTotal = booking?.finalTotal ?? (baseTotal + (groupRooms ? 0 : extraSum));

  const method = payMethod || booking?.finalPaymentMethod || booking?.remainingPaymentMethod || booking?.paymentMethod || 'cash';
  const methodInfo = PAY_METHOD_LABELS[method] || { lo: method, en: method };
  const methodText = txt(methodInfo.lo, methodInfo.en);

  const depositAmt = groupRooms && booking?.groupPaidAmount !== undefined
    ? Number(booking.groupPaidAmount)
    : Number(booking?.deposit || 0);
  const remPaidAmt = Number(booking?.remainingPaid || 0);
  const checkoutPaidAmt = Number(booking?.finalRemaining ?? booking?.finalPaymentAmount ?? 0);

  const nonCheckoutPaid = paidAmount !== undefined && paidAmount !== null
    ? Number(paidAmount)
    : (depositAmt + remPaidAmt);
  const totalPaid = isCheckout
    ? depositAmt + remPaidAmt + checkoutPaidAmt
    : Math.max(nonCheckoutPaid, depositAmt + remPaidAmt);
  const splitDepositCheckin = isCheckin && depositAmt > 0 && remPaidAmt > 0 && nonCheckoutPaid === remPaidAmt;
  const outstanding = Math.max(0, displayTotal - totalPaid);
  const computedChange = cashReceived > 0
    ? Math.max(0, changeAmount !== undefined ? Number(changeAmount) : Number(cashReceived) - nonCheckoutPaid)
    : 0;

  const roomTypeLo = ROOM_TYPES[room?.type] || room?.type || '';
  const roomTypeEn = ROOM_TYPES_EN[room?.type] || room?.type || '';
  const roomDisplay = groupRooms
    ? (receiptMode === 'en'
      ? `Rooms ${groupRooms.map(g => g.number).join(', ')} (${groupRooms.length} Rooms)`
      : receiptMode === 'lo'
        ? `ຫ້ອງ ${groupRooms.map(g => g.number).join(', ')} (${groupRooms.length} ຫ້ອງ)`
        : `ຫ້ອງ/Rms ${groupRooms.map(g => g.number).join(', ')} (${groupRooms.length})`)
    : (receiptMode === 'en'
      ? `Room ${room?.number || booking?.roomId} (${roomTypeEn})`
      : receiptMode === 'lo'
        ? `ຫ້ອງ ${room?.number || booking?.roomId} (${roomTypeLo})`
        : `ຫ້ອງ/Rm ${room?.number || booking?.roomId} (${roomTypeEn})`);

  const natRaw = booking?.guestNationality || '';
  const natEn = NATIONALITIES_EN[natRaw] || natRaw;
  const natDisplay = receiptMode === 'en'
    ? natEn
    : receiptMode === 'lo'
      ? natRaw
      : (natEn && natEn !== natRaw ? `${natRaw} / ${natEn}` : natRaw);

  return (
    <div className="receipt-printable">
      {/* Receipt Language, Currency Switcher & Save PDF Button (Hidden when printing) */}
      <div
        className="no-print"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '14px',
          padding: '10px 12px',
          backgroundColor: '#f8fafc',
          borderRadius: '10px',
          border: '1px solid #cbd5e1',
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        }}
      >
        {/* Row 1: Language Switcher + Save PDF */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            flexWrap: 'wrap',
            width: '100%',
          }}
        >
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            🌐 ພາສາໃນໃບບິນ:
          </span>
          {[
            { key: 'bi', label: '🇱🇦+🇬🇧 2 ພາສາ' },
            { key: 'en', label: '🇬🇧 English' },
            { key: 'lo', label: '🇱🇦 ລາວ' },
          ].map(opt => (
            <button
              key={opt.key}
              type="button"
              className={`btn btn-sm ${receiptMode === opt.key ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.74rem', padding: '4px 9px' }}
              onClick={() => setReceiptMode(opt.key)}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm btn-primary"
            style={{ fontSize: '0.74rem', padding: '4px 12px', fontWeight: 700, marginLeft: '4px' }}
            onClick={() => window.print()}
          >
            📄 ບັນທຶກເປັນ PDF
          </button>
        </div>

        {/* Row 2: Currency Switcher (₭ LAK, ฿ THB, $ USD, All) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            flexWrap: 'wrap',
            width: '100%',
            paddingTop: '6px',
            borderTop: '1px dashed #cbd5e1',
          }}
        >
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#166534' }}>
            💵 ສະກຸນເງິນ / Currency:
          </span>
          {[
            { key: 'lak', label: '₭ ກີບ (LAK)' },
            { key: 'thb', label: '฿ ບາດ (THB)' },
            { key: 'usd', label: '$ ໂດລາ (USD)' },
            { key: 'all', label: '🌐 ທຸກສະກຸນ (All 3)' },
          ].map(opt => (
            <button
              key={opt.key}
              type="button"
              className={`btn btn-sm ${currency === opt.key ? 'btn-success' : 'btn-secondary'}`}
              style={{
                fontSize: '0.76rem',
                padding: '4px 10px',
                fontWeight: currency === opt.key ? 800 : 500,
                boxShadow: currency === opt.key ? '0 2px 6px rgba(22, 163, 74, 0.3)' : 'none',
              }}
              onClick={() => setCurrency(opt.key)}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            style={{ fontSize: '0.72rem', padding: '3px 8px', marginLeft: '2px' }}
            onClick={() => setShowFxEdit(prev => !prev)}
            title="ແກ້ໄຂອັດຕາແລກປ່ຽນ"
          >
            ⚙️ ເຣດເງິນ {showFxEdit ? '▲' : '▼'}
          </button>
        </div>

        {/* Optional Row 3: FX Rates Editor */}
        {showFxEdit && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              padding: '6px 12px',
              backgroundColor: '#fff',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '0.78rem',
              flexWrap: 'wrap',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontWeight: 700, color: '#334155' }}>🇹🇭 1 ฿ =</span>
              <input
                type="number"
                value={fxRates.thb}
                onChange={(e) => updateFx('thb', e.target.value)}
                style={{
                  width: '75px',
                  padding: '2px 6px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '4px',
                  fontWeight: 700,
                  textAlign: 'right',
                }}
              />
              <span style={{ fontWeight: 600 }}>₭</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontWeight: 700, color: '#334155' }}>🇺🇸 1 $ =</span>
              <input
                type="number"
                value={fxRates.usd}
                onChange={(e) => updateFx('usd', e.target.value)}
                style={{
                  width: '85px',
                  padding: '2px 6px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '4px',
                  fontWeight: 700,
                  textAlign: 'right',
                }}
              />
              <span style={{ fontWeight: 600 }}>₭</span>
            </div>
            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
              💾 ບັນທຶກອັດຕະໂນມັດ (Auto-saved)
            </span>
          </div>
        )}
      </div>

      <div className="receipt" id="receipt-content">
        {/* Header */}
        <div className="receipt-header">
          {receiptMode !== 'en' && (
            <div className="receipt-hotel">{hotelInfo?.name || 'ຣີສອດຕາດຟານ'}</div>
          )}
          {(receiptMode !== 'lo' || !hotelInfo?.name) && (
            <div className={receiptMode === 'en' ? 'receipt-hotel' : ''} style={{ fontWeight: 'bold', fontSize: receiptMode === 'en' ? '18px' : '14px' }}>
              {hotelInfo?.nameEn || 'Tad Fane Resort'}
            </div>
          )}
          {hotelInfo?.address && <div style={{ fontSize: '11px', marginTop: '2px' }}>{hotelInfo.address}</div>}
          {hotelInfo?.phone && <div>{txt('ໂທ', 'Tel')}: {hotelInfo.phone}</div>}
          <div style={{ marginTop: '8px', fontWeight: 'bold', fontSize: receiptMode === 'bi' ? '13px' : '15px' }}>
            {receiptMode === 'bi' ? (
              <>
                <div>====[ {activeTitle.en} ]====</div>
                <div style={{ fontSize: '12px', marginTop: '2px' }}>{activeTitle.lo}</div>
              </>
            ) : (
              `====[ ${receiptMode === 'en' ? activeTitle.en : activeTitle.lo} ]====`
            )}
          </div>
          {currency !== 'lak' && (
            <div
              style={{
                marginTop: '6px',
                padding: '4px 8px',
                backgroundColor: '#f1f5f9',
                borderRadius: '4px',
                border: '1px dashed #cbd5e1',
                fontSize: '11px',
                fontWeight: 700,
                color: '#1e293b',
              }}
            >
              {currency === 'thb' && `💱 ${txt('ສະກຸນເງິນ: ບາດ (THB)', 'Currency: THB (Thai Baht)')} • 1฿ = ${new Intl.NumberFormat('en-US').format(thbRate)}₭`}
              {currency === 'usd' && `💱 ${txt('ສະກຸນເງິນ: ໂດລາ (USD)', 'Currency: USD (US Dollar)')} • 1$ = ${new Intl.NumberFormat('en-US').format(usdRate)}₭`}
              {currency === 'all' && `💱 ${txt('ສະແດງ 3 ສະກຸນເງິນ (LAK / THB / USD)', 'Multi-Currency (LAK / THB / USD)')}`}
            </div>
          )}
        </div>

        <hr className="receipt-divider" />

        {/* Booking Info */}
        <div className="receipt-row"><span>{txt('ເລກທີ', 'Receipt No')}:</span><span style={{ fontWeight: 'bold' }}>{booking?.id}</span></div>
        <div className="receipt-row"><span>{txt('ວັນທີ', 'Date')}:</span><span>{dateTimeStr}</span></div>
        <div className="receipt-row"><span>{txt('ລູກຄ້າ', 'Guest')}:</span><span style={{ fontWeight: 'bold' }}>{booking?.guestName}</span></div>
        {booking?.guestPhone && booking.guestPhone !== '-' && (
          <div className="receipt-row"><span>{txt('ເບີໂທ', 'Phone')}:</span><span>{booking.guestPhone}</span></div>
        )}
        {natDisplay && <div className="receipt-row"><span>{txt('ສັນຊາດ', 'Nationality')}:</span><span>{natDisplay}</span></div>}
        {booking?.bookedByStaff && <div className="receipt-row"><span>{txt('ພະນັກງານ', 'Staff')}:</span><span>{booking.bookedByStaff}</span></div>}

        <hr className="receipt-divider" />

        <div className="receipt-row"><span>{txt('ຫ້ອງ', 'Room')}:</span><span style={{ fontWeight: 'bold' }}>{roomDisplay}</span></div>
        <div className="receipt-row"><span>{txt('ວັນເຂົ້າ', 'Check-in')}:</span><span>{formatReceiptDate(booking?.checkIn)}</span></div>
        <div className="receipt-row"><span>{txt('ວັນອອກ', 'Check-out')}:</span><span>{formatReceiptDate(booking?.checkOut)}</span></div>
        <div className="receipt-row">
          <span>{txt('ຈຳນວນຄືນ', 'Nights')}:</span>
          <span>{receiptMode === 'en' ? `${nights} Night(s)` : receiptMode === 'lo' ? `${nights} ຄືນ` : `${nights} ຄືນ / Night(s)`}</span>
        </div>

        <hr className="receipt-divider" />

        {/* Charges */}
        {groupRooms ? (
          groupRooms.map((gr, idx) => (
            <div key={gr.roomId || idx} className="receipt-row">
              <span>
                • {txt(`ຫ້ອງ ${gr.number}`, `Rm ${gr.number}`)} ({ROOM_TYPES_EN[gr.type] || gr.type}) × {nights}N
              </span>
              <span>{renderMoney(Number(gr.price || 0) * nights)}</span>
            </div>
          ))
        ) : (
          <div className="receipt-row">
            <span>{txt(`ຄ່າຫ້ອງ (${nights} ຄືນ)`, `Room (${nights}N)`)}</span>
            <span>{renderMoney(unitPrice * nights)}</span>
          </div>
        )}
        {Number(booking?.groupDiscount ?? booking?.discount) > 0 && (
          <div className="receipt-row">
            <span>{txt('ສ່ວນຫຼຸດ', 'Discount')}</span>
            <span>{renderMoney(booking?.groupDiscount ?? booking?.discount, true)}</span>
          </div>
        )}

        {/* Extra charges */}
        {validExtras.map((e, i) => (
          <div key={i} className="receipt-row">
            <span>{e.desc}</span>
            <span>{renderMoney(Number(e.amount))}</span>
          </div>
        ))}

        <hr className="receipt-divider" />

        <div className="receipt-row receipt-total">
          <span>{txt('ຍອດລວມທັງໝົດ', 'Grand Total')}</span>
          <span>{renderMoney(displayTotal)}</span>
        </div>

        {!isCheckout && (
          <>
            {splitDepositCheckin ? (
              <>
                <div className="receipt-row">
                  <span>{txt('ເງິນມັດຈຳກ່ອນໜ້າ', 'Prior Deposit')}</span>
                  <span>{renderMoney(depositAmt, true)}</span>
                </div>
                <div className="receipt-row">
                  <span>{txt('ຮັບຊຳລະ', 'Paid')} ({methodText})</span>
                  <span>{renderMoney(remPaidAmt)}</span>
                </div>
              </>
            ) : (
              totalPaid > 0 && (
                <div className="receipt-row">
                  <span>{txt('ຊຳລະແລ້ວ', 'Paid')} ({methodText})</span>
                  <span>{renderMoney(totalPaid)}</span>
                </div>
              )
            )}
            {cashReceived > 0 && method === 'cash' && (
              <>
                <div className="receipt-row">
                  <span>{txt('ຮັບເງິນສົດ', 'Cash Received')}</span>
                  <span>{renderMoney(cashReceived)}</span>
                </div>
                <div className="receipt-row">
                  <span>{txt('ເງິນທອນ', 'Change')}</span>
                  <span>{renderMoney(computedChange)}</span>
                </div>
              </>
            )}
            <div className="receipt-row" style={{ fontWeight: 'bold' }}>
              <span>{txt('ຍອດຄ້າງຈ່າຍ', 'Balance Due')}</span>
              <span>
                {outstanding > 0 ? (
                  renderMoney(outstanding)
                ) : (
                  <>
                    {renderMoney(0)} ({txt('ຊຳລະຄົບ', 'Paid in Full')})
                  </>
                )}
              </span>
            </div>
          </>
        )}

        {isCheckout && (
          <>
            {depositAmt > 0 && (
              <div className="receipt-row">
                <span>{txt('ເງິນມັດຈຳ', 'Deposit')}</span>
                <span>{renderMoney(depositAmt, true)}</span>
              </div>
            )}
            {remPaidAmt > 0 && (
              <div className="receipt-row">
                <span>{txt('ຊຳລະຕອນ Check-in', 'Paid at Check-in')}</span>
                <span>{renderMoney(remPaidAmt, true)}</span>
              </div>
            )}
            {checkoutPaidAmt > 0 && (
              <div className="receipt-row">
                <span>{txt('ຮັບຊຳລະ', 'Paid')} ({methodText})</span>
                <span>{renderMoney(checkoutPaidAmt)}</span>
              </div>
            )}
            <hr className="receipt-divider" />
            <div className="receipt-row receipt-total">
              <span>{txt('ຍອດທີ່ຊຳລະທັງໝົດ', 'Total Paid')}</span>
              <span>{renderMoney(totalPaid)}</span>
            </div>
          </>
        )}

        <hr className="receipt-divider" />

        <div className="receipt-footer">
          {receiptMode !== 'en' && <div>ຂອບໃຈທີ່ໃຊ້ບໍລິການ!</div>}
          {receiptMode !== 'lo' && <div>Thank you for your stay!</div>}
          {hotelInfo?.phone && <div>📞 {hotelInfo.phone}</div>}
          {currency !== 'lak' && (
            <div style={{ marginTop: '5px', fontSize: '10px', color: '#64748b' }}>
              * {receiptMode === 'en'
                  ? `Rate: 1 THB = ${new Intl.NumberFormat('en-US').format(thbRate)} LAK | 1 USD = ${new Intl.NumberFormat('en-US').format(usdRate)} LAK`
                  : `ອັດຕາແລກປ່ຽນ: 1 ฿ = ${new Intl.NumberFormat('en-US').format(thbRate)} ₭ | 1 $ = ${new Intl.NumberFormat('en-US').format(usdRate)} ₭`} *
            </div>
          )}
          <div style={{ marginTop: '8px', fontSize: '10px' }}>
            * {txt('ໃບບິນນີ້ເປັນຫຼັກຖານການຊຳລະ', 'Official Proof of Payment')} *
          </div>
        </div>
      </div>
    </div>
  );
}

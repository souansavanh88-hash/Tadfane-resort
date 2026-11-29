import { useState, useMemo, useEffect } from 'react';
import { useHotel } from '../context/HotelContext';
import { useToast } from '../components/ToastProvider';
import { decodeBookingPayload, buildBookingPayload } from '../utils/bookingShare';
import SignaturePadModal from '../components/SignaturePadModal';
import { formatCurrency } from '../data/initialData';
import { generateVoucherCanvas } from '../utils/voucherCanvas';

const ROOM_TYPES_LABEL = {
  single: { lo: 'Single', en: 'Single Room', th: 'ห้อง Single', vi: 'Phòng Single' },
  double: { lo: 'Double', en: 'Double Room', th: 'ห้อง Double', vi: 'Phòng Double' },
  twin: { lo: 'Twin', en: 'Twin Room', th: 'ห้อง Twin', vi: 'Phòng Twin' },
  triple: { lo: 'Triple', en: 'Triple Room', th: 'ห้อง Triple', vi: 'Phòng Triple' },
  standard: { lo: 'Standard', en: 'Standard Room', th: 'ห้อง Standard', vi: 'Phòng Standard' },
  superior: { lo: 'Superior', en: 'Superior Room', th: 'ห้อง Superior', vi: 'Phòng Superior' },
  deluxe: { lo: 'Deluxe', en: 'Deluxe Room', th: 'ห้อง Deluxe', vi: 'Phòng Deluxe' },
  suite: { lo: 'Suite', en: 'Suite Room', th: 'ห้อง Suite', vi: 'Phòng Suite' },
  family: { lo: 'Family', en: 'Family Room', th: 'ห้อง Family', vi: 'Phòng Family' },
};

const FORM_TEXT = {
  lo: {
    formTitle: 'ໃບຢືນຢັນການຈອງ & ລົງທະບຽນ',
    secBooking: 'ຂໍ້ມູນການຈອງຫ້ອງ',
    secGuest: 'ຂໍ້ມູນລູກຄ້າ',
    secPayment: 'ຮູບແບບການຊຳລະເງິນ',
    secTerms: 'ກະລຸນາຊາບ / ຂໍ້ກຳນົດຂອງຣີສອດ:',
    titlePrefix: 'ຄຳນຳໜ້າ',
    lastName: 'ນາມສະກຸນ',
    firstName: 'ຊື່',
    bookingNo: 'ລະຫັດການຈອງ',
    roomNo: 'ເບີຫ້ອງ',
    roomType: 'ປະເພດຫ້ອງ',
    checkInDate: 'ວັນເຂົ້າພັກ',
    guestCount: 'ຈຳນວນແຂກ',
    roomRate: 'ລາຄາຫ້ອງ/ຄືນ',
    checkOutDate: 'ວັນອອກ',
    nights: 'ຈຳນວນຄືນ',
    flight: 'ຖ້ຽວບິນ / ພາຫະນະ',
    bookedVia: 'ຈອງຜ່ານ / ບໍລິສັດ',
    prevStays: 'ຄັ້ງທີເຄີຍພັກ',
    notes: 'ໝາຍເຫດ',
    address: 'ທີ່ຢູ່',
    city: 'ເມືອງ',
    province: 'ແຂວງ',
    email: 'ອີເມວ',
    phone: 'ເບີໂທ',
    country: 'ປະເທດ / ສັນຊາດ',
    dob: 'ວັນເດືອນປີເກີດ',
    idNo: 'ເລກບັດປະຈຳຕົວ / ພາສປອດ',
    payCash: 'ເງິນສົດ',
    payTransfer: 'ໂອນເງິນ',
    payQr: 'QR Code',
    payCard: 'ບັດເຄຣດິດ/ເດບິດ',
    payCompany: 'ບໍລິສັດ',
    noInvoice: 'ບໍ່ຕ້ອງການໃບບິນ',
    balanceSummary: 'ສະຫຼຸບຍອດຊຳລະ',
    adultsShort: 'ຜູ້ໃຫຍ່ (A)',
    childrenShort: 'ເດັກ (C)',
    agreeText: (hotelName) =>
      `ໂດຍການເຊັນຊື່ໃນໃບລົງທະບຽນນີ້, ຂ້າພະເຈົ້າຂໍຢືນຢັນວ່າໄດ້ອ່ານ, ເຂົ້າໃຈ ແລະ ຍອມຮັບປະຕິບັດຕາມນະໂຍບາຍ, ກົດລະບຽບ ແລະ ຂໍ້ກຳນົດທັງໝົດຂອງ ${hotelName}. ຂ້າພະເຈົ້າຍິນຍອມໃຫ້ທາງຣີສອດເກັບຄ່າບໍລິການເພີ່ມເຕີມ ຫຼື ຄ່າເສຍຫາຍ (ຖ້າມີ) ກ່ອນອອກຈາກຣີສອດ.`,
    guestSigLabel: 'ລາຍເຊັນລູກຄ້າ / Guest Signature',
    staffSigLabel: 'ພະນັກງານຕ້ອນຮັບ / Receptionist',
    signedAtLabel: 'ເຊັນເມື່ອ',
    notSignedYet: '👉 ກົດບ່ອນນີ້ເພື່ອເຊັນຊື່ດ້ວຍນິ້ວມື (Tap here to sign)',
    btnSignature: 'Signature',
    btnEditSignature: 'ແກ້ໄຂລາຍເຊັນ',
    rules: (inTime, outTime) => [
      `ເວລາເຂົ້າພັກ (Check-in) ຕັ້ງແຕ່ ${inTime} ໂມງ ແລະ ເວລາອອກ (Check-out) ກ່ອນ ${outTime} ໂມງທ່ຽງ. ການເຂົ້າກ່ອນ ຫຼື ອອກຊ້າຂຶ້ນກັບສະພາບຫ້ອງວ່າງ ແລະ ອາດມີຄ່າບໍລິການເພີ່ມ.`,
      'ເມື່ອເຮັດຂັ້ນຕອນຮັບຫ້ອງ, ກະລຸນາສະແດງພາສປອດ, ບັດປະຈຳຕົວ ຫຼື ເອກະສານຢັ້ງຢືນຕົວຕົນທີ່ຖືກຕ້ອງຕາມກົດໝາຍ.',
      'ລູກຄ້າຍິນຍອມວາງເງິນມັດຈຳ (ຖ້າມີ) ເພື່ອຮັບປະກັນຄ່າໃຊ້ຈ່າຍເພີ່ມເຕີມລະຫວ່າງພັກເຊົາ; ເງິນມັດຈຳທີ່ເຫຼືອຈະຄືນໃຫ້ເມື່ອ Check-out.',
      'ເພື່ອຄວາມປອດໄພ, ກະລຸນາດູແລເດັກນ້ອຍຢ່າງໃກ້ຊິດໂດຍສະເພາະບໍລິເວນລະບຽງ, ຂັ້ນໄດ ແລະ ພື້ນທີ່ທຳມະຊາດອ້ອມຂ້າງ.',
      'ແຂກທີ່ມາຢ້ຽມຢາມຕ້ອງລົງທະບຽນຢູ່ເຄົາເຕີ້ຕ້ອນຮັບ ແລະ ສະແດງບັດປະຈຳຕົວ (ເວລາຢ້ຽມ 08:00–21:00). ຫ້າມຄ້າງຄືນໂດຍບໍ່ໄດ້ແຈ້ງ.',
      'ກະລຸນາຮັກສາຄວາມງຽບສະຫງົບ ແລະ ຫຼຸດສຽງລົບກວນແຂກຫ້ອງອື່ນ ໃນຊ່ວງເວລາ 22:00 ຫາ 07:00 ໂມງ.',
      'ເງິນສົດ, ເຄື່ອງປະດັບ ແລະ ຊັບສິນມີຄ່າກະລຸນາເກັບຮັກສາໃນຕູ້ນິລະໄພ ຫຼື ນຳຕິດຕົວ. ຣີສອດບໍ່ຮັບຜິດຊອບກໍລະນີສູນຫາຍ.',
      'ຫ້າມສູບຢາ (ລວມທັງຢາສູບໄຟຟ້າ), ຫ້າມຈູດທູບທຽນ ແລະ ຫ້າມນຳອາຫານກິ່ນແຮງ (ເຊັ່ນ: ຖົ່ວລຽນ, ປາແດກ) ເຂົ້າຫ້ອງພັກ. ຖ້າລະເມີດຈະມີຄ່າທຳຄວາມສະອາດ 500,000 ₭.',
      'ຫ້າມນຳວັດຖຸໄວໄຟ ຫຼື ສິ່ງຜິດກົດໝາຍເຂົ້າໃນຣີສອດຢ່າງເດັດຂາດ. ທຸກການເສຍຫາຍຂອງອຸປະກອນໃນຫ້ອງຈະຖືກຄິດຄ່າຊົດເຊີຍຕາມຄວາມເປັນຈິງ.',
      'ກະລຸນາສົ່ງຄືນກະແຈ/ຄີກາດຫ້ອງທີ່ເຄົາເຕີ້ຕອນ Check-out (ກໍລະນີເຮັດເສຍຈະມີຄ່າປັບໃໝ 100,000 ₭/ອັນ).',
    ],
  },
  en: {
    formTitle: 'RESORT BOOKING CONFIRMATION & REGISTRATION FORM',
    secBooking: 'Booking Information',
    secGuest: 'Guest Information',
    secPayment: 'Method of Payment',
    secTerms: 'Please Note / Terms & Conditions:',
    titlePrefix: 'Title',
    lastName: 'Last Name',
    firstName: 'First Name',
    bookingNo: 'Booking No.',
    roomNo: 'Room No.',
    roomType: 'Room Type',
    checkInDate: 'Arrival Date',
    guestCount: 'Guests',
    roomRate: 'Room Rate',
    checkOutDate: 'Departure Date',
    nights: 'Nights',
    flight: 'Flight / Vehicle',
    bookedVia: 'Company / Channel',
    prevStays: 'Previous Stays',
    notes: 'Remarks',
    address: 'Address',
    city: 'City',
    province: 'Province / State',
    email: 'Email',
    phone: 'Telephone',
    country: 'Country / Nationality',
    dob: 'Date of Birth',
    idNo: 'Passport / ID No.',
    payCash: 'Cash',
    payTransfer: 'Transfer',
    payQr: 'QR Code',
    payCard: 'Credit/Debit Card',
    payCompany: 'Company',
    noInvoice: 'No Invoice Required',
    balanceSummary: 'Payment Summary',
    adultsShort: '(A)',
    childrenShort: '(C)',
    agreeText: (hotelName) =>
      `By signing this registration card, I confirm that I have read, understood, and agreed to comply with all policies, rules, and regulations of ${hotelName}. I agree to settle all room charges and any incidental expenses incurred prior to departure.`,
    guestSigLabel: 'Guest Signature',
    staffSigLabel: 'Receptionist',
    signedAtLabel: 'Signed at',
    notSignedYet: '👉 Tap here to sign with finger',
    btnSignature: 'Signature',
    btnEditSignature: 'Edit Signature',
    rules: (inTime, outTime) => [
      `Check-in time is from ${inTime} and Check-out time is prior to ${outTime} noon. Early check-in or late check-out is subject to room availability and may incur additional charges.`,
      'Valid passport, national ID card, or government-issued photo ID is required for all arriving guests upon check-in.',
      'The resort may require a security deposit upon check-in to cover incidental charges; unused deposit will be refunded upon check-out.',
      'For safety, please supervise children at all times, especially on balconies, staircases, and surrounding natural areas.',
      'Visitors must register at the Reception Desk and present valid ID (visiting hours 08:00–21:00). Unregistered overnight guests are not permitted.',
      'Quiet hours are strictly observed from 22:00 to 07:00. Please respect the peace and comfort of other guests.',
      'Please secure cash, jewelry, and valuables in the room safe or keep them with you. The resort assumes no liability for lost or stolen items.',
      'Strictly NO SMOKING (including e-cigarettes), burning candles/incense, or strong-smelling food (such as durian) inside guest rooms. Violation penalty: 500,000 ₭.',
      'Flammable, hazardous, or illegal items are strictly prohibited. Guests are liable for any damage or loss of resort property.',
      'Room key / key card must be returned upon check-out (lost key replacement fee: 100,000 ₭).',
    ],
  },
};

export default function GuestBookingConfirmationPage({
  bookingId,
  publicToken,
  encodedData,
  onGoHome,
  onGoLogin,
}) {
  const { rooms, bookings, hotelInfo, updateBooking, fetchPublicBooking, signPublicBooking, isStaff } = useHotel();
  const { toast } = useToast();

  const [formLang, setFormLang] = useState('bi'); // 'bi' | 'lo' | 'en' | 'th' | 'vi'
  const [showSigPad, setShowSigPad] = useState(false);

  // Decode booking from URL param & fallback to storage
  const [bookingData, setBookingData] = useState(() => {
    // 1. Try decoding payload from URL &d=...
    const decoded = decodeBookingPayload(encodedData);
    if (decoded && decoded.id) {
      return decoded;
    }
    // 2. Try looking up in HotelContext / localStorage
    const local = bookings.find(b => b.id === bookingId);
    if (local) {
      return buildBookingPayload(local);
    }
    // 3. Fallback dummy placeholder
    return {
      id: bookingId || 'BK-ONLINE',
      guestName: '',
      guestFirstName: '',
      guestLastName: '',
      roomNumber: '101',
      roomType: 'single',
      checkIn: new Date().toISOString().split('T')[0],
      checkOut: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      nights: 1,
      adults: 2,
      children: 0,
      totalAmount: 150000,
      deposit: 150000,
      remainingAmount: 0,
      paymentMethod: 'cash',
      status: 'booked',
      bookedByStaff: 'admin',
    };
  });

  const [signatureDataUrl, setSignatureDataUrl] = useState(
    () => bookingData?.signatureDataUrl || ''
  );
  const [signedAt, setSignedAt] = useState(
    () => bookingData?.signedAt || ''
  );

  // Sync when signature updates
  const handleSaveSignature = (dataUrl) => {
    setSignatureDataUrl(dataUrl);
    const nowIso = dataUrl ? new Date().toISOString() : '';
    setSignedAt(nowIso);
    setShowSigPad(false);

    // Save locally into bookingData
    const updated = {
      ...bookingData,
      signatureDataUrl: dataUrl,
      signedAt: nowIso,
    };
    setBookingData(updated);

    // Update in server (staff via updateBooking, guest via signPublicBooking)
    if (bookingData?.id) {
      if (isStaff) {
        updateBooking(bookingData.id, {
          signatureDataUrl: dataUrl,
          signedAt: nowIso,
        });
      }
      if (publicToken || bookingData?.publicToken) {
        signPublicBooking(bookingData.id, publicToken || bookingData?.publicToken, dataUrl).catch(e => {
          console.error('Failed to sync signature to server:', e);
        });
      }
    }

    if (dataUrl) {
      toast('✍️ ບັນທຶກລາຍເຊັນຂອງທ່ານສຳເລັດແລ້ວ! ທ່ານສາມາດກົດ "Save PDF" ເພື່ອດາວໂຫຼດໃບຢືນຢັນເກັບໄວ້ໄດ້ເລີຍ', 'success');
    }
  };

  const [voucherImageUrl, setVoucherImageUrl] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownloadVoucher = async () => {
    setDownloading(true);
    try {
      const canvas = await generateVoucherCanvas(bookingData, roomObj, hotelInfo);
      if (!canvas) {
        window.print();
        setDownloading(false);
        return;
      }
      const dataUrl = canvas.toDataURL('image/png');
      setVoucherImageUrl(dataUrl);

      // 1. If Web Share API is available (iOS / Android native Share Sheet)
      if (canvas.toBlob && navigator.canShare) {
        canvas.toBlob((blob) => {
          if (!blob) return;
          try {
            const fileName = `tadfane-booking-${bookingData?.id || 'voucher'}.png`;
            const file = new File([blob], fileName, { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
              navigator.share({
                files: [file],
                title: `ໃບຈອງຫ້ອງພັກ - ${hotelInfo?.name || 'ຣີສອດຕາດຟານ'}`,
                text: `ໃບຢືນຢັນການຈອງຫ້ອງພັກ #${bookingData?.id || ''}`,
              }).catch(() => {
                // User dismissed share dialog
              });
              return;
            }
          } catch {
            // fallback
          }
        }, 'image/png');
      }

      // 2. Direct download trigger
      try {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `tadfane-booking-${bookingData?.id || 'voucher'}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch {
        // fallback
      }

      toast('📥 ສ້າງໃບຈອງສຳເລັດແລ້ວ! ທ່ານສາມາດກົດບັນທຶກ ຫຼື ແຕະຮູບຄ້າງໄວ້ເພື່ອ Save to Photos', 'success');
    } catch (e) {
      console.warn('Voucher canvas export error:', e);
      window.print();
    } finally {
      setDownloading(false);
    }
  };

  // If publicToken is present, fetch the fresh booking from server
  useEffect(() => {
    let active = true;
    if (bookingId && (publicToken || !encodedData)) {
      fetchPublicBooking(bookingId, publicToken)
        .then(fresh => {
          if (active && fresh) {
            setBookingData(prev => {
              const updated = { ...prev, ...fresh };
              if (fresh.guestName) {
                updated.guestName = fresh.guestName;
                updated.guestFirstName = fresh.guestFirstName || fresh.guestName;
              }
              return updated;
            });
            if (fresh.signatureDataUrl) {
              setSignatureDataUrl(fresh.signatureDataUrl);
              setSignedAt(fresh.signedAt || '');
            }
          }
        })
        .catch(err => {
          console.warn('Could not fetch public booking from server:', err.message);
        });
    }
    return () => { active = false; };
  }, [bookingId, publicToken, encodedData, fetchPublicBooking]);

  // Find room object
  const roomObj = useMemo(() => {
    return rooms.find(r => r.id === bookingData?.roomId || r.number === bookingData?.roomNumber) || {
      number: bookingData?.roomNumber || '101',
      type: bookingData?.roomType || 'standard',
      price: bookingData?.roomPrice || 150000,
    };
  }, [rooms, bookingData]);

  // Labels
  const baseLang = formLang === 'bi' ? 'lo' : formLang;
  const T = FORM_TEXT[baseLang] || FORM_TEXT.lo;
  const TEN = FORM_TEXT.en;
  const biLabel = (key) => {
    if (formLang !== 'bi') return T[key];
    const lo = FORM_TEXT.lo[key];
    const en = FORM_TEXT.en[key];
    if (lo === en) return lo;
    return `${lo} / ${en}`;
  };

  const roomTypeLabel = useMemo(() => {
    const typeKey = (bookingData?.roomType || 'standard').toLowerCase();
    const entry = ROOM_TYPES_LABEL[typeKey] || { lo: typeKey, en: typeKey };
    if (formLang === 'bi') return `${entry.lo} / ${entry.en}`;
    return entry[baseLang] || entry.en;
  }, [bookingData?.roomType, formLang, baseLang]);

  const rulesList = useMemo(() => {
    const inTime = hotelInfo?.checkInTime || '14:00';
    const outTime = hotelInfo?.checkOutTime || '11:00';
    const rLo = FORM_TEXT.lo.rules(inTime, outTime);
    const rEn = FORM_TEXT.en.rules(inTime, outTime);
    const rCurrent = (FORM_TEXT[baseLang] || FORM_TEXT.lo).rules(inTime, outTime);

    return rLo.map((item, idx) => ({
      lo: item,
      en: rEn[idx] || '',
      main: rCurrent[idx] || item,
    }));
  }, [hotelInfo, baseLang]);

  const nights = Number(bookingData?.nights || 1);
  const totalAmount = Number(bookingData?.totalAmount || 0);
  const depositPaid = Number(bookingData?.deposit || 0);
  const remainingDue = Math.max(0, totalAmount - depositPaid);

  return (
    <div style={{ minHeight: '100vh', background: '#e2e8f0', color: '#1e293b', paddingBottom: '90px' }}>
      {/* Top Mobile Guest Navigation Header */}
      <header
        className="no-print"
        style={{
          background: 'linear-gradient(135deg, #1b4332 0%, #2d6a4f 100%)',
          color: '#fff',
          padding: '12px 16px',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        }}
      >
        <div style={{ maxWidth: '980px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img src="/logo-icon.jpg" alt="Tad Fane Resort" style={{ width: '40px', height: '40px', objectFit: 'contain', background: '#fff', borderRadius: '10px', flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '1.05rem', fontWeight: 800, letterSpacing: '0.3px' }}>
                  {hotelInfo?.name || 'ຣີສອດຕາດຟານ'} · Tad Fane Resort
                </div>
                <div style={{ fontSize: '0.78rem', opacity: 0.9 }}>
                  ເລກຈອງ: <strong>{bookingData?.id}</strong> · ຫ້ອງ {roomObj?.number} · {bookingData?.guestName}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Language Switcher */}
            <div className="reg-lang-group" style={{ background: 'rgba(255,255,255,0.15)', padding: '3px', borderRadius: '8px' }}>
              {[
                { key: 'bi', label: '🇱🇦+🇬🇧' },
                { key: 'lo', label: 'ລາວ' },
                { key: 'en', label: 'EN' },
                { key: 'th', label: 'ไทย' },
                { key: 'vi', label: 'VN' },
              ].map(l => (
                <button
                  key={l.key}
                  type="button"
                  className={`reg-lang-btn ${formLang === l.key ? 'active' : ''}`}
                  style={{
                    background: formLang === l.key ? '#fff' : 'transparent',
                    color: formLang === l.key ? '#1b4332' : '#fff',
                    border: 'none',
                    padding: '4px 8px',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                  onClick={() => setFormLang(l.key)}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn"
              style={{
                background: '#fff',
                color: '#1b4332',
                fontWeight: 700,
                fontSize: '0.82rem',
                padding: '6px 12px',
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
              }}
              onClick={handleDownloadVoucher}
              disabled={downloading}
            >
              <span>📥</span>
              <span>{downloading ? 'ກຳລັງສ້າງ...' : 'ດາວໂຫຼດ'}</span>
            </button>

          </div>
        </div>
      </header>

      {/* Main Printable A4 Paper Pages (Page 1 & Page 2) */}
      <div className="reg-scroll-area" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
        <div className="reg-printable reg-a4-stack" style={{ margin: '0 auto', width: '100%', maxWidth: '860px', boxSizing: 'border-box' }}>
          {/* ================= PAGE 1 OF 2: BOOKING, GUEST & PAYMENT ================= */}
          <div className="reg-paper reg-a4-page">
            <div className="reg-page-badge">📄 ໃບຢືນຢັນການຈອງ</div>
            <div className="reg-paper-header">
              <div className="reg-hotel-brand">
                <div className="reg-hotel-name">
                  {hotelInfo?.name || 'ຣີສອດຕາດຟານ'} · {hotelInfo?.nameEn || 'Tad Fane Resort'}
                </div>
                <div className="reg-hotel-meta">
                  {hotelInfo?.address} {hotelInfo?.phone ? `· Tel: ${hotelInfo.phone}` : ''}
                </div>
              </div>
              <h1 className="reg-doc-title">
                {formLang === 'bi'
                  ? 'ໃບຢືນຢັນການຈອງຫ້ອງພັກ / RESORT BOOKING CONFIRMATION'
                  : (formLang === 'en' ? 'RESORT BOOKING CONFIRMATION' : 'ໃບຢືນຢັນການຈອງຫ້ອງພັກ')}
              </h1>
            </div>

            {/* SECTION 1: BOOKING INFORMATION */}
            <div className="reg-section-heading">1. {biLabel('secBooking')}</div>
            <div className="reg-table">
              {/* Row 1: Title, Last Name, First Name */}
              <div className="reg-row reg-cols-3">
                {Boolean(bookingData?.guestTitle || bookingData?.guestLastName) ? (
                  <>
                    <div className="reg-cell">
                      <span className="reg-label">{biLabel('titlePrefix')}</span>
                      <div className="reg-cell-val">{bookingData?.guestTitle || '—'}</div>
                    </div>
                    <div className="reg-cell">
                      <span className="reg-label">{biLabel('lastName')}</span>
                      <div className="reg-cell-val" style={{ fontWeight: 600 }}>{bookingData?.guestLastName || '—'}</div>
                    </div>
                    <div className="reg-cell">
                      <span className="reg-label">{biLabel('firstName')}</span>
                      <div className="reg-cell-val" style={{ fontWeight: 700 }}>
                        {bookingData?.guestFirstName || bookingData?.guestName || '—'}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="reg-cell" style={{ gridColumn: 'span 3' }}>
                    <span className="reg-label">{formLang === 'bi' ? 'ຊື່ລູກຄ້າ / Guest Name' : (formLang === 'en' ? 'Guest Name' : 'ຊື່ລູກຄ້າ')}</span>
                    <div className="reg-cell-val" style={{ fontWeight: 700, fontSize: '0.95rem', color: '#166534' }}>
                      {bookingData?.guestName || bookingData?.guestFirstName || '—'}
                    </div>
                  </div>
                )}
              </div>

              {/* Row 2: Booking No, Room No, Room Type */}
              <div className="reg-row reg-cols-3">
                <div className="reg-cell reg-cell-highlight">
                  <span className="reg-label">{biLabel('bookingNo')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 800, color: '#166534' }}>
                    {bookingData?.id || '—'}
                  </div>
                </div>
                <div className="reg-cell reg-cell-highlight">
                  <span className="reg-label">{biLabel('roomNo')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 800, color: '#0f172a' }}>
                    {roomObj?.number || '—'}
                  </div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('roomType')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 600 }}>
                    {roomTypeLabel}
                  </div>
                </div>
              </div>

              {/* Row 3: Check-in, Guests, Room Rate */}
              <div className="reg-row reg-cols-3">
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('checkInDate')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 700 }}>{bookingData?.checkIn || '—'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('guestCount')}</span>
                  <div className="reg-cell-val">
                    {bookingData?.adults || 2} {T.adultsShort} / {bookingData?.children || 0} {T.childrenShort}
                  </div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('roomRate')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 700 }}>
                    {formatCurrency(roomObj?.price || bookingData?.roomPrice || 0)}
                  </div>
                </div>
              </div>

              {/* Row 4: Check-out, Nights, Flight */}
              <div className="reg-row reg-cols-3">
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('checkOutDate')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 700 }}>{bookingData?.checkOut || '—'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('nights')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 700 }}>{nights}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('flight')}</span>
                  <div className="reg-cell-val">{bookingData?.flight || '—'}</div>
                </div>
              </div>

              {/* Row 5: Booked via, Prev stays, Remarks */}
              <div className="reg-row reg-cols-3">
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('bookedVia')}</span>
                  <div className="reg-cell-val">{bookingData?.bookingChannel || 'Walk-in'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('prevStays')}</span>
                  <div className="reg-cell-val">{bookingData?.prevStays || 0}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('notes')}</span>
                  <div className="reg-cell-val">{bookingData?.notes || '—'}</div>
                </div>
              </div>
            </div>

            {/* SECTION 2: GUEST INFORMATION */}
            <div className="reg-section-heading">2. {biLabel('secGuest')}</div>
            <div className="reg-table">
              {/* Row 1: Address, City, Province */}
              <div className="reg-row reg-cols-3">
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('address')}</span>
                  <div className="reg-cell-val">{bookingData?.guestAddress || '—'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('city')}</span>
                  <div className="reg-cell-val">{bookingData?.guestCity || '—'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('province')}</span>
                  <div className="reg-cell-val">{bookingData?.guestProvince || '—'}</div>
                </div>
              </div>

              {/* Row 2: Email, Phone, Country */}
              <div className="reg-row reg-cols-3">
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('email')}</span>
                  <div className="reg-cell-val">{bookingData?.guestEmail || '—'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('phone')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 600 }}>{bookingData?.guestPhone || '—'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('country')}</span>
                  <div className="reg-cell-val">{bookingData?.guestCountry || 'ລາວ'}</div>
                </div>
              </div>

              {/* Row 3: DOB, Passport / ID */}
              <div className="reg-row reg-cols-3">
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('dob')}</span>
                  <div className="reg-cell-val">{bookingData?.guestDob || '—'}</div>
                </div>
                <div className="reg-cell">
                  <span className="reg-label">{biLabel('idNo')}</span>
                  <div className="reg-cell-val" style={{ fontWeight: 700, letterSpacing: '0.5px' }}>
                    {bookingData?.guestIdCard || '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 3: METHOD OF PAYMENT & SUMMARY */}
            <div className="reg-section-heading">3. {biLabel('secPayment')}</div>
            <div className="reg-payment-section">
              <div className="reg-payment-methods">
                {[
                  { key: 'cash', label: biLabel('payCash') },
                  { key: 'transfer', label: biLabel('payTransfer') },
                  { key: 'qr', label: biLabel('payQr') },
                  { key: 'company', label: biLabel('payCompany') },
                ].map(pm => {
                  const isChecked = (bookingData?.paymentMethod || 'cash') === pm.key;
                  return (
                    <label key={pm.key} className="reg-checkbox-label" style={{ opacity: isChecked ? 1 : 0.6 }}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        readOnly
                      />
                      <span>{pm.label}</span>
                    </label>
                  );
                })}
              </div>

              {/* Balance Summary Box */}
              <div className="reg-balance-summary">
                <div className="reg-balance-title">{biLabel('balanceSummary')}</div>
                <div className="reg-balance-row">
                  <span>ຍອດລວມ / Total Amount:</span>
                  <strong>{formatCurrency(totalAmount)}</strong>
                </div>
                <div className="reg-balance-row" style={{ color: '#166534' }}>
                  <span>ມັດຈຳແລ້ວ / Deposit Paid:</span>
                  <strong>{formatCurrency(depositPaid)}</strong>
                </div>
                <div className="reg-balance-row reg-balance-total">
                  <span>ຍອດຄ້າງຊຳລະ / Balance Due:</span>
                  <strong style={{ color: remainingDue > 0 ? '#b91c1c' : '#166534' }}>
                    {formatCurrency(remainingDue)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="reg-a4-footer">
              <span>{hotelInfo?.name || 'ຣີສອດຕາດຟານ'} · ໃບທີ 1 / 2 (ຂໍ້ມູນການຈອງ & ລູກຄ້າ)</span>
              <span>ອ່ານຂໍ້ກຳນົດ ແລະ ເຊັນຊື່ໃນໃບທີ 2 / 2 →</span>
            </div>
          </div>

          {/* ================= PAGE 2 OF 2: RULES & SIGNATURES ================= */}
          <div className="reg-paper reg-a4-page reg-a4-page-2">
            <div className="reg-page-badge">📜 ໃບທີ 2 / 2</div>
            <div className="reg-paper-header">
              <div className="reg-hotel-brand">
                <div className="reg-hotel-name">
                  {hotelInfo?.name || 'ຣີສອດຕາດຟານ'} · {hotelInfo?.nameEn || 'Tad Fane Resort'}
                </div>
                <div className="reg-hotel-meta">
                  ເລກຈອງ / Ref: <strong>{bookingData?.id}</strong> · ຫ້ອງ / Room: <strong>{roomObj?.number}</strong> · ລູກຄ້າ / Guest: <strong>{bookingData?.guestName || '—'}</strong>
                </div>
              </div>
              <h2 className="reg-doc-subtitle">
                {biLabel('secTerms')}
              </h2>
            </div>

            {/* SECTION 4: TERMS & CONDITIONS */}
            <ol className="reg-rules-list reg-rules-a4">
              {rulesList.map((rule, idx) => (
                <li key={idx}>
                  {formLang === 'bi' ? (
                    <>
                      <div>{rule.lo}</div>
                      <div className="reg-rule-en">{rule.en}</div>
                    </>
                  ) : (
                    <div>{rule.main}</div>
                  )}
                </li>
              ))}
            </ol>

            {/* AGREEMENT & SIGNATURE DISPLAY */}
            <div className="reg-agreement-box">
              {formLang === 'bi' ? (
                <>
                  <p>{FORM_TEXT.lo.agreeText(hotelInfo?.name || 'ຣີສອດຕາດຟານ')}</p>
                  <p style={{ marginTop: '4px', color: '#475569' }}>
                    {TEN.agreeText(hotelInfo?.nameEn || 'Tad Fane Resort')}
                  </p>
                </>
              ) : (
                <p>{T.agreeText(baseLang === 'en' ? (hotelInfo?.nameEn || 'Tad Fane Resort') : (hotelInfo?.name || 'ຣີສອດຕາດຟານ'))}</p>
              )}
            </div>

            <div className="reg-signatures-grid" style={{ marginTop: 'auto', paddingTop: '18px' }}>
              {/* Guest Signature Box (Interactive for mobile guest!) */}
              {/* Guest Signature Box */}
              <div
                className="reg-signature-box"
                style={{
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                }}
              >
                <div className="reg-sig-title">
                  <span>{biLabel('guestSigLabel')}</span>
                </div>
                <div className="reg-sig-area" style={{ height: '84px' }}>
                  {signatureDataUrl ? (
                    <img src={signatureDataUrl} alt="Guest signature" className="reg-sig-img" style={{ maxHeight: '76px' }} />
                  ) : (
                    <span style={{ color: '#94a3b8', fontSize: '0.8rem', fontStyle: 'italic' }}>
                      (ລາຍເຊັນລູກຄ້າ / Signature)
                    </span>
                  )}
                </div>
                <div className="reg-sig-meta">
                  <span>{bookingData?.guestName || '____________________'}</span>
                  {signedAt && (
                    <span>
                      {T.signedAtLabel}: {new Date(signedAt).toLocaleString('en-GB', { hour12: false })}
                    </span>
                  )}
                </div>
              </div>

              {/* Staff Signature Box */}
              <div className="reg-signature-box reg-signature-staff">
                <div className="reg-sig-title">{biLabel('staffSigLabel')}</div>
                <div className="reg-sig-area" style={{ height: '84px' }}>
                  <span className="reg-staff-stamp">
                    {bookingData?.bookedByStaff || 'Receptionist'}
                  </span>
                </div>
                <div className="reg-sig-meta">
                  <span>{hotelInfo?.nameEn || 'Tad Fane Resort'}</span>
                  <span>{bookingData?.checkIn || new Date().toISOString().split('T')[0]}</span>
                </div>
              </div>
            </div>

            <div className="reg-a4-footer">
              <span>{hotelInfo?.name || 'ຣີສອດຕາດຟານ'} · ຂໍ້ກຳນົດ & ເງື່ອນໄຂ</span>
              <span>ຂອບໃຈທີ່ໃຊ້ບໍລິການ / Thank you for staying with us</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Bar on Mobile — ONLY Download Button */}
      <div
        className="reg-bottom-bar no-print"
        style={{
          boxShadow: '0 -4px 20px rgba(0,0,0,0.12)',
          background: '#ffffff',
          borderTop: '1px solid #cbd5e1',
          padding: '12px 16px',
          pointerEvents: 'auto',
          zIndex: 9999,
        }}
      >
        <div style={{ maxWidth: '440px', width: '100%', margin: '0 auto', pointerEvents: 'auto' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadVoucher}
            disabled={downloading}
            title="ດາວໂຫຼດໃບຈອງເກັບໄວ້ໃນໂທລະສັບ"
            style={{
              width: '100%',
              padding: '14px 20px',
              fontSize: '1.02rem',
              fontWeight: 800,
              background: 'linear-gradient(135deg, #1b4332 0%, #2d6a4f 100%)',
              border: 'none',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              boxShadow: '0 4px 15px rgba(27,67,50,0.3)',
              cursor: 'pointer',
              color: '#ffffff',
              pointerEvents: 'auto',
            }}
          >
            <span style={{ fontSize: '1.25rem' }}>📥</span>
            <span>{downloading ? '⏳ ກຳລັງສ້າງໃບຈອງ...' : 'ດາວໂຫຼດໃບຈອງ (Download Voucher)'}</span>
          </button>
        </div>
      </div>

      {/* Voucher Image Modal for Instant Mobile Saving & Viewing */}
      {voucherImageUrl && (
        <div
          className="no-print"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(4px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={(e) => e.target === e.currentTarget && setVoucherImageUrl(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              maxWidth: '460px',
              width: '100%',
              maxHeight: '94vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.4)',
              padding: '20px',
              textAlign: 'center',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: '#1b4332', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>✅</span>
                <span>ໃບຢືນຢັນການຈອງຂອງທ່ານ</span>
              </div>
              <button
                type="button"
                style={{
                  background: '#f1f5f9',
                  border: 'none',
                  borderRadius: '50%',
                  width: '34px',
                  height: '34px',
                  cursor: 'pointer',
                  fontSize: '1.1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#64748b',
                  fontWeight: 700,
                }}
                onClick={() => setVoucherImageUrl(null)}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: '#475569', marginBottom: '12px', lineHeight: 1.5, textAlign: 'left', background: '#f0fdf4', padding: '10px 12px', borderRadius: '10px', border: '1px solid #bbf7d0' }}>
              📱 <strong>ຄຳແນະນຳສຳລັບໂທລະສັບ:</strong><br />
              • ແຕະໃສ່ຮູບດ້ານລຸ່ມ <strong>ຄ້າງໄວ້ (Long-press)</strong> ແລ້ວເລືອກ <strong>"Save to Photos / ບັນທຶກໃສ່ຮູບພາບ"</strong><br />
              • ຫຼື ກົດປຸ່ມ <strong>"ບັນທຶກຮູບໃບຈອງ"</strong> ດ້ານລຸ່ມນີ້:
            </p>

            <div style={{ border: '1.5px solid #cbd5e1', borderRadius: '14px', overflow: 'hidden', marginBottom: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.08)', background: '#f8fafc' }}>
              <img
                src={voucherImageUrl}
                alt="Booking Confirmation Voucher"
                style={{ width: '100%', height: 'auto', display: 'block' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <a
                href={voucherImageUrl}
                download={`tadfane-booking-${bookingData?.id || 'voucher'}.png`}
                className="btn btn-primary"
                style={{
                  padding: '12px 20px',
                  fontSize: '0.96rem',
                  fontWeight: 800,
                  background: '#1b4332',
                  border: 'none',
                  borderRadius: '12px',
                  color: '#ffffff',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                }}
              >
                <span>💾</span>
                <span>ບັນທຶກຮູບໃບຈອງ (Save Image)</span>
              </a>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '10px 16px', fontSize: '0.88rem', borderRadius: '10px' }}
                onClick={() => window.print()}
              >
                🖨️ ພິມເອກະສານ / PDF (AirPrint)
              </button>

              <button
                type="button"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#64748b',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  padding: '8px',
                  cursor: 'pointer',
                }}
                onClick={() => setVoucherImageUrl(null)}
              >
                ປິດໜ້າຕ່າງ (Close)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Signature Canvas Modal */}
      {showSigPad && (
        <SignaturePadModal
          guestName={bookingData?.guestName}
          initialSignature={signatureDataUrl}
          labels={{
            title: `✍️ ${biLabel('guestSigLabel')}`,
            hint: 'ກະລຸນາເຊັນຊື່ດ້ວຍນິ້ວມືເທິງໜ້າຈໍໂທລະສັບຂອງທ່ານ',
            clear: baseLang === 'en' ? '🗑️ Clear' : '🗑️ ລ້າງ',
            undo: baseLang === 'en' ? '↩️ Undo' : '↩️ ຍ້ອນກັບ',
            cancel: baseLang === 'en' ? 'Cancel' : 'ຍົກເລີກ',
            save: baseLang === 'en' ? '✅ Save Signature' : '✅ ບັນທຶກລາຍເຊັນ',
          }}
          onSave={handleSaveSignature}
          onClose={() => setShowSigPad(false)}
        />
      )}
    </div>
  );
}

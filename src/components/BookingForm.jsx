import { useState, useMemo, useRef, useEffect } from 'react';
import { useHotel } from '../context/HotelContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ToastProvider';
import {
  ROOM_TYPES, formatCurrency, daysBetween, todayStr, addDays
} from '../data/initialData';
import PrintReceipt from './PrintReceipt';
import CheckInRegistrationModal from './CheckInRegistrationModal';
import GuestSelfEntryModal from './GuestSelfEntryModal';
import {
  saveFormDraft,
  loadFormDraft,
  clearFormDraft,
} from '../utils/bookingProtection';

export default function BookingForm({
  preselectedRoom,
  preselectedRooms = [],
  defaultCheckIn,
  initialDirectCheckIn = false,
  bookingToEdit = null,
  initialMultiRoom = false,
  onClose,
  onBack,
}) {
  const { rooms, createBooking, updateBooking, isRoomAvailableForDates, quoteStay, hotelInfo } = useHotel();
  const { currentUser, users } = useAuth();
  const { toast } = useToast();

  const isEditing = Boolean(bookingToEdit);
  const today = todayStr();
  const initialCheckIn = bookingToEdit?.checkIn || defaultCheckIn || today;
  const initialCheckOut = bookingToEdit?.checkOut || addDays(initialCheckIn, 1);

  const [bookingMode, setBookingMode] = useState(() => {
    if (isEditing) {
      if (bookingToEdit.status === 'checked_in') return 'direct_checkin';
      if (bookingToEdit.status === 'pending') return 'pending';
      return 'booked';
    }
    if (initialDirectCheckIn) return 'direct_checkin';
    return 'pending'; // 🟡 Default to pending (waiting transfer)
  });

  const isDirectCheckIn = bookingMode === 'direct_checkin';
  const [showSelfEntryModal, setShowSelfEntryModal] = useState(false);

  const firstRoomId = bookingToEdit?.roomId || preselectedRoom?.id || preselectedRooms[0]?.id || '';

  const [form, setForm] = useState({
    guestName: bookingToEdit?.guestName || '',
    guestPhone: bookingToEdit?.guestPhone || '',
    guestNationality: bookingToEdit?.guestNationality || 'ລາວ',
    guestCount: bookingToEdit?.guestCount || 1,
    passportNo: bookingToEdit?.passportNo || '',
    dob: bookingToEdit?.dob || '',
    email: bookingToEdit?.email || '',
    address: bookingToEdit?.address || '',
    roomId: firstRoomId,
    checkIn: initialCheckIn,
    checkOut: initialCheckOut,
    discount: bookingToEdit?.discount || 0,
    deposit: bookingToEdit?.deposit || 0,
    paymentMethod: bookingToEdit?.paymentMethod || 'cash',
    bookedByStaff: bookingToEdit?.bookedByStaff || currentUser?.name || 'ພະນັກງານຕ້ອນຮັບ',
    bookingChannel: bookingToEdit?.bookingChannel || 'walkin',
    notes: bookingToEdit?.notes || '',
  });

  const [isMultiRoom, setIsMultiRoom] = useState(
    initialMultiRoom || preselectedRooms.length > 1
  );
  const [extraRoomIds, setExtraRoomIds] = useState(() => {
    if (preselectedRooms.length > 1) {
      return preselectedRooms.map(r => r.id).filter(id => id !== firstRoomId);
    }
    return [];
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState(null);
  const [showRegForm, setShowRegForm] = useState(false);
  const receiptBodyRef = useRef(null);

  // 🛡️ Draft auto-save (ກັນຂໍ້ມູນເສຍຂະນະປ້ອນ)
  useEffect(() => {
    if (isEditing || completedReceipt) return;
    if (form.guestName || form.guestPhone || form.notes) {
      saveFormDraft('booking_form', form);
    }
  }, [form, isEditing, completedReceipt]);

  // 🛡️ Beforeunload warning (ກັນປິດໜ້າຈໍ ຫຼື reload ໂດຍບໍ່ໄດ້ຕັ້ງໃຈ)
  useEffect(() => {
    if (isEditing || completedReceipt) return;
    const handleBeforeUnload = (e) => {
      if (form.guestName || form.guestPhone) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [form.guestName, form.guestPhone, isEditing, completedReceipt]);

  useEffect(() => {
    if (completedReceipt && receiptBodyRef.current) {
      receiptBodyRef.current.scrollTop = 0;
      receiptBodyRef.current.closest('.modal')?.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [completedReceipt]);

  const selectedRoom = rooms.find(r => r.id === form.roomId);

  const allSelectedRooms = useMemo(() => {
    if (!selectedRoom) return [];
    if (!isMultiRoom || isEditing) return [selectedRoom];
    const extras = extraRoomIds
      .filter(id => id !== selectedRoom.id)
      .map(id => rooms.find(r => r.id === id))
      .filter(r => r && isRoomAvailableForDates(r.id, form.checkIn, form.checkOut, bookingToEdit?.id || null));
    return [selectedRoom, ...extras];
  }, [selectedRoom, isMultiRoom, isEditing, extraRoomIds, rooms, isRoomAvailableForDates, form.checkIn, form.checkOut, bookingToEdit]);

  const quote = useMemo(() => {
    if (!selectedRoom || !form.checkIn || !form.checkOut || form.checkIn >= form.checkOut) {
      return { nights: 1, total: (selectedRoom?.price || 0), hasAdjustment: false, nightly: [] };
    }
    return quoteStay ? quoteStay(selectedRoom, form.checkIn, form.checkOut) : { nights: 1, total: (selectedRoom.price || 0), hasAdjustment: false, nightly: [] };
  }, [selectedRoom, form.checkIn, form.checkOut, quoteStay]);

  const nights = quote.nights || 1;

  const roomTotal = useMemo(() => {
    if (allSelectedRooms.length <= 1) return quote.total;
    return allSelectedRooms.reduce((sum, r) => {
      const q = quoteStay ? quoteStay(r, form.checkIn, form.checkOut) : { total: r.price * nights };
      return sum + (q.total || r.price * nights);
    }, 0);
  }, [allSelectedRooms, quote, quoteStay, form.checkIn, form.checkOut, nights]);

  const totalAmount = Math.max(0, roomTotal - Number(form.discount || 0));
  const remainingAmount = Math.max(0, totalAmount - Number(form.deposit || 0));

  const roomOptions = useMemo(() => {
    return rooms.map(r => ({
      ...r,
      isAvailableForDates: isRoomAvailableForDates(
        r.id,
        form.checkIn,
        form.checkOut,
        bookingToEdit?.id || null
      ),
    }));
  }, [rooms, form.checkIn, form.checkOut, bookingToEdit, isRoomAvailableForDates]);

  const availableCount = roomOptions.filter(r => r.isAvailableForDates).length;

  const set = (field, value) => {
    setForm(p => {
      const next = { ...p, [field]: value };
      if (field === 'checkIn' && value && next.checkOut <= value) {
        next.checkOut = addDays(value, 1);
      }
      return next;
    });
    if (errors[field]) setErrors(p => ({ ...p, [field]: null }));
  };

  const setNightsPreset = (n) => {
    if (!form.checkIn) return;
    set('checkOut', addDays(form.checkIn, n));
  };

  const handleDepositPreset = (percent) => {
    if (percent === 100) set('deposit', totalAmount);
    else if (percent === 50) set('deposit', Math.round(totalAmount / 2));
    else set('deposit', 0);
  };

  const validate = () => {
    const e = {};
    if (!form.guestName.trim()) e.guestName = 'ກະລຸນາໃສ່ຊື່ລູກຄ້າ';
    if (!form.roomId) e.roomId = 'ກະລຸນາເລືອກຫ້ອງ';
    if (!form.checkIn) e.checkIn = 'ກະລຸນາເລືອກວັນເຂົ້າ';
    if (!form.checkOut) e.checkOut = 'ກະລຸນາເລືອກວັນອອກ';
    if (form.checkIn && form.checkOut && form.checkIn >= form.checkOut) {
      e.checkOut = 'ວັນອອກຕ້ອງຫຼັງວັນເຂົ້າ';
    }

    if (form.roomId && form.checkIn && form.checkOut && form.checkIn < form.checkOut) {
      // 🛡️ ກວດສອບທຸກໆຫ້ອງທີ່ເລືອກ (ກັນຈອງຊ້ອນ ແລະ ຂໍ້ມູນເດັ້ງເຂົ້າເອງ 100%)
      const roomsToCheck = allSelectedRooms.length > 0 ? allSelectedRooms : (selectedRoom ? [selectedRoom] : []);
      for (const rm of roomsToCheck) {
        const isAvail = isRoomAvailableForDates(
          rm.id,
          form.checkIn,
          form.checkOut,
          bookingToEdit?.id || null
        );
        if (!isAvail) {
          e.roomId = `⚠️ ຫ້ອງ ${rm.number} ບໍ່ວ່າງໃນຊ່ວງວັນທີ ${form.checkIn} ຫາ ${form.checkOut} (ມີການຈອງແລ້ວ)`;
          break;
        }
      }
    }

    if (Number(form.deposit) > totalAmount) e.deposit = 'ເງິນມັດຈຳຫຼາຍກວ່າຍອດລວມ';
    return e;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setIsSubmitting(true);
    try {
      const finalDeposit = isDirectCheckIn ? totalAmount : Number(form.deposit || 0);

      if (isEditing) {
        updateBooking(bookingToEdit.id, {
          ...form,
          nights,
          roomPrice: selectedRoom?.price || 0,
          totalAmount,
          deposit: finalDeposit,
          remainingAmount: isDirectCheckIn ? 0 : Math.max(0, totalAmount - finalDeposit),
          guestCount: Number(form.guestCount),
          discount: Number(form.discount || 0),
          isDirectCheckIn,
          status: isDirectCheckIn ? 'checked_in' : (bookingToEdit.status === 'checked_in' ? 'checked_in' : 'booked'),
        });
        clearFormDraft('booking_form');
        toast(`✅ ອັບເດດການຈອງ ${bookingToEdit.id} ສຳເລັດ!`, 'success');
        onClose();
        return;
      }

      const isMulti = allSelectedRooms.length > 1;
      const groupId = isMulti ? `GRP-${Date.now().toString().slice(-6)}` : null;
      const groupRoomsMeta = isMulti
        ? allSelectedRooms.map(r => {
            const q = quoteStay ? quoteStay(r, form.checkIn, form.checkOut) : { total: r.price * nights };
            return {
              roomId: r.id,
              number: r.number,
              type: r.type,
              price: r.price,
              nights,
              subtotal: q.total || r.price * nights,
            };
          })
        : null;

      let primaryCreated = null;
      allSelectedRooms.forEach((rm, idx) => {
        const q = quoteStay ? quoteStay(rm, form.checkIn, form.checkOut) : { total: rm.price * nights };
        const rmSubtotal = q.total || rm.price * nights;
        const rmDiscount = idx === 0 ? Number(form.discount || 0) : 0;
        const rmNet = Math.max(0, rmSubtotal - rmDiscount);
        const rmDeposit = isDirectCheckIn
          ? rmNet
          : (idx === 0 ? Math.min(rmNet, finalDeposit) : 0);

        const b = createBooking({
          ...form,
          roomId: rm.id,
          nights,
          roomPrice: rm.price,
          nightlyRates: q?.hasAdjustment ? q.nightly?.map(n => ({ date: n.date, price: n.price, plan: n.plan?.name || null })) : undefined,
          discount: rmDiscount,
          totalAmount: rmNet,
          deposit: rmDeposit,
          remainingAmount: isDirectCheckIn ? 0 : Math.max(0, rmNet - rmDeposit),
          guestCount: Number(form.guestCount) || 1,
          isDirectCheckIn,
          status: isDirectCheckIn
            ? 'checked_in'
            : (bookingMode === 'pending' ? 'pending' : 'booked'),
          ...(isMulti ? {
            groupId,
            groupRooms: groupRoomsMeta,
            groupTotalAmount: totalAmount,
            groupDiscount: Number(form.discount || 0),
            groupPaidAmount: finalDeposit,
            groupRemainingAmount: isDirectCheckIn ? 0 : remainingAmount,
          } : {}),
        });
        if (idx === 0) primaryCreated = b;
      });

      clearFormDraft('booking_form');

      const roomNumsStr = allSelectedRooms.map(r => r.number).join(', ');
      const actionText = isDirectCheckIn
        ? 'ຄິດເງິນ & ເຂົ້າພັກ'
        : (bookingMode === 'pending' ? 'ບັນທຶກລໍຖ້າລູກຄ້າໂອນເງິນ' : 'ຈອງຫ້ອງ');
      toast(
        isMulti
          ? `✅ ${actionText} ${allSelectedRooms.length} ຫ້ອງ (${roomNumsStr}) ສຳເລັດ!`
          : `✅ ${actionText} ຫ້ອງ ${selectedRoom?.number} ສຳເລັດ! (${primaryCreated.id})`,
        'success'
      );
      setCompletedReceipt({
        booking: primaryCreated,
        room: selectedRoom,
        type: isDirectCheckIn ? 'sale' : (bookingMode === 'pending' ? 'pending' : 'booking'),
        paidAmount: finalDeposit,
        payMethod: form.paymentMethod,
      });
    } catch (err) {
      toast(`⚠️ ບໍ່ສາມາດບັນທຶກການຈອງໄດ້: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (completedReceipt) {
    if (showRegForm) {
      return (
        <CheckInRegistrationModal
          booking={completedReceipt.booking}
          room={completedReceipt.room}
          allRooms={allSelectedRooms}
          onBack={() => setShowRegForm(false)}
          onClose={onClose}
          onCompleted={(updatedBooking) => {
            setCompletedReceipt(prev => ({ ...prev, booking: updatedBooking }));
            setShowRegForm(false);
          }}
        />
      );
    }
    return (
      <>
        <div className="modal-header">
          <span className="modal-title">
            {completedReceipt.booking.status === 'checked_in'
              ? `🧾 ໃບບິນ / Receipt — ${completedReceipt.room?.number || ''} (${completedReceipt.booking.id})`
              : `📋 ໃບຢືນຢັນຈອງ / Booking Slip (${completedReceipt.booking.id})`}
          </span>
          <button type="button" className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div ref={receiptBodyRef} className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
          <div style={{
            padding: '10px 14px',
            marginBottom: '12px',
            borderRadius: '10px',
            background: completedReceipt.booking.status === 'pending' ? '#fef3c7' : '#dcfce7',
            border: completedReceipt.booking.status === 'pending' ? '1.5px solid #fcd34d' : '1px solid #86efac',
            color: completedReceipt.booking.status === 'pending' ? '#92400e' : '#166534',
            fontWeight: 700,
            fontSize: '0.86rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '6px',
          }}>
            <span>
              {completedReceipt.booking.status === 'checked_in'
                ? '✅ ຂາຍຫ້ອງ & Check-in ສຳເລັດ! / Sale Complete'
                : (completedReceipt.booking.status === 'pending'
                    ? '🟡 ບັນທຶກການຈອງ (ລໍຖ້າລູກຄ້າໂອນເງິນ / Pending)'
                    : '✅ ບັນທຶກການຈອງສຳເລັດ! / Booking Confirmed')}
            </span>
            <span style={{ fontSize: '0.78rem' }}>
              {completedReceipt.booking.status === 'pending' ? 'ກະລຸນາກວດສອບການໂອນເງິນ' : 'ກົດ 🖨️ ພິມ / Print ດ້ານລຸ່ມ'}
            </span>
          </div>

          {completedReceipt.booking.status === 'pending' && (
            <div style={{
              background: '#f8fafc',
              border: '2px solid #2563eb',
              borderRadius: '12px',
              padding: '14px',
              textAlign: 'center',
              marginBottom: '14px',
            }}>
              <div style={{ fontWeight: 800, color: '#1e40af', fontSize: '0.92rem', marginBottom: '4px' }}>
                💳 QR Code ສຳລັບໃຫ້ລູກຄ້າໂອນເງິນ ({hotelInfo?.bankName ? hotelInfo.bankName.split('(')[1]?.replace(')', '') || hotelInfo.bankName : 'BCEL One'})
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '8px' }}>
                ຍອດໂອນ: <strong style={{ color: '#15803d', fontSize: '1rem' }}>{formatCurrency(completedReceipt.booking.totalAmount)}</strong> · ບັນຊີ: {hotelInfo?.bankAccountNumber || '160-12-00-01234567-001'} ({hotelInfo?.bankAccountName || 'ຣີສອດ ຕາດຟານ'})
              </div>
              <div style={{ display: 'inline-block', background: '#fff', padding: '6px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <img src={hotelInfo?.bankQrImage || '/qr_code.jpg'} alt="Payment QR" style={{ width: '140px', height: '140px', objectFit: 'contain', display: 'block' }} />
              </div>
              <div style={{ fontSize: '0.76rem', color: '#b45309', marginTop: '6px', fontWeight: 600 }}>
                💡 ເມື່ອລູກຄ້າໂອນເງິນແລ້ວ ພຽງແຕ່ກົດປຸ່ມ <strong>"✅ ຮັບເງິນແລ້ວ (ຢືນຢັນ)"</strong> ຢູ່ໜ້າຕາຕະລາງ ເພື່ອປ່ຽນສະຖານະເປັນຈອງແລ້ວ!
              </div>
            </div>
          )}
          <PrintReceipt
            booking={completedReceipt.booking}
            room={completedReceipt.room}
            type={completedReceipt.type}
            paidAmount={completedReceipt.paidAmount}
            payMethod={completedReceipt.payMethod}
          />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>✅ ສຳເລັດ / Close</button>
          <button
            type="button"
            className="btn"
            style={{ background: '#d96528', color: '#fff', fontWeight: 700 }}
            onClick={() => setShowRegForm(true)}
          >
            📱 ຟອມລົງທະບຽນ & ເຊັນຊື່ (iPad)
          </button>
          <button type="button" className="btn btn-primary btn-lg" onClick={() => window.print()}>
            🖨️ ພິມໃບບິນ / Print
          </button>
        </div>
      </>
    );
  }

  const nationalities = ['ລາວ', 'ໄທ', 'ຈີນ', 'ຫວຽດນາມ', 'ເກົາຫຼີ', 'ຍີ່ປຸ່ນ', 'ຝຣັ່ງ', 'ອາເມຣິກາ', 'ອື່ນໆ'];

  const channels = [
    { key: 'walkin', label: '🚶 Walk-in (ໜ້າເຄົາເຕີ)' },
    { key: 'online', label: '🌐 ລູກຄ້າຈອງອອນລາຍ' },
    { key: 'phone', label: '📞 ໂທລະສັບ / WhatsApp' },
    { key: 'facebook', label: '📱 Facebook / Line' },
    { key: 'agoda', label: '🏨 Agoda / Booking.com' },
  ];

  return (
    <>
      <div className="modal-header">
        <div>
          {onBack && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBack} style={{ marginRight: '8px' }}>
              ← ກັບ
            </button>
          )}
          <span className="modal-title">
            {isEditing
              ? `✏️ ແກ້ໄຂການຈອງ (${bookingToEdit.id})`
              : (isDirectCheckIn ? '💵 ຄິດເງິນ & ເຂົ້າພັກທັນທີ' : '📋 ຈອງຫ້ອງໃໝ່')}
          </span>
        </div>
        <button type="button" className="modal-close" onClick={onClose}>✕</button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="modal-body" style={{ display: 'grid', gap: '0', maxHeight: '72vh', overflowY: 'auto' }}>

          {/* Mode Selector (only when creating new booking) */}
          {!isEditing && (
            <div style={{ marginBottom: '16px' }}>
              <div style={{
                background: 'var(--bg-elevated)',
                padding: '8px 10px',
                borderRadius: 'var(--radius)',
                border: '1px solid var(--border)',
                marginBottom: '10px',
                display: 'flex',
                gap: '8px',
                flexWrap: 'wrap'
              }}>
                <button
                  type="button"
                  className={`btn ${bookingMode === 'pending' ? 'btn-warning' : 'btn-ghost'}`}
                  style={{
                    flex: 1, padding: '8px 6px', fontSize: '0.82rem', fontWeight: 800,
                    background: bookingMode === 'pending' ? '#fef3c7' : 'transparent',
                    color: bookingMode === 'pending' ? '#b45309' : 'inherit',
                    border: bookingMode === 'pending' ? '2px solid #f59e0b' : '1px solid var(--border)',
                  }}
                  onClick={() => setBookingMode('pending')}
                >
                  🟡 ລໍຖ້າລູກຄ້າໂອນເງິນ (Pending)
                </button>
                <button
                  type="button"
                  className={`btn ${bookingMode === 'booked' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{
                    flex: 1, padding: '8px 6px', fontSize: '0.82rem', fontWeight: 700,
                    border: bookingMode === 'booked' ? '2px solid var(--primary)' : '1px solid var(--border)',
                  }}
                  onClick={() => setBookingMode('booked')}
                >
                  📋 ຈອງສຳເລັດ (ຮັບເງິນແລ້ວ)
                </button>
                <button
                  type="button"
                  className={`btn ${bookingMode === 'direct_checkin' ? 'btn-success' : 'btn-ghost'}`}
                  style={{
                    flex: 1, padding: '8px 6px', fontSize: '0.82rem', fontWeight: 700,
                    border: bookingMode === 'direct_checkin' ? '2px solid var(--success)' : '1px solid var(--border)',
                  }}
                  onClick={() => {
                    setBookingMode('direct_checkin');
                    set('deposit', totalAmount);
                  }}
                >
                  💵 ຈ່າຍເຕັມ & Check-in ເລີຍ
                </button>
              </div>

              {/* Guest Self-Entry Shortcut Button */}
              {selectedRoom && (
                <div style={{
                  background: '#eff6ff',
                  border: '1.5px solid #93c5fd',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '1.25rem' }}>📱</span>
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#1e40af' }}>
                        ຕ້ອງການໃຫ້ລູກຄ້າປ້ອນຂໍ້ມູນເອງບໍ?
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                        ຍື່ນໜ້າຈໍ/iPad ໃຫ້ລູກຄ້າກອກ ຫຼື ໃຫ້ລູກຄ້າສະແກນ QR ດ້ວຍມືຖື
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{
                      background: 'linear-gradient(135deg, #1d4ed8, #2563eb)',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      padding: '6px 12px',
                      border: 'none',
                      borderRadius: '8px',
                      boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                    onClick={() => setShowSelfEntryModal(true)}
                  >
                    📱 ໃຫ້ລູກຄ້າປ້ອນຂໍ້ມູນເອງ (QR / ແທັບເລັດ)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Step 1: ວັນທີ & ເລືອກຫ້ອງ */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{
              fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary)',
              textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px'
            }}>📅 1. ເລືອກວັນທີ & ຫ້ອງພັກ</div>

            <div className="form-row">
              <div className="form-group" style={{ marginBottom: '10px' }}>
                <label className="form-label">ວັນເຂົ້າ (Check-in) <span className="required">*</span></label>
                <input className="form-input" type="date" value={form.checkIn}
                  onChange={e => set('checkIn', e.target.value)} />
                {errors.checkIn && <div className="form-error">{errors.checkIn}</div>}
              </div>
              <div className="form-group" style={{ marginBottom: '10px' }}>
                <label className="form-label">ວັນອອກ (Check-out) <span className="required">*</span></label>
                <input className="form-input" type="date" value={form.checkOut}
                  min={form.checkIn ? addDays(form.checkIn, 1) : today}
                  onChange={e => set('checkOut', e.target.value)} />
                {errors.checkOut && <div className="form-error">{errors.checkOut}</div>}
              </div>
            </div>

            {/* Quick Nights Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '14px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginRight: '4px' }}>ຈຳນວນຄືນດ່ວນ:</span>
              {[1, 2, 3, 5, 7].map(n => (
                <button
                  key={n}
                  type="button"
                  className={`btn btn-sm ${nights === n ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                  onClick={() => setNightsPreset(n)}
                >
                  {n} ຄືນ
                </button>
              ))}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">
                  ຫ້ອງພັກ <span className="required">*</span>{' '}
                  <span style={{ fontSize: '0.72rem', color: 'var(--success)', fontWeight: 600 }}>
                    (ວ່າງ {availableCount} ຫ້ອງ)
                  </span>
                </label>
                <select
                  className="form-select"
                  value={form.roomId}
                  onChange={e => set('roomId', e.target.value)}
                >
                  <option value="">— ເລືອກຫ້ອງ —</option>
                  <optgroup label={`🟢 ຫ້ອງວ່າງໃນຊ່ວງວັນທີນີ້ (${availableCount} ຫ້ອງ)`}>
                    {roomOptions.filter(r => r.isAvailableForDates).map(r => (
                      <option key={r.id} value={r.id}>
                        ຫ້ອງ {r.number} — {ROOM_TYPES[r.type]} ({formatCurrency(r.price)}/ຄືນ)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="🔴 ບໍ່ວ່າງ (ມີການຈອງຊ້ອນ ຫຼື ສ້ອມແປງ)">
                    {roomOptions.filter(r => !r.isAvailableForDates).map(r => (
                      <option key={r.id} value={r.id} disabled>
                        ຫ້ອງ {r.number} — {ROOM_TYPES[r.type]} (⛔ ບໍ່ວ່າງ)
                      </option>
                    ))}
                  </optgroup>
                </select>
                {errors.roomId && <div className="form-error">{errors.roomId}</div>}
              </div>
              <div className="form-group">
                <label className="form-label">
                  {allSelectedRooms.length > 1 ? `ລາຄາລວມທັງໝົດ (${allSelectedRooms.length} ຫ້ອງ)` : 'ລາຄາ/ຄືນ'}
                </label>
                <input className="form-input" value={formatCurrency(allSelectedRooms.length > 1 ? roomTotal : (selectedRoom?.price || 0))} readOnly
                  style={{ opacity: 0.85, fontWeight: allSelectedRooms.length > 1 ? 800 : 600, color: allSelectedRooms.length > 1 ? '#183D2D' : 'inherit' }} />
              </div>
            </div>

            {!isEditing && (
              <div style={{ marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: isMultiRoom ? '#1e40af' : '#183D2D',
                      background: isMultiRoom ? '#eff6ff' : '#ecfdf5',
                      border: isMultiRoom ? '1.5px solid #93c5fd' : '1px solid #86efac',
                      padding: '5px 12px',
                      borderRadius: '8px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                    onClick={() => setIsMultiRoom(v => !v)}
                  >
                    <span>🏨</span>
                    <span>{isMultiRoom ? '▾ ປິດການເລືອກຫຼາຍຫ້ອງ' : '➕ ເລືອກຈອງຫຼາຍຫ້ອງພ້ອມກັນ (ກຸ່ມ)'}</span>
                  </button>
                  {isMultiRoom && allSelectedRooms.length > 1 && (
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#15803d' }}>
                      ✅ ເລືອກແລ້ວ {allSelectedRooms.length} ຫ້ອງ ({allSelectedRooms.map(r => r.number).join(', ')})
                    </span>
                  )}
                </div>

                {isMultiRoom && (
                  <div style={{
                    marginTop: '8px',
                    padding: '12px 14px',
                    background: '#f8fafc',
                    border: '1.5px solid #cbd5e1',
                    borderRadius: '10px',
                  }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#1e40af', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                      <span>🏨 ຕິກເລືອກຫ້ອງເພີ່ມເຕີມໃນຊຸດຈອງດຽວກັນ (ວ່າງ {availableCount} ຫ້ອງ):</span>
                      <span style={{ fontSize: '0.7rem', color: '#64748b' }}>ກົດປຸ່ມເລກຫ້ອງເພື່ອເລືອກ/ຍົກເລີກ</span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {roomOptions.filter(r => r.isAvailableForDates).map(r => {
                        const isPrimary = r.id === form.roomId;
                        const isPicked = isPrimary || extraRoomIds.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              if (isPrimary) return;
                              setExtraRoomIds(prev =>
                                prev.includes(r.id) ? prev.filter(id => id !== r.id) : [...prev, r.id]
                              );
                            }}
                            style={{
                              padding: '5px 10px',
                              borderRadius: '8px',
                              border: isPicked ? '2px solid #183D2D' : '1px solid #cbd5e1',
                              background: isPicked ? '#ecfdf5' : '#fff',
                              color: isPicked ? '#183D2D' : 'var(--text-primary)',
                              fontWeight: 800,
                              fontSize: '0.8rem',
                              cursor: isPrimary ? 'default' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <span>{isPicked ? '✅' : '⚪'}</span>
                            <span>ຫ້ອງ {r.number}</span>
                            <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#b45309' }}>
                              ({formatCurrency(r.price)})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {allSelectedRooms.length > 1 && (
                      <div style={{
                        marginTop: '10px',
                        paddingTop: '8px',
                        borderTop: '1px dashed #cbd5e1',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.82rem',
                        fontWeight: 800,
                      }}>
                        <span>ລວມ {allSelectedRooms.length} ຫ້ອງ ({nights} ຄືນ):</span>
                        <span style={{ color: 'var(--primary)', fontSize: '0.96rem' }}>
                          {formatCurrency(roomTotal)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <hr className="divider" />

          {/* Step 2: ຂໍ້ມູນລູກຄ້າ */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{
              fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary)',
              textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px'
            }}>👤 2. ຂໍ້ມູນລູກຄ້າ & ຊ່ອງທາງຈອງ</div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">ຊື່ລູກຄ້າ <span className="required">*</span></label>
                <input className="form-input" placeholder="ຊື່-ນາມສະກຸນ" value={form.guestName}
                  onChange={e => set('guestName', e.target.value)} />
                {errors.guestName && <div className="form-error">{errors.guestName}</div>}
              </div>
              <div className="form-group">
                <label className="form-label">ເບີໂທ</label>
                <input className="form-input" placeholder="020 xxxx xxxx" value={form.guestPhone}
                  onChange={e => set('guestPhone', e.target.value)} type="tel" />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">🌐 ຊ່ອງທາງການຈອງ</label>
                <select
                  className="form-select"
                  value={form.bookingChannel}
                  onChange={e => set('bookingChannel', e.target.value)}
                >
                  {channels.map(c => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">👨‍💼 ພະນັກງານຜູ້ຮັບຈອງ</label>
                <select
                  className="form-select"
                  value={form.bookedByStaff}
                  onChange={e => set('bookedByStaff', e.target.value)}
                >
                  {users?.map(u => (
                    <option key={u.id} value={u.name}>{u.name} ({u.role})</option>
                  ))}
                  <option value="ລູກຄ້າຈອງເອງ (Online)">🌐 ລູກຄ້າຈອງເອງ (Online)</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">ສັນຊາດ</label>
                <select className="form-select" value={form.guestNationality}
                  onChange={e => set('guestNationality', e.target.value)}>
                  {nationalities.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">ຈຳນວນຜູ້ເຂົ້າພັກ</label>
                <input className="form-input" type="number" min="1" max="10" value={form.guestCount}
                  onChange={e => set('guestCount', e.target.value)} />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">🪪 ເລກບັດ / ພາສປອດ (ID / Passport)</label>
                <input className="form-input" placeholder="PA0209560..." value={form.passportNo}
                  onChange={e => set('passportNo', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">🎂 ວັນເດືອນປີເກີດ</label>
                <input className="form-input" type="date" value={form.dob}
                  onChange={e => set('dob', e.target.value)} />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">📧 Email</label>
                <input className="form-input" type="email" placeholder="name@email.com" value={form.email}
                  onChange={e => set('email', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">📍 ທີ່ຢູ່ / ແຂວງ</label>
                <input className="form-input" placeholder="ບ້ານ / ເມືອງ / ແຂວງ..." value={form.address}
                  onChange={e => set('address', e.target.value)} />
              </div>
            </div>
          </div>

          <hr className="divider" />

          {/* Step 3: ການຊຳລະເງິນ */}
          <div style={{ marginBottom: '10px' }}>
            <div style={{
              fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary)',
              textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px'
            }}>💰 3. ການຊຳລະເງິນ & ຄິດໄລ່ຍອດ</div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">ສ່ວນຫຼຸດ (₭)</label>
                <input className="form-input" type="number" min="0" value={form.discount}
                  onChange={e => set('discount', e.target.value)} placeholder="0" />
              </div>
              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label className="form-label" style={{ margin: 0 }}>ເງິນມັດຈຳ / ຊຳລະແລ້ວ (₭)</label>
                  {!isDirectCheckIn && (
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ fontSize: '0.7rem', padding: '2px 6px' }} onClick={() => handleDepositPreset(100)}>100%</button>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ fontSize: '0.7rem', padding: '2px 6px' }} onClick={() => handleDepositPreset(50)}>50%</button>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ fontSize: '0.7rem', padding: '2px 6px' }} onClick={() => handleDepositPreset(0)}>0</button>
                    </div>
                  )}
                </div>
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  value={isDirectCheckIn ? totalAmount : form.deposit}
                  disabled={isDirectCheckIn}
                  onChange={e => set('deposit', e.target.value)}
                  placeholder="0"
                />
                {errors.deposit && <div className="form-error">{errors.deposit}</div>}
              </div>
            </div>

            <div className="calc-box" style={{ marginBottom: '16px' }}>
              <div className="calc-row">
                <span>{quote.hasAdjustment ? `${nights} ຄືນ (ລາຄາຕາມລະດູການ)` : `${formatCurrency(selectedRoom?.price || 0)} × ${nights} ຄືນ`}</span>
                <span style={{ fontWeight: 600 }}>{formatCurrency(roomTotal)}</span>
              </div>
              {Number(form.discount) > 0 && (
                <div className="calc-row" style={{ color: 'var(--success)' }}>
                  <span>ສ່ວນຫຼຸດ</span>
                  <span>−{formatCurrency(Number(form.discount))}</span>
                </div>
              )}
              <div className="calc-row calc-row-total">
                <span>ຍອດລວມ</span>
                <span>{formatCurrency(totalAmount)}</span>
              </div>
              <div className="calc-row calc-row-deposit">
                <span>{isDirectCheckIn ? 'ຊຳລະເຕັມຈຳນວນ' : 'ເງິນມັດຈຳ'}</span>
                <span>−{formatCurrency(isDirectCheckIn ? totalAmount : Number(form.deposit))}</span>
              </div>
              <div className="calc-row calc-row-remaining">
                <span>ຍອດຄ້າງຈ່າຍ</span>
                <span>{formatCurrency(isDirectCheckIn ? 0 : remainingAmount)}</span>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">ຊ່ອງທາງຈ່າຍເງິນ</label>
              <div className="payment-options">
                {[
                  { key: 'cash', icon: '💵', label: 'ເງິນສົດ' },
                  { key: 'transfer', icon: '🏦', label: 'ໂອນເງິນ' },
                  { key: 'qr', icon: '📱', label: 'BCEL One QR' },
                  { key: 'card', icon: '💳', label: 'ບັດ' },
                ].map(m => (
                  <div
                    key={m.key}
                    className={`payment-option ${form.paymentMethod === m.key ? 'selected' : ''}`}
                    onClick={() => set('paymentMethod', m.key)}
                  >
                    <span className="payment-option-icon">{m.icon}</span>
                    <span className="payment-option-label">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">ໝາຍເຫດ</label>
              <textarea className="form-textarea" placeholder="ໝາຍເຫດເພີ່ມເຕີມ..." value={form.notes}
                onChange={e => set('notes', e.target.value)} rows={2} />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isSubmitting}>ຍົກເລີກ</button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={`btn ${isDirectCheckIn ? 'btn-success' : (bookingMode === 'pending' ? 'btn-warning' : 'btn-primary')} btn-lg`}
            style={{ fontWeight: 800, opacity: isSubmitting ? 0.7 : 1, cursor: isSubmitting ? 'not-allowed' : 'pointer' }}
          >
            {isSubmitting
              ? '⏳ ກຳລັງບັນທຶກ...'
              : (isEditing
                  ? '💾 ບັນທຶກການແກ້ໄຂ'
                  : (isDirectCheckIn
                      ? '💵 ຄິດເງິນ & ຢືນຢັນເຂົ້າພັກ'
                      : (bookingMode === 'pending'
                          ? '🟡 ບັນທຶກການຈອງ (ລໍຖ້າລູກຄ້າໂອນເງິນ)'
                          : '✅ ຢືນຢັນການຈອງ (ຮັບເງິນແລ້ວ)')))}
          </button>
        </div>
      </form>

      {/* Guest Self-Entry Modal */}
      {showSelfEntryModal && (
        <GuestSelfEntryModal
          key={`${selectedRoom?.id || 'room'}-${selectedRoom?.number || ''}-${form.checkIn}-${form.checkOut}`}
          room={selectedRoom}
          allRooms={allSelectedRooms}
          checkIn={form.checkIn}
          checkOut={form.checkOut}
          nights={nights}
          totalAmount={totalAmount}
          onClose={() => setShowSelfEntryModal(false)}
          onBookingCreated={(newBk) => {
            setShowSelfEntryModal(false);
            onClose();
          }}
        />
      )}
    </>
  );
}

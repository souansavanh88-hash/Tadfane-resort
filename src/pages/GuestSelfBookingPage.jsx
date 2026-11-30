import { useState, useMemo, useEffect } from 'react';
import { useHotel } from '../context/HotelContext';
import {
  ROOM_TYPES, formatCurrency, formatDate, todayStr, addDays, BLOCKING_STATUSES
} from '../data/initialData';

export default function GuestSelfBookingPage({ onGoHome, searchParamsString }) {
  const { rooms, bookings, submitOnlineBooking, submitOnlineMultiBooking, hotelInfo, isRoomAvailableForDates } = useHotel();
  const searchParams = useMemo(() => {
    return new URLSearchParams(searchParamsString || (typeof window !== 'undefined' ? window.location.search : ''));
  }, [searchParamsString]);

  const isNewScan = searchParams.get('new') === '1' || searchParams.get('fresh') === '1';

  const roomId = searchParams.get('roomId') || '';
  const roomIdsParam = searchParams.get('roomIds') || roomId;
  const initialCheckIn = searchParams.get('checkIn') || todayStr();
  const initialCheckOut = searchParams.get('checkOut') || addDays(initialCheckIn, 1);

  // Helper to find room by either document ID (e.g. "101") or room number (e.g. "1A")
  const findRoom = (idOrNum) => {
    if (!idOrNum || !rooms || rooms.length === 0) return null;
    const clean = String(idOrNum).trim().toLowerCase();
    return rooms.find(r =>
      String(r.id).trim().toLowerCase() === clean ||
      String(r.number).trim().toLowerCase() === clean
    ) || null;
  };

  const paramPrice = Number(searchParams.get('price')) || 630000;
  const paramType = searchParams.get('type') || 'standard';

  const fallbackRoom = useMemo(() => {
    if (!roomId) return null;
    return {
      id: roomId,
      number: roomId,
      type: paramType,
      price: paramPrice,
      capacity: 2,
    };
  }, [roomId, paramType, paramPrice]);

  const selectedRooms = useMemo(() => {
    const raw = roomIdsParam || roomId || '';
    const ids = raw.split(',').map(s => s.trim()).filter(Boolean);
    if (ids.length > 0) {
      return ids.map(id => {
        const found = findRoom(id);
        if (found) return found;
        return {
          id,
          number: id,
          type: paramType,
          price: Math.round(paramPrice / Math.max(1, ids.length)) || 630000,
          capacity: 2,
        };
      });
    }
    return fallbackRoom ? [fallbackRoom] : [];
  }, [rooms, roomIdsParam, roomId, fallbackRoom, paramType, paramPrice]);

  // Optional manual override when guest taps "➕ ຈອງຫ້ອງຕໍ່ໄປ"
  const [overrideRoom, setOverrideRoom] = useState(null);
  const [showRoomPicker, setShowRoomPicker] = useState(false);

  // Target room: strictly matched by ID or room number (never silently defaults to room 1A)
  const targetRoom = useMemo(() => {
    if (overrideRoom) return overrideRoom;
    if (selectedRooms.length > 0) return selectedRooms[0];
    if (roomId) {
      const found = findRoom(roomId);
      if (found) return found;
      return fallbackRoom;
    }
    return fallbackRoom || (rooms && rooms.length > 0 ? rooms[0] : null);
  }, [overrideRoom, selectedRooms, roomId, rooms, fallbackRoom]);

  const sid = searchParams.get('sid') || '';

  // Storage key is unique per session token (so every generated QR code is completely independent)
  const storageKey = useMemo(() => {
    if (sid) return `tadfane_self_book_sid_${sid}`;
    const keyId = targetRoom?.number || targetRoom?.id || roomId || 'room';
    return `tadfane_self_book_${keyId}_${initialCheckIn}`;
  }, [sid, targetRoom, roomId, initialCheckIn]);

  const [completedBooking, setCompletedBooking] = useState(null);
  const [form, setForm] = useState({
    guestName: '',
    guestPhone: '',
    guestNationality: 'ລາວ',
    passportNo: '',
    notes: '',
  });

  // Re-sync with localStorage whenever storageKey changes (e.g. when scanning a new room)
  useEffect(() => {
    if (!storageKey) return;
    // When opened via fresh QR code from cashier (&new=1), always start clean with empty form
    if (isNewScan) {
      try {
        localStorage.removeItem(storageKey);
        localStorage.removeItem('tadfane_last_guest_profile');
      } catch {}
      setCompletedBooking(null);
      setForm({
        guestName: '',
        guestPhone: '',
        guestNationality: 'ລາວ',
        passportNo: '',
        notes: '',
      });
      return;
    }
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setCompletedBooking(parsed?.booking || parsed || null);
        if (parsed?.form) {
          setForm(parsed.form);
        }
      } else {
        setCompletedBooking(null);
        setForm({
          guestName: '',
          guestPhone: '',
          guestNationality: 'ລາວ',
          passportNo: '',
          notes: '',
        });
      }
    } catch (e) {
      console.warn('Failed to parse saved booking', e);
      setCompletedBooking(null);
    }
  }, [storageKey, isNewScan]);

  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Nights calculation
  const nights = useMemo(() => {
    if (!initialCheckIn || !initialCheckOut) return 1;
    const d1 = new Date(initialCheckIn);
    const d2 = new Date(initialCheckOut);
    const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 1;
  }, [initialCheckIn, initialCheckOut]);

  // Total amount
  const totalAmount = useMemo(() => {
    if (selectedRooms.length > 0 && !overrideRoom) {
      return selectedRooms.reduce((sum, r) => sum + (Number(r.price || 0) * nights), 0);
    }
    return Number(targetRoom?.price || 0) * nights;
  }, [selectedRooms, targetRoom, nights, overrideRoom]);

  // Live booking from hotelContext bookings list (updates dynamically if cashier accepts payment)
  const liveBooking = useMemo(() => {
    if (!completedBooking?.id || !bookings) return completedBooking;
    const found = bookings.find(b => b.id === completedBooking.id);
    return found || completedBooking;
  }, [completedBooking, bookings]);

  // Check if room is available
  const isAvailable = useMemo(() => {
    if (!targetRoom) return false;
    if (isRoomAvailableForDates) {
      return isRoomAvailableForDates(targetRoom.id, initialCheckIn, initialCheckOut);
    }
    return true;
  }, [targetRoom, isRoomAvailableForDates, initialCheckIn, initialCheckOut]);

  // Other available rooms for the next booking
  const availableRoomsForNext = useMemo(() => {
    if (!rooms || rooms.length === 0) return [];
    return rooms.filter(r => {
      if (targetRoom && (r.id === targetRoom.id || r.number === targetRoom.number)) return false;
      return isRoomAvailableForDates ? isRoomAvailableForDates(r.id, initialCheckIn, initialCheckOut) : true;
    });
  }, [rooms, targetRoom, isRoomAvailableForDates, initialCheckIn, initialCheckOut]);

  // Check if there is an existing booking in the system for this room & dates
  const existingBooking = useMemo(() => {
    if (!targetRoom || !bookings) return null;
    const blockList = BLOCKING_STATUSES || ['pending', 'booked', 'checked_in'];
    return bookings.find(b =>
      (b.roomId === targetRoom.id || String(b.roomNumber).toLowerCase() === String(targetRoom.number).toLowerCase()) &&
      blockList.includes(b.status) &&
      b.checkIn < initialCheckOut &&
      b.checkOut > initialCheckIn
    ) || null;
  }, [targetRoom, bookings, initialCheckIn, initialCheckOut]);

  // Whether room is locked/taken by an existing reservation (and not the current user's local booking)
  const isLockedByOther = Boolean(
    existingBooking && (!completedBooking || existingBooking.id !== completedBooking.id)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.guestName.trim()) errs.guestName = 'ກະລຸນາໃສ່ຊື່ ແລະ ນາມສະກຸນ';
    if (!form.guestPhone.trim()) errs.guestPhone = 'ກະລຸນາໃສ່ເບີໂທລະສັບຕິດຕໍ່';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    if (!targetRoom) {
      alert('ບໍ່ພົບຂໍ້ມູນຫ້ອງພັກ');
      return;
    }

    if (!isAvailable) {
      alert('ຂໍອະໄພ ຫ້ອງນີ້ມີການຈອງແລ້ວໃນຊ່ວງວັນທີທີ່ທ່ານເລືອກ');
      return;
    }

    setSubmitting(true);
    try {
      const isMulti = selectedRooms.length > 1 && !overrideRoom;
      const roomsToBook = isMulti ? selectedRooms : [targetRoom];
      const groupId = isMulti ? `GRP-${Date.now().toString(36).toUpperCase()}` : null;
      const groupRoomsMeta = isMulti ? roomsToBook.map(r => ({
        roomId: r.id,
        number: r.number,
        type: r.type,
        price: r.price,
        subtotal: Number(r.price || 0) * nights,
      })) : null;

      const payloads = roomsToBook.map(rm => ({
        roomId: rm.id,
        checkIn: initialCheckIn,
        checkOut: initialCheckOut,
        guestName: form.guestName.trim(),
        guestPhone: form.guestPhone.trim(),
        guestNationality: form.guestNationality,
        passportNo: form.passportNo.trim().toUpperCase(),
        notes: form.notes.trim(),
        guestCount: 2,
        paymentMethod: 'transfer',
        ...(isMulti ? {
          groupId,
          groupRooms: groupRoomsMeta,
          groupTotalAmount: totalAmount,
          groupRemainingAmount: totalAmount,
        } : {}),
      }));

      const results = (isMulti && submitOnlineMultiBooking)
        ? await submitOnlineMultiBooking(payloads)
        : await Promise.all(payloads.map(p => submitOnlineBooking(p)));
      const primaryRes = results[0] || null;

      const finalCompleted = {
        ...(primaryRes || {}),
        ...(isMulti ? {
          groupId,
          groupRooms: groupRoomsMeta,
          groupTotalAmount: totalAmount,
          groupRemainingAmount: totalAmount,
        } : {}),
      };

      // Save to localStorage under this room's specific key
      try {
        localStorage.setItem(storageKey, JSON.stringify({ booking: finalCompleted, form }));
      } catch (err) {
        console.warn('Failed to save booking to localStorage', err);
      }

      setCompletedBooking(finalCompleted);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      alert(`ຂໍອະໄພ: ${err.message || 'ເກີດຂໍ້ຜິດພາດໃນການຈອງ'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleNotifyWhatsApp = (bk = liveBooking) => {
    const wa = (hotelInfo?.whatsapp || '8562099999999').replace(/[^0-9]/g, '');
    const rmNum = bk?.groupRooms?.length > 1
      ? `${bk.groupRooms.map(g => g.number).join(', ')} (${bk.groupRooms.length} ຫ້ອງ)`
      : (selectedRooms.length > 1 && !overrideRoom
          ? `${selectedRooms.map(r => r.number).join(', ')} (${selectedRooms.length} ຫ້ອງ)`
          : (targetRoom?.number || ''));
    const gName = bk?.guestName || form.guestName;
    const bkId = bk?.id || '';
    const amt = formatCurrency(bk?.groupTotalAmount || bk?.totalAmount || totalAmount);
    const msg = `ສະບາຍດີ! ຂ້າພະເຈົ້າໄດ້ຈອງຫ້ອງພັກຜ່ານລະບົບອອນລາຍ:\n- ລະຫັດການຈອງ: ${bkId}\n- ຫ້ອງ: ${rmNum}\n- ຊື່: ${gName}\n- ວັນທີ: ${formatDate(initialCheckIn)} ຫາ ${formatDate(initialCheckOut)}\n- ຍອດໂອນ: ${amt}\n(ພ້ອມແນບຫຼັກຖານການໂອນເງິນ)`;
    window.open(`https://api.whatsapp.com/send?phone=${wa}&text=${encodeURIComponent(msg)}`, '_blank');
  };

  // If no room is identified and rooms catalog is still loading
  if (!targetRoom && (!rooms || rooms.length === 0)) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#F9F6F0',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}>
        <div style={{ textAlign: 'center', color: '#183D2D', fontWeight: 800 }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '10px' }}>⏳</div>
          <div style={{ fontSize: '1.1rem' }}>ກຳລັງໂຫຼດຂໍ້ມູນຫ້ອງພັກ...</div>
        </div>
      </div>
    );
  }

  // If room parameter was passed but no room matched
  if (!targetRoom) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#F9F6F0',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '16px',
      }}>
        <div style={{
          textAlign: 'center',
          background: '#ffffff',
          borderRadius: '16px',
          padding: '28px 20px',
          maxWidth: '420px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
          border: '1px solid #e2e8f0',
        }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>🏨</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#183D2D', marginBottom: '8px' }}>
            ບໍ່ພົບຂໍ້ມູນຫ້ອງພັກ ({roomId || 'ບໍ່ໄດ້ລະບຸເລກຫ້ອງ'})
          </div>
          <div style={{ fontSize: '0.84rem', color: '#64748b', lineHeight: 1.6 }}>
            ກະລຸນາກວດສອບ QR Code ຫຼື ຕິດຕໍ່ພະນັກງານຣີສອດເພື່ອຮັບ QR Code ຫ້ອງພັກທີ່ຖືກຕ້ອງ.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(180deg, #F9F6F0 0%, #FFFFFF 100%)',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      padding: '16px',
    }}>
      <div style={{ maxWidth: '520px', margin: '0 auto' }}>
        {/* Top Resort Header */}
        <div style={{
          textAlign: 'center',
          padding: '18px 0 14px',
        }}>
          <div style={{
            fontSize: '1.45rem',
            fontWeight: 900,
            color: '#183D2D',
            letterSpacing: '0.5px',
          }}>
            🌿 ຣີສອດ ຕາດຟານ (Tad Fane Resort)
          </div>
          <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '2px' }}>
            ລະບົບລົງທະບຽນຈອງຫ້ອງພັກອອນລາຍ
          </div>
        </div>

        {/* 1. SUCCESS & PAYMENT SCREEN (When user has completed booking for THIS room) */}
        {completedBooking ? (
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: liveBooking?.status === 'booked' ? '2px solid #22c55e' : '1.5px solid #86efac',
            padding: '24px 20px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
            textAlign: 'center',
          }}>
            <div style={{
              width: '68px', height: '68px',
              background: liveBooking?.status === 'booked' ? '#dcfce7' : '#fef9c3',
              color: liveBooking?.status === 'booked' ? '#15803d' : '#854d0e',
              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '2.2rem', margin: '0 auto 14px',
              border: liveBooking?.status === 'booked' ? '2px solid #86efac' : '2px solid #fde047',
            }}>
              {liveBooking?.status === 'booked' ? '✓' : '⏳'}
            </div>

            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#183D2D', marginBottom: '4px' }}>
              {liveBooking?.status === 'booked' ? 'ຢືນຢັນການຈອງສຳເລັດແລ້ວ!' : 'ສົ່ງຂໍ້ມູນການຈອງສຳເລັດແລ້ວ!'}
            </div>

            <div style={{ marginBottom: '14px' }}>
              {liveBooking?.status === 'booked' ? (
                <span style={{
                  display: 'inline-block',
                  background: '#dcfce7',
                  color: '#15803d',
                  padding: '4px 12px',
                  borderRadius: '20px',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                }}>
                  ✅ ຮັບເງິນ ແລະ ຢືນຢັນການຈອງແລ້ວ (Booked)
                </span>
              ) : (
                <span style={{
                  display: 'inline-block',
                  background: '#fef3c7',
                  color: '#b45309',
                  padding: '4px 12px',
                  borderRadius: '20px',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                }}>
                  🟡 ລໍຖ້າກວດສອບການໂອນເງິນ (Pending)
                </span>
              )}
            </div>

            <div style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '18px' }}>
              ລະຫັດການຈອງຂອງທ່ານ: <strong style={{ color: '#b45309', fontSize: '1.1rem', fontFamily: 'monospace' }}>{liveBooking.id}</strong>
            </div>

            {/* Room Summary */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '12px 14px',
              textAlign: 'left',
              fontSize: '0.82rem',
              lineHeight: 1.6,
              marginBottom: '18px',
            }}>
              <div>
                🏨 <strong>ຫ້ອງພັກ:</strong> {liveBooking?.groupRooms?.length > 1
                  ? `ຫ້ອງ ${liveBooking.groupRooms.map(g => g.number).join(', ')} (${liveBooking.groupRooms.length} ຫ້ອງ)`
                  : (selectedRooms.length > 1 && !overrideRoom
                      ? `ຫ້ອງ ${selectedRooms.map(r => r.number).join(', ')} (${selectedRooms.length} ຫ້ອງ)`
                      : `ຫ້ອງ ${targetRoom?.number} (${ROOM_TYPES[targetRoom?.type] || targetRoom?.type})`)}
              </div>
              <div>📅 <strong>ວັນເຂົ້າພັກ:</strong> {formatDate(initialCheckIn)} ຫາ {formatDate(initialCheckOut)} ({nights} ຄືນ)</div>
              <div>👤 <strong>ຊື່ຜູ້ຈອງ:</strong> {liveBooking.guestName || form.guestName} ({liveBooking.guestPhone || form.guestPhone})</div>
              <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '6px', marginTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700 }}>ຍອດເງິນທີ່ຕ້ອງຊຳລະ:</span>
                <span style={{ fontSize: '1.15rem', fontWeight: 800, color: '#15803d' }}>
                  {formatCurrency(liveBooking.groupTotalAmount || liveBooking.totalAmount || totalAmount)}
                </span>
              </div>
            </div>

            {/* If still pending, show BCEL QR Code */}
            {liveBooking?.status !== 'booked' && (
              <div style={{
                background: '#eff6ff',
                border: '2px solid #3b82f6',
                borderRadius: '14px',
                padding: '16px',
                marginBottom: '18px',
              }}>
                <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#1e40af', marginBottom: '4px' }}>
                  💳 ສະແກນ QR ໂອນເງິນຜ່ານ BCEL One
                </div>
                <div style={{ fontSize: '0.78rem', color: '#475569', marginBottom: '12px' }}>
                  ກະລຸນາບັນທຶກຮູບ ຫຼື ສະແກນ QR ດ້ານລຸ່ມນີ້ເພື່ອໂອນເງິນ
                </div>

                <div style={{ display: 'inline-block', background: '#fff', padding: '10px', borderRadius: '10px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', marginBottom: '12px' }}>
                  <img
                    src="/qr_code.jpg"
                    alt="BCEL One QR Code"
                    style={{ width: '200px', height: '200px', objectFit: 'contain', display: 'block' }}
                  />
                </div>

                <div style={{ fontSize: '0.82rem', color: '#1e293b', textAlign: 'left', lineHeight: 1.7, background: '#fff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                  <div>🏦 <strong>ທະນາຄານ:</strong> ທະນາຄານການຄ້າຕ່າງປະເທດລາວ (BCEL)</div>
                  <div>👤 <strong>ຊື່ບັນຊີ:</strong> ຣີສອດ ຕາດຟານ (Tad Fane Resort)</div>
                  <div>🔢 <strong>ເລກບັນຊີ:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#1d4ed8' }}>160-12-00-01234567-001</span></div>
                </div>
              </div>
            )}

            {liveBooking?.status === 'booked' ? (
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #86efac',
                borderRadius: '10px',
                padding: '14px',
                fontSize: '0.85rem',
                color: '#166534',
                lineHeight: 1.6,
                marginBottom: '18px',
              }}>
                🎉 <strong>ຂອບໃຈຫຼາຍໆ!</strong> ທາງຣີສອດໄດ້ກວດສອບຍອດໂອນ ແລະ ຢືນຢັນຫ້ອງພັກຂອງທ່ານຮຽບຮ້ອຍແລ້ວ. ຍິນດີຕ້ອນຮັບສູ່ ຣີສອດ ຕາດຟານ!
              </div>
            ) : (
              <div style={{
                background: '#fef3c7',
                border: '1px solid #fcd34d',
                borderRadius: '8px',
                padding: '10px 12px',
                fontSize: '0.78rem',
                color: '#92400e',
                lineHeight: 1.5,
                marginBottom: '18px',
              }}>
                ⏳ <strong>ໝາຍເຫດ:</strong> ຫຼັງຈາກໂອນເງິນສຳເລັດແລ້ວ ກະລຸນາກົດປຸ່ມສີຂຽວດ້ານລຸ່ມ ເພື່ອສົ່ງຫຼັກຖານໂອນເງິນຫາຣີສອດຜ່ານ WhatsApp ເພື່ອຢືນຢັນຫ້ອງພັກ.
              </div>
            )}

            <button
              type="button"
              className="btn btn-lg"
              style={{
                width: '100%',
                background: '#25D366',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.95rem',
                padding: '13px',
                border: 'none',
                borderRadius: '10px',
                marginBottom: '10px',
                boxShadow: '0 4px 12px rgba(37, 211, 102, 0.3)',
              }}
              onClick={() => handleNotifyWhatsApp(liveBooking)}
            >
              💬 ສົ່ງຫຼັກຖານໂອນເງິນຜ່ານ WhatsApp
            </button>

            {/* BUTTON TO RE-ENTER OR ENTER A NEW BOOKING */}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{
                width: '100%',
                padding: '10px',
                fontWeight: 700,
                fontSize: '0.84rem',
                borderRadius: '10px',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                color: '#334155',
                marginBottom: '10px',
              }}
              onClick={() => {
                try {
                  if (storageKey) localStorage.removeItem(storageKey);
                  localStorage.removeItem('tadfane_last_guest_profile');
                } catch {}
                setCompletedBooking(null);
                setForm({
                  guestName: '',
                  guestPhone: '',
                  guestNationality: 'ລາວ',
                  passportNo: '',
                  notes: '',
                });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              ✍️ ປ້ອນຂໍ້ມູນໃໝ່ / ແກ້ໄຂຂໍ້ມູນ (New Entry / Edit)
            </button>

            {/* BUTTON TO BOOK NEXT / ANOTHER ROOM */}
            <button
              type="button"
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '12px',
                fontWeight: 800,
                fontSize: '0.92rem',
                borderRadius: '10px',
                background: '#183D2D',
                border: 'none',
                color: '#fff',
                boxShadow: '0 2px 8px rgba(24,61,45,0.2)',
              }}
              onClick={() => setShowRoomPicker(v => !v)}
            >
              🏨 {showRoomPicker ? '▴ ປິດລາຍການຫ້ອງ' : '➕ ຈອງຫ້ອງຕໍ່ໄປ (ຈອງຫ້ອງອື່ນເພີ່ມ)'}
            </button>

            {/* COLLAPSIBLE ROOM PICKER */}
            {showRoomPicker && (
              <div style={{
                marginTop: '14px',
                textAlign: 'left',
                background: '#f8fafc',
                padding: '14px',
                borderRadius: '12px',
                border: '1.5px solid #cbd5e1',
              }}>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#183D2D', marginBottom: '8px' }}>
                  🏨 ເລືອກຫ້ອງວ່າງທີ່ຕ້ອງການຈອງຕໍ່ໄປ ({formatDate(initialCheckIn)}):
                </div>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                  gap: '8px',
                  maxHeight: '220px',
                  overflowY: 'auto',
                }}>
                  {availableRoomsForNext.map(r => (
                    <button
                      key={r.id}
                      type="button"
                      style={{
                        background: '#fff',
                        border: '1.5px solid #86efac',
                        borderRadius: '8px',
                        padding: '10px 8px',
                        textAlign: 'center',
                        cursor: 'pointer',
                      }}
                      onClick={() => {
                        setOverrideRoom(r);
                        setCompletedBooking(null);
                        setShowRoomPicker(false);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <div style={{ fontWeight: 800, color: '#166534', fontSize: '1rem' }}>ຫ້ອງ {r.number}</div>
                      <div style={{ fontSize: '0.72rem', color: '#15803d', marginTop: '2px' }}>
                        {formatCurrency(r.price)}/ຄືນ
                      </div>
                    </button>
                  ))}
                  {availableRoomsForNext.length === 0 && (
                    <div style={{ fontSize: '0.8rem', color: '#64748b', gridColumn: '1 / -1', textAlign: 'center', padding: '12px' }}>
                      ບໍ່ມີຫ້ອງວ່າງເພີ່ມເຕີມໃນວັນທີນີ້
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : isLockedByOther ? (
          /* 2. LOCKED SCREEN: ROOM ALREADY RESERVED BY SOMEONE */
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1.5px solid #f59e0b',
            padding: '24px 20px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
            textAlign: 'center',
          }}>
            <div style={{
              width: '68px', height: '68px',
              background: '#fef3c7', color: '#b45309',
              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '2rem', margin: '0 auto 14px',
              border: '2px solid #fcd34d',
            }}>
              🔒
            </div>

            <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#183D2D', marginBottom: '6px' }}>
              ຫ້ອງພັກນີ້ມີການຈອງແລ້ວ!
            </div>

            <div style={{ marginBottom: '14px' }}>
              <span style={{
                display: 'inline-block',
                background: existingBooking?.status === 'pending' ? '#fef3c7' : '#fee2e2',
                color: existingBooking?.status === 'pending' ? '#b45309' : '#dc2626',
                padding: '4px 12px',
                borderRadius: '20px',
                fontWeight: 800,
                fontSize: '0.82rem',
              }}>
                {existingBooking?.status === 'pending' ? '🟡 ລໍຖ້າກວດສອບການໂອນເງິນ' : '🔴 ຈອງແລ້ວ / ບໍ່ວ່າງ'}
              </span>
            </div>

            {/* Room Summary */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '12px 14px',
              textAlign: 'left',
              fontSize: '0.82rem',
              lineHeight: 1.6,
              marginBottom: '18px',
            }}>
              <div>🏨 <strong>ຫ້ອງພັກ:</strong> ຫ້ອງ {targetRoom?.number} ({ROOM_TYPES[targetRoom?.type] || targetRoom?.type})</div>
              <div>📅 <strong>ວັນທີ:</strong> {formatDate(initialCheckIn)} ຫາ {formatDate(initialCheckOut)} ({nights} ຄືນ)</div>
              <div>🔢 <strong>ລະຫັດການຈອງ:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#b45309' }}>{existingBooking?.id}</span></div>
            </div>

            <div style={{
              background: '#fffbeb',
              border: '1px solid #fef08a',
              borderRadius: '10px',
              padding: '12px 14px',
              fontSize: '0.82rem',
              color: '#854d0e',
              lineHeight: 1.6,
              marginBottom: '20px',
              textAlign: 'left',
            }}>
              💡 <strong>ແຈ້ງເຕືອນ:</strong> ຫ້ອງພັກນີ້ໄດ້ຖືກບັນທຶກການຈອງໃນລະບົບແລ້ວ ເພື່ອປ້ອງກັນການຈອງຊ້ຳຊ້ອນ ລະບົບຈຶ່ງລັອກບໍ່ໃຫ້ປ້ອນຂໍ້ມູນອີກ. ຖ້າທ່ານເປັນເຈົ້າຂອງການຈອງນີ້ ແລະ ຕ້ອງການສົ່ງສະລິບ ຫຼື ຕ້ອງການສອບຖາມຫ້ອງວ່າງອື່ນ ກະລຸນາຕິດຕໍ່ຣີສອດຜ່ານ WhatsApp.
            </div>

            {/* If pending, also show QR code so the guest can pay */}
            {existingBooking?.status === 'pending' && (
              <div style={{
                background: '#eff6ff',
                border: '1px solid #93c5fd',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '18px',
              }}>
                <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#1e40af', marginBottom: '8px' }}>
                  💳 ສະແກນ QR ໂອນເງິນ (BCEL One)
                </div>
                <div style={{ display: 'inline-block', background: '#fff', padding: '8px', borderRadius: '8px', marginBottom: '8px' }}>
                  <img
                    src="/qr_code.jpg"
                    alt="BCEL One QR Code"
                    style={{ width: '170px', height: '170px', objectFit: 'contain', display: 'block' }}
                  />
                </div>
                <div style={{ fontSize: '0.78rem', color: '#1e293b', lineHeight: 1.6 }}>
                  <div>🏦 BCEL: <strong style={{ color: '#1d4ed8' }}>160-12-00-01234567-001</strong></div>
                  <div>👤 Tad Fane Resort</div>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-lg"
              style={{
                width: '100%',
                background: '#25D366',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.95rem',
                padding: '12px',
                border: 'none',
                borderRadius: '10px',
                marginBottom: '10px',
                boxShadow: '0 4px 12px rgba(37, 211, 102, 0.3)',
              }}
              onClick={() => handleNotifyWhatsApp(existingBooking)}
            >
              💬 ຕິດຕໍ່ຣີສອດຜ່ານ WhatsApp
            </button>

            {/* BUTTON TO CHOOSE ANOTHER ROOM */}
            <button
              type="button"
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '12px',
                fontWeight: 800,
                fontSize: '0.92rem',
                borderRadius: '10px',
                background: '#183D2D',
                border: 'none',
                color: '#fff',
              }}
              onClick={() => setShowRoomPicker(v => !v)}
            >
              🏨 {showRoomPicker ? '▴ ປິດລາຍການຫ້ອງ' : '➕ ເລືອກຫ້ອງວ່າງອື່ນ'}
            </button>

            {showRoomPicker && (
              <div style={{
                marginTop: '14px',
                textAlign: 'left',
                background: '#f8fafc',
                padding: '14px',
                borderRadius: '12px',
                border: '1.5px solid #cbd5e1',
              }}>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#183D2D', marginBottom: '8px' }}>
                  🏨 ເລືອກຫ້ອງວ່າງອື່ນ ({formatDate(initialCheckIn)}):
                </div>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                  gap: '8px',
                  maxHeight: '220px',
                  overflowY: 'auto',
                }}>
                  {availableRoomsForNext.map(r => (
                    <button
                      key={r.id}
                      type="button"
                      style={{
                        background: '#fff',
                        border: '1.5px solid #86efac',
                        borderRadius: '8px',
                        padding: '10px 8px',
                        textAlign: 'center',
                        cursor: 'pointer',
                      }}
                      onClick={() => {
                        setOverrideRoom(r);
                        setCompletedBooking(null);
                        setShowRoomPicker(false);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <div style={{ fontWeight: 800, color: '#166534', fontSize: '1rem' }}>ຫ້ອງ {r.number}</div>
                      <div style={{ fontSize: '0.72rem', color: '#15803d', marginTop: '2px' }}>
                        {formatCurrency(r.price)}/ຄືນ
                      </div>
                    </button>
                  ))}
                  {availableRoomsForNext.length === 0 && (
                    <div style={{ fontSize: '0.8rem', color: '#64748b', gridColumn: '1 / -1', textAlign: 'center', padding: '12px' }}>
                      ບໍ່ມີຫ້ອງວ່າງເພີ່ມເຕີມໃນວັນທີນີ້
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* 3. BOOKING INPUT FORM (Only when available and not yet submitted) */
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            border: '1px solid var(--border)',
            padding: '22px 18px',
            boxShadow: '0 6px 20px rgba(0,0,0,0.05)',
          }}>
            {/* Room info badge */}
            <div style={{
              background: '#f0fdf4',
              border: '1px solid #86efac',
              borderRadius: '12px',
              padding: '14px 16px',
              marginBottom: '20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}>
              <div>
                <div style={{ fontWeight: 900, color: '#166534', fontSize: '1.05rem' }}>
                  🏨 ຫ້ອງ: {selectedRooms.length > 1 && !overrideRoom
                    ? `${selectedRooms.map(r => r.number).join(', ')} (${selectedRooms.length} ຫ້ອງ)`
                    : targetRoom?.number}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#15803d', marginTop: '2px' }}>
                  {selectedRooms.length > 1 && !overrideRoom
                    ? `ຈອງແບບກຸ່ມ ${selectedRooms.length} ຫ້ອງ`
                    : (ROOM_TYPES[targetRoom?.type] || targetRoom?.type)} · {formatDate(initialCheckIn)} ຫາ {formatDate(initialCheckOut)} ({nights} ຄືນ)
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>ຍອດລວມ:</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#15803d' }}>
                  {formatCurrency(totalAmount)}
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#183D2D', marginBottom: '12px' }}>
                ✍️ ກະລຸນາປ້ອນຂໍ້ມູນເພື່ອຈອງຫ້ອງພັກ:
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label className="form-label" style={{ fontWeight: 700 }}>
                  ຊື່ ແລະ ນາມສະກຸນ (Full Name) <span className="required" style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="ປ້ອນຊື່ ແລະ ນາມສະກຸນ..."
                  style={{ fontSize: '1rem', padding: '11px 14px' }}
                  value={form.guestName}
                  onChange={(e) => setForm(prev => ({ ...prev, guestName: e.target.value }))}
                  disabled={submitting}
                  autoFocus
                />
                {errors.guestName && <div className="form-error" style={{ color: '#dc2626', fontSize: '0.75rem', marginTop: '4px' }}>{errors.guestName}</div>}
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label className="form-label" style={{ fontWeight: 700 }}>
                  ເບີໂທລະສັບ (Phone / WhatsApp) <span className="required" style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="tel"
                  className="form-control"
                  placeholder="020 / 030 / ເບີໂທລະສັບ..."
                  style={{ fontSize: '1rem', padding: '11px 14px' }}
                  value={form.guestPhone}
                  onChange={(e) => setForm(prev => ({ ...prev, guestPhone: e.target.value }))}
                  disabled={submitting}
                />
                {errors.guestPhone && <div className="form-error" style={{ color: '#dc2626', fontSize: '0.75rem', marginTop: '4px' }}>{errors.guestPhone}</div>}
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label className="form-label" style={{ fontWeight: 700 }}>ສັນຊາດ (Nationality)</label>
                <select
                  className="form-control"
                  style={{ fontSize: '0.95rem', padding: '11px 14px' }}
                  value={form.guestNationality}
                  onChange={(e) => setForm(prev => ({ ...prev, guestNationality: e.target.value }))}
                  disabled={submitting}
                >
                  <option value="ລາວ">ລາວ (Laos)</option>
                  <option value="ໄທ">ໄທ (Thailand)</option>
                  <option value="ຫວຽດນາມ">ຫວຽດນາມ (Vietnam)</option>
                  <option value="ຈີນ">ຈີນ (China)</option>
                  <option value="ຝຣັ່ງ">ຝຣັ່ງ (France)</option>
                  <option value="ອັງກິດ">ອັງກິດ (UK)</option>
                  <option value="ອາເມຣິກາ">ອາເມຣິກາ (USA)</option>
                  <option value="ອື່ນໆ">ອື່ນໆ (Other)</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label className="form-label" style={{ fontWeight: 700 }}>ເລກບັດປະຈຳຕົວ / ພາສປອດ (Passport / ID)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="ເລກບັດປະຈຳຕົວ ຫຼື ພາສປອດ (ຖ້າມີ)..."
                  style={{ fontSize: '0.95rem', padding: '11px 14px' }}
                  value={form.passportNo}
                  onChange={(e) => setForm(prev => ({ ...prev, passportNo: e.target.value }))}
                  disabled={submitting}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '20px' }}>
                <label className="form-label" style={{ fontWeight: 700 }}>ໝາຍເຫດເພີ່ມເຕີມ</label>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="ຄຳຂໍພິເສດ (ຖ້າມີ)..."
                  style={{ fontSize: '0.9rem', padding: '10px 14px' }}
                  value={form.notes}
                  onChange={(e) => setForm(prev => ({ ...prev, notes: e.target.value }))}
                  disabled={submitting}
                />
              </div>

              <button
                type="submit"
                className="btn btn-lg"
                style={{
                  width: '100%',
                  background: 'linear-gradient(135deg, #183D2D, #166534)',
                  color: '#fff',
                  fontWeight: 900,
                  fontSize: '1.05rem',
                  padding: '14px',
                  borderRadius: '12px',
                  border: 'none',
                  boxShadow: '0 4px 16px rgba(24, 61, 45, 0.3)',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  opacity: submitting ? 0.75 : 1,
                }}
                disabled={submitting}
              >
                {submitting ? '⏳ ກຳລັງສົ່ງຂໍ້ມູນ...' : '✅ ຢືນຢັນຂໍ້ມູນ & ຮັບ QR ໂອນເງິນ'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

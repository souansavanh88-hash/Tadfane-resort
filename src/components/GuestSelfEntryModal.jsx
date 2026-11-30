import { useState, useMemo, useEffect } from 'react';
import { useHotel } from '../context/HotelContext';
import { useToast } from './ToastProvider';
import {
  ROOM_TYPES, formatCurrency, formatDate, todayStr, addDays, sortRoomsByNumber
} from '../data/initialData';

export default function GuestSelfEntryModal({
  room,
  allRooms = [],
  checkIn,
  checkOut,
  nights,
  totalAmount,
  onClose,
  onBookingCreated,
}) {
  const { rooms = [], createBooking, hotelInfo, submitOnlineBooking, isRoomAvailableForDates } = useHotel();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState('qr'); // 'qr' (default for customer scan) | 'tablet'
  const [currentRoom, setCurrentRoom] = useState(room);
  const [selectedScope, setSelectedScope] = useState(() => (allRooms && allRooms.length > 1 ? 'all' : 'single'));
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedBooking, setCompletedBooking] = useState(null);
  const [sessionToken, setSessionToken] = useState(() => Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase());

  const sortedHotelRooms = useMemo(() => {
    return sortRoomsByNumber(rooms || []);
  }, [rooms]);

  // Sync if room prop changes
  useEffect(() => {
    if (room) {
      setCurrentRoom(room);
      setSelectedScope(allRooms && allRooms.length > 1 ? 'all' : 'single');
    }
  }, [room?.id, room?.number, allRooms?.length]);

  const activeRooms = useMemo(() => {
    if (selectedScope === 'all' && allRooms && allRooms.length > 1) {
      return allRooms;
    }
    return currentRoom ? [currentRoom] : (room ? [room] : []);
  }, [selectedScope, allRooms, currentRoom, room]);

  const handleSelectSpecificRoom = (targetRm) => {
    if (!targetRm) return;
    setCurrentRoom(targetRm);
    setSelectedScope('single');
    setSessionToken(Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase());
    toast(`👌 ປ່ຽນເປັນຫ້ອງ ${targetRm.number} ສຳເລັດແລ້ວ!`, 'info');
  };

  // Generate a brand new unique session token whenever room, activeRooms or dates change
  useEffect(() => {
    setSessionToken(Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase());
  }, [currentRoom?.id, currentRoom?.number, selectedScope, activeRooms.length, checkIn, checkOut]);

  const [form, setForm] = useState({
    guestName: '',
    guestPhone: '',
    guestNationality: 'ລາວ',
    passportNo: '',
    notes: '',
  });

  const [errors, setErrors] = useState({});

  // QR Code Link for customer phone — always unique via sessionToken so scanning never collides with previous sessions
  const guestLink = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = window.location.origin;
    const isAll = selectedScope === 'all' && activeRooms.length > 1;
    const rId = isAll
      ? (activeRooms[0]?.number || activeRooms[0]?.id || '')
      : (currentRoom?.number || currentRoom?.id || room?.number || room?.id || '');
    const rIds = isAll
      ? activeRooms.map(r => r.number || r.id).join(',')
      : (currentRoom?.number || currentRoom?.id || rId);
    const rPrice = isAll
      ? activeRooms.reduce((s, r) => s + Number(r.price || 0), 0)
      : (currentRoom?.price || room?.price || 630000);
    const rType = isAll ? 'group' : (currentRoom?.type || room?.type || 'standard');
    return `${base}/?guestBook=1&roomId=${encodeURIComponent(rId)}&roomIds=${encodeURIComponent(rIds)}&checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&price=${encodeURIComponent(rPrice)}&type=${encodeURIComponent(rType)}&sid=${sessionToken}&new=1`;
  }, [currentRoom, room, activeRooms, selectedScope, checkIn, checkOut, sessionToken]);

  const qrImageUrl = useMemo(() => {
    return `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=8&data=${encodeURIComponent(guestLink)}`;
  }, [guestLink]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(guestLink);
      setCopied(true);
      toast('📋 ກັອບປີ້ລິ້ງສຳເລັດແລ້ວ! ສາມາດສົ່ງໃຫ້ລູກຄ້າທາງ WhatsApp / LINE ໄດ້ເລີຍ', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast('ບໍ່ສາມາດກັອບປີ້ໄດ້', 'error');
    }
  };

  const handleShareWhatsApp = () => {
    const text = `ສະບາຍດີ! ກະລຸນາກົດລິ້ງນີ້ເພື່ອປ້ອນຂໍ້ມູນການຈອງຫ້ອງພັກ ຣີສອດ ຕາດຟານ:\n${guestLink}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleShareLine = () => {
    const text = `ສະບາຍດີ! ກະລຸນາກົດລິ້ງນີ້ເພື່ອປ້ອນຂໍ້ມູນການຈອງຫ້ອງພັກ ຣີສອດ ຕາດຟານ:\n${guestLink}`;
    window.open(`https://line.me/R/msg/text/?${encodeURIComponent(text)}`, '_blank');
  };

  const handleCustomerSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const errs = {};
    if (!form.guestName.trim()) errs.guestName = 'ກະລຸນາໃສ່ຊື່ລູກຄ້າ';
    if (!form.guestPhone.trim()) errs.guestPhone = 'ກະລຸນາໃສ່ເບີໂທຕິດຕໍ່';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const roomList = allRooms.length > 1 ? allRooms : (room ? [room] : []);

    // 🛡️ ກວດສອບຄວາມວ່າງຂອງທຸກໆຫ້ອງ (ກັນຈອງຊ້ອນ ແລະ ເດັ້ງເຂົ້າເອງ 100%)
    if (isRoomAvailableForDates) {
      for (const rm of roomList) {
        if (!isRoomAvailableForDates(rm.id, checkIn, checkOut)) {
          toast(`⚠️ ຫ້ອງ ${rm.number || rm.id} ບໍ່ວ່າງໃນຊ່ວງວັນທີນີ້`, 'error');
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const isMulti = roomList.length > 1;
      const groupId = isMulti ? `GRP-${Date.now().toString(36).toUpperCase()}` : null;
      const groupRoomsMeta = isMulti ? roomList.map(r => ({
        roomId: r.id,
        roomNumber: r.number,
        roomType: r.type,
        price: r.price,
      })) : null;

      let primaryCreated = null;

      roomList.forEach((rm, idx) => {
        const rmPrice = Number(rm.price || 0) * Number(nights || 1);
        const b = createBooking({
          guestName: form.guestName.trim(),
          guestPhone: form.guestPhone.trim(),
          guestNationality: form.guestNationality || 'ລາວ',
          passportNo: form.passportNo.trim().toUpperCase(),
          notes: form.notes.trim(),
          roomId: rm.id,
          checkIn,
          checkOut,
          nights: Number(nights || 1),
          roomPrice: rm.price,
          totalAmount: rmPrice,
          deposit: 0,
          remainingAmount: rmPrice,
          guestCount: 2,
          isDirectCheckIn: false,
          status: 'pending', // 🟡 ບັນທຶກເປັນ Pending ລໍຖ້າລູກຄ້າໂອນເງິນ
          bookingChannel: 'guest_self',
          ...(isMulti ? {
            groupId,
            groupRooms: groupRoomsMeta,
            groupTotalAmount: totalAmount,
            groupDiscount: 0,
            groupPaidAmount: 0,
            groupRemainingAmount: totalAmount,
          } : {}),
        });
        if (idx === 0) primaryCreated = b;
      });

      toast(`✅ ບັນທຶກຂໍ້ມູນການຈອງສຳເລັດ! ສະຖານະ: ລໍຖ້າລູກຄ້າໂອນເງິນ`, 'success');
      setCompletedBooking(primaryCreated);
      // Keep modal open on the QR screen until user taps "ເຂົ້າໃຈແລ້ວ · ສຳເລັດ"
    } catch (err) {
      toast(`ເກີດຂໍ້ຜິດພາດ: ${err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalClose = () => {
    if (onBookingCreated && completedBooking) {
      onBookingCreated(completedBooking);
    }
    onClose();
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && handleFinalClose()}
      style={{ zIndex: 9999, background: 'rgba(0,0,0,0.65)' }}
    >
      <div className="modal modal-lg" style={{ maxWidth: '620px', width: '95%', padding: 0, overflow: 'hidden' }}>
        {/* Header */}
        <div className="modal-header" style={{ background: '#183D2D', color: '#fff', padding: '14px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.3rem' }}>📱</span>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#fff' }}>
                ໃຫ້ລູກຄ້າປ້ອນຂໍ້ມູນເອງ (QR Code / ແທັບເລັດ)
              </div>
              <div style={{ fontSize: '0.74rem', color: '#86efac', marginTop: '2px' }}>
                ຫ້ອງ: {activeRooms.length > 1 ? activeRooms.map(r => r.number).join(', ') : (room?.number || activeRooms[0]?.number)} · {formatDate(checkIn)} ຫາ {formatDate(checkOut)} ({nights} ຄືນ)
              </div>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={handleFinalClose} style={{ color: '#fff' }}>✕</button>
        </div>

        {/* If booking created and showing QR payment */}
        {completedBooking ? (
          <div className="modal-body" style={{ padding: '24px', textAlign: 'center' }}>
            <div style={{
              width: '70px', height: '70px',
              background: '#dcfce7', color: '#15803d',
              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '2.2rem', margin: '0 auto 16px',
              border: '2px solid #86efac'
            }}>
              ✓
            </div>

            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#183D2D', marginBottom: '6px' }}>
              ບັນທຶກຂໍ້ມູນການຈອງຮຽບຮ້ອຍແລ້ວ!
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '18px' }}>
              ລະຫັດການຈອງ: <strong style={{ color: '#b45309' }}>{completedBooking.id}</strong> · ລູກຄ້າ: <strong>{completedBooking.guestName}</strong>
            </div>

            {/* Bank Transfer Card with BCEL QR Code */}
            <div style={{
              background: '#f8fafc',
              border: '2px solid #2563eb',
              borderRadius: '14px',
              padding: '18px',
              textAlign: 'center',
              marginBottom: '20px',
            }}>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: '#1e3a8a', marginBottom: '6px' }}>
                💳 ສະແກນ QR ໂອນເງິນມັດຈຳ / ຄ່າຫ້ອງ (BCEL One)
              </div>
              <div style={{ fontSize: '0.82rem', color: '#475569', marginBottom: '12px' }}>
                ຍອດເງິນທີ່ຕ້ອງຊຳລະ: <strong style={{ fontSize: '1.15rem', color: '#15803d' }}>{formatCurrency(totalAmount)}</strong>
              </div>

              <div style={{ display: 'inline-block', background: '#fff', padding: '10px', borderRadius: '10px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', marginBottom: '12px' }}>
                <img
                  src={hotelInfo?.bankQrImage || '/qr_code.jpg'}
                  alt="Payment QR Code"
                  style={{ width: '190px', height: '190px', objectFit: 'contain', display: 'block' }}
                />
              </div>

              <div style={{ fontSize: '0.82rem', color: '#334155', lineHeight: 1.6, textAlign: 'left', maxWidth: '340px', margin: '0 auto' }}>
                <div>🏦 <strong>ທະນາຄານ:</strong> {hotelInfo?.bankName || 'ທະນາຄານການຄ້າຕ່າງປະເທດລາວ (BCEL)'}</div>
                <div>👤 <strong>ຊື່ບັນຊີ:</strong> {hotelInfo?.bankAccountName || 'ຣີສອດ ຕາດຟານ (Tad Fane Resort)'}</div>
                <div>🔢 <strong>ເລກບັນຊີ:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#1e40af' }}>{hotelInfo?.bankAccountNumber || '160-12-00-01234567-001'}</span></div>
              </div>
            </div>

            <div style={{
              background: '#fef3c7',
              border: '1px solid #fcd34d',
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '0.8rem',
              color: '#92400e',
              marginBottom: '20px',
              lineHeight: 1.5,
            }}>
              ⏳ <strong>ຂັ້ນຕອນຕໍ່ໄປ:</strong> ເມື່ອລູກຄ້າໂອນເງິນສຳເລັດແລ້ວ ພະນັກງານພຽງແຕ່ກົດປຸ່ມ <strong>"✅ ຮັບເງິນແລ້ວ (ຢືນຢັນການຈອງ)"</strong> ຢູ່ໜ້າຕາຕະລາງ ເພື່ອປ່ຽນສະຖານະເປັນ <strong>"ຈອງແລ້ວ (Booked)"</strong>!
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              style={{ width: '100%', fontWeight: 800 }}
              onClick={handleFinalClose}
            >
              ✅ ເຂົ້າໃຈແລ້ວ · ສຳເລັດ
            </button>
          </div>
        ) : (
          <div className="modal-body" style={{ padding: '18px 22px', maxHeight: '78vh', overflowY: 'auto' }}>
            {/* Tabs */}
            <div style={{
              display: 'flex',
              gap: '8px',
              marginBottom: '16px',
              borderBottom: '1px solid var(--border)',
              paddingBottom: '8px',
            }}>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === 'tablet' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ flex: 1, fontWeight: 800, fontSize: '0.84rem', padding: '9px 12px' }}
                onClick={() => setActiveTab('tablet')}
              >
                ✍️ ຍື່ນໜ້າຈໍ / iPad ໃຫ້ລູກຄ້າກອກ
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === 'qr' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ flex: 1, fontWeight: 800, fontSize: '0.84rem', padding: '9px 12px' }}
                onClick={() => setActiveTab('qr')}
              >
                📱 ໃຫ້ລູກຄ້າສະແກນ QR ດ້ວຍມືຖື
              </button>
            </div>

            {/* TAB 1: TABLET ENTRY MODE */}
            {activeTab === 'tablet' && (
              <form onSubmit={handleCustomerSubmit}>
                <div style={{
                  background: '#f0fdf4',
                  border: '1px solid #86efac',
                  borderRadius: '10px',
                  padding: '12px 16px',
                  marginBottom: '16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}>
                  <div>
                    <div style={{ fontWeight: 800, color: '#166534', fontSize: '0.92rem' }}>
                      🏨 ຫ້ອງ: {allRooms.length > 1 ? allRooms.map(r => r.number).join(', ') : room?.number}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#15803d' }}>
                      ວັນທີ: {formatDate(checkIn)} ຫາ {formatDate(checkOut)} ({nights} ຄືນ)
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>ຍອດລວມທັງໝົດ:</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#15803d' }}>
                      {formatCurrency(totalAmount)}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#183D2D', marginBottom: '10px' }}>
                  👤 ກະລຸນາປ້ອນຂໍ້ມູນຜູ້ເຂົ້າພັກ:
                </div>

                <div className="form-group" style={{ marginBottom: '12px' }}>
                  <label className="form-label">
                    ຊື່ ແລະ ນາມສະກຸນ (Guest Name) <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="ປ້ອນຊື່ ແລະ ນາມສະກຸນ..."
                    style={{ fontSize: '0.95rem', padding: '9px 12px' }}
                    value={form.guestName}
                    onChange={(e) => setForm(prev => ({ ...prev, guestName: e.target.value }))}
                    disabled={submitting}
                    autoFocus
                  />
                  {errors.guestName && <div className="form-error">{errors.guestName}</div>}
                </div>

                <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">
                      ເບີໂທລະສັບ (Phone) <span className="required">*</span>
                    </label>
                    <input
                      type="tel"
                      className="form-control"
                      placeholder="020 / 030 / ເບີໂທ..."
                      style={{ fontSize: '0.95rem', padding: '9px 12px' }}
                      value={form.guestPhone}
                      onChange={(e) => setForm(prev => ({ ...prev, guestPhone: e.target.value }))}
                      disabled={submitting}
                    />
                    {errors.guestPhone && <div className="form-error">{errors.guestPhone}</div>}
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">ສັນຊາດ (Nationality)</label>
                    <select
                      className="form-control"
                      style={{ fontSize: '0.95rem', padding: '9px 12px' }}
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
                </div>

                <div className="form-group" style={{ marginBottom: '12px' }}>
                  <label className="form-label">
                    ເລກບັດປະຈຳຕົວ / ພາສປອດ (Passport / ID No.)
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="ເລກບັດ ຫຼື ພາສປອດ (ຖ້າມີ)..."
                    style={{ fontSize: '0.95rem', padding: '9px 12px' }}
                    value={form.passportNo}
                    onChange={(e) => setForm(prev => ({ ...prev, passportNo: e.target.value }))}
                    disabled={submitting}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '18px' }}>
                  <label className="form-label">ໝາຍເຫດເພີ່ມເຕີມ (Special Requests)</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    placeholder="ຄຳຂໍພິເສດ ເຊັ່ນ: ຕຽງເສີມ, ມາຮອດຕອນຄ່ຳ..."
                    style={{ fontSize: '0.9rem', padding: '8px 12px' }}
                    value={form.notes}
                    onChange={(e) => setForm(prev => ({ ...prev, notes: e.target.value }))}
                    disabled={submitting}
                  />
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="submit"
                    className="btn btn-primary btn-lg"
                    style={{
                      flex: 1,
                      fontWeight: 800,
                      fontSize: '1rem',
                      padding: '12px',
                      background: 'linear-gradient(135deg, #183D2D, #166534)',
                    }}
                    disabled={submitting}
                  >
                    {submitting ? '⏳ ກຳລັງບັນທຶກ...' : '✅ ຢືນຢັນ & ສົ່ງໜ້າ QR ໂອນເງິນ'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-lg"
                    style={{ padding: '12px 18px' }}
                    onClick={onClose}
                    disabled={submitting}
                  >
                    ຍົກເລີກ
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: QR SCAN MODE */}
            {activeTab === 'qr' && (
              <div style={{ textAlign: 'center', padding: '10px 0' }}>
                <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#183D2D', marginBottom: '4px' }}>
                  📱 ໃຫ້ລູກຄ້າສະແກນ QR ດ້ວຍກ້ອງມືຖື
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  ລູກຄ້າຈະເຫັນໜ້າຟອມປ້ອນຊື່, ເບີໂທ ແລະ ຮັບ QR ໂອນເງິນໃນມືຖືຂອງຕົນເອງທັນທີ
                </div>

                {/* Room Selector Card */}
                <div style={{
                  background: '#f8fafc',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '10px 14px',
                  marginBottom: '14px',
                  textAlign: 'left',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#183D2D' }}>
                      🏨 ຫ້ອງທີ່ຈະສ້າງ QR: <span style={{ color: '#1d4ed8', background: '#dbeafe', padding: '2px 8px', borderRadius: '6px' }}>
                        {activeRooms.map(r => r.number).join(', ')}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>ປ່ຽນຫ້ອງອື່ນ:</span>
                      <select
                        style={{
                          fontSize: '0.78rem',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1.5px solid #94a3b8',
                          background: '#fff',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        value={currentRoom?.id || currentRoom?.number || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          const found = sortedHotelRooms.find(r => String(r.id) === val || String(r.number) === val);
                          if (found) handleSelectSpecificRoom(found);
                        }}
                      >
                        {sortedHotelRooms.map(r => (
                          <option key={r.id} value={r.id}>
                            ຫ້ອງ {r.number} ({ROOM_TYPES[r.type]?.name || r.type})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Room Quick Pills */}
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {allRooms && allRooms.length > 1 ? (
                      <>
                        <button
                          type="button"
                          className={`btn btn-sm ${selectedScope === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                          style={{
                            fontSize: '0.78rem',
                            padding: '5px 12px',
                            fontWeight: selectedScope === 'all' ? 800 : 600,
                            background: selectedScope === 'all' ? '#183D2D' : '#f1f5f9',
                            color: selectedScope === 'all' ? '#fff' : '#334155',
                            border: selectedScope === 'all' ? '1.5px solid #183D2D' : '1px solid #cbd5e1',
                          }}
                          onClick={() => {
                            setSelectedScope('all');
                            setSessionToken(Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase());
                          }}
                        >
                          👥 ທຸກຫ້ອງທີ່ເລືອກ ({allRooms.map(r => r.number).join(', ')})
                        </button>
                        {allRooms.map(r => {
                          const isCurrent = selectedScope === 'single' && (currentRoom?.id === r.id || currentRoom?.number === r.number);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              className={`btn btn-sm ${isCurrent ? 'btn-success' : 'btn-secondary'}`}
                              style={{ fontSize: '0.76rem', padding: '4px 10px', fontWeight: isCurrent ? 800 : 600 }}
                              onClick={() => handleSelectSpecificRoom(r)}
                            >
                              {isCurrent ? '🔘' : '⚪'} ສະເພາະຫ້ອງ: {r.number}
                            </button>
                          );
                        })}
                      </>
                    ) : (
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                        ລາຄາຫ້ອງ: <strong style={{ color: '#15803d' }}>{formatCurrency(currentRoom?.price || room?.price || 0)} / ຄືນ</strong>
                      </div>
                    )}
                  </div>
                </div>

                <div style={{
                  display: 'inline-block',
                  background: '#fff',
                  padding: '14px',
                  borderRadius: '14px',
                  border: '1.5px solid var(--border)',
                  boxShadow: '0 6px 16px rgba(0,0,0,0.08)',
                  marginBottom: '10px',
                }}>
                  <img
                    src={qrImageUrl}
                    alt="Scan to Book QR Code"
                    style={{ width: '220px', height: '220px', display: 'block' }}
                  />
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    style={{
                      fontSize: '0.74rem',
                      padding: '4px 12px',
                      fontWeight: 700,
                      borderRadius: '8px',
                      background: '#fff',
                    }}
                    onClick={() => {
                      setSessionToken(Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase());
                      toast('✨ ສ້າງ QR Code ຊຸດໃໝ່ຮຽບຮ້ອຍແລ້ວ (ລະຫັດບໍ່ຊ້ຳກັນ)!', 'success');
                    }}
                    title="ກົດເພື່ອສ້າງ QR Code ຊຸດໃໝ່ທີ່ບໍ່ຊ້ຳກັບອັນເກົ່າ"
                  >
                    🔄 ສ້າງ QR Code ຊຸດໃໝ່ (Generate Fresh QR)
                  </button>
                </div>

                <div style={{
                  background: '#f8fafc',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  marginBottom: '16px',
                  textAlign: 'left',
                  fontSize: '0.78rem',
                }}>
                  <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>
                    🔗 ລິ້ງສຳລັບສົ່ງໃຫ້ລູກຄ້າ:
                  </div>
                  <div style={{
                    fontFamily: 'monospace',
                    fontSize: '0.72rem',
                    color: '#2563eb',
                    wordBreak: 'break-all',
                    background: '#fff',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                  }}>
                    {guestLink}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '8px 14px', fontWeight: 700 }}
                    onClick={handleCopyLink}
                  >
                    {copied ? '✅ ສຳເນົາແລ້ວ!' : '📋 ກັອບປີ້ລິ້ງ'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    style={{ padding: '8px 14px', fontWeight: 700, background: '#25D366', borderColor: '#25D366', color: '#fff' }}
                    onClick={handleShareWhatsApp}
                  >
                    💬 WhatsApp
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '8px 14px', fontWeight: 700, background: '#00B900', borderColor: '#00B900', color: '#fff' }}
                    onClick={handleShareLine}
                  >
                    💬 LINE
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ padding: '8px 14px', fontWeight: 700 }}
                    onClick={() => window.open(guestLink, '_blank')}
                  >
                    🌐 ເປີດທົດລອງເບິ່ງ
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

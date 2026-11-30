import { useState, useMemo } from 'react';
import { useHotel } from '../context/HotelContext';
import { useToast } from '../components/ToastProvider';
import { formatCurrency, formatDate, todayStr } from '../data/initialData';
import PrintDiscountVoucher from '../components/PrintDiscountVoucher';

const CATEGORIES = [
  { id: 'zipline', label: '🎟️ ສ່ວນຫຼຸດກິດຈະກຳ Zipline / ສະລິງ', short: 'ກິດຈະກຳ Zipline', defaultDesc: 'ສ່ວນຫຼຸດພິເສດກິດຈະກຳ Zipline ສຳລັບແຂກທີ່ພັກຢູ່ຣີສອດ' },
  { id: 'cafe', label: '☕ ສ່ວນຫຼຸດອາຫານ & ເຄື່ອງດື່ມ / ກາເຟ', short: 'ອາຫານ & ກາເຟ', defaultDesc: 'ສ່ວນຫຼຸດຄ່າອາຫານ ແລະ ເຄື່ອງດື່ມ ທີ່ຮ້ານກາເຟຕາດຟານ' },
  { id: 'room', label: '🏨 ສ່ວນຫຼຸດຄ່າຫ້ອງພັກ', short: 'ຄ່າຫ້ອງພັກ', defaultDesc: 'ສ່ວນຫຼຸດພິເສດຄ່າຫ້ອງພັກ ຣີສອດຕາດຟານ' },
  { id: 'vip', label: '🌟 ສ່ວນຫຼຸດພິເສດແຂກ VIP / ລູກຄ້າປະຈຳ', short: 'ແຂກ VIP', defaultDesc: 'ສ່ວນຫຼຸດພິເສດສຳລັບແຂກ VIP ທີ່ພັກຫຼາຍຄືນ' },
  { id: 'custom', label: '✍️ ກຳນົດເອງ (Custom)', short: 'ສ່ວນຫຼຸດພິເສດ', defaultDesc: '' },
];

export default function DiscountsPage() {
  const {
    discountVouchers = [],
    addDiscountVoucher,
    redeemDiscountVoucher,
    cancelDiscountVoucher,
    bookings = [],
    rooms = [],
    hotelInfo,
  } = useHotel();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'active' | 'redeemed' | 'cancelled'
  const [searchTerm, setSearchTerm] = useState('');
  const [printingVoucher, setPrintingVoucher] = useState(null);

  // Form State
  const [guestMode, setGuestMode] = useState('in_house'); // 'in_house' | 'walkin'
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [category, setCategory] = useState('zipline');
  const [customCategory, setCustomCategory] = useState('');
  const [discountType, setDiscountType] = useState('amount'); // 'amount' | 'percent'
  const [amount, setAmount] = useState('50000');
  const [percent, setPercent] = useState('10');
  const [roomNumber, setRoomNumber] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [validUntil, setValidUntil] = useState(() => todayStr());
  const [notes, setNotes] = useState('ບິນສ່ວນຫຼຸດນີ້ໃຊ້ໄດ້ສະເພາະແຂກທີ່ພັກຢູ່ຣີສອດຕາດຟານເທົ່ານັ້ນ');

  // Currently in-house or booked guests
  const checkedInBookings = useMemo(() => {
    return bookings.filter(b => b.status === 'checked_in' || b.status === 'booked');
  }, [bookings]);

  const handleBookingChange = (bId) => {
    setSelectedBookingId(bId);
    if (!bId) {
      setRoomNumber('');
      setGuestName('');
      setGuestPhone('');
      setValidUntil(todayStr());
      return;
    }
    const b = bookings.find(x => x.id === bId);
    if (b) {
      const r = rooms.find(rm => rm.id === b.roomId);
      setRoomNumber(r?.number || b.roomId || '');
      setGuestName(b.guestName || '');
      setGuestPhone(b.guestPhone || '');
      setValidUntil(b.checkOut || todayStr());
    }
  };

  const currentCategoryObj = CATEGORIES.find(c => c.id === category) || CATEGORIES[0];
  const finalCategoryLabel = category === 'custom' ? (customCategory || 'ສ່ວນຫຼຸດພິເສດ') : currentCategoryObj.short;

  const handleSubmit = (e, andPrint = false) => {
    if (e) e.preventDefault();

    const discountVal = discountType === 'percent' ? Number(percent || 0) : Number(amount || 0);
    if (discountVal <= 0) {
      toast('ກະລຸນາໃສ່ຈຳນວນເງິນ ຫຼື ເປີເຊັນສ່ວນຫຼຸດ', 'warning');
      return;
    }

    if (!guestName.trim() && !roomNumber.trim()) {
      toast('ກະລຸນາເລືອກຫ້ອງ ຫຼື ໃສ່ຊື່ແຂກ', 'warning');
      return;
    }

    const newVoucher = addDiscountVoucher({
      bookingId: selectedBookingId || null,
      roomNumber: roomNumber.trim(),
      guestName: guestName.trim(),
      guestPhone: guestPhone.trim(),
      category,
      categoryLabel: finalCategoryLabel,
      discountType,
      amount: discountType === 'percent' ? 0 : discountVal,
      percentValue: discountType === 'percent' ? discountVal : null,
      description: notes.trim(),
      validUntil: validUntil || todayStr(),
    });

    toast('✅ ອອກບິນສ່ວນຫຼຸດສຳເລັດແລ້ວ!', 'success');

    // Reset Form
    setSelectedBookingId('');
    if (guestMode === 'walkin') {
      setRoomNumber('');
      setGuestName('');
      setGuestPhone('');
    }

    if (andPrint) {
      setPrintingVoucher(newVoucher);
    }
  };

  const handleRedeem = (voucher) => {
    if (window.confirm(`ຢືນຢັນການນຳໃຊ້ບິນສ່ວນຫຼຸດເລກທີ ${voucher.id} ສຳລັບ ${voucher.guestName || voucher.roomNumber}?`)) {
      redeemDiscountVoucher(voucher.id);
      toast('✓ ໝາຍວ່າໃຊ້ບິນສ່ວນຫຼຸດແລ້ວ', 'success');
    }
  };

  const handleCancel = (voucher) => {
    const reason = window.prompt('ເຫດຜົນໃນການຍົກເລີກບິນສ່ວນຫຼຸດ:', 'ລູກຄ້າບໍ່ໄດ້ໃຊ້');
    if (reason !== null) {
      cancelDiscountVoucher(voucher.id, reason);
      toast('ຍົກເລີກບິນສ່ວນຫຼຸດສຳເລັດ', 'info');
    }
  };

  // Filtered vouchers list
  const filteredVouchers = useMemo(() => {
    return discountVouchers.filter(v => {
      if (activeTab === 'active' && v.status !== 'active') return false;
      if (activeTab === 'redeemed' && v.status !== 'redeemed') return false;
      if (activeTab === 'cancelled' && v.status !== 'cancelled') return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchId = (v.id || '').toLowerCase().includes(q);
        const matchRoom = (v.roomNumber || '').toLowerCase().includes(q);
        const matchName = (v.guestName || '').toLowerCase().includes(q);
        const matchCat = (v.categoryLabel || '').toLowerCase().includes(q);
        if (!matchId && !matchRoom && !matchName && !matchCat) return false;
      }
      return true;
    });
  }, [discountVouchers, activeTab, searchTerm]);

  // Statistics
  const totalCount = discountVouchers.length;
  const activeCount = discountVouchers.filter(v => v.status === 'active').length;
  const redeemedCount = discountVouchers.filter(v => v.status === 'redeemed').length;
  const totalDiscountKip = discountVouchers
    .filter(v => v.status !== 'cancelled' && v.discountType !== 'percent')
    .reduce((sum, v) => sum + Number(v.amount || 0), 0);

  return (
    <div className="page-container">
      {/* Header */}
      <div className="section-header" style={{ marginBottom: '20px' }}>
        <div>
          <div className="section-title">🏷️ ບິນສ່ວນຫຼຸດ / Discount Voucher</div>
          <div className="section-subtitle">
            ອອກໃບບິນສ່ວນຫຼຸດສຳລັບແຂກທີ່ພັກຢູ່ຣີສອດຕາດຟານ (Zipline, ຄ່າຫ້ອງ, ອາຫານ-ກາເຟ)
          </div>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        <div className="card" style={{ padding: '16px', borderLeft: '4px solid var(--primary-light)' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>🎟️ ບິນສ່ວນຫຼຸດທັງໝົດ</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '4px' }}>{totalCount} ໃບ</div>
        </div>
        <div className="card" style={{ padding: '16px', borderLeft: '4px solid #16a34a' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>🟢 ພວມໃຊ້ງານໄດ້ (Active)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#16a34a', marginTop: '4px' }}>{activeCount} ໃບ</div>
        </div>
        <div className="card" style={{ padding: '16px', borderLeft: '4px solid #64748b' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>⚪ ໃຊ້ແລ້ວ (Redeemed)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#64748b', marginTop: '4px' }}>{redeemedCount} ໃບ</div>
        </div>
        <div className="card" style={{ padding: '16px', borderLeft: '4px solid #d97706' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>💰 ມູນຄ່າສ່ວນຫຼຸດລວມທີ່ອອກ</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#d97706', marginTop: '4px' }}>
            {formatCurrency(totalDiscountKip)}
          </div>
        </div>
      </div>

      {/* Main Grid: Form on left, History list on right */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1.85fr', gap: '24px', alignItems: 'start' }}>

        {/* ================= FORM CARD ================= */}
        <div className="card">
          <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-light)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🎟️ ອອກບິນສ່ວນຫຼຸດໃໝ່</span>
          </div>

          <form onSubmit={(e) => handleSubmit(e, true)}>
            {/* Mode: In-House Guest vs Walk-in */}
            <div className="form-group" style={{ marginBottom: '14px' }}>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                ເລືອກປະເພດລູກຄ້າ:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  className={`btn ${guestMode === 'in_house' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '8px 10px', fontSize: '0.85rem' }}
                  onClick={() => setGuestMode('in_house')}
                >
                  🏨 ແຂກທີ່ພັກຢູ່ຣີສອດ
                </button>
                <button
                  type="button"
                  className={`btn ${guestMode === 'walkin' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '8px 10px', fontSize: '0.85rem' }}
                  onClick={() => {
                    setGuestMode('walkin');
                    setSelectedBookingId('');
                  }}
                >
                  👤 ແຂກທົ່ວໄປ / Walk-in
                </button>
              </div>
            </div>

            {/* In-House Guest Select */}
            {guestMode === 'in_house' ? (
              <div className="form-group">
                <label className="form-label">
                  ເລືອກຫ້ອງແຂກທີ່ພັກຢູ່ <span className="required">*</span>
                </label>
                <select
                  className="form-select"
                  value={selectedBookingId}
                  onChange={e => handleBookingChange(e.target.value)}
                >
                  <option value="">— ເລືອກຫ້ອງພັກທີ່ພວມພັກຢູ່ —</option>
                  {checkedInBookings.map(b => {
                    const r = rooms.find(rm => rm.id === b.roomId);
                    const isCheckedIn = b.status === 'checked_in';
                    return (
                      <option key={b.id} value={b.id}>
                        {isCheckedIn ? '🟢' : '🟡'} ຫ້ອງ {r?.number || b.roomId} — {b.guestName} ({b.checkIn} ຫາ {b.checkOut})
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : null}

            {/* Guest details row */}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">ເລກຫ້ອງ / ໂຕະ</label>
                <input
                  className="form-input"
                  placeholder="ເຊັ່ນ: ຫ້ອງ 1A"
                  value={roomNumber}
                  onChange={e => setRoomNumber(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">ຊື່ແຂກ / ລູກຄ້າ <span className="required">*</span></label>
                <input
                  className="form-input"
                  placeholder="ຊື່ແຂກ..."
                  value={guestName}
                  onChange={e => setGuestName(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">ເບີໂທ (WhatsApp)</label>
                <input
                  className="form-input"
                  placeholder="020..."
                  value={guestPhone}
                  onChange={e => setGuestPhone(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">ໃຊ້ໄດ້ຮອດວັນທີ (Check-out)</label>
                <input
                  className="form-input"
                  type="date"
                  value={validUntil}
                  onChange={e => setValidUntil(e.target.value)}
                />
              </div>
            </div>

            {/* Category */}
            <div className="form-group">
              <label className="form-label">ລາຍການ / ປະເພດສ່ວນຫຼຸດ</label>
              <select
                className="form-select"
                value={category}
                onChange={e => {
                  const val = e.target.value;
                  setCategory(val);
                  const found = CATEGORIES.find(c => c.id === val);
                  if (found && found.defaultDesc) setNotes(found.defaultDesc);
                }}
              >
                {CATEGORIES.map(c => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>

            {category === 'custom' && (
              <div className="form-group">
                <label className="form-label">ລະບຸຊື່ລາຍການສ່ວນຫຼຸດ</label>
                <input
                  className="form-input"
                  placeholder="ເຊັ່ນ: ສ່ວນຫຼຸດຄ່າກາເຟ 20%..."
                  value={customCategory}
                  onChange={e => setCustomCategory(e.target.value)}
                />
              </div>
            )}

            {/* Discount Value Section */}
            <div style={{
              background: 'var(--bg-elevated)',
              padding: '14px',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border)',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <label className="form-label" style={{ margin: 0, fontWeight: 700, color: 'var(--primary-light)' }}>
                  💰 ມູນຄ່າສ່ວນຫຼຸດ
                </label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${discountType === 'amount' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setDiscountType('amount')}
                  >
                    ກີບ (₭)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${discountType === 'percent' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setDiscountType('percent')}
                  >
                    ເປີເຊັນ (%)
                  </button>
                </div>
              </div>

              {discountType === 'amount' ? (
                <div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    {['20000', '30000', '50000', '100000', '150000', '200000'].map(val => (
                      <button
                        key={val}
                        type="button"
                        className={`btn btn-sm ${amount === val ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        onClick={() => setAmount(val)}
                      >
                        {Number(val).toLocaleString()} ₭
                      </button>
                    ))}
                  </div>
                  <input
                    className="form-input"
                    type="number"
                    min="0"
                    step="5000"
                    placeholder="ໃສ່ຈຳນວນເງິນ ₭..."
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    style={{ fontSize: '1.1rem', fontWeight: 700 }}
                  />
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    {['5', '10', '15', '20', '30', '50'].map(val => (
                      <button
                        key={val}
                        type="button"
                        className={`btn btn-sm ${percent === val ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        onClick={() => setPercent(val)}
                      >
                        {val}%
                      </button>
                    ))}
                  </div>
                  <input
                    className="form-input"
                    type="number"
                    min="1"
                    max="100"
                    placeholder="ໃສ່ເປີເຊັນ %..."
                    value={percent}
                    onChange={e => setPercent(e.target.value)}
                    style={{ fontSize: '1.1rem', fontWeight: 700 }}
                  />
                </div>
              )}
            </div>

            {/* Notes / Description */}
            <div className="form-group">
              <label className="form-label">ໝາຍເຫດ / ເງື່ອນໄຂໃນບິນ</label>
              <textarea
                className="form-input"
                rows="2"
                placeholder="ຂໍ້ຄວາມເງື່ອນໄຂທີ່ຈະພິມລົງໃນໃບບິນ..."
                value={notes}
                onChange={e => setNotes(e.target.value)}
              />
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1, padding: '12px' }}
                onClick={(e) => handleSubmit(e, false)}
              >
                💾 ບັນທຶກໄວ້
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ flex: 1.5, padding: '12px', fontWeight: 700 }}
              >
                🖨️ ອອກບິນ & ພິມບິນ
              </button>
            </div>
          </form>
        </div>

        {/* ================= HISTORY LIST CARD ================= */}
        <div className="card">
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
            flexWrap: 'wrap',
            gap: '10px'
          }}>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-light)' }}>
              📋 ປະຫວັດບິນສ່ວນຫຼຸດທີ່ອອກແລ້ວ
            </div>

            {/* Filter Tabs */}
            <div className="filter-tabs" style={{ marginBottom: 0 }}>
              <button className={`filter-tab ${activeTab === 'all' ? 'active' : ''}`} onClick={() => setActiveTab('all')}>
                ທັງໝົດ ({discountVouchers.length})
              </button>
              <button className={`filter-tab ${activeTab === 'active' ? 'active' : ''}`} onClick={() => setActiveTab('active')}>
                🟢 ໃຊ້ໄດ້ ({activeCount})
              </button>
              <button className={`filter-tab ${activeTab === 'redeemed' ? 'active' : ''}`} onClick={() => setActiveTab('redeemed')}>
                ⚪ ໃຊ້ແລ້ວ ({redeemedCount})
              </button>
            </div>
          </div>

          {/* Search bar */}
          <div style={{ marginBottom: '14px' }}>
            <input
              className="form-input"
              placeholder="🔍 ຄົ້ນຫາຕາມເລກຫ້ອງ, ຊື່ແຂກ, ເລກທີບິນ (DC...)..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>

          {/* List Table */}
          {filteredVouchers.length === 0 ? (
            <div className="empty-state" style={{ padding: '40px 20px' }}>
              <div className="empty-state-icon">🏷️</div>
              <div style={{ fontWeight: 600 }}>ບໍ່ມີຂໍ້ມູນບິນສ່ວນຫຼຸດ</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {searchTerm ? 'ບໍ່ພົບລາຍການທີ່ຄົ້ນຫາ' : 'ເລີ່ມຕົ້ນອອກບິນສ່ວນຫຼຸດໃໝ່ຢູ່ຟອມເບື້ອງຊ້າຍ'}
              </div>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>ເລກທີບິນ</th>
                    <th>ຫ້ອງ & ແຂກພັກ</th>
                    <th>ລາຍການ</th>
                    <th>ມູນຄ່າ</th>
                    <th>ສະຖານະ</th>
                    <th>ຈັດການ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVouchers.map(v => {
                    const isRedeemed = v.status === 'redeemed';
                    const isCancelled = v.status === 'cancelled';
                    const isPercent = v.discountType === 'percent';
                    const displayAmt = isPercent ? `-${v.percentValue || v.amount}%` : `-${formatCurrency(v.amount)}`;

                    return (
                      <tr key={v.id} style={{ opacity: isCancelled ? 0.5 : 1 }}>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{v.id}</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            {formatDate(v.date || v.createdAt)}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--primary-light)' }}>
                            {v.roomNumber ? `ຫ້ອງ ${v.roomNumber}` : '—'}
                          </div>
                          <div style={{ fontSize: '0.78rem' }}>{v.guestName || '-'}</div>
                          {v.guestPhone && (
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{v.guestPhone}</div>
                          )}
                        </td>
                        <td>
                          <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                            {v.categoryLabel || v.category}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            ຮອດ: {formatDate(v.validUntil)}
                          </div>
                        </td>
                        <td>
                          <span style={{
                            display: 'inline-block',
                            background: '#ecfdf5',
                            color: '#059669',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.85rem'
                          }}>
                            {displayAmt}
                          </span>
                        </td>
                        <td>
                          {v.status === 'active' && (
                            <span style={{ color: '#16a34a', fontSize: '0.75rem', fontWeight: 700 }}>
                              🟢 ໃຊ້ໄດ້
                            </span>
                          )}
                          {isRedeemed && (
                            <span style={{ color: '#64748b', fontSize: '0.75rem', fontWeight: 600 }}>
                              ⚪ ໃຊ້ແລ້ວ
                            </span>
                          )}
                          {isCancelled && (
                            <span style={{ color: '#dc2626', fontSize: '0.75rem', fontWeight: 600 }}>
                              🔴 ຍົກເລີກ
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                              onClick={() => setPrintingVoucher(v)}
                              title="ພິມໃບບິນສ່ວນຫຼຸດ"
                            >
                              🖨️ ພິມ
                            </button>
                            {v.status === 'active' && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '4px 8px', fontSize: '0.75rem', color: '#16a34a' }}
                                  onClick={() => handleRedeem(v)}
                                  title="ໝາຍວ່າລູກຄ້ານຳໃຊ້ບິນແລ້ວ"
                                >
                                  ✓ ໃຊ້
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '4px 8px', fontSize: '0.75rem', color: '#dc2626' }}
                                  onClick={() => handleCancel(v)}
                                  title="ຍົກເລີກບິນສ່ວນຫຼຸດ"
                                >
                                  ✕
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ================= PRINT MODAL OVERLAY ================= */}
      {printingVoucher && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setPrintingVoucher(null)}
          style={{ zIndex: 9999 }}
        >
          <div className="modal" style={{ maxWidth: '480px', padding: 0, background: 'transparent', boxShadow: 'none' }}>
            <PrintDiscountVoucher
              voucher={printingVoucher}
              hotelInfo={hotelInfo}
              onClose={() => setPrintingVoucher(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

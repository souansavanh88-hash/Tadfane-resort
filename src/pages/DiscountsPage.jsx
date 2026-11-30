import { useState, useMemo } from 'react';
import { useHotel } from '../context/HotelContext';
import { useToast } from '../components/ToastProvider';
import { formatCurrency, formatDate, todayStr } from '../data/initialData';
import PrintDiscountVoucher, { printVoucherDirectly, openPrintWindow } from '../components/PrintDiscountVoucher';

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
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [category, setCategory] = useState('zipline');
  const [customCategory, setCustomCategory] = useState('');
  const [paxCount, setPaxCount] = useState('1');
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
      setPaxCount('1');
      setValidUntil(todayStr());
      return;
    }
    const b = bookings.find(x => x.id === bId);
    if (b) {
      const r = rooms.find(rm => rm.id === b.roomId);
      setRoomNumber(r?.number || b.roomId || '');
      setGuestName(b.guestName || '');
      setGuestPhone(b.guestPhone || '');
      setPaxCount(String(b.guestCount || b.adults || 1));
      setValidUntil(b.checkOut || todayStr());
    }
  };

  const currentCategoryObj = CATEGORIES.find(c => c.id === category) || CATEGORIES[0];
  const finalCategoryLabel = category === 'custom' ? (customCategory || 'ສ່ວນຫຼຸດພິເສດ') : currentCategoryObj.short;

  const handleSubmit = (e, andPrint = false) => {
    if (e) e.preventDefault();

    const discountVal = Number(percent || 0);
    if (discountVal <= 0 || discountVal > 100) {
      toast('ກະລຸນາໃສ່ເປີເຊັນສ່ວນຫຼຸດ (1 - 100%)', 'warning');
      return;
    }

    const newVoucher = addDiscountVoucher({
      bookingId: selectedBookingId || null,
      roomNumber: roomNumber.trim(),
      guestName: guestName.trim(),
      guestPhone: guestPhone.trim(),
      paxCount: Number(paxCount || 1),
      category,
      categoryLabel: finalCategoryLabel,
      discountType: 'percent',
      amount: 0,
      percentValue: discountVal,
      description: notes.trim(),
      validUntil: validUntil || todayStr(),
    });

    toast('✅ ອອກບິນສ່ວນຫຼຸດສຳເລັດແລ້ວ!', 'success');

    // Reset Form
    setSelectedBookingId('');
    setRoomNumber('');
    setGuestName('');
    setGuestPhone('');
    setPaxCount('1');

    if (andPrint) {
      setPrintingVoucher(newVoucher);
      setTimeout(() => {
        printVoucherDirectly(newVoucher, hotelInfo);
      }, 250);
    }
  };

  const handlePrint = (v) => {
    setPrintingVoucher(v);
    setTimeout(() => {
      printVoucherDirectly(v, hotelInfo);
    }, 250);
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
  const avgPercent = useMemo(() => {
    const list = discountVouchers.filter(v => (v.percentValue || v.amount) > 0);
    if (list.length === 0) return 0;
    const sum = list.reduce((s, v) => s + Number(v.percentValue || v.amount || 0), 0);
    return Math.round(sum / list.length);
  }, [discountVouchers]);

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
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>📊 ສ່ວນຫຼຸດສະເລ່ຍ</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#d97706', marginTop: '4px' }}>
            {avgPercent > 0 ? `${avgPercent}%` : '—'}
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
            {/* In-House Guest Select (Optional) */}
            <div className="form-group">
              <label className="form-label" style={{ fontWeight: 600 }}>
                🏨 ເລືອກຫ້ອງພັກ (ຖ້າມີ):
              </label>
              <select
                className="form-select"
                value={selectedBookingId}
                onChange={e => handleBookingChange(e.target.value)}
              >
                <option value="">— ບິນສ່ວນຫຼຸດທົ່ວໄປ (ບໍ່ລະບຸຫ້ອງ) —</option>
                {checkedInBookings.map(b => {
                  const r = rooms.find(rm => rm.id === b.roomId);
                  const isCheckedIn = b.status === 'checked_in';
                  return (
                    <option key={b.id} value={b.id}>
                      {isCheckedIn ? '🟢' : '🟡'} ຫ້ອງ {r?.number || b.roomId} — {b.guestName}
                    </option>
                  );
                })}
              </select>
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

            {/* Guest Count / Pax Section */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label className="form-label" style={{ margin: 0, fontWeight: 700 }}>
                  👥 ຈຳນວນຄົນ (Pax)
                </label>
                <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#166534', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '2px 10px', borderRadius: '6px' }}>
                  {paxCount || 1} ຄົນ
                </span>
              </div>

              {/* Quick pax count buttons */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                {['1', '2', '3', '4', '5', '6', '8', '10'].map(cnt => (
                  <button
                    key={cnt}
                    type="button"
                    className={`btn btn-sm ${paxCount === cnt ? 'btn-primary' : 'btn-ghost'}`}
                    style={{
                      padding: '6px 12px',
                      fontSize: '0.85rem',
                      fontWeight: paxCount === cnt ? 800 : 600,
                      borderRadius: '8px',
                      border: paxCount === cnt ? 'none' : '1px solid var(--border)'
                    }}
                    onClick={() => setPaxCount(cnt)}
                  >
                    {cnt} ຄົນ
                  </button>
                ))}
              </div>

              {/* Stepper with custom input */}
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ width: '40px', height: '38px', fontSize: '1.2rem', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  onClick={() => setPaxCount(prev => String(Math.max(1, Number(prev || 1) - 1)))}
                >
                  −
                </button>
                <input
                  className="form-input"
                  type="number"
                  min="1"
                  max="100"
                  placeholder="ຈຳນວນຄົນ..."
                  value={paxCount}
                  onChange={e => setPaxCount(e.target.value)}
                  style={{ textAlign: 'center', fontWeight: 800, fontSize: '1.1rem', flex: 1 }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ width: '40px', height: '38px', fontSize: '1.2rem', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  onClick={() => setPaxCount(prev => String(Number(prev || 1) + 1))}
                >
                  +
                </button>
              </div>
            </div>

            {/* Discount Value Section (%) */}
            <div style={{
              background: 'var(--bg-elevated)',
              padding: '16px',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border)',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <label className="form-label" style={{ margin: 0, fontWeight: 700, color: 'var(--primary-light)' }}>
                  🏷️ ເປີເຊັນສ່ວນຫຼຸດ (%)
                </label>
                <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#16a34a', background: '#ecfdf5', border: '1px solid #059669', padding: '2px 10px', borderRadius: '6px' }}>
                  -{percent || 0}%
                </span>
              </div>

              {/* Quick % buttons */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                {['5', '10', '15', '20', '25', '30', '40', '50'].map(val => (
                  <button
                    key={val}
                    type="button"
                    className={`btn btn-sm ${percent === val ? 'btn-primary' : 'btn-ghost'}`}
                    style={{
                      padding: '8px 14px',
                      fontSize: '0.88rem',
                      fontWeight: percent === val ? 800 : 600,
                      borderRadius: '8px',
                      border: percent === val ? 'none' : '1px solid var(--border)'
                    }}
                    onClick={() => setPercent(val)}
                  >
                    {val}%
                  </button>
                ))}
              </div>

              {/* Input for custom % */}
              <div style={{ position: 'relative' }}>
                <input
                  className="form-input"
                  type="number"
                  min="1"
                  max="100"
                  placeholder="ກຳນົດເປີເຊັນສ່ວນຫຼຸດ % (ເຊັ່ນ: 10, 20)..."
                  value={percent}
                  onChange={e => setPercent(e.target.value)}
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 800,
                    paddingRight: '45px',
                    color: '#166534',
                    background: '#fff'
                  }}
                />
                <span style={{
                  position: 'absolute',
                  right: '16px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontWeight: 800,
                  fontSize: '1.2rem',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none'
                }}>
                  %
                </span>
              </div>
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
                type="button"
                className="btn btn-primary"
                style={{ flex: 1.5, padding: '12px', fontWeight: 700 }}
                onClick={(e) => handleSubmit(e, true)}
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
                            {v.paxCount ? <span style={{ fontWeight: 700, color: '#047857' }}>👥 {v.paxCount} ຄົນ · </span> : ''}ຮອດ: {formatDate(v.validUntil)}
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
                              className="btn btn-primary btn-sm"
                              style={{ padding: '4px 10px', fontSize: '0.78rem', fontWeight: 700 }}
                              onClick={() => handlePrint(v)}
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
          <div className="modal" style={{ maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">🏷️ ບິນສ່ວນຫຼຸດ ({printingVoucher.id})</span>
              <button type="button" className="modal-close" onClick={() => setPrintingVoucher(null)}>✕</button>
            </div>
            <div className="modal-body" style={{ padding: '16px' }}>
              <PrintDiscountVoucher
                voucher={printingVoucher}
                hotelInfo={hotelInfo}
                onClose={() => setPrintingVoucher(null)}
              />
            </div>
            <div className="modal-footer no-print" style={{ display: 'flex', gap: '8px', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setPrintingVoucher(null)}>
                ✅ ປິດ
              </button>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '10px 14px', fontSize: '0.85rem' }}
                  onClick={() => openPrintWindow(printingVoucher, hotelInfo)}
                  title="ເປີດໜ້າຕ່າງພິມໃໝ່ແຍກຕ່າງຫາກ (ຖ້າ Safari ບໍ່ສະແດງໜ້າພິມ)"
                >
                  📄 ເປີດໜ້າພິມ
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  style={{ fontWeight: 800, padding: '10px 24px', fontSize: '1rem' }}
                  onClick={() => printVoucherDirectly(printingVoucher, hotelInfo)}
                >
                  🖨️ ສັ່ງພິມບິນ / Print
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 🛡️ Booking Protection System (ລະບົບປ້ອງກັນຂໍ້ມູນການຈອງ 100%)
// 1. Emergency Local Ledger (ບັນທຶກສຳຮອງສຸກເສີນໃນເຄື່ອງ ກັນເນັດຫຼຸດ/ຂໍ້ມູນເສຍ)
// 2. Anti-Duplicate & Idempotency Guard (ປ້ອງກັນການກົດຊ້ຳ / ຂໍ້ມູນເດັ້ງເຂົ້າເອງ)
// 3. Draft Auto-Save (ກັນຂໍ້ມູນເສຍຕອນປ້ອນຟອມແລ້ວໜ້າຈໍປິດ)
// 4. Overbooking Guard (ກວດສອບກັນຈອງຊ້ອນທຸກຂັ້ນຕອນ)
// ============================================================================

const EMERGENCY_LEDGER_KEY = 'tadfane_emergency_ledger_v3';
const DRAFT_KEY = 'tadfane_booking_draft_v2';
const MAX_LEDGER_ENTRIES = 300;

// 🧹 ລຶບ cache ທົດລອງເກົ່າອອກຈາກເຄື່ອງເມື່ອຂຶ້ນລະບົບຕົວຈິງ (Go-Live Clean)
if (typeof window !== 'undefined') {
  try {
    if (!localStorage.getItem('tadfane_go_live_clean_v2')) {
      localStorage.removeItem('tadfane_emergency_ledger_v1');
      localStorage.removeItem('tadfane_emergency_ledger_v2');
      localStorage.removeItem('tadfane_emergency_ledger_v3');
      localStorage.removeItem('tadfane_public_catalog_cache_v2');
      localStorage.removeItem('hotel_outbox');
      localStorage.removeItem('tadfane_booking_draft_v2');
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('tadfane_self_book_') || k.startsWith('tadfane_booking_draft_'))) {
          localStorage.removeItem(k);
        }
      }
      localStorage.setItem('tadfane_go_live_clean_v1', '1');
      localStorage.setItem('tadfane_go_live_clean_v2', '1');
    }
  } catch {}
}

// Memory cache ສຳລັບກວດການສົ່ງຊ້ຳພາຍໃນ 15 ວິນາທີ (In-memory Deduplication)
const recentSubmissions = new Map();

/**
 * ສ້າງ Key ສຳລັບກວດສອບການສົ່ງຊ້ຳ
 */
function makeSubmissionKey(data) {
  if (!data) return '';
  const roomId = String(data.roomId || '').trim();
  const checkIn = String(data.checkIn || '').trim();
  const checkOut = String(data.checkOut || '').trim();
  const guestName = String(data.guestName || '').trim().toLowerCase();
  return `${roomId}__${checkIn}__${checkOut}__${guestName}`;
}

/**
 * 🧹 ລຶບ key ທີ່ເກົ່າເກີນ 15 ວິນາທີອອກຈາກ memory
 */
function cleanupRecentSubmissions() {
  const now = Date.now();
  for (const [key, val] of recentSubmissions.entries()) {
    if (now - val.timestamp > 15000) {
      recentSubmissions.delete(key);
    }
  }
}

/**
 * 🔒 ກວດສອບວ່າເປັນການກົດຊ້ຳ / ສົ່ງຊ້ຳ ຫຼື ບໍ່ (Double-click / Duplicate Prevention)
 * @returns {{ isDuplicate: boolean, existingBooking?: any, reason?: string }}
 */
export function checkDuplicateBooking(bookingData, existingBookings = []) {
  if (!bookingData) return { isDuplicate: false };
  cleanupRecentSubmissions();

  const key = makeSubmissionKey(bookingData);
  if (!key) return { isDuplicate: false };

  // 1. ກວດໃນ Recent Submissions (ກົດປຸ່ມຊ້ຳພາຍໃນ 15 ວິນາທີ)
  if (recentSubmissions.has(key)) {
    const entry = recentSubmissions.get(key);
    return {
      isDuplicate: true,
      existingId: entry.bookingId,
      reason: '⚠️ ລະບົບກວດພົບການກົດບັນທຶກຊ້ຳກັນ (ກະລຸນາລໍຖ້າລະບົບກຳລັງປະມວນຜົນ)',
    };
  }

  // 2. ກວດໃນ existingBookings (ມີການຈອງຫ້ອງດຽວກັນ, ວັນດຽວກັນ, ຊື່ດຽວກັນທີ່ active ແລ້ວ)
  if (Array.isArray(existingBookings) && existingBookings.length > 0) {
    const isConflict = existingBookings.find(b => {
      if (b.roomId !== bookingData.roomId) return false;
      if (b.status === 'cancelled' || b.status === 'no_show') return false;
      // ກວດວັນທີຊ້ອນກັນ
      const overlap = b.checkIn < bookingData.checkOut && b.checkOut > bookingData.checkIn;
      if (!overlap) return false;
      // ຖ້າເປັນລູກຄ້າຊື່ດຽວກັນ ຫຼື ເບີໂທດຽວກັນ
      const sameGuest = (
        (b.guestName && bookingData.guestName && b.guestName.trim().toLowerCase() === bookingData.guestName.trim().toLowerCase()) ||
        (b.guestPhone && bookingData.guestPhone && b.guestPhone.trim() === bookingData.guestPhone.trim() && b.guestPhone.trim() !== '-')
      );
      return sameGuest;
    });

    if (isConflict) {
      return {
        isDuplicate: true,
        existingBooking: isConflict,
        reason: `⚠️ ມີການຈອງນີ້ແລ້ວໃນລະບົບ (ລະຫັດ: ${isConflict.id}) ລະບົບປ້ອງກັນບໍ່ໃຫ້ສ້າງຊ້ຳ`,
      };
    }
  }

  return { isDuplicate: false };
}

/**
 * ບັນທຶກການສົ່ງລົງໃນ memory ເພື່ອກັນການກົດຊ້ຳພາຍໃນ 15 ວິນາທີ
 */
export function recordSubmission(bookingData, bookingId) {
  const key = makeSubmissionKey(bookingData);
  if (!key) return;
  recentSubmissions.set(key, {
    bookingId,
    timestamp: Date.now(),
  });
}

// ============================================================================
// 💾 EMERGENCY LOCAL LEDGER (ບັນທຶກສຳຮອງສຸກເສີນ)
// ============================================================================

/**
 * ດຶງຂໍ້ມູນບັນທຶກສຳຮອງທັງໝົດຈາກ localStorage
 */
export function getEmergencyLedger() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(EMERGENCY_LEDGER_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    console.warn('Failed to read emergency ledger:', err);
    return {};
  }
}

/**
 * ບັນທຶກການຈອງລົງໃນ Emergency Ledger ທັນທີທີ່ສ້າງ/ແກ້ໄຂ
 * ເຖິງແມ່ນວ່າເນັດຈະຫຼຸດ, ເຄື່ອງດັບ, ຫຼື Firebase ມີບັນຫາ ຂໍ້ມູນກໍ່ຈະບໍ່ມີວັນເສຍ!
 */
export function saveEmergencyBooking(booking, status = 'pending_verification') {
  if (!booking || !booking.id || typeof window === 'undefined') return;
  try {
    const ledger = getEmergencyLedger();
    ledger[booking.id] = {
      id: booking.id,
      booking: { ...booking },
      savedAt: new Date().toISOString(),
      timestamp: Date.now(),
      status, // 'synced' | 'pending_verification' | 'deleted'
    };

    // ຮັກສາຈຳນວນລາຍການບໍ່ໃຫ້ເກີນ MAX_LEDGER_ENTRIES
    const keys = Object.keys(ledger);
    if (keys.length > MAX_LEDGER_ENTRIES) {
      const sortedKeys = keys.sort((a, b) => (ledger[a].timestamp || 0) - (ledger[b].timestamp || 0));
      const toRemove = sortedKeys.slice(0, keys.length - MAX_LEDGER_ENTRIES);
      toRemove.forEach(k => delete ledger[k]);
    }

    localStorage.setItem(EMERGENCY_LEDGER_KEY, JSON.stringify(ledger));
  } catch (err) {
    console.warn('Failed to save to emergency ledger:', err);
  }
}

/**
 * ໝາຍວ່າການຈອງໄດ້ຂຶ້ນ Cloud ສຳເລັດແລ້ວ
 */
export function markEmergencyBookingSynced(bookingId) {
  if (!bookingId || typeof window === 'undefined') return;
  try {
    const ledger = getEmergencyLedger();
    if (ledger[bookingId]) {
      ledger[bookingId].status = 'synced';
      ledger[bookingId].syncedAt = new Date().toISOString();
      localStorage.setItem(EMERGENCY_LEDGER_KEY, JSON.stringify(ledger));
    }
  } catch (err) {
    console.warn('Failed to mark synced in emergency ledger:', err);
  }
}

/**
 * ໝາຍວ່າການຈອງຖືກລຶບ
 */
export function markEmergencyBookingDeleted(bookingId) {
  if (!bookingId || typeof window === 'undefined') return;
  try {
    const ledger = getEmergencyLedger();
    if (ledger[bookingId]) {
      ledger[bookingId].status = 'deleted';
      ledger[bookingId].deletedAt = new Date().toISOString();
      localStorage.setItem(EMERGENCY_LEDGER_KEY, JSON.stringify(ledger));
    }
  } catch (err) {
    console.warn('Failed to mark deleted in emergency ledger:', err);
  }
}

/**
 * 🔍 ກວດສອບວ່າລາຍການໃດທີ່ບັນທຶກໄວ້ໃນເຄື່ອງ ແຕ່ຍັງບໍ່ມີໃນ Cloud (ກູ້ຄືນອັດຕະໂນມັດ)
 * @param {Array} activeBookings - ລາຍການການຈອງປັດຈຸບັນໃນລະບົບ
 * @returns {Array} - ລາຍການການຈອງທີ່ຕົກຄ້າງ ແລະ ຄວນກູ້ຄືນ
 */
export function getRecoverableBookings(activeBookings = []) {
  if (typeof window === 'undefined') return [];
  try {
    const ledger = getEmergencyLedger();
    const activeIds = new Set((activeBookings || []).map(b => b.id));
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    const recoverable = [];
    for (const [id, record] of Object.entries(ledger)) {
      // ກູ້ຄືນສະເພາະລາຍການທີ່ຍັງບໍ່ທັນຢືນຢັນຂຶ້ນ Cloud (pending_verification) ເທົ່ານັ້ນ
      // ຖ້າ status === 'synced' ຫຼື 'deleted' ຫ້າມດຶງກັບຄືນ (ປ້ອງກັນຂໍ້ມູນທີ່ຖືກລຶບແລ້ວເດັ້ງກັບຄືນ)
      if (record.status !== 'pending_verification') continue;
      if (record.timestamp && record.timestamp < sevenDaysAgo) continue;
      // ຖ້າບໍ່ມີໃນ activeBookings ແຕ່ມີໃນ ledger
      if (!activeIds.has(id) && record.booking) {
        recoverable.push(record.booking);
      }
    }
    return recoverable;
  } catch (err) {
    console.warn('Failed to get recoverable bookings:', err);
    return [];
  }
}

// ============================================================================
// ✍️ DRAFT AUTO-SAVE (ປ້ອງກັນຂໍ້ມູນເສຍຂະນະປ້ອນຟອມ)
// ============================================================================

export function saveFormDraft(formType, data) {
  if (typeof window === 'undefined' || !data) return;
  try {
    const key = `${DRAFT_KEY}_${formType}`;
    localStorage.setItem(key, JSON.stringify({
      data,
      savedAt: Date.now(),
    }));
  } catch {}
}

export function loadFormDraft(formType, maxAgeMinutes = 60) {
  if (typeof window === 'undefined') return null;
  try {
    const key = `${DRAFT_KEY}_${formType}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const age = (Date.now() - (parsed.savedAt || 0)) / (1000 * 60);
    if (age > maxAgeMinutes) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function clearFormDraft(formType) {
  if (typeof window === 'undefined') return;
  try {
    const key = `${DRAFT_KEY}_${formType}`;
    localStorage.removeItem(key);
  } catch {}
}

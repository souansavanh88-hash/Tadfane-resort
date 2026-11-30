// ================== Cloud (Firebase) — ໃຊ້ເມື່ອເປີດເວັບຜ່ານ Firebase Hosting ==================
// ທຸກຢ່າງທີ່ server ທ້ອງຖິ່ນເຄີຍເຮັດ ແຕ່ເຮັດຜ່ານ Firebase Authentication + Firestore ແທນ.
// ຄວາມປອດໄພຈິງແມ່ນຢູ່ໃນ firestore.rules — ໂຄ້ດນີ້ກວດຊ້ຳເພື່ອໃຫ້ຂໍ້ຄວາມ error ທີ່ເຂົ້າໃຈງ່າຍ.
import { initializeApp, deleteApp } from 'firebase/app';
import {
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  runTransaction,
  query,
  where,
} from 'firebase/firestore';
import { db, auth, firebaseConfig } from '../config/firebase';
import { computeStayPrice, addDaysStr } from '../utils/pricing';
import {
  generateBookingId, generatePublicToken, initialHotelInfo, BLOCKING_STATUSES, todayStr,
} from '../data/initialData';
import { validatePasswordStrength } from '../utils/security';

export const COLL = {
  users: 'hotel_users',
  logins: 'hotel_logins',
  meta: 'hotel_meta',
  rooms: 'hotel_rooms',
  bookings: 'hotel_bookings',
  nights: 'hotel_room_nights',
  publicBookings: 'hotel_public_bookings',
  activitySales: 'hotel_activity_sales',
  activities: 'hotel_activities',
  shiftCloses: 'hotel_shift_closes',
  expenses: 'hotel_expenses',
  maintenance: 'hotel_maintenance',
  ratePlans: 'hotel_rate_plans',
  audit: 'hotel_audit_log',
  info: 'hotel_info',
  private: 'hotel_private',
  discounts: 'hotel_discounts',
};

/** ຊື່ collection ໃນແອັບ → ຊື່ໃນ Firestore */
export const DATA_COLLECTIONS = {
  rooms: COLL.rooms,
  bookings: COLL.bookings,
  activitySales: COLL.activitySales,
  guestActivities: COLL.activities,
  shiftCloses: COLL.shiftCloses,
  expenses: COLL.expenses,
  maintenanceLogs: COLL.maintenance,
  ratePlans: COLL.ratePlans,
  auditLog: COLL.audit,
  discounts: COLL.discounts,
};

/** collection ທີ່ແຕ່ລະບົດບາດອ່ານໄດ້ (ຕ້ອງກົງກັບ firestore.rules) */
export const READABLE = {
  owner: Object.keys(DATA_COLLECTIONS),
  reception: Object.keys(DATA_COLLECTIONS).filter(c => c !== 'auditLog'),
  housekeeping: ['rooms', 'bookings', 'maintenanceLogs', 'guestActivities', 'ratePlans'],
};

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const EMAIL_DOMAIN = 'staff.tadfane-resort.com';
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const rand = () => Math.random().toString(36).slice(2, 8);
export const newId = (prefix) => `${prefix}-${Date.now()}-${rand()}`;

export class CloudError extends Error {
  constructor(message, code = '') { super(message); this.code = code; }
}

// ---------- ແປ error ຂອງ Firebase ເປັນພາສາລາວ ----------
export function friendlyError(err, fallback = 'ເກີດຂໍ້ຜິດພາດ ກະລຸນາລອງໃໝ່') {
  if (err instanceof CloudError) return err.message;
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-email') {
    return 'ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ';
  }
  if (code === 'auth/too-many-requests') return 'ໃສ່ລະຫັດຜິດຫຼາຍເທື່ອເກີນໄປ ບັນຊີຖືກລັອກຊົ່ວຄາວ. ກະລຸນາລໍຖ້າຈັກໜ້ອຍແລ້ວລອງໃໝ່';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return 'ບໍ່ມີອິນເຕີເນັດ ຫຼື ເຊື່ອມຕໍ່ Cloud ບໍ່ໄດ້ — ກະລຸນາກວດສອບເນັດແລ້ວລອງໃໝ່';
  if (code === 'auth/requires-recent-login') return 'ເພື່ອຄວາມປອດໄພ ກະລຸນາອອກຈາກລະບົບ ແລ້ວເຂົ້າໃໝ່ກ່ອນປ່ຽນລະຫັດຜ່ານ';
  if (code === 'auth/weak-password') return 'ລະຫັດຜ່ານອ່ອນເກີນໄປ';
  if (code === 'auth/email-already-in-use') return 'ຊື່ຜູ້ໃຊ້ນີ້ມີໃນລະບົບແລ້ວ';
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return 'ຍັງບໍ່ໄດ້ເປີດ Email/Password ໃນ Firebase Authentication — ກະລຸນາແຈ້ງຜູ້ດູແລລະບົບ';
  }
  if (code === 'permission-denied') return 'ທ່ານບໍ່ມີສິດເຮັດລາຍການນີ້';
  return err?.message || fallback;
}

// ================== AUTH ==================
const loginDoc = (username) => doc(db, COLL.logins, String(username || '').trim().toLowerCase());

async function loadProfile(uid) {
  const snap = await getDoc(doc(db, COLL.users, uid));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

/** ຕິດຕາມສະຖານະການເຂົ້າລະບົບ. cb(user|null) — user ແມ່ນຂໍ້ມູນຈາກ hotel_users */
export function watchAuth(cb) {
  return onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) return cb(null);
    try {
      // ຕອນສ້າງບັນຊີເຈົ້າຂອງຄັ້ງທຳອິດ ເອກະສານຜູ້ໃຊ້ຖືກຂຽນຫຼັງ Auth ບຶດໜຶ່ງ → ລອງໃໝ່ສອງສາມເທື່ອ
      let profile = null;
      for (let i = 0; i < 5 && !profile; i++) {
        profile = await loadProfile(fbUser.uid).catch(() => null);
        if (!profile) await new Promise(r => setTimeout(r, 600));
      }
      if (auth.currentUser?.uid !== fbUser.uid) return undefined; // ມີການປ່ຽນຜູ້ໃຊ້ລະຫວ່າງລໍຖ້າ
      if (!profile || profile.active === false) {
        await signOut(auth);
        return cb(null);
      }
      return cb(profile);
    } catch (e) {
      console.warn('load profile failed:', e);
      return cb(null);
    }
  });
}

/** ກວດວ່າຕັ້ງຄ່າຄັ້ງທຳອິດແລ້ວບໍ່ (ມີບັນຊີເຈົ້າຂອງແລ້ວ) */
export async function isSetupDone() {
  const snap = await getDoc(doc(db, COLL.meta, 'setup'));
  return snap.exists();
}

export async function cloudLogin(username, password) {
  const uname = str(username, 40).toLowerCase();
  if (!uname || !password) throw new CloudError('ກະລຸນາໃສ່ຊື່ຜູ້ໃຊ້ ແລະ ລະຫັດຜ່ານ');
  const map = await getDoc(loginDoc(uname));
  if (!map.exists()) throw new CloudError('ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ');
  const cred = await signInWithEmailAndPassword(auth, map.data().email, password);
  const profile = await loadProfile(cred.user.uid);
  if (!profile) {
    await signOut(auth);
    throw new CloudError('ບັນຊີນີ້ຖືກລຶບອອກຈາກລະບົບແລ້ວ');
  }
  if (profile.active === false) {
    await signOut(auth);
    throw new CloudError('ບັນຊີນີ້ຖືກປິດໃຊ້ງານແລ້ວ');
  }
  return profile;
}

export const cloudLogout = () => signOut(auth);

const makeEmail = (username) => `${username.toLowerCase()}.${Date.now().toString(36)}${rand().slice(0, 3)}@${EMAIL_DOMAIN}`;

/**
 * ສ້າງບັນຊີ Firebase Auth ໃໝ່ ໂດຍບໍ່ໃຫ້ເຈົ້າຂອງທີ່ກຳລັງໃຊ້ງານຢູ່ຫຼຸດອອກຈາກລະບົບ
 * (ໃຊ້ Firebase app ຕົວທີສອງທີ່ບໍ່ບັນທຶກ session)
 */
async function createAuthAccount(email, password) {
  const secondary = initializeApp(firebaseConfig, `secondary-${Date.now()}-${rand()}`);
  try {
    const secAuth = initializeAuth(secondary, { persistence: inMemoryPersistence });
    const cred = await createUserWithEmailAndPassword(secAuth, email, password);
    const uid = cred.user.uid;
    await signOut(secAuth);
    return uid;
  } finally {
    await deleteApp(secondary).catch(() => {});
  }
}

function validateUserInput({ username, name, password }, { requirePassword }) {
  const un = str(username, 40);
  if (!USERNAME_RE.test(un)) throw new CloudError('ຊື່ຜູ້ໃຊ້ຕ້ອງເປັນ a-z, 0-9 ຢ່າງໜ້ອຍ 3 ຕົວ');
  if (!str(name)) throw new CloudError('ກະລຸນາໃສ່ຊື່');
  if (requirePassword || password) {
    const pwErr = validatePasswordStrength(password, un);
    if (pwErr) throw new CloudError(pwErr);
  }
  return un;
}

/** ຕັ້ງຄ່າຄັ້ງທຳອິດ: ສ້າງບັນຊີເຈົ້າຂອງ */
export async function cloudSetupOwner({ username, name, phone, password }) {
  const un = validateUserInput({ username, name, password }, { requirePassword: true });
  if (await isSetupDone()) throw new CloudError('ລະບົບຕັ້ງຄ່າແລ້ວ ກະລຸນາເຂົ້າລະບົບ');
  const email = makeEmail(un);
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const uid = cred.user.uid;
  const now = new Date().toISOString();
  const profile = {
    username: un, name: str(name, 100), phone: str(phone, 40), role: 'owner',
    active: true, mustChangePassword: false, email, createdAt: now,
  };
  const batch = writeBatch(db);
  batch.set(doc(db, COLL.users, uid), profile);
  batch.set(loginDoc(un), { email, uid, username: un });
  batch.set(doc(db, COLL.meta, 'setup'), { ownerUid: uid, setupAt: now });
  await batch.commit();
  return { id: uid, ...profile };
}

export async function cloudListUsers() {
  const snap = await getDocs(collection(db, COLL.users));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function usernameTaken(username, exceptUid = null) {
  const snap = await getDoc(loginDoc(username));
  return snap.exists() && snap.data().uid !== exceptUid;
}

export async function cloudAddUser(data) {
  const un = validateUserInput(data, { requirePassword: true });
  if (await usernameTaken(un)) throw new CloudError('ຊື່ຜູ້ໃຊ້ນີ້ມີໃນລະບົບແລ້ວ');
  const email = makeEmail(un);
  const uid = await createAuthAccount(email, data.password);
  const profile = {
    username: un,
    name: str(data.name || un, 100),
    phone: str(data.phone, 40),
    role: ['owner', 'reception', 'housekeeping'].includes(data.role) ? data.role : 'reception',
    active: true,
    mustChangePassword: true, // ພະນັກງານຕັ້ງລະຫັດຂອງຕົນເອງຕອນເຂົ້າລະບົບຄັ້ງທຳອິດ
    email,
    createdAt: new Date().toISOString(),
  };
  const batch = writeBatch(db);
  batch.set(doc(db, COLL.users, uid), profile);
  batch.set(loginDoc(un), { email, uid, username: un });
  await batch.commit();
  return { id: uid, ...profile };
}

function assertKeepsAnOwner(users, targetId, nextRole, nextActive) {
  const owners = users.filter(u => u.role === 'owner' && u.active !== false);
  const target = users.find(u => u.id === targetId);
  const targetIsActiveOwner = target?.role === 'owner' && target?.active !== false;
  const staysOwner = nextRole === 'owner' && nextActive !== false;
  if (targetIsActiveOwner && !staysOwner && owners.length <= 1) {
    throw new CloudError('ຕ້ອງມີເຈົ້າຂອງຢ່າງໜ້ອຍ 1 ບັນຊີ');
  }
}

/**
 * ແກ້ໄຂຜູ້ໃຊ້. ຖ້າເຈົ້າຂອງຣີເຊັດລະຫັດຂອງຄົນອື່ນ: ສ້າງບັນຊີ Auth ໃໝ່ ແລະ ຍ້າຍຂໍ້ມູນໄປ
 * (Firebase ບໍ່ອະນຸຍາດໃຫ້ປ່ຽນລະຫັດຂອງຄົນອື່ນຈາກ browser) — ບັນຊີເກົ່າຈະໃຊ້ບໍ່ໄດ້ທັນທີ.
 * @returns {Promise<object>} ຂໍ້ມູນຜູ້ໃຊ້ຫຼັງແກ້ (id ອາດປ່ຽນ)
 */
export async function cloudUpdateUser(id, data, { me, users }) {
  const target = users.find(u => u.id === id);
  if (!target) throw new CloudError('ບໍ່ພົບຜູ້ໃຊ້');
  const un = validateUserInput({ ...target, ...data }, { requirePassword: false });
  const nextRole = ['owner', 'reception', 'housekeeping'].includes(data.role) ? data.role : target.role;
  const nextActive = data.active === undefined ? target.active !== false : !!data.active;
  assertKeepsAnOwner(users, id, nextRole, nextActive);
  if (id === me.id && nextActive === false) throw new CloudError('ບໍ່ສາມາດປິດບັນຊີຂອງຕົນເອງໄດ້');

  const usernameChanged = un.toLowerCase() !== String(target.username).toLowerCase();
  if (usernameChanged && await usernameTaken(un, id)) throw new CloudError('ຊື່ຜູ້ໃຊ້ນີ້ມີໃນລະບົບແລ້ວ');

  const profile = {
    username: un,
    name: str(data.name ?? target.name, 100),
    phone: str(data.phone ?? target.phone, 40),
    role: nextRole,
    active: nextActive,
    updatedAt: new Date().toISOString(),
  };

  // ປ່ຽນລະຫັດຂອງຕົນເອງ → ໃຊ້ updatePassword ປົກກະຕິ
  if (data.password && id === me.id) {
    await updatePassword(auth.currentUser, data.password);
  }

  if (data.password && id !== me.id) {
    const email = makeEmail(un);
    const newUid = await createAuthAccount(email, data.password);
    // eslint-disable-next-line no-unused-vars
    const { id: _old, password: _pw, passwordHash: _h, passwordSalt: _s, ...rest } = target;
    const moved = { ...rest, ...profile, email, mustChangePassword: true, passwordResetAt: profile.updatedAt };
    const batch = writeBatch(db);
    batch.set(doc(db, COLL.users, newUid), moved);
    batch.delete(doc(db, COLL.users, id));
    if (usernameChanged) batch.delete(loginDoc(target.username));
    batch.set(loginDoc(un), { email, uid: newUid, username: un });
    await batch.commit();
    return { id: newUid, ...moved };
  }

  const batch = writeBatch(db);
  batch.update(doc(db, COLL.users, id), profile);
  if (usernameChanged) {
    batch.delete(loginDoc(target.username));
    batch.set(loginDoc(un), { email: target.email, uid: id, username: un });
  }
  await batch.commit();
  return { ...target, ...profile, id };
}

export async function cloudDeleteUser(id, { me, users }) {
  const target = users.find(u => u.id === id);
  if (!target) return;
  if (id === me.id) throw new CloudError('ບໍ່ສາມາດລຶບບັນຊີຂອງຕົນເອງໄດ້');
  assertKeepsAnOwner(users, id, null, false);
  const batch = writeBatch(db);
  batch.delete(doc(db, COLL.users, id));
  const map = await getDoc(loginDoc(target.username));
  if (map.exists() && map.data().uid === id) batch.delete(loginDoc(target.username));
  await batch.commit();
}

export async function cloudChangePassword(currentPassword, newPassword, me) {
  const user = auth.currentUser;
  if (!user) throw new CloudError('ກະລຸນາເຂົ້າລະບົບໃໝ່');
  const pwErr = validatePasswordStrength(newPassword, me?.username);
  if (pwErr) throw new CloudError(pwErr);
  if (currentPassword === newPassword) throw new CloudError('ລະຫັດຜ່ານໃໝ່ຕ້ອງບໍ່ຊ້ຳກັບລະຫັດເກົ່າ');
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  } catch (e) {
    if (['auth/invalid-credential', 'auth/wrong-password'].includes(e?.code)) throw new CloudError('ລະຫັດຜ່ານປັດຈຸບັນບໍ່ຖືກຕ້ອງ');
    throw e;
  }
  await updatePassword(user, newPassword);
  const now = new Date().toISOString();
  await updateDoc(doc(db, COLL.users, user.uid), { mustChangePassword: false, passwordChangedAt: now });
  return { ...me, mustChangePassword: false, passwordChangedAt: now };
}

// ================== ຄືນທີ່ຖືກຈອງ (ກັນຈອງຊ້ຳ) ==================
const nightId = (roomId, date) => `${roomId}_${date}`;

/** ລາຍການວັນທີ [checkIn, checkOut) */
export function stayDates(checkIn, checkOut) {
  const out = [];
  if (!isDate(checkIn) || !isDate(checkOut) || checkIn >= checkOut) return out;
  let d = checkIn;
  for (let i = 0; d < checkOut && i < 400; i++) { out.push(d); d = addDaysStr(d, 1); }
  return out;
}

const blocks = (b) => b && BLOCKING_STATUSES.includes(b.status) && isDate(b.checkIn) && isDate(b.checkOut);

/** ຄືນທີ່ຄວນລັອກໄວ້ສຳລັບການຈອງນີ້ (ສະເພາະຄືນທີ່ຍັງບໍ່ຜ່ານໄປ) */
function wantedNights(b) {
  if (!blocks(b)) return [];
  const today = todayStr();
  return stayDates(b.checkIn, b.checkOut).filter(d => d >= today);
}

/**
 * ອັບເດດເອກະສານຄືນທີ່ຖືກຈອງ ໃຫ້ກົງກັບການຈອງ.
 * @returns {Promise<string[]>} ວັນທີທີ່ຊ້ອນກັບການຈອງອື່ນ (ຖ້າມີ)
 */
export async function syncBookingNights(booking, { deleted = false } = {}) {
  const id = booking?.id;
  if (!id) return [];
  const wanted = deleted ? [] : wantedNights(booking);
  const wantedIds = new Set(wanted.map(d => nightId(booking.roomId, d)));
  const existing = await getDocs(query(collection(db, COLL.nights), where('bookingId', '==', id)));

  const stale = existing.docs.filter(d => !wantedIds.has(d.id));
  if (stale.length) {
    const batch = writeBatch(db);
    stale.forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
  const have = new Set(existing.docs.map(d => d.id));
  const missing = wanted.filter(d => !have.has(nightId(booking.roomId, d)));
  if (!missing.length) return [];

  return runTransaction(db, async (tx) => {
    const refs = missing.map(d => doc(db, COLL.nights, nightId(booking.roomId, d)));
    const snaps = await Promise.all(refs.map(r => tx.get(r)));
    const conflicts = [];
    snaps.forEach((s, i) => {
      if (s.exists() && s.data().bookingId !== id) conflicts.push(missing[i]);
      else tx.set(refs[i], { roomId: booking.roomId, date: missing[i], bookingId: id });
    });
    return conflicts;
  });
}

/** ຂໍ້ມູນການຈອງທີ່ລູກຄ້າເບິ່ງໄດ້ຜ່ານລິ້ງ (ບໍ່ມີປະຫວັດການຈ່າຍເງິນ) */
export function publicBookingView(b, room) {
  // eslint-disable-next-line no-unused-vars
  const { payments, notifiedAt, ...rest } = b;
  return {
    ...rest,
    roomNumber: room?.number || b.roomNumber || b.roomId,
    roomType: room?.type || b.roomType || 'standard',
    roomPrice: b.roomPrice || room?.price || 0,
  };
}

/** ອັບເດດໜ້າຢືນຢັນຂອງລູກຄ້າ ໃຫ້ກົງກັບການຈອງ (ບໍ່ລຶບລາຍເຊັນທີ່ລູກຄ້າເຊັນໄວ້) */
export async function syncPublicBooking(booking, room, { deleted = false } = {}) {
  if (!booking?.publicToken) return;
  const ref = doc(db, COLL.publicBookings, booking.publicToken);
  if (deleted) { await deleteDoc(ref).catch(() => {}); return; }
  const view = publicBookingView(booking, room);
  if (!view.signatureDataUrl) { delete view.signatureDataUrl; delete view.signedAt; }
  await setDoc(ref, view, { merge: true });
}

// ================== ລູກຄ້າ (ບໍ່ຕ້ອງ login) ==================
/** ຂໍ້ມູນສຳລັບໜ້າລູກຄ້າ: ຫ້ອງ, ກິດຈະກຳ, ຂໍ້ມູນຣີສອດ, ລາຄາລະດູການ ແລະ ຄືນທີ່ບໍ່ວ່າງ */
export async function fetchCatalog() {
  const today = todayStr();
  const [roomsSnap, actsSnap, infoSnap, plansSnap, nightsSnap] = await Promise.all([
    getDocs(collection(db, COLL.rooms)),
    getDocs(collection(db, COLL.activities)),
    getDoc(doc(db, COLL.info, 'general')),
    getDocs(collection(db, COLL.ratePlans)),
    getDocs(query(collection(db, COLL.nights), where('date', '>=', today))),
  ]);
  return {
    rooms: roomsSnap.docs.map(d => {
      // eslint-disable-next-line no-unused-vars
      const { currentBookingId, ...rest } = d.data();
      return { ...rest, id: d.id };
    }).sort((a, b) => String(a.number || a.id).localeCompare(String(b.number || b.id), undefined, { numeric: true })),
    guestActivities: actsSnap.docs.map(d => ({ ...d.data(), id: d.id })),
    hotelInfo: infoSnap.exists() ? { ...initialHotelInfo, ...infoSnap.data() } : initialHotelInfo,
    ratePlans: plansSnap.docs.map(d => ({ ...d.data(), id: d.id })).filter(p => p.active !== false),
    // ຮູບແບບດຽວກັນກັບ server: { roomId, checkIn, checkOut, status } — 1 ລາຍການຕໍ່ 1 ຄືນ
    busy: nightsSnap.docs.map(d => {
      const n = d.data();
      return { id: `busy-${d.id}`, roomId: n.roomId, checkIn: n.date, checkOut: addDaysStr(n.date, 1), status: 'booked' };
    }),
  };
}

async function takenNights(roomId, dates) {
  const snaps = await Promise.all(dates.map(dt => getDoc(doc(db, COLL.nights, nightId(roomId, dt)))));
  return dates.filter((_, i) => snaps[i].exists());
}

const ROOM_TAKEN_MSG = 'ຂໍອະໄພ ຫ້ອງນີ້ຖືກຈອງໃນວັນທີທີ່ເລືອກແລ້ວ ກະລຸນາເລືອກວັນ ຫຼື ຫ້ອງອື່ນ';

/** ລູກຄ້າຈອງຫ້ອງອອນລາຍ — ກວດ ແລະ ຄິດລາຄາຄືກັນກັບ server ທ້ອງຖິ່ນ */
export async function submitGuestBooking(body) {
  let roomSnap = await getDoc(doc(db, COLL.rooms, String(body.roomId || '')));
  if (!roomSnap.exists()) {
    const qSnap = await getDocs(query(collection(db, COLL.rooms), where('number', '==', String(body.roomId || '').trim())));
    if (!qSnap.empty) {
      roomSnap = qSnap.docs[0];
    }
  }
  if (!roomSnap.exists()) throw new CloudError('ບໍ່ພົບຫ້ອງ');
  const room = { ...roomSnap.data(), id: roomSnap.id };
  if (room.status === 'maintenance') throw new CloudError('ຫ້ອງນີ້ປິດສ້ອມແປງ');
  const { checkIn, checkOut } = body;
  if (!isDate(checkIn) || !isDate(checkOut) || checkIn >= checkOut) throw new CloudError('ວັນທີບໍ່ຖືກຕ້ອງ');
  if (checkIn < todayStr()) throw new CloudError('ບໍ່ສາມາດຈອງວັນທີຜ່ານມາແລ້ວ');
  const guestName = str(body.guestName, 120);
  const guestPhone = str(body.guestPhone, 40);
  if (!guestName || !guestPhone) throw new CloudError('ກະລຸນາໃສ່ຊື່ ແລະ ເບີໂທ');

  const plansSnap = await getDocs(collection(db, COLL.ratePlans));
  const ratePlans = plansSnap.docs.map(d => ({ ...d.data(), id: d.id }));
  const price = computeStayPrice(room, checkIn, checkOut, ratePlans);
  if (price.nights > 60) throw new CloudError('ຈອງອອນລາຍໄດ້ສູງສຸດ 60 ຄືນ');

  const dates = stayDates(checkIn, checkOut);
  if ((await takenNights(room.id, dates)).length) throw new CloudError(ROOM_TAKEN_MSG);

  const base = {
    roomId: room.id,
    checkIn, checkOut,
    nights: price.nights,
    roomPrice: Number(room.price) || 0,
    totalAmount: price.total,
    remainingAmount: price.total,
    discount: 0,
    deposit: 0,
    guestName, guestPhone,
    guestNationality: str(body.guestNationality, 60),
    guestCount: Math.max(1, Math.min(20, Number(body.guestCount) || 1)),
    passportNo: str(body.passportNo, 40).toUpperCase(),
    dob: isDate(body.dob) ? body.dob : '',
    email: str(body.email, 120),
    address: str(body.address, 300),
    notes: str(body.notes, 1000),
    paymentMethod: ['cash', 'transfer', 'qr', 'card'].includes(body.paymentMethod) ? body.paymentMethod : 'cash',
    status: 'pending',
    bookingChannel: 'online',
    checkedInAt: null,
    checkedOutAt: null,
    extraCharges: [],
    payments: [],
    ...(body.groupId ? {
      groupId: body.groupId,
      groupRooms: Array.isArray(body.groupRooms) ? body.groupRooms : [],
      groupTotalAmount: Number(body.groupTotalAmount) || price.total,
      groupRemainingAmount: Number(body.groupRemainingAmount) || price.total,
    } : {}),
  };
  if (price.hasAdjustment) {
    base.nightlyRates = price.nightly.map(n => ({ date: n.date, price: n.price, plan: n.plan?.name || null }));
  }

  // ລອງສູງສຸດ 3 ເທື່ອ (ກໍລະນີລະຫັດການຈອງບັງເອີນຊ້ຳ)
  for (let attempt = 0; attempt < 3; attempt++) {
    const booking = { ...base, id: generateBookingId(), publicToken: generatePublicToken(), createdAt: new Date().toISOString() };
    const batch = writeBatch(db);
    batch.set(doc(db, COLL.bookings, booking.id), booking);
    batch.set(doc(db, COLL.publicBookings, booking.publicToken), publicBookingView(booking, room));
    dates.forEach(dt => batch.set(doc(db, COLL.nights, nightId(room.id, dt)), { roomId: room.id, date: dt, bookingId: booking.id }));
    try {
      await batch.commit();
      return publicBookingView(booking, room);
    } catch (e) {
      if (e?.code !== 'permission-denied') throw e;
      // ມີຄົນຈອງຕັດໜ້າ? ຫຼື ລະຫັດຊ້ຳ → ກວດຄືນ
      if ((await takenNights(room.id, dates)).length) throw new CloudError(ROOM_TAKEN_MSG);
    }
  }
  throw new CloudError('ບໍ່ສາມາດບັນທຶກການຈອງໄດ້ ກະລຸນາລອງໃໝ່ ຫຼື ຕິດຕໍ່ຣີສອດໂດຍກົງ');
}

/** ລູກຄ້າຈອງຫຼາຍຫ້ອງພ້ອມກັນ — ປະມວນຜົນທຸກຫ້ອງພ້ອມກັນໃນ Batch ດຽວແບບໄວທີ່ສຸດ */
export async function submitGuestMultiBooking(bodies) {
  if (!Array.isArray(bodies) || bodies.length === 0) return [];
  if (bodies.length === 1) return [await submitGuestBooking(bodies[0])];

  const plansSnap = await getDocs(collection(db, COLL.ratePlans));
  const ratePlans = plansSnap.docs.map(d => ({ ...d.data(), id: d.id }));

  const roomSnaps = await Promise.all(bodies.map(async b => {
    let snap = await getDoc(doc(db, COLL.rooms, String(b.roomId || '')));
    if (!snap.exists()) {
      const qSnap = await getDocs(query(collection(db, COLL.rooms), where('number', '==', String(b.roomId || '').trim())));
      if (!qSnap.empty) snap = qSnap.docs[0];
    }
    if (!snap.exists()) throw new CloudError(`ບໍ່ພົບຂໍ້ມູນຫ້ອງ ${b.roomId}`);
    return { ...snap.data(), id: snap.id };
  }));

  const prepared = [];
  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i];
    const room = roomSnaps[i];
    if (room.status === 'maintenance') throw new CloudError(`ຫ້ອງ ${room.number} ປິດສ້ອມແປງ`);
    const { checkIn, checkOut } = body;
    if (!isDate(checkIn) || !isDate(checkOut) || checkIn >= checkOut) throw new CloudError('ວັນທີບໍ່ຖືກຕ້ອງ');
    if (checkIn < todayStr()) throw new CloudError('ບໍ່ສາມາດຈອງວັນທີຜ່ານມາແລ້ວ');
    const guestName = str(body.guestName, 120);
    const guestPhone = str(body.guestPhone, 40);
    if (!guestName || !guestPhone) throw new CloudError('ກະລຸນາໃສ່ຊື່ ແລະ ເບີໂທ');

    const price = computeStayPrice(room, checkIn, checkOut, ratePlans);
    const dates = stayDates(checkIn, checkOut);
    const taken = await takenNights(room.id, dates);
    if (taken.length) throw new CloudError(`ຫ້ອງ ${room.number} ຖືກຈອງໃນວັນທີທີ່ເລືອກແລ້ວ`);

    const base = {
      roomId: room.id,
      checkIn, checkOut,
      nights: price.nights,
      roomPrice: Number(room.price) || 0,
      totalAmount: price.total,
      remainingAmount: price.total,
      discount: 0,
      deposit: 0,
      guestName, guestPhone,
      guestNationality: str(body.guestNationality, 60),
      guestCount: Math.max(1, Math.min(20, Number(body.guestCount) || 1)),
      passportNo: str(body.passportNo, 40).toUpperCase(),
      dob: isDate(body.dob) ? body.dob : '',
      email: str(body.email, 120),
      address: str(body.address, 300),
      notes: str(body.notes, 1000),
      paymentMethod: ['cash', 'transfer', 'qr', 'card'].includes(body.paymentMethod) ? body.paymentMethod : 'cash',
      status: 'pending',
      bookingChannel: 'online',
      checkedInAt: null,
      checkedOutAt: null,
      extraCharges: [],
      payments: [],
      ...(body.groupId ? {
        groupId: body.groupId,
        groupRooms: Array.isArray(body.groupRooms) ? body.groupRooms : [],
        groupTotalAmount: Number(body.groupTotalAmount) || price.total,
        groupRemainingAmount: Number(body.groupRemainingAmount) || price.total,
      } : {}),
    };
    if (price.hasAdjustment) {
      base.nightlyRates = price.nightly.map(n => ({ date: n.date, price: n.price, plan: n.plan?.name || null }));
    }
    prepared.push({ base, room, dates });
  }

  const batch = writeBatch(db);
  const results = [];
  const now = new Date().toISOString();

  prepared.forEach(({ base, room, dates }) => {
    const booking = { ...base, id: generateBookingId(), publicToken: generatePublicToken(), createdAt: now };
    batch.set(doc(db, COLL.bookings, booking.id), booking);
    batch.set(doc(db, COLL.publicBookings, booking.publicToken), publicBookingView(booking, room));
    dates.forEach(dt => batch.set(doc(db, COLL.nights, nightId(room.id, dt)), { roomId: room.id, date: dt, bookingId: booking.id }));
    results.push(publicBookingView(booking, room));
  });

  await batch.commit();
  return results;
}

/** ລູກຄ້າຈອງກິດຈະກຳອອນລາຍ */
export async function submitGuestActivity(body) {
  const actSnap = await getDoc(doc(db, COLL.activities, String(body.activityId || '')));
  const act = actSnap.exists() ? { ...actSnap.data(), id: actSnap.id } : null;
  if (!act || !act.price) throw new CloudError('ບໍ່ພົບກິດຈະກຳ');
  const guestName = str(body.guestName, 120);
  const guestPhone = str(body.guestPhone, 40);
  if (!guestName || !guestPhone) throw new CloudError('ກະລຸນາໃສ່ຊື່ ແລະ ເບີໂທ');
  const date = isDate(body.date) ? body.date : todayStr();
  if (date < todayStr()) throw new CloudError('ບໍ່ສາມາດຈອງວັນທີຜ່ານມາແລ້ວ');
  const quantity = Math.max(1, Math.min(50, Math.floor(Number(body.quantity) || 1)));
  const sale = {
    id: newId('AC'),
    activityId: act.id,
    activityLabel: str(body.activityLabel, 100) || act.label,
    price: act.price,
    quantity,
    totalAmount: act.price * quantity,
    guestName, customerName: guestName, guestPhone,
    guestNationality: str(body.guestNationality, 60),
    paymentMethod: ['cash', 'transfer', 'qr', 'card'].includes(body.paymentMethod) ? body.paymentMethod : 'cash',
    date,
    notes: str(body.notes, 1000),
    status: 'booked',
    channel: 'online',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, COLL.activitySales, sale.id), sale);
  return sale;
}

export async function fetchPublicBookingCloud(id, token) {
  if (!token) throw new CloudError('ບໍ່ພົບການຈອງ ຫຼື ລິ້ງບໍ່ຖືກຕ້ອງ');
  const snap = await getDoc(doc(db, COLL.publicBookings, token));
  if (!snap.exists() || snap.data().id !== id) throw new CloudError('ບໍ່ພົບການຈອງ ຫຼື ລິ້ງບໍ່ຖືກຕ້ອງ');
  return snap.data();
}

export async function signPublicBookingCloud(id, token, signatureDataUrl) {
  const sig = String(signatureDataUrl || '');
  if (sig && !/^data:image\/(png|jpeg|webp);base64,/.test(sig)) throw new CloudError('ລາຍເຊັນບໍ່ຖືກຕ້ອງ');
  if (sig.length > 900000) throw new CloudError('ຮູບລາຍເຊັນໃຫຍ່ເກີນໄປ');
  const current = await fetchPublicBookingCloud(id, token);
  const now = new Date().toISOString();
  const patch = { signatureDataUrl: sig, signedAt: sig ? now : '', updatedAt: now };
  await updateDoc(doc(db, COLL.publicBookings, token), patch);
  return { ...current, ...patch };
}

// ================== TELEGRAM ==================
const tgDoc = () => doc(db, COLL.private, 'telegram');

export async function getTelegramSettings() {
  const snap = await getDoc(tgDoc());
  return snap.exists() ? snap.data() : { enabled: false, botToken: '', chatId: '' };
}

export async function saveTelegramSettings({ enabled, chatId, botToken, clearToken }) {
  const cur = await getTelegramSettings();
  const next = {
    enabled: !!enabled,
    chatId: str(chatId, 60),
    botToken: clearToken ? '' : (botToken ? str(botToken, 120) : (cur.botToken || '')),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(tgDoc(), next);
  return { enabled: next.enabled, chatId: next.chatId, hasToken: !!next.botToken };
}

export async function sendTelegram(text, { force = false, settings = null } = {}) {
  const tg = settings || await getTelegramSettings();
  if ((!tg.enabled && !force) || !tg.botToken || !tg.chatId) return { ok: false, skipped: true };
  try {
    const r = await fetch(`https://api.telegram.org/bot${tg.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: tg.chatId, text, disable_web_page_preview: true }),
    });
    const j = await r.json().catch(() => ({}));
    return { ok: !!j.ok, error: j.description };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/**
 * ຈອງສິດສົ່ງແຈ້ງເຕືອນ (ໃຫ້ສົ່ງພຽງເຄື່ອງດຽວ ເຖິງວ່າຈະເປີດແອັບຫຼາຍເຄື່ອງ)
 * @returns {Promise<boolean>} true = ເຄື່ອງນີ້ເປັນຜູ້ສົ່ງ
 */
export async function claimNotification(collKey, id) {
  const ref = doc(db, DATA_COLLECTIONS[collKey], id);
  try {
    return await runTransaction(db, async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists() || s.data().notifiedAt) return false;
      tx.update(ref, { notifiedAt: new Date().toISOString() });
      return true;
    });
  } catch {
    return false;
  }
}

// ================== BACKUP / RESTORE ==================
export async function exportBackup(me) {
  const collections = {};
  for (const [key, name] of Object.entries(DATA_COLLECTIONS)) {
    const snap = await getDocs(collection(db, name));
    collections[key] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
  }
  const info = await getDoc(doc(db, COLL.info, 'general'));
  const users = await cloudListUsers();
  const now = new Date().toISOString();
  await setDoc(doc(db, COLL.meta, 'backup'), { lastAt: now, by: me?.username || '' }, { merge: true }).catch(() => {});
  return {
    format: 'tadfane-backup',
    schema: 1,
    source: 'cloud',
    exportedAt: now,
    exportedBy: me?.username || '',
    // ບັນຊີຜູ້ໃຊ້ (ບໍ່ມີລະຫັດຜ່ານ) — ເກັບໄວ້ເປັນຂໍ້ມູນອ້າງອີງ
    users: users.map(u => ({ id: u.id, username: u.username, name: u.name, phone: u.phone, role: u.role, active: u.active })),
    collections,
    docs: { hotelInfo: info.exists() ? info.data() : initialHotelInfo },
  };
}

export async function getLastBackupInfo() {
  const snap = await getDoc(doc(db, COLL.meta, 'backup'));
  return snap.exists() ? snap.data() : null;
}

/** ກູ້ຄືນຂໍ້ມູນ (ແທນທີ່ຂໍ້ມູນປັດຈຸບັນ). ບັນຊີຜູ້ໃຊ້ບໍ່ຖືກກູ້ຄືນ */
export async function restoreBackup(b, onProgress = () => {}) {
  if (!b || b.format !== 'tadfane-backup' || !b.collections) throw new CloudError('ໄຟລ໌ນີ້ບໍ່ແມ່ນໄຟລ໌ສຳຮອງຂອງລະບົບ');
  const ops = [];
  for (const [key, name] of Object.entries(DATA_COLLECTIONS)) {
    if (key === 'auditLog') continue; // ບັນທຶກການກະທຳ ແກ້/ລຶບບໍ່ໄດ້ (ຕາມກົດຄວາມປອດໄພ)
    const incoming = Array.isArray(b.collections[key]) ? b.collections[key].filter(x => x && x.id != null) : [];
    const keep = new Set(incoming.map(x => String(x.id)));
    const current = await getDocs(collection(db, name));
    current.docs.forEach(d => { if (!keep.has(d.id)) ops.push({ type: 'delete', ref: d.ref }); });
    incoming.forEach(item => ops.push({ type: 'set', ref: doc(db, name, String(item.id)), data: item }));
  }
  if (b.docs?.hotelInfo) ops.push({ type: 'set', ref: doc(db, COLL.info, 'general'), data: b.docs.hotelInfo });

  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach(o => (o.type === 'delete' ? batch.delete(o.ref) : batch.set(o.ref, o.data)));
    await batch.commit();
    onProgress(Math.min(ops.length, i + 400), ops.length);
  }
  // ຄືນທີ່ຖືກຈອງ ແລະ ໜ້າຢືນຢັນຂອງລູກຄ້າ ຈະຖືກສ້າງຄືນອັດຕະໂນມັດ (reconcileBookings) ຕອນໂຫຼດໜ້າໃໝ່
  return { count: ops.length };
}

/**
 * ກວດ ແລະ ແປງໃຫ້ "ຄືນທີ່ຖືກຈອງ" + "ໜ້າຢືນຢັນລູກຄ້າ" ກົງກັບການຈອງທັງໝົດ.
 * ແລ່ນຄັ້ງດຽວຕອນພະນັກງານຕ້ອນຮັບ/ເຈົ້າຂອງເຂົ້າລະບົບ (ແປງຂໍ້ມູນທີ່ຄາດເຄື່ອນໃຫ້ຖືກຕ້ອງເອງ)
 * @returns {Promise<Array<{bookingId, dates}>>} ການຈອງທີ່ຊ້ອນກັນ
 */
export async function reconcileBookings(bookings, rooms) {
  const today = todayStr();
  const live = bookings.filter(b => blocks(b) && b.checkOut > today);
  const liveIds = new Set(live.map(b => b.id));
  const roomOf = (id) => rooms.find(r => r.id === id);

  // 1) ລຶບຄືນທີ່ບໍ່ມີການຈອງຮອງຮັບແລ້ວ
  const nights = await getDocs(query(collection(db, COLL.nights), where('date', '>=', today)));
  const orphan = nights.docs.filter(d => !liveIds.has(d.data().bookingId));
  for (let i = 0; i < orphan.length; i += 400) {
    const batch = writeBatch(db);
    orphan.slice(i, i + 400).forEach(d => batch.delete(d.ref));
    await batch.commit();
  }

  // 2) ສ້າງຄືນທີ່ຂາດ + ໜ້າຢືນຢັນຂອງລູກຄ້າ
  const have = new Map(nights.docs.map(d => [d.id, d.data().bookingId]));
  const conflicts = [];
  for (const b of live) {
    const missing = wantedNights(b).filter(dt => have.get(nightId(b.roomId, dt)) !== b.id);
    if (missing.length) {
      const c = await syncBookingNights(b);
      if (c.length) conflicts.push({ bookingId: b.id, roomId: b.roomId, dates: c });
    }
    if (b.publicToken) {
      const pub = await getDoc(doc(db, COLL.publicBookings, b.publicToken));
      if (!pub.exists()) await syncPublicBooking(b, roomOf(b.roomId));
    }
  }
  return conflicts;
}

/** ລາຍເຊັນທີ່ລູກຄ້າເຊັນຜ່ານລິ້ງ ແຕ່ຍັງບໍ່ໄດ້ຢູ່ໃນການຈອງ */
export async function fetchGuestSignatures() {
  const snap = await getDocs(query(collection(db, COLL.publicBookings), where('signedAt', '>', '')));
  return snap.docs.map(d => d.data());
}


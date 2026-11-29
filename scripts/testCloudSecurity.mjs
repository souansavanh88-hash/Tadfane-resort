// ================== ທົດສອບກົດຄວາມປອດໄພຂອງ Cloud (Firestore rules) ກັບລະບົບຈິງ ==================
//   OWNER_USER=mou OWNER_PASS=xxxx node scripts/testCloudSecurity.mjs
// ສ້າງບັນຊີທົດສອບຊົ່ວຄາວ (reception + housekeeping) ແລະ ການຈອງທົດສອບ ໃນປີ 2030 → ລຶບອອກໝົດຫຼັງທົດສອບ
import crypto from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, deleteUser,
} from 'firebase/auth';
import {
  getFirestore, collection, getDocs, getDoc, doc, setDoc, updateDoc, deleteDoc, writeBatch, query, where, limit,
} from 'firebase/firestore';

const cfg = { apiKey: 'AIzaSyD9XskFK6za1q2r4mAe8Z1B7cY57oPywmM', authDomain: 'tadfane-hotel-laos.firebaseapp.com', projectId: 'tadfane-hotel-laos' };
const OWNER_USER = process.env.OWNER_USER;
const OWNER_PASS = process.env.OWNER_PASS;
if (!OWNER_USER || !OWNER_PASS) { console.error('ຕ້ອງໃສ່ OWNER_USER ແລະ OWNER_PASS'); process.exit(1); }

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); if (!cond) failed++; };
async function allowed(fn) { try { await fn(); return true; } catch (e) { if (e.code === 'permission-denied') return false; throw e; } }

function client(name) {
  const app = initializeApp(cfg, `${name}-${Date.now()}`);
  return { app, auth: getAuth(app), db: getFirestore(app) };
}

const guest = client('guest');
const owner = client('owner');
const rec = client('rec');
const hk = client('hk');

const tag = crypto.randomBytes(3).toString('hex');
const pw = `Test-${crypto.randomBytes(4).toString('hex')}9`;
const created = []; // { username, uid, email }

try {
  // ---------- owner login ----------
  const map = await getDoc(doc(guest.db, 'hotel_logins', OWNER_USER.toLowerCase()));
  ok(map.exists(), 'guest: ອ່ານ hotel_logins/{username} ໄດ້ (ໃຊ້ເຂົ້າລະບົບ)');
  await signInWithEmailAndPassword(owner.auth, map.data().email, OWNER_PASS);
  ok(await allowed(() => getDocs(collection(owner.db, 'hotel_users'))), 'owner: ເບິ່ງລາຍຊື່ຜູ້ໃຊ້ໄດ້');

  // ---------- ສ້າງບັນຊີທົດສອບ (ຄືກັບໃນແອັບ) ----------
  for (const role of ['reception', 'housekeeping']) {
    const username = `zztest-${role.slice(0, 3)}-${tag}`;
    const email = `${username}@staff.tadfane-resort.com`;
    const c = role === 'reception' ? rec : hk;
    const cred = await createUserWithEmailAndPassword(c.auth, email, pw);
    await setDoc(doc(owner.db, 'hotel_users', cred.user.uid), { username, name: `TEST ${role}`, phone: '', role, active: true, mustChangePassword: false, email, createdAt: new Date().toISOString() });
    await setDoc(doc(owner.db, 'hotel_logins', username), { email, uid: cred.user.uid, username });
    created.push({ username, uid: cred.user.uid, client: c });
  }
  const recUid = created[0].uid;

  // ---------- ລູກຄ້າ (ບໍ່ login) ----------
  ok(await allowed(() => getDocs(collection(guest.db, 'hotel_rooms'))), 'guest: ເບິ່ງຫ້ອງໄດ້');
  ok(await allowed(() => getDocs(collection(guest.db, 'hotel_rate_plans'))), 'guest: ເບິ່ງລາຄາລະດູການໄດ້');
  ok(!(await allowed(() => getDocs(collection(guest.db, 'hotel_bookings')))), 'guest: ເບິ່ງການຈອງຂອງຄົນອື່ນບໍ່ໄດ້');
  ok(!(await allowed(() => getDocs(collection(guest.db, 'hotel_users')))), 'guest: ເບິ່ງລາຍຊື່ຜູ້ໃຊ້ບໍ່ໄດ້');
  ok(!(await allowed(() => getDocs(collection(guest.db, 'hotel_logins')))), 'guest: ເບິ່ງລາຍຊື່ login ທັງໝົດບໍ່ໄດ້');
  ok(!(await allowed(() => getDocs(collection(guest.db, 'hotel_expenses')))), 'guest: ເບິ່ງລາຍຈ່າຍບໍ່ໄດ້');
  ok(!(await allowed(() => getDocs(collection(guest.db, 'hotel_private')))), 'guest: ເບິ່ງ Telegram token ບໍ່ໄດ້');
  ok(!(await allowed(() => getDocs(collection(guest.db, 'hotel_audit_log')))), 'guest: ເບິ່ງ audit log ບໍ່ໄດ້');
  ok(!(await allowed(() => updateDoc(doc(guest.db, 'hotel_rooms', '101'), { price: 1 }))), 'guest: ແກ້ລາຄາຫ້ອງບໍ່ໄດ້');
  ok(!(await allowed(() => setDoc(doc(guest.db, 'hotel_users', `hack-${tag}`), { username: 'hack', role: 'owner', active: true }))), 'guest: ສ້າງບັນຊີເຈົ້າຂອງປອມບໍ່ໄດ້');
  ok(!(await allowed(() => setDoc(doc(guest.db, 'hotel_meta', 'setup'), { ownerUid: 'x' }))), 'guest: ຣີເຊັດການຕັ້ງຄ່າຄັ້ງທຳອິດບໍ່ໄດ້');

  // ການຈອງອອນລາຍ
  const roomId = '101';
  const bId = `BKTEST-${tag}`;
  const token = `tok${crypto.randomBytes(12).toString('hex')}`;
  const dates = ['2030-01-10', '2030-01-11'];
  const booking = {
    id: bId, publicToken: token, roomId, checkIn: dates[0], checkOut: '2030-01-12', nights: 2, roomPrice: 150000,
    totalAmount: 300000, remainingAmount: 300000, discount: 0, deposit: 0, guestName: 'TEST GUEST', guestPhone: '020 0000 0000',
    guestNationality: '', guestCount: 2, passportNo: '', dob: '', email: '', address: '', notes: 'security test',
    paymentMethod: 'cash', status: 'pending', bookingChannel: 'online', createdAt: new Date().toISOString(),
    checkedInAt: null, checkedOutAt: null, extraCharges: [], payments: [],
  };
  // eslint-disable-next-line no-unused-vars
  const { payments: _p, ...pubView } = booking;
  const commitGuest = (b, tok, ds) => {
    const batch = writeBatch(guest.db);
    batch.set(doc(guest.db, 'hotel_bookings', b.id), b);
    batch.set(doc(guest.db, 'hotel_public_bookings', tok), { ...pubView, id: b.id, publicToken: tok, roomNumber: roomId });
    ds.forEach(dt => batch.set(doc(guest.db, 'hotel_room_nights', `${roomId}_${dt}`), { roomId, date: dt, bookingId: b.id }));
    return batch.commit();
  };
  ok(await allowed(() => commitGuest(booking, token, dates)), 'guest: ຈອງຫ້ອງອອນລາຍໄດ້');
  const b2 = { ...booking, id: `BKTEST2-${tag}`, publicToken: `${token}x` };
  ok(!(await allowed(() => commitGuest(b2, `${token}x`, dates))), 'guest: ຈອງຊ້ອນຫ້ອງ/ວັນທີດຽວກັນບໍ່ໄດ້ (ກັນຈອງຊ້ຳ)');
  const b3 = { ...booking, id: `BKTEST3-${tag}`, publicToken: `${token}y`, deposit: 500000 };
  ok(!(await allowed(() => commitGuest(b3, `${token}y`, ['2030-02-01']))), 'guest: ປອມເງິນມັດຈຳບໍ່ໄດ້');
  const b4 = { ...booking, id: `BKTEST4-${tag}`, publicToken: `${token}z`, status: 'booked' };
  ok(!(await allowed(() => commitGuest(b4, `${token}z`, ['2030-03-01']))), 'guest: ຂ້າມການຢືນຢັນ (status=booked) ບໍ່ໄດ້');
  ok(!(await allowed(() => updateDoc(doc(guest.db, 'hotel_bookings', bId), { status: 'booked' }))), 'guest: ແກ້ໄຂການຈອງບໍ່ໄດ້');
  ok(!(await allowed(() => deleteDoc(doc(guest.db, 'hotel_room_nights', `${roomId}_${dates[0]}`)))), 'guest: ລຶບການລັອກຄືນບໍ່ໄດ້');

  // ໜ້າຢືນຢັນຂອງລູກຄ້າ
  ok(await allowed(() => getDoc(doc(guest.db, 'hotel_public_bookings', token))), 'guest: ເປີດລິ້ງຢືນຢັນການຈອງ (ມີ token) ໄດ້');
  ok(!(await allowed(() => getDocs(collection(guest.db, 'hotel_public_bookings')))), 'guest: ເບິ່ງລາຍການລິ້ງທັງໝົດບໍ່ໄດ້');
  ok(await allowed(() => updateDoc(doc(guest.db, 'hotel_public_bookings', token), { signatureDataUrl: 'data:image/png;base64,iVBORw0KGgo=', signedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })), 'guest: ເຊັນຊື່ຜ່ານລິ້ງໄດ້');
  ok(!(await allowed(() => updateDoc(doc(guest.db, 'hotel_public_bookings', token), { totalAmount: 1 }))), 'guest: ແກ້ຍອດເງິນໃນລິ້ງບໍ່ໄດ້');
  const busy = await getDocs(query(collection(guest.db, 'hotel_room_nights'), where('date', '>=', '2030-01-01'), limit(5)));
  ok(busy.docs.some(d => d.data().bookingId === bId), 'guest: ເຫັນວ່າຫ້ອງບໍ່ວ່າງ (ຄືນທີ່ຖືກຈອງ)');

  // ກິດຈະກຳ
  const acts = await getDocs(collection(guest.db, 'hotel_activities'));
  const act = acts.docs.map(d => ({ ...d.data(), id: d.id })).find(a => a.price);
  const sale = (over) => ({
    id: `ACTEST-${tag}`, activityId: act.id, activityLabel: act.label, price: act.price, quantity: 2, totalAmount: act.price * 2,
    guestName: 'TEST', customerName: 'TEST', guestPhone: '020', guestNationality: '', paymentMethod: 'cash', date: '2030-01-10',
    notes: '', status: 'booked', channel: 'online', createdAt: new Date().toISOString(), ...over,
  });
  ok(!(await allowed(() => setDoc(doc(guest.db, 'hotel_activity_sales', `ACTEST-${tag}`), sale({ price: 1, totalAmount: 2 })))), 'guest: ປອມລາຄາກິດຈະກຳບໍ່ໄດ້');
  ok(await allowed(() => setDoc(doc(guest.db, 'hotel_activity_sales', `ACTEST-${tag}`), sale({}))), 'guest: ຈອງກິດຈະກຳອອນລາຍໄດ້');

  // ---------- reception ----------
  ok(await allowed(() => getDocs(collection(rec.db, 'hotel_bookings'))), 'reception: ເບິ່ງການຈອງໄດ້');
  ok(!(await allowed(() => getDocs(collection(rec.db, 'hotel_audit_log')))), 'reception: ເບິ່ງ audit log ບໍ່ໄດ້');
  ok(!(await allowed(() => getDocs(collection(rec.db, 'hotel_users')))), 'reception: ເບິ່ງລາຍຊື່ຜູ້ໃຊ້ບໍ່ໄດ້');
  ok(!(await allowed(() => setDoc(doc(rec.db, 'hotel_rate_plans', `rp-${tag}`), { name: 'x' }))), 'reception: ແກ້ລາຄາລະດູການບໍ່ໄດ້');
  ok(!(await allowed(() => updateDoc(doc(rec.db, 'hotel_users', recUid), { role: 'owner' }))), 'reception: ເລື່ອນຕົນເອງເປັນເຈົ້າຂອງບໍ່ໄດ້');
  ok(!(await allowed(() => setDoc(doc(rec.db, 'hotel_audit_log', `LG-${tag}`), { userId: 'someone-else', action: 'x' }))), 'reception: ປອມ audit ໃນນາມຄົນອື່ນບໍ່ໄດ້');
  ok(await allowed(() => setDoc(doc(rec.db, 'hotel_expenses', `EXTEST-${tag}`), { id: `EXTEST-${tag}`, amount: 1 })), 'reception: ບັນທຶກລາຍຈ່າຍໄດ້');
  ok(await allowed(() => deleteDoc(doc(rec.db, 'hotel_expenses', `EXTEST-${tag}`))), 'reception: ລຶບລາຍຈ່າຍໄດ້');

  // ---------- housekeeping ----------
  ok(await allowed(() => getDocs(collection(hk.db, 'hotel_bookings'))), 'housekeeping: ເບິ່ງການຈອງໄດ້');
  ok(!(await allowed(() => getDocs(collection(hk.db, 'hotel_expenses')))), 'housekeeping: ເບິ່ງລາຍຈ່າຍບໍ່ໄດ້');
  ok(!(await allowed(() => updateDoc(doc(hk.db, 'hotel_bookings', bId), { status: 'cancelled' }))), 'housekeeping: ແກ້ການຈອງບໍ່ໄດ້');

  // ---------- ປິດບັນຊີ ----------
  await updateDoc(doc(owner.db, 'hotel_users', recUid), { active: false });
  ok(!(await allowed(() => getDocs(collection(rec.db, 'hotel_bookings')))), 'ບັນຊີທີ່ຖືກປິດ: ເຂົ້າເຖິງຂໍ້ມູນບໍ່ໄດ້ທັນທີ');
  await updateDoc(doc(owner.db, 'hotel_users', recUid), { active: true });

  // ---------- ລຶບຂໍ້ມູນທົດສອບ ----------
  const clean = writeBatch(rec.db);
  clean.delete(doc(rec.db, 'hotel_bookings', bId));
  clean.delete(doc(rec.db, 'hotel_public_bookings', token));
  dates.forEach(dt => clean.delete(doc(rec.db, 'hotel_room_nights', `${roomId}_${dt}`)));
  clean.delete(doc(rec.db, 'hotel_activity_sales', `ACTEST-${tag}`));
  ok(await allowed(() => clean.commit()), 'reception: ລຶບການຈອງ + ຄືນ + ລິ້ງ ໄດ້ (ລຶບຂໍ້ມູນທົດສອບ)');
} catch (e) {
  failed++;
  console.error('❌ test crashed:', e);
} finally {
  for (const u of created) {
    await deleteDoc(doc(owner.db, 'hotel_users', u.uid)).catch(() => {});
    await deleteDoc(doc(owner.db, 'hotel_logins', u.username)).catch(() => {});
    if (u.client.auth.currentUser) await deleteUser(u.client.auth.currentUser).catch(() => {});
  }
  await signOut(owner.auth).catch(() => {});
  for (const c of [guest, owner, rec, hk]) await deleteApp(c.app).catch(() => {});
}

console.log(failed ? `\n${failed} test(s) failed` : '\nAll cloud security tests passed 🎉');
process.exit(failed ? 1 : 0);

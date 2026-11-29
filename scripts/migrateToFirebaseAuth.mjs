// ================== ຍ້າຍບັນຊີຜູ້ໃຊ້ໄປໃຊ້ Firebase Authentication (ແລ່ນຄັ້ງດຽວ) ==================
// ຕ້ອງແລ່ນ "ກ່ອນ" deploy firestore.rules ໃໝ່ (ຕອນກົດເກົ່າຍັງເປີດຢູ່).
//   node scripts/migrateToFirebaseAuth.mjs
// - ສ້າງບັນຊີ Firebase Auth ໃຫ້ທຸກຄົນໃນ hotel_users
// - ລຶບລະຫັດຜ່ານ (ທັງແບບທຳມະດາ ແລະ hash) ອອກຈາກ Firestore
// - ທຸກຄົນຕ້ອງຕັ້ງລະຫັດໃໝ່ຕອນເຂົ້າລະບົບຄັ້ງທຳອິດ (ລະຫັດເກົ່າເຄີຍຖືກເກັບແບບເປີດເຜີຍ)
import crypto from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, collection, getDocs, doc, writeBatch, getDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyD9XskFK6za1q2r4mAe8Z1B7cY57oPywmM',
  authDomain: 'tadfane-hotel-laos.firebaseapp.com',
  projectId: 'tadfane-hotel-laos',
};
const EMAIL_DOMAIN = 'staff.tadfane-resort.com';

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

function tempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[crypto.randomInt(chars.length)];
  for (let i = 0; i < 4; i++) s += digits[crypto.randomInt(digits.length)];
  return `Tf-${s}`;
}

async function createAccount(email, password) {
  const sec = initializeApp(firebaseConfig, `mig-${Date.now()}-${Math.random()}`);
  try {
    const cred = await createUserWithEmailAndPassword(getAuth(sec), email, password);
    const uid = cred.user.uid;
    await signOut(getAuth(sec));
    return uid;
  } finally {
    await deleteApp(sec);
  }
}

const snap = await getDocs(collection(db, 'hotel_users'));
const results = [];
let ownerUid = null;

for (const d of snap.docs) {
  const u = d.data();
  if (u.email && !u.passwordHash && !u.password) {
    console.log(`= ${u.username}: ຍ້າຍແລ້ວ (ຂ້າມ)`);
    if (u.role === 'owner' && u.active !== false) ownerUid = ownerUid || d.id;
    continue;
  }
  const username = String(u.username || '').trim();
  if (!username) { console.log(`! ຂ້າມເອກະສານ ${d.id} (ບໍ່ມີຊື່ຜູ້ໃຊ້)`); continue; }

  const hasPlain = typeof u.password === 'string' && u.password.length >= 6;
  const password = hasPlain ? u.password : tempPassword();
  const email = `${username.toLowerCase()}.${Date.now().toString(36)}@${EMAIL_DOMAIN}`;
  const uid = await createAccount(email, password);

  const profile = {
    username,
    name: u.name || username,
    phone: u.phone || '',
    role: ['owner', 'reception', 'housekeeping'].includes(u.role) ? u.role : 'reception',
    active: u.active !== false,
    mustChangePassword: true,
    email,
    createdAt: u.createdAt || new Date().toISOString(),
    migratedAt: new Date().toISOString(),
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'hotel_users', uid), profile);
  batch.set(doc(db, 'hotel_logins', username.toLowerCase()), { email, uid, username });
  batch.delete(d.ref);
  await batch.commit();

  if (profile.role === 'owner' && profile.active) ownerUid = ownerUid || uid;
  results.push({ username, role: profile.role, password, temporary: !hasPlain });
  console.log(`✓ ${username} (${profile.role}) → ${uid}`);
}

if (ownerUid) {
  const setup = await getDoc(doc(db, 'hotel_meta', 'setup'));
  if (!setup.exists()) {
    const b = writeBatch(db);
    b.set(doc(db, 'hotel_meta', 'setup'), { ownerUid, setupAt: new Date().toISOString() });
    await b.commit();
    console.log('✓ hotel_meta/setup ສ້າງແລ້ວ');
  }
}

const info = await getDoc(doc(db, 'hotel_info', 'general'));
if (info.exists()) {
  const h = info.data();
  console.log('\nຂໍ້ມູນຣີສອດ:', JSON.stringify({ name: h.name, phone: h.phone, whatsapp: h.whatsapp, email: h.email, lineContact: h.lineContact }));
}

console.log('\n================ ລະຫັດສຳລັບເຂົ້າລະບົບຄັ້ງທຳອິດ ================');
for (const r of results) console.log(`${r.username.padEnd(14)} ${r.role.padEnd(13)} ${r.password}${r.temporary ? '   (ລະຫັດຊົ່ວຄາວ)' : ''}`);
console.log('ທຸກຄົນຈະຖືກບັງຄັບໃຫ້ຕັ້ງລະຫັດໃໝ່ຫຼັງເຂົ້າລະບົບ.');
process.exit(0);

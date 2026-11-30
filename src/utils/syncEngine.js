// ================== Sync engine: ເຊື່ອມຂໍ້ມູນລະຫວ່າງເຄື່ອງ (Server ທ້ອງຖິ່ນ ຫຼື Cloud Firestore) ==================
import { api, getToken, CLIENT_ID } from './api';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  DATA_COLLECTIONS,
  READABLE,
  COLL,
  newId,
  syncBookingNights,
  syncPublicBooking,
  reconcileBookings,
  claimNotification,
  sendTelegram,
  getTelegramSettings,
} from '../services/cloud';
import { computeStayPrice } from './pricing';
import {
  saveEmergencyBooking,
  markEmergencyBookingSynced,
  markEmergencyBookingDeleted,
} from './bookingProtection';

const OUTBOX_KEY = 'hotel_outbox';
const BATCH = 25;

const listeners = new Map();
const globalListeners = new Set();

let state = { collections: {}, docs: {} };
let loaded = false;
let outbox = loadOutbox();
let flushing = false;
let retryTimer = null;
let es = null;
let reconnectTimer = null;
let status = 'idle';
let running = false;
let isFirebaseMode = false;
let fbUnsubscribers = [];
let actor = null; // ຜູ້ໃຊ້ທີ່ກຳລັງເຂົ້າລະບົບ (Cloud mode)

// 🛡️ ຈັດການ in-flight writes ເພື່ອບໍ່ໃຫ້ snapshot ຈາກ server ຂຽນທັບຂໍ້ມູນທີ່ກຳລັງບັນທຶກ (ກັນຂໍ້ມູນຫາຍ ແລະ ເດັ້ງ)
const pendingLocalWrites = new Map(); // coll -> Map(id -> item)
function getPendingColl(coll) {
  if (!pendingLocalWrites.has(coll)) pendingLocalWrites.set(coll, new Map());
  return pendingLocalWrites.get(coll);
}

export function setFirebaseMode(val) {
  isFirebaseMode = !!val;
}
export const isFirebase = () => isFirebaseMode;

/** ກຳນົດຜູ້ໃຊ້ປັດຈຸບັນ (ໃຊ້ໃນ Cloud mode ເພື່ອບັນທຶກ audit ແລະ ກຳນົດສິດ) */
export function setActor(user) {
  actor = user ? { id: user.id, username: user.username, name: user.name, role: user.role } : null;
}

const isFrontDesk = () => actor && ['owner', 'reception'].includes(actor.role);

function loadOutbox() {
  try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]'); } catch { return []; }
}
function saveOutbox() {
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox)); } catch { /* ignore */ }
}

function emit(key, kind, payload) {
  const set = listeners.get(key);
  if (set) set.forEach(fn => fn(kind, payload));
}
function emitGlobal(msg) {
  globalListeners.forEach(fn => fn(msg));
}
function setStatus(s) {
  if (status === s) return;
  status = s;
  emitGlobal({ type: 'status' });
}

export function subscribe(key, fn) {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(fn);
  return () => listeners.get(key)?.delete(fn);
}
export function onGlobal(fn) {
  globalListeners.add(fn);
  return () => globalListeners.delete(fn);
}

export const isLoaded = () => loaded;
export const getStatus = () => ({ status, pending: outbox.length, loaded });
export const getCollection = (name) => state.collections[name];
export const getDoc = (name) => state.docs[name];

// ---------- ops helpers ----------
export function applyOps(list, ops) {
  const next = Array.isArray(list) ? list.slice() : [];
  for (const o of ops) {
    if (o.op === 'upsert' && o.item) {
      const i = next.findIndex(x => x.id === o.item.id);
      if (i >= 0) next[i] = o.item;
      else {
        const idx = Number.isInteger(o.index) ? Math.min(Math.max(0, o.index), next.length) : 0;
        next.splice(idx, 0, o.item);
      }
    } else if (o.op === 'delete') {
      const i = next.findIndex(x => x.id === o.id);
      if (i >= 0) next.splice(i, 1);
    }
  }
  return next;
}

export function diffById(prev, next) {
  const prevMap = new Map((prev || []).map(x => [x?.id, x]));
  const ops = [];
  (next || []).forEach((item, index) => {
    if (item == null || item.id == null) return;
    const old = prevMap.get(item.id);
    prevMap.delete(item.id);
    if (old === item) return;
    if (!old || JSON.stringify(old) !== JSON.stringify(item)) ops.push({ op: 'upsert', item, index });
  });
  for (const id of prevMap.keys()) if (id != null) ops.push({ op: 'delete', id });
  return ops;
}

// ---------- Cloud: ຜົນຂ້າງຄຽງຂອງການແກ້ໄຂການຈອງ ----------
const roomById = (id) => (state.collections.rooms || []).find(r => r.id === id);

function cloudWriteFailed(err) {
  console.warn('Firestore write failed:', err);
  emitGlobal({ type: 'error', message: writeErrorMessage(err) });
}

export function writeErrorMessage(err) {
  const raw = String(err?.message || err || '');
  if (err?.code === 'permission-denied') return 'ບໍ່ສາມາດບັນທຶກໄດ້: ທ່ານບໍ່ມີສິດແກ້ໄຂລາຍການນີ້';
  if (err?.code === 'invalid-argument' && /size|bytes|exceeds/i.test(raw)) {
    return 'ບັນທຶກບໍ່ສຳເລັດ: ຮູບ/ຂໍ້ມູນໃຫຍ່ເກີນໄປ (ເກີນ 1 MB) — ກະລຸນາລຶບຮູບອອກບາງຮູບ ແລ້ວລອງໃໝ່';
  }
  return `ບັນທຶກຂຶ້ນ Cloud ບໍ່ສຳເລັດ: ${raw}`;
}

/**
 * ບັນທຶກເອກະສານດຽວ ແລະ ລໍຖ້າຜົນຈາກ Cloud (ໃຊ້ກັບຟອມທີ່ມີຮູບ ເພື່ອບໍ່ໃຫ້ປິດຟອມກ່ອນຮູ້ວ່າສຳເລັດ).
 * @returns {Promise<'saved'|'queued'|'local'>} 'queued' = ບໍ່ມີເນັດ, ຈະສົ່ງເອງເມື່ອເນັດກັບມາ
 */
export async function writeItemNow(coll, item) {
  if (!isFirebaseMode) return 'local';
  const fsColl = DATA_COLLECTIONS[coll] || coll;
  const write = setDoc(doc(db, fsColl, String(item.id)), item);
  const timeout = new Promise(resolve => setTimeout(() => resolve('queued'), 15000));
  const res = await Promise.race([write.then(() => 'saved'), timeout]);
  if (res === 'queued') write.catch(cloudWriteFailed);
  return res;
}

async function afterBookingWrite(booking, { deleted = false } = {}) {
  if (!isFrontDesk()) return;
  try {
    const conflicts = await syncBookingNights(booking, { deleted });
    if (conflicts.length) {
      const room = roomById(booking.roomId);
      emitGlobal({
        type: 'error',
        message: `⚠️ ຈອງຊ້ອນ! ຫ້ອງ ${room?.number || booking.roomId} ວັນທີ ${conflicts.join(', ')} ມີການຈອງອື່ນແລ້ວ — ກະລຸນາກວດສອບການຈອງ ${booking.id}`,
      });
    }
    await syncPublicBooking(booking, roomById(booking.roomId), { deleted });
  } catch (e) {
    console.warn('booking side effects failed:', e);
  }
}

// ---------- push (local → server / Firestore) ----------
function enqueue(item) {
  outbox.push(item);
  saveOutbox();
  emitGlobal({ type: 'status' });
  flush();
}

export function pushOps(coll, ops) {
  if (!ops.length) return;
  const prevList = state.collections[coll] || [];
  state.collections[coll] = applyOps(prevList, ops);
  if (isFirebaseMode) {
    const fsColl = DATA_COLLECTIONS[coll] || coll;
    const pendingMap = getPendingColl(coll);
    for (const o of ops) {
      if (o.op === 'upsert' && o.item && o.item.id != null) {
        // 🛡️ ບັນທຶກສຳຮອງສຸກເສີນລົງ localStorage ທັນທີ (ກັນເນັດຫຼຸດ/ເຄື່ອງດັບ)
        if (coll === 'bookings') {
          saveEmergencyBooking(o.item);
        }
        pendingMap.set(String(o.item.id), o.item);

        // ຂຽນທັບທັງເອກະສານ (ບໍ່ merge) ເພື່ອໃຫ້ຊ່ອງທີ່ຖືກລຶບອອກ ຫາຍໄປແທ້
        setDoc(doc(db, fsColl, String(o.item.id)), o.item)
          .then(() => {
            pendingMap.delete(String(o.item.id));
            if (coll === 'bookings') {
              markEmergencyBookingSynced(o.item.id);
              afterBookingWrite(o.item);
            }
          })
          .catch((err) => {
            pendingMap.delete(String(o.item.id));
            cloudWriteFailed(err);
          });
      } else if (o.op === 'delete' && o.id != null) {
        const prev = prevList.find(x => x.id === o.id);
        pendingMap.delete(String(o.id));
        if (coll === 'bookings') {
          markEmergencyBookingDeleted(o.id);
        }
        deleteDoc(doc(db, fsColl, String(o.id)))
          .then(() => { if (coll === 'bookings' && prev) afterBookingWrite(prev, { deleted: true }); })
          .catch(cloudWriteFailed);
      }
    }
    return;
  }
  enqueue({ type: 'ops', coll, ops });
}

export function pushDoc(name, value) {
  state.docs[name] = value;
  if (isFirebaseMode) {
    if (name === 'hotelInfo') {
      setDoc(doc(db, COLL.info, 'general'), value).catch(cloudWriteFailed);
    }
    return;
  }
  enqueue({ type: 'doc', name, value });
}

export function pushAudit(entry) {
  if (isFirebaseMode) {
    if (!actor) return;
    const id = newId('LG');
    setDoc(doc(db, COLL.audit, id), {
      id,
      at: new Date().toISOString(),
      userId: actor.id,
      username: actor.username,
      userName: actor.name,
      role: actor.role,
      action: String(entry.action || '').slice(0, 60),
      details: String(entry.details || '').slice(0, 2000),
      meta: entry.meta || {},
    }).catch(e => console.warn('audit write failed:', e));
    return;
  }
  if (!getToken()) return;
  enqueue({ type: 'audit', entry });
}

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; flush(); }, 4000);
}

export async function flush() {
  if (isFirebaseMode) return; // Firestore SDK ຈັດການຄິວ offline ເອງ
  if (flushing || !getToken() || outbox.length === 0) return;
  flushing = true;
  try {
    while (outbox.length) {
      const batch = outbox.slice(0, BATCH);
      const res = await api('/api/sync', { method: 'POST', body: { clientId: CLIENT_ID, batch } });
      outbox.splice(0, batch.length);
      saveOutbox();
      if (res?.rejected) {
        emitGlobal({ type: 'error', message: `ການປ່ຽນແປງ ${res.rejected} ລາຍການ ບໍ່ໄດ້ບັນທຶກ ເພາະທ່ານບໍ່ມີສິດ` });
        await reload().catch(() => {});
      }
    }
    if (running && es && es.readyState === 1) setStatus('online');
  } catch (e) {
    if (e.status === 0 || e.status >= 500) {
      setStatus('offline');
      scheduleRetry();
    } else if (e.status !== 401) {
      outbox.splice(0, Math.min(BATCH, outbox.length));
      saveOutbox();
      emitGlobal({ type: 'error', message: e.message });
      reload().catch(() => {});
    }
  } finally {
    flushing = false;
    emitGlobal({ type: 'status' });
  }
}

// ================== Cloud: ແຈ້ງເຕືອນການຈອງອອນລາຍ ==================
const fmtKip = (n) => `${new Intl.NumberFormat('en-US').format(Math.round(Number(n) || 0))} ₭`;
const isOnlineBooking = (b) => b?.bookingChannel === 'online' && b?.status === 'pending';
const isOnlineActivity = (s) => s?.channel === 'online' && s?.status === 'booked';

/** ເຄື່ອງດຽວ (ທີ່ຈອງສິດໄດ້) ກວດລາຄາ ແລະ ສົ່ງ Telegram */
async function handleNewOnlineBooking(b) {
  if (!(await claimNotification('bookings', b.id))) return;
  const room = roomById(b.roomId);
  let priceNote = '';
  // ກວດລາຄາຄືນ (ກັນລູກຄ້າແກ້ລາຄາເອງ) — ໃຊ້ລາຄາຫ້ອງ ແລະ ລາຄາລະດູການຈາກລະບົບ
  if (room) {
    const price = computeStayPrice(room, b.checkIn, b.checkOut, state.collections.ratePlans || []);
    if (price.nights > 0 && Number(b.totalAmount) !== price.total) {
      const fixed = {
        ...b,
        notifiedAt: b.notifiedAt || new Date().toISOString(),
        totalAmount: price.total,
        remainingAmount: Math.max(0, price.total - Number(b.deposit || 0)),
        roomPrice: Number(room.price) || 0,
        nightlyRates: price.hasAdjustment
          ? price.nightly.map(n => ({ date: n.date, price: n.price, plan: n.plan?.name || null }))
          : null,
        priceCorrectedFrom: b.totalAmount,
      };
      await setDoc(doc(db, COLL.bookings, b.id), fixed, { merge: true }).catch(() => {});
      priceNote = `\n⚠️ ລາຄາທີ່ສົ່ງມາບໍ່ກົງ (${fmtKip(b.totalAmount)}) — ລະບົບແກ້ເປັນ ${fmtKip(price.total)} ແລ້ວ`;
      b = fixed;
    }
  }
  pushAudit({ action: 'booking.online', details: `ລູກຄ້າຈອງອອນລາຍ ${b.id}: ຫ້ອງ ${room?.number || b.roomId} ວັນທີ ${b.checkIn} ຫາ ${b.checkOut} (${b.guestName})` });
  await sendTelegram(
    `🌐 ການຈອງອອນລາຍໃໝ່ (ລໍຢືນຢັນ)\n` +
    `ລະຫັດ: ${b.id}\nຊື່: ${b.guestName}\nເບີໂທ: ${b.guestPhone}\n` +
    `ຫ້ອງ: ${room?.number || b.roomId} (${room?.type || '-'})\nວັນທີ: ${b.checkIn} → ${b.checkOut} (${b.nights} ຄືນ)\n` +
    `ຍອດ: ${fmtKip(b.totalAmount)}${b.notes ? `\nໝາຍເຫດ: ${b.notes}` : ''}${priceNote}`,
    { settings: await getTelegramSettings().catch(() => null) },
  );
}

async function handleNewOnlineActivity(s) {
  if (!(await claimNotification('activitySales', s.id))) return;
  pushAudit({ action: 'activity.online', details: `ລູກຄ້າຈອງກິດຈະກຳ "${s.activityLabel}" ${s.quantity} ປີ້ ວັນທີ ${s.date} (${s.guestName})` });
  await sendTelegram(
    `🎟️ ຈອງກິດຈະກຳອອນລາຍໃໝ່\nກິດຈະກຳ: ${s.activityLabel} × ${s.quantity}\nວັນທີ: ${s.date}\nຊື່: ${s.guestName}\nເບີໂທ: ${s.guestPhone}\nຍອດ: ${fmtKip(s.totalAmount)}`,
    { settings: await getTelegramSettings().catch(() => null) },
  );
}

/** ກວດການປ່ຽນແປງຈາກ Cloud ເພື່ອແຈ້ງເຕືອນ (ສະເພາະເຈົ້າຂອງ / ພະນັກງານຕ້ອນຮັບ) */
function watchForOnlineItems(key, snapshot, isFirst) {
  if (!isFrontDesk()) return;
  const isNew = key === 'bookings' ? isOnlineBooking : isOnlineActivity;
  const handle = key === 'bookings' ? handleNewOnlineBooking : handleNewOnlineActivity;

  if (isFirst) {
    // ລາຍການທີ່ເຂົ້າມາຕອນບໍ່ມີໃຜເປີດແອັບ → ແຈ້ງລວມຄັ້ງດຽວ
    const missed = snapshot.docs.map(d => ({ ...d.data(), id: d.id })).filter(x => isNew(x) && !x.notifiedAt);
    if (missed.length) {
      emitGlobal({
        type: 'notify',
        title: key === 'bookings' ? '🌐 ມີການຈອງອອນລາຍລໍຢືນຢັນ' : '🎟️ ມີການຈອງກິດຈະກຳອອນລາຍໃໝ່',
        message: `${missed.length} ລາຍການ — ກະລຸນາກວດສອບ`,
      });
      missed.forEach(x => handle(x).catch(() => {}));
    }
    return;
  }

  snapshot.docChanges().forEach(ch => {
    if (ch.type !== 'added' || ch.doc.metadata.hasPendingWrites) return;
    const item = { ...ch.doc.data(), id: ch.doc.id };
    if (!isNew(item) || item.notifiedAt) return;
    const room = roomById(item.roomId);
    emitGlobal(key === 'bookings'
      ? { type: 'notify', kind: 'online_booking', id: item.id, title: `🌐 ການຈອງອອນລາຍໃໝ່ ${item.id}`, message: `${item.guestName} • ຫ້ອງ ${room?.number || item.roomId} • ${item.checkIn} → ${item.checkOut}` }
      : { type: 'notify', kind: 'online_activity', id: item.id, title: '🎟️ ຈອງກິດຈະກຳອອນລາຍໃໝ່', message: `${item.guestName} • ${item.activityLabel} × ${item.quantity} • ${item.date}` });
    handle(item).catch(() => {});
  });
}

/** ລາຍເຊັນທີ່ລູກຄ້າເຊັນຜ່ານລິ້ງ → ໃສ່ໃນການຈອງ */
function watchGuestSignatures() {
  const q = query(collection(db, COLL.publicBookings), where('signedAt', '>', ''));
  return onSnapshot(q, (snap) => {
    snap.docs.forEach(d => {
      const pub = d.data();
      const b = (state.collections.bookings || []).find(x => x.id === pub.id);
      if (!b || !pub.signatureDataUrl || b.signatureDataUrl === pub.signatureDataUrl) return;
      setDoc(doc(db, COLL.bookings, b.id), { signatureDataUrl: pub.signatureDataUrl, signedAt: pub.signedAt }, { merge: true })
        .then(() => pushAudit({ action: 'booking.signed', details: `ລູກຄ້າເຊັນຢືນຢັນການຈອງ ${b.id} ຜ່ານມືຖື` }))
        .catch(() => {});
    });
  }, (err) => console.warn('guest signature watch error:', err));
}

// ---------- Firestore Listeners ----------
function startFirebaseListeners() {
  fbUnsubscribers.forEach(un => un());
  fbUnsubscribers = [];
  const role = actor?.role || 'housekeeping';
  const keys = READABLE[role] || [];
  const pendingFirst = new Set(keys);
  pendingFirst.add('doc:hotelInfo');

  return new Promise((resolve) => {
    let reconciled = false;
    const markFirst = (key) => {
      if (!pendingFirst.delete(key)) return;
      if (pendingFirst.size === 0) {
        loaded = true;
        setStatus('online');
        resolve();
        if (isFrontDesk() && !reconciled) {
          reconciled = true;
          reconcileBookings(state.collections.bookings || [], state.collections.rooms || [])
            .then(conflicts => conflicts.forEach(c => emitGlobal({
              type: 'error',
              message: `⚠️ ຈອງຊ້ອນ! ການຈອງ ${c.bookingId} (ຫ້ອງ ${roomById(c.roomId)?.number || c.roomId}) ວັນທີ ${c.dates.join(', ')}`,
            })))
            .catch(e => console.warn('reconcile failed:', e));
        }
      }
    };
    // ເນັດຊ້າ/ບໍ່ມີເນັດ: ເປີດໃຊ້ດ້ວຍຂໍ້ມູນທີ່ມີໃນເຄື່ອງຫຼັງ 10 ວິນາທີ
    const fallback = setTimeout(() => { [...pendingFirst].forEach(markFirst); }, 10000);
    fbUnsubscribers.push(() => clearTimeout(fallback));

    for (const key of keys) {
      let first = true;
      const un = onSnapshot(collection(db, DATA_COLLECTIONS[key]), { includeMetadataChanges: false }, (snapshot) => {
        const remoteItems = snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
        const remoteIds = new Set(remoteItems.map(x => String(x.id)));
        const pendingMap = getPendingColl(key);

        // ລຶບລາຍການທີ່ຢືນຢັນແລ້ວອອກຈາກ pending writes
        for (const id of remoteIds) {
          if (pendingMap.has(id)) pendingMap.delete(id);
        }

        // 🛡️ ປະສານຂໍ້ມູນ: ຮັກສາລາຍການທີ່ກຳລັງບັນທຶກ (in-flight) ບໍ່ໃຫ້ຫາຍໄປ ຫຼື ເດັ້ງອອກ
        const inFlight = Array.from(pendingMap.values());
        const items = inFlight.length > 0 ? [...inFlight, ...remoteItems] : remoteItems;

        state.collections[key] = items;
        emit(key, 'replace', items);
        if (key === 'bookings' || key === 'activitySales') watchForOnlineItems(key, snapshot, first);
        if (snapshot.metadata.fromCache && !navigator.onLine) setStatus('offline');
        else if (loaded) setStatus('online');
        first = false;
        markFirst(key);
      }, (err) => {
        console.warn(`Firestore collection error [${key}]:`, err);
        markFirst(key);
      });
      fbUnsubscribers.push(un);
    }

    const unDoc = onSnapshot(doc(db, COLL.info, 'general'), (snap) => {
      if (snap.exists()) {
        state.docs.hotelInfo = snap.data();
        emit('doc:hotelInfo', 'replace', snap.data());
      }
      markFirst('doc:hotelInfo');
    }, (err) => {
      console.warn('Firestore doc error [hotel_info]:', err);
      markFirst('doc:hotelInfo');
    });
    fbUnsubscribers.push(unDoc);

    if (isFrontDesk()) fbUnsubscribers.push(watchGuestSignatures());
  });
}

// ---------- load / reload ----------
function replaceAll(next) {
  state = next;
  loaded = true;
  for (const key of listeners.keys()) {
    if (key.startsWith('doc:')) emit(key, 'replace', state.docs[key.slice(4)]);
    else emit(key, 'replace', state.collections[key] || []);
  }
  emitGlobal({ type: 'status' });
}

export async function reload() {
  if (isFirebaseMode) return;
  const s = await api('/api/state');
  for (const it of outbox) {
    if (it.type === 'ops' && s.collections[it.coll]) s.collections[it.coll] = applyOps(s.collections[it.coll], it.ops);
    if (it.type === 'doc') s.docs[it.name] = it.value;
  }
  replaceAll({ collections: s.collections || {}, docs: s.docs || {} });
}

function handleMessage(msg) {
  if (msg.type === 'ops' && msg.coll) {
    state.collections[msg.coll] = applyOps(state.collections[msg.coll] || [], msg.ops || []);
    emit(msg.coll, 'ops', msg.ops || []);
  } else if (msg.type === 'doc' && msg.name) {
    state.docs[msg.name] = msg.value;
    emit(`doc:${msg.name}`, 'replace', msg.value);
  } else if (msg.type === 'reload') {
    reload().catch(() => {});
  } else if (msg.type === 'notify') {
    emitGlobal(msg);
  }
}

function connectEvents() {
  if (!running || !getToken()) return;
  if (es) es.close();
  let hadError = false;
  es = new EventSource(`/api/events?token=${encodeURIComponent(getToken())}&clientId=${encodeURIComponent(CLIENT_ID)}`);
  es.onopen = () => {
    setStatus('online');
    if (hadError) {
      hadError = false;
      reload().catch(() => {});
      flush();
    }
  };
  es.onerror = () => {
    hadError = true;
    setStatus('offline');
    if (es && es.readyState === 2) {
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(async () => {
        try { await api('/api/auth/me'); } catch { /* ignore */ }
        connectEvents();
      }, 5000);
    }
  };
  es.onmessage = (ev) => {
    try { handleMessage(JSON.parse(ev.data)); } catch { /* ignore */ }
  };
}

export async function start() {
  running = true;
  if (isFirebaseMode) {
    setStatus('connecting');
    await startFirebaseListeners();
    return;
  }
  setStatus('connecting');
  await reload();
  connectEvents();
  flush();
}

export function stop() {
  running = false;
  fbUnsubscribers.forEach(un => un());
  fbUnsubscribers = [];
  if (es) { es.close(); es = null; }
  clearTimeout(reconnectTimer);
  clearTimeout(retryTimer);
  retryTimer = null;
  loaded = false;
  state = { collections: {}, docs: {} };
  setStatus('idle');
}

export function clearOutbox() {
  outbox = [];
  saveOutbox();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (isFirebaseMode && running) setStatus('online'); flush(); });
  window.addEventListener('offline', () => { if (isFirebaseMode && running) setStatus('offline'); });
}

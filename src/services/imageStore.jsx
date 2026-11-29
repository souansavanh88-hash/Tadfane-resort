// ================== ບ່ອນເກັບຮູບຄຸນນະພາບສູງ (Cloud mode) ==================
// ເມື່ອກ່ອນ: ທຸກຮູບຖືກເກັບລວມຢູ່ໃນເອກະສານດຽວກັບຫ້ອງ/ກິດຈະກຳ (Firestore ຈຳກັດ 1 MB)
//   → 6 ຮູບ ໄດ້ພຽງ ~100 KB ຕໍ່ຮູບ → ຮູບມົວ.
// ຕອນນີ້: ແຕ່ລະຮູບຖືກເກັບເປັນເອກະສານຂອງຕົນເອງໃນ `hotel_images/{id}` (ສູງສຸດ ~700 KB ຕໍ່ຮູບ)
//   ແລະ ໃນຫ້ອງ/ກິດຈະກຳ ເກັບພຽງ "fsimg:{id}". ຮູບເກົ່າ (data URL) ຍັງສະແດງໄດ້ຄືເກົ່າ.
import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { isFirebase } from '../utils/syncEngine';

export const IMG_PREFIX = 'fsimg:';
const COLL = 'hotel_images';

export const isStoredRef = (s) => typeof s === 'string' && s.startsWith(IMG_PREFIX);
export const isDataUrl = (s) => typeof s === 'string' && s.startsWith('data:image/');

/** Cloud mode ເກັບຮູບແຍກເອກະສານໄດ້ → ອັບໂຫຼດຄຸນນະພາບສູງ */
export const canStoreHighRes = () => isFirebase();

const cache = new Map(); // ref -> Promise<string|null>

function newId() {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `img_${Date.now().toString(36)}_${rnd}`;
}

/** ອັບໂຫຼດ data URL 1 ຮູບ → ຄືນ "fsimg:{id}" (local mode: ຄືນ data URL ເດີມ) */
export async function storeImage(dataUrl) {
  if (!isDataUrl(dataUrl) || !canStoreHighRes()) return dataUrl;
  const id = newId();
  await setDoc(doc(db, COLL, id), { data: dataUrl, createdAt: new Date().toISOString() });
  const ref = IMG_PREFIX + id;
  cache.set(ref, Promise.resolve(dataUrl));
  return ref;
}

/** ອັບໂຫຼດທຸກຮູບໃໝ່ (data URL) ໃນລາຍການ, ຮູບທີ່ອັບແລ້ວບໍ່ແຕະ */
export async function storeImages(list) {
  const out = [];
  for (const s of list || []) out.push(await storeImage(s));
  return out;
}

/** ແປງ "fsimg:{id}" → data URL (ມີ cache) */
export function resolveImage(src) {
  if (!isStoredRef(src)) return Promise.resolve(src || null);
  if (!cache.has(src)) {
    const p = getDoc(doc(db, COLL, src.slice(IMG_PREFIX.length)))
      .then(snap => (snap.exists() ? snap.data().data || null : null))
      .catch(() => { cache.delete(src); return null; });
    cache.set(src, p);
  }
  return cache.get(src);
}

/** React hook: ໄດ້ src ທີ່ສະແດງໄດ້ທັນທີ (null ລະຫວ່າງໂຫຼດ) */
export function useImageSrc(src) {
  const [state, setState] = useState(() => ({ key: src, url: isStoredRef(src) ? null : (src || null) }));
  useEffect(() => {
    let alive = true;
    if (!isStoredRef(src)) {
      setState({ key: src, url: src || null });
      return undefined;
    }
    setState(s => (s.key === src ? s : { key: src, url: null }));
    resolveImage(src).then(url => { if (alive) setState({ key: src, url }); });
    return () => { alive = false; };
  }, [src]);
  return state.key === src ? state.url : (isStoredRef(src) ? null : src || null);
}

/** <img> ທີ່ຮອງຮັບທັງ data URL ແລະ fsimg: */
export function StoredImage({ src, alt = '', style, ...rest }) {
  const url = useImageSrc(src);
  if (!url) {
    return <div aria-label={alt} className={rest.className} style={{ ...style, background: 'linear-gradient(90deg,#eee,#f6f6f6,#eee)' }} />;
  }
  return <img src={url} alt={alt} style={style} {...rest} />;
}

/** <div> ທີ່ໃຊ້ຮູບເປັນ background (ຮອງຮັບ fsimg:) — overlay = gradient ທີ່ວາງທັບຮູບ */
export function BgImage({ src, overlay, style, children, ...rest }) {
  const url = useImageSrc(src);
  const bg = url ? `${overlay ? overlay + ', ' : ''}url(${url})` : undefined;
  return (
    <div style={{ ...style, ...(bg ? { backgroundImage: bg } : {}) }} {...rest}>
      {children}
    </div>
  );
}

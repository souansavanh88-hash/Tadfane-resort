// ================== ບີບອັດຮູບກ່ອນບັນທຶກ ==================
// ຮູບຖືກເກັບເປັນ data URL ຢູ່ໃນເອກະສານດຽວກັບຂໍ້ມູນ (Firestore ຈຳກັດ 1 MB ຕໍ່ເອກະສານ)
// ສະນັ້ນຕ້ອງບີບໃຫ້ແຕ່ລະຮູບນ້ອຍພໍ ແລະ ກວດຂະໜາດລວມກ່ອນບັນທຶກ.

export const MAX_IMAGE_CHARS = 140_000;      // ≈ 100 KB ຕໍ່ຮູບ — ໃຊ້ເມື່ອຮູບຕ້ອງເກັບລວມໃນເອກະສານດຽວ (server ທ້ອງຖິ່ນ)
export const HIRES_IMAGE_CHARS = 950_000;    // ≈ 700 KB ຕໍ່ຮູບ — Cloud: 1 ຮູບ = 1 ເອກະສານ (hotel_images)
export const HIRES_MAX_DIM = 2048;
export const MAX_DOC_BYTES = 900_000;        // ເຫຼືອບ່ອນໄວ້ໃຫ້ຂໍ້ຄວາມ (ຂີດຈຳກັດແທ້ 1,048,576)

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`ເປີດຮູບ "${file.name}" ບໍ່ໄດ້ — ກະລຸນາໃຊ້ຮູບ JPG ຫຼື PNG`));
    };
    img.src = url;
  });
}

function draw(img, maxDim, quality) {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  // ເປີດ smoothing ຄຸນນະພາບສູງ ເພື່ອໃຫ້ຮູບຄົມຊັດສູງສຸດ
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff'; // ຮູບ PNG ໂປ່ງໃສ → ພື້ນຂາວ
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  // ໃຊ້ WebP ຖ້າ Browser ຮອງຮັບ (ຮູບແຈ້ງ ແລະ ຄົມຊັດກວ່າ JPEG ຫຼາຍໃນຂະໜາດໄຟລ໌ເທົ່າກັນ)
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp && webp.startsWith('data:image/webp')) return webp;
  } catch {
    // fallback ໄປໃຊ້ jpeg
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/** ບີບຮູບໃຫ້ນ້ອຍກວ່າ MAX_IMAGE_CHARS ໂດຍຮັກສາຄວາມຄົມຊັດໃຫ້ຫຼາຍທີ່ສຸດ */
export async function compressImageFile(file, { maxDim = 1600, maxChars = MAX_IMAGE_CHARS } = {}) {
  if (file.type && !file.type.startsWith('image/')) throw new Error(`"${file.name}" ບໍ່ແມ່ນໄຟລ໌ຮູບ`);
  const img = await loadImage(file);
  let dim = maxDim;
  for (let round = 0; round < 6; round++) {
    for (let q = 0.88; q >= 0.6; q -= 0.06) {
      const out = draw(img, dim, q);
      if (out.length <= maxChars) return out;
    }
    dim = Math.round(dim * 0.88);
  }
  return draw(img, 720, 0.65);
}

/** ຂະໜາດໂດຍປະມານຂອງເອກະສານເມື່ອບັນທຶກ (bytes, UTF-8) */
export function estimateDocBytes(obj) {
  try { return new Blob([JSON.stringify(obj)]).size; } catch { return JSON.stringify(obj).length * 3; }
}

export const formatKB = (bytes) => `${Math.round(bytes / 1024)} KB`;

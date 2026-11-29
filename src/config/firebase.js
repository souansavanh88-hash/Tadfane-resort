import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

// ຄ່າເຫຼົ່ານີ້ເປັນຄ່າສາທາລະນະຂອງເວັບແອັບ (ບໍ່ແມ່ນລະຫັດລັບ) — ຄວາມປອດໄພຂຶ້ນກັບ firestore.rules
export const firebaseConfig = {
  apiKey: 'AIzaSyD9XskFK6za1q2r4mAe8Z1B7cY57oPywmM',
  authDomain: 'tadfane-hotel-laos.firebaseapp.com',
  projectId: 'tadfane-hotel-laos',
  storageBucket: 'tadfane-hotel-laos.firebasestorage.app',
  messagingSenderId: '712405879012',
  appId: '1:712405879012:web:fd908d0fe0534a42c204f1',
};

const isNew = !getApps().length;
export const app = isNew ? initializeApp(firebaseConfig) : getApp();

function createDb() {
  if (!isNew) return getFirestore(app);
  const base = { ignoreUndefinedProperties: true };
  try {
    // ເກັບຂໍ້ມູນໄວ້ໃນເຄື່ອງ → ເນັດຂາດກໍ່ຍັງເບິ່ງ/ບັນທຶກໄດ້ ແລ້ວສົ່ງຂຶ້ນ Cloud ເອງເມື່ອເນັດກັບມາ
    return initializeFirestore(app, {
      ...base,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    // browser ບາງຕົວ (ເຊັ່ນ private mode) ບໍ່ຮອງຮັບ IndexedDB
    return initializeFirestore(app, base);
  }
}

export const db = createDb();
export const auth = getAuth(app);

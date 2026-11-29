import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, writeBatch } from 'firebase/firestore';
import { initialRooms, initialHotelInfo, initialActivities } from '../src/data/initialData.js';

const firebaseConfig = {
  apiKey: "AIzaSyD9XskFK6za1q2r4mAe8Z1B7cY57oPywmM",
  authDomain: "tadfane-hotel-laos.firebaseapp.com",
  projectId: "tadfane-hotel-laos",
  storageBucket: "tadfane-hotel-laos.firebasestorage.app",
  messagingSenderId: "712405879012",
  appId: "1:712405879012:web:fd908d0fe0534a42c204f1",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function seed() {
  console.log('Seeding initial 24 rooms into Cloud Firestore...');
  const batch = writeBatch(db);

  // 24 rooms
  for (const room of initialRooms) {
    const rRef = doc(db, 'hotel_rooms', String(room.id));
    batch.set(rRef, room);
  }

  // Activities
  for (const act of initialActivities) {
    const aRef = doc(db, 'hotel_activities', String(act.id));
    batch.set(aRef, act);
  }

  // Hotel info
  const hRef = doc(db, 'hotel_info', 'general');
  batch.set(hRef, initialHotelInfo);

  await batch.commit();
  console.log('✅ 24 rooms, activities, and hotel info successfully seeded into Firestore!');
  process.exit(0);
}

seed().catch(err => {
  console.error('❌ Error seeding Firestore:', err);
  process.exit(1);
});

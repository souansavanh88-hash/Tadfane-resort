import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// ເມື່ອມີເວີຊັນໃໝ່ຂຶ້ນເວັບ ໄຟລ໌ເກົ່າຈະຫາຍໄປ → ໂຫຼດໜ້າໃໝ່ອັດຕະໂນມັດ (ເທື່ອດຽວ ກັນວົນ)
window.addEventListener('vite:preloadError', (event) => {
  const key = 'tf_reloaded_at';
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last > 30000) {
    event.preventDefault();
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

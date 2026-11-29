// ================== ເລກເວີຊັນ + ປຸ່ມອັບເດດ ==================
import { useCallback, useEffect, useState } from 'react';

/* global __APP_VERSION__, __APP_BUILD__ */
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
export const APP_BUILD = typeof __APP_BUILD__ !== 'undefined' ? __APP_BUILD__ : 'dev';

const CHECK_EVERY_MS = 2 * 60 * 1000;

async function fetchLatest() {
  const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (!j?.build) throw new Error('bad version file');
  return j;
}

/** ລຶບ cache ຂອງ browser ແລ້ວໂຫຼດໜ້າໃໝ່ (ໄດ້ເວີຊັນລ່າສຸດແນ່ນອນ) */
export async function hardReload() {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
    if (window.caches?.keys) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch { /* ignore */ }
  const url = new URL(window.location.href);
  url.searchParams.set('v', String(Date.now()));
  window.location.replace(url.toString());
}

/** ກວດເວີຊັນລ່າສຸດເທິງ server ເປັນໄລຍະ */
export function useUpdateCheck() {
  const [latest, setLatest] = useState(null);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const j = await fetchLatest();
      setLatest(j);
      return j;
    } catch {
      return null;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (APP_BUILD === 'dev') return undefined;
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [check]);

  // ລຶບ ?v=... ອອກຈາກ URL ຫຼັງອັບເດດແລ້ວ (ໃຫ້ URL ສະອາດ)
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v');
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  const hasUpdate = !!latest && APP_BUILD !== 'dev' && latest.build !== APP_BUILD;
  return { latest, hasUpdate, checking, check };
}

/**
 * ສະແດງເລກເວີຊັນ ແລະ ປຸ່ມອັບເດດ
 * variant: 'light' (ພື້ນສີອ່ອນ — topbar) | 'dark' (ພື້ນສີເຂັ້ມ — ໜ້າລູກຄ້າ)
 */
export default function VersionBadge({ variant = 'light', compact = false }) {
  const { hasUpdate, latest, checking, check } = useUpdateCheck();
  const [msg, setMsg] = useState('');
  const dark = variant === 'dark';

  const onClick = async () => {
    if (hasUpdate) { hardReload(); return; }
    setMsg('');
    const j = await check();
    if (!j) { setMsg('ກວດບໍ່ໄດ້ (ບໍ່ມີເນັດ?)'); return; }
    if (j.build !== APP_BUILD) { hardReload(); return; }
    setMsg('✓ ລ່າສຸດແລ້ວ');
    setTimeout(() => setMsg(''), 3000);
  };

  const label = `v${APP_VERSION}`;
  const title = hasUpdate
    ? `ມີເວີຊັນໃໝ່: v${latest.version} (${latest.build}) — ເຄື່ອງນີ້: ${label} (${APP_BUILD})`
    : `ເວີຊັນ ${label} • build ${APP_BUILD}`;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }} title={title}>
      <span style={{
        fontSize: '0.7rem', fontWeight: 700, fontFamily: 'monospace',
        color: dark ? 'rgba(255,249,240,0.85)' : 'var(--text-muted)',
      }}>
        {label}{!compact && <span style={{ opacity: 0.7 }}> · {APP_BUILD}</span>}
      </span>
      <button
        type="button"
        onClick={onClick}
        disabled={checking}
        style={{
          fontSize: '0.7rem', fontWeight: 800, cursor: 'pointer',
          padding: '3px 9px', borderRadius: '999px',
          border: hasUpdate ? 'none' : `1px solid ${dark ? 'rgba(255,255,255,0.3)' : 'var(--border)'}`,
          background: hasUpdate ? '#d96528' : 'transparent',
          color: hasUpdate ? '#fff' : (dark ? '#FFF9F0' : 'var(--primary)'),
          boxShadow: hasUpdate ? '0 0 0 3px rgba(217,101,40,0.25)' : 'none',
          animation: hasUpdate ? 'pulse 1.6s infinite' : 'none',
        }}
      >
        {hasUpdate ? '🔄 ມີເວີຊັນໃໝ່ — ອັບເດດ' : checking ? '⏳ ກຳລັງກວດ...' : (msg || '🔄 ອັບເດດ')}
      </button>
    </div>
  );
}

import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api, getToken, setToken, setServerLanIps, UNAUTHORIZED_EVENT } from '../utils/api';
import {
  flush, clearOutbox, getStatus, pushAudit,
  setFirebaseMode as setEngineFirebaseMode, setActor,
} from '../utils/syncEngine';
import * as cloud from '../services/cloud';

const AuthContext = createContext(null);

const LEGACY_STORAGE_KEY = 'hotel_data_v1';
function readLegacy() {
  try { return JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || '{}'); } catch { return {}; }
}

export function getLegacySummary() {
  const d = readLegacy();
  const users = Array.isArray(d.users) ? d.users : [];
  return {
    hasData: !!(d.bookings?.length || users.length || d.rooms?.length || d.activitySales?.length),
    bookings: d.bookings?.length || 0,
    rooms: d.rooms?.length || 0,
    activitySales: d.activitySales?.length || 0,
    users: users.length,
    hasOwner: users.some(u => u.role === 'owner' && u.active !== false && (u.passwordHash || u.password)),
  };
}

/** ເປີດຈາກເຄື່ອງ server ທ້ອງຖິ່ນ (npm start) ຫຼື ຈາກ Cloud (Firebase Hosting) */
const looksLocal = () => typeof window !== 'undefined' && (
  window.location.hostname === 'localhost'
  || window.location.hostname === '127.0.0.1'
  || window.location.port === '8080'
  || /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))\./.test(window.location.hostname)
);

const withTimeout = (p, ms) => Promise.race([
  p,
  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
]);

export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [serverError, setServerError] = useState('');
  const [currentUser, setCurrentUserState] = useState(null);
  const [users, setUsers] = useState([]);
  const [isFirebase, setIsFirebase] = useState(false);
  const authUnsub = useRef(null);

  // ເກັບຜູ້ໃຊ້ປັດຈຸບັນ + ແຈ້ງ sync engine (ໃຊ້ບັນທຶກ audit ແລະ ກຳນົດສິດໃນ Cloud)
  const setCurrentUser = useCallback((u) => {
    if (typeof u === 'function') {
      setCurrentUserState(prev => {
        const next = u(prev);
        setActor(next);
        return next;
      });
    } else {
      setActor(u);
      setCurrentUserState(u);
    }
  }, []);

  // ---------- ເລີ່ມຕົ້ນ: ກວດ server ທ້ອງຖິ່ນ ຫຼື Cloud ----------
  const init = useCallback(async () => {
    setServerError('');
    if (looksLocal()) {
      try {
        const h = await api('/api/health', { auth: false });
        setServerLanIps(h.lanIps);
        setNeedsSetup(!!h.needsSetup);
        setIsFirebase(false);
        setEngineFirebaseMode(false);
        if (getToken() && !h.needsSetup) {
          try {
            const me = await api('/api/auth/me');
            setCurrentUser(me.user);
          } catch (e) {
            if (e.status === 401) setToken(null);
          }
        }
        setReady(true);
        return;
      } catch (err) {
        console.warn('Local API failed, using Cloud:', err);
      }
    }

    // ---------- Cloud (Firebase) ----------
    setIsFirebase(true);
    setEngineFirebaseMode(true);
    // ກວດສອບ setup ແບບ background ບໍ່ໃຫ້ຊ້າ/ຄ້າງໜ້າຈໍລູກຄ້າ
    cloud.isSetupDone()
      .then(done => setNeedsSetup(!done))
      .catch(() => setNeedsSetup(false));

    authUnsub.current?.();
    await new Promise((resolve) => {
      let first = true;
      const timer = setTimeout(() => {
        if (first) { first = false; resolve(); }
      }, 800);
      authUnsub.current = cloud.watchAuth((profile) => {
        setCurrentUser(profile);
        if (first) { first = false; clearTimeout(timer); resolve(); }
      });
    });
    setReady(true);
  }, [setCurrentUser]);

  useEffect(() => {
    init();
    return () => authUnsub.current?.();
  }, [init]);

  // session ໝົດອາຍຸ / ຖືກປິດບັນຊີ (server ທ້ອງຖິ່ນ)
  useEffect(() => {
    const onUnauthorized = () => {
      setToken(null);
      setCurrentUser(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [setCurrentUser]);

  // ໂຫຼດລາຍຊື່ຜູ້ໃຊ້
  const refreshUsers = useCallback(async () => {
    try {
      if (isFirebase) setUsers(await cloud.cloudListUsers());
      else setUsers((await api('/api/users')).users || []);
    } catch { /* ignore */ }
  }, [isFirebase]);

  useEffect(() => {
    if (currentUser?.role === 'owner') refreshUsers();
    else setUsers([]);
  }, [currentUser?.id, currentUser?.role, refreshUsers]);

  // ---------- LOGIN / LOGOUT ----------
  const login = async (username, password) => {
    if (isFirebase) {
      try {
        const user = await cloud.cloudLogin(username, password);
        setCurrentUser(user);
        pushAudit({ action: 'auth.login', details: 'ເຂົ້າລະບົບສຳເລັດ' });
        return { success: true, user };
      } catch (e) {
        return { success: false, message: cloud.friendlyError(e) };
      }
    }
    try {
      const r = await api('/api/auth/login', { method: 'POST', body: { username, password }, auth: false });
      setToken(r.token);
      setCurrentUser(r.user);
      return { success: true, user: r.user };
    } catch (e) {
      return { success: false, message: e.message };
    }
  };

  const logout = useCallback(async () => {
    if (isFirebase) {
      try { await cloud.cloudLogout(); } catch { /* ignore */ }
      setCurrentUser(null);
      return;
    }
    try { await flush(); } catch { /* ignore */ }
    if (getStatus().pending > 0 && !window.confirm('ຍັງມີຂໍ້ມູນທີ່ຍັງບໍ່ໄດ້ສົ່ງ (ເນັດຂາດ). ອອກຈາກລະບົບຕອນນີ້ ຂໍ້ມູນນັ້ນຈະຫາຍ. ຕ້ອງການອອກແທ້ບໍ່?')) {
      return;
    }
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    clearOutbox();
    setToken(null);
    setCurrentUser(null);
  }, [isFirebase, setCurrentUser]);

  // ---------- FIRST-RUN SETUP ----------
  const setupOwner = async ({ username, name, password, phone, importLegacy = false }) => {
    if (isFirebase) {
      try {
        const user = await cloud.cloudSetupOwner({ username, name, password, phone });
        setNeedsSetup(false);
        setCurrentUser(user);
        pushAudit({ action: 'user.create', details: `ສ້າງບັນຊີເຈົ້າຂອງ "${user.username}" (ຕັ້ງຄ່າຄັ້ງທຳອິດ)` });
        return { success: true };
      } catch (e) {
        return { success: false, message: cloud.friendlyError(e) };
      }
    }
    try {
      const r = await api('/api/auth/setup', {
        method: 'POST',
        auth: false,
        body: { mode: 'create', owner: { username, name, password, phone }, importData: importLegacy ? readLegacy() : undefined },
      });
      setToken(r.token);
      setNeedsSetup(false);
      setCurrentUser(r.user);
      return { success: true };
    } catch (e) {
      return { success: false, message: e.message };
    }
  };

  const importLegacyWithAccounts = async () => {
    if (isFirebase) return { success: false, message: 'ການນຳເຂົ້າຂໍ້ມູນເກົ່າໃຊ້ໄດ້ສະເພາະ server ທ້ອງຖິ່ນ. ໃນ Cloud ໃຫ້ສ້າງບັນຊີເຈົ້າຂອງ ແລ້ວໃຊ້ "ກູ້ຄືນຂໍ້ມູນ" ໃນໜ້າຕັ້ງຄ່າ' };
    try {
      await api('/api/auth/setup', { method: 'POST', auth: false, body: { mode: 'import', importData: readLegacy() } });
      setNeedsSetup(false);
      return { success: true };
    } catch (e) {
      return { success: false, message: e.message };
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    if (isFirebase) {
      try {
        const updated = await cloud.cloudChangePassword(currentPassword, newPassword, currentUser);
        setCurrentUser(updated);
        pushAudit({ action: 'auth.password_change', details: 'ປ່ຽນລະຫັດຜ່ານຂອງຕົນເອງ' });
        return { success: true };
      } catch (e) {
        return { success: false, message: cloud.friendlyError(e) };
      }
    }
    try {
      const r = await api('/api/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
      setCurrentUser(r.user);
      return { success: true };
    } catch (e) {
      return { success: false, message: e.message };
    }
  };

  const usernameExists = (username, exceptId) =>
    users.some(u => u.username.toLowerCase() === (username || '').trim().toLowerCase() && u.id !== exceptId);

  // ---------- ຈັດການຜູ້ໃຊ້ (ເຈົ້າຂອງ) — throw Error ເມື່ອບໍ່ສຳເລັດ ----------
  const addUser = async (userData) => {
    if (isFirebase) {
      try {
        const u = await cloud.cloudAddUser(userData);
        pushAudit({ action: 'user.create', details: `ເພີ່ມຜູ້ໃຊ້ "${u.username}" (${u.role})` });
        await refreshUsers();
        return u;
      } catch (e) {
        throw new Error(cloud.friendlyError(e));
      }
    }
    const r = await api('/api/users', { method: 'POST', body: userData });
    await refreshUsers();
    return r.user;
  };

  const updateUser = async (id, data) => {
    if (isFirebase) {
      try {
        const u = await cloud.cloudUpdateUser(id, data, { me: currentUser, users });
        pushAudit({ action: 'user.update', details: `ແກ້ໄຂຜູ້ໃຊ້ "${u.username}"${data.password ? ' (ຣີເຊັດລະຫັດຜ່ານ)' : ''}` });
        await refreshUsers();
        if (id === currentUser?.id) setCurrentUser(prev => ({ ...prev, ...u }));
        return u;
      } catch (e) {
        throw new Error(cloud.friendlyError(e));
      }
    }
    // eslint-disable-next-line no-unused-vars
    const { passwordHash, passwordSalt, ...rest } = data;
    if (!rest.password) delete rest.password;
    const r = await api(`/api/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: rest });
    await refreshUsers();
    if (id === currentUser?.id) setCurrentUser(r.user);
    return r.user;
  };

  const deleteUser = async (id) => {
    if (isFirebase) {
      try {
        const target = users.find(u => u.id === id);
        await cloud.cloudDeleteUser(id, { me: currentUser, users });
        pushAudit({ action: 'user.delete', details: `ລຶບຜູ້ໃຊ້ "${target?.username || id}"` });
        await refreshUsers();
        return;
      } catch (e) {
        throw new Error(cloud.friendlyError(e));
      }
    }
    await api(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await refreshUsers();
  };

  const hasRole = (roles) => {
    if (!currentUser) return false;
    if (typeof roles === 'string') return currentUser.role === roles;
    return roles.includes(currentUser.role);
  };

  const canAccess = (feature) => {
    if (!currentUser) return false;
    const permissions = {
      owner: ['dashboard', 'cashier', 'booking', 'activities', 'checkin', 'checkout', 'housekeeping', 'expenses', 'reports', 'settings', 'users', 'audit', 'discounts'],
      reception: ['dashboard', 'cashier', 'booking', 'activities', 'checkin', 'checkout', 'housekeeping', 'expenses', 'discounts'],
      housekeeping: ['dashboard', 'housekeeping'],
    };
    return permissions[currentUser.role]?.includes(feature) ?? false;
  };

  const value = useMemo(() => ({
    ready, needsSetup, serverError, retryConnect: init,
    currentUser, users, isFirebase,
    login, logout, setupOwner, importLegacyWithAccounts, changePassword,
    addUser, updateUser, deleteUser, usernameExists, refreshUsers,
    hasRole, canAccess,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ready, needsSetup, serverError, currentUser, users, init, logout, refreshUsers, isFirebase]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
};

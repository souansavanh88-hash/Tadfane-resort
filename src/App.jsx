import { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { HotelProvider, useHotel } from './context/HotelContext';
import LoginPage from './pages/LoginPage';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import ToastProvider from './components/ToastProvider';
import ChangePasswordModal from './components/ChangePasswordModal';
import ErrorBoundary from './components/ErrorBoundary';

// ໂຫຼດແຕ່ລະໜ້າເມື່ອຕ້ອງການ (ເປີດເວັບໄວຂຶ້ນ ໂດຍສະເພາະໃນມືຖື)
const GuestPage = lazy(() => import('./pages/GuestPage'));
const GuestBookingConfirmationPage = lazy(() => import('./pages/GuestBookingConfirmationPage'));
const GuestSelfBookingPage = lazy(() => import('./pages/GuestSelfBookingPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const CashierPage = lazy(() => import('./pages/CashierPage'));
const BookingPage = lazy(() => import('./pages/BookingPage'));
const TabletCheckInPage = lazy(() => import('./pages/TabletCheckInPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ActivitiesPage = lazy(() => import('./pages/ActivitiesPage'));
const DiscountsPage = lazy(() => import('./pages/DiscountsPage'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage'));
const HousekeepingPage = lazy(() => import('./pages/HousekeepingPage'));

function PageLoader({ text = '⏳ ກຳລັງໂຫຼດ...' }) {
  return (
    <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>{text}</div>
  );
}

function DataGate({ children }) {
  const { dataReady, dataError, retrySync } = useHotel();
  const { logout } = useAuth();
  if (dataError && !dataReady) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div className="card" style={{ maxWidth: 420, padding: 28, textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', marginBottom: 8 }}>📡</div>
          <h3 style={{ marginBottom: 8 }}>ໂຫຼດຂໍ້ມູນຈາກ server ບໍ່ໄດ້</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 16 }}>{dataError}</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={retrySync}>🔄 ລອງໃໝ່</button>
            <button className="btn btn-ghost" onClick={logout}>🚪 ອອກຈາກລະບົບ</button>
          </div>
        </div>
      </div>
    );
  }
  if (!dataReady) return <PageLoader text="⏳ ກຳລັງໂຫຼດຂໍ້ມູນຈາກ server..." />;
  return children;
}

function AppRoutes() {
  const { currentUser, canAccess } = useAuth();
  const { t } = useHotel();
  const [activePage, setActivePage] = useState(() => (currentUser?.role === 'housekeeping' ? 'housekeeping' : 'dashboard'));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [showChangePassword, setShowChangePassword] = useState(false);
  // Default: Show public guest page unless ?login=true or ?admin=true is specified
  const [showStaffLogin, setShowStaffLogin] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('login') === 'true' || params.get('admin') === 'true';
  });

  // Reactive location search state (detects URL parameter changes when scanning new QR codes in Safari)
  const [currentSearch, setCurrentSearch] = useState(() => (typeof window !== 'undefined' ? window.location.search : ''));

  useEffect(() => {
    const updateSearch = () => {
      const s = typeof window !== 'undefined' ? window.location.search : '';
      setCurrentSearch(prev => (prev !== s ? s : prev));
    };

    window.addEventListener('popstate', updateSearch);
    window.addEventListener('focus', updateSearch);
    window.addEventListener('pageshow', updateSearch);
    document.addEventListener('visibilitychange', updateSearch);
    const interval = setInterval(updateSearch, 300);

    return () => {
      window.removeEventListener('popstate', updateSearch);
      window.removeEventListener('focus', updateSearch);
      window.removeEventListener('pageshow', updateSearch);
      document.removeEventListener('visibilitychange', updateSearch);
      clearInterval(interval);
    };
  }, []);

  // Check if opened via guest booking share link (?booking=... or ?confirm=... or ?reg=...)
  const { publicBookingId, publicToken, encodedData } = useMemo(() => {
    const params = new URLSearchParams(currentSearch);
    return {
      publicBookingId: params.get('booking') || params.get('confirm') || params.get('reg'),
      publicToken: params.get('t') || '',
      encodedData: params.get('d') || '',
    };
  }, [currentSearch]);

  // Check if opened via guest self-booking QR link (?guestBook=1)
  const isGuestSelfBook = useMemo(() => {
    const params = new URLSearchParams(currentSearch);
    return params.get('guestBook') === '1';
  }, [currentSearch]);

  if (isGuestSelfBook) {
    return (
      <Suspense fallback={<PageLoader />}>
        <GuestSelfBookingPage
          key={currentSearch || 'guestBook'}
          searchParamsString={currentSearch}
          onGoHome={() => {
            const url = new URL(window.location.href);
            url.search = '';
            window.location.href = url.toString();
          }}
        />
      </Suspense>
    );
  }

  // Direct guest confirmation view for customer phone (bypasses staff login)
  if (publicBookingId) {
    return (
      <Suspense fallback={<PageLoader />}>
        <GuestBookingConfirmationPage
          bookingId={publicBookingId}
          publicToken={publicToken}
          encodedData={encodedData}
          onGoHome={() => {
            const url = new URL(window.location.href);
            url.search = '';
            window.location.href = url.toString();
          }}
          onGoLogin={() => {
            setShowStaffLogin(true);
          }}
        />
      </Suspense>
    );
  }

  // Not logged in: Show the beautiful Guest Booking page by default!
  if (!currentUser) {
    if (showStaffLogin) {
      return <LoginPage onGuestMode={() => setShowStaffLogin(false)} />;
    }
    return (
      <Suspense fallback={<PageLoader />}>
        <GuestPage onGoLogin={() => setShowStaffLogin(true)} />
      </Suspense>
    );
  }

  const navigate = (page) => {
    if (canAccess(page) || page === 'dashboard') {
      setActivePage(page);
      setSidebarOpen(false);
      setSidebarCollapsed(true);
    }
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard': return <DashboardPage navigate={navigate} />;
      case 'cashier': return <CashierPage navigate={navigate} />;
      case 'booking': return <BookingPage navigate={navigate} />;
      case 'checkin': return <TabletCheckInPage />;
      case 'activities': return <ActivitiesPage />;
      case 'discounts': return <DiscountsPage />;
      case 'housekeeping': return <HousekeepingPage />;
      case 'expenses': return <ExpensesPage />;
      case 'reports': return <ReportsPage />;
      case 'settings': return <SettingsPage />;
      default: return <DashboardPage navigate={navigate} />;
    }
  };

  const pageTitles = {
    dashboard: { title: t('dashboardTitle'), subtitle: t('dashboardSubtitle') },
    cashier: { title: t('cashierTitle'), subtitle: t('cashierSubtitle') },
    booking: { title: t('bookingTitle'), subtitle: t('bookingSubtitle') },
    checkin: { title: t('checkinTitle'), subtitle: t('checkinSubtitle') },
    activities: { title: t('activitiesTitle'), subtitle: t('activitiesSubtitle') },
    discounts: { title: '🏷️ ບິນສ່ວນຫຼຸດ', subtitle: 'ອອກບິນ ແລະ ຄູປອງສ່ວນຫຼຸດສຳລັບແຂກທີ່ພັກຢູ່ຣີສອດ' },
    housekeeping: { title: '🧹 ແມ່ບ້ານ & ສ້ອມແປງ', subtitle: 'ຫ້ອງລໍອະນາໄມ, ແຈ້ງບັນຫາ ແລະ ປະຫວັດການສ້ອມແປງ' },
    expenses: { title: '📉 ລາຍຈ່າຍ', subtitle: 'ບັນທຶກຄ່າໃຊ້ຈ່າຍຂອງຣີສອດ ເພື່ອຄິດໄລ່ກຳໄລ' },
    reports: { title: t('reportsTitle'), subtitle: t('reportsSubtitle') },
    settings: { title: t('settingsTitle'), subtitle: t('settingsSubtitle') },
  };

  return (
    <DataGate>
      <div className={`app-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        {(sidebarOpen || !sidebarCollapsed) && (
          <div
            className="sidebar-overlay"
            style={{ display: 'block' }}
            onClick={() => {
              setSidebarOpen(false);
              setSidebarCollapsed(true);
            }}
          />
        )}
        <Sidebar
          activePage={activePage}
          navigate={navigate}
          isOpen={sidebarOpen}
          onClose={() => {
            setSidebarOpen(false);
            setSidebarCollapsed(true);
          }}
          onChangePassword={() => setShowChangePassword(true)}
        />
        <div className="main-content">
          <Topbar
            title={pageTitles[activePage]?.title}
            subtitle={pageTitles[activePage]?.subtitle}
            onMenuClick={() => setSidebarOpen(true)}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={() => setSidebarCollapsed(c => !c)}
          />
          <Suspense fallback={<PageLoader />}>
            {renderPage()}
          </Suspense>
        </div>

        {/* ບັງຄັບປ່ຽນລະຫັດ ຫຼັງເຈົ້າຂອງຣີເຊັດໃຫ້ */}
        {(showChangePassword || currentUser.mustChangePassword) && (
          <ChangePasswordModal
            forced={!!currentUser.mustChangePassword}
            onClose={() => setShowChangePassword(false)}
          />
        )}
      </div>
    </DataGate>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <HotelProvider>
            <AppRoutes />
          </HotelProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import AuthPage from './auth/AuthPage';
import ListingDetailPage from './components/ListingDetailPage';
import NotFoundPage from './components/NotFoundPage';
import SellerProfilePage from './components/SellerProfilePage';
import InstallButton from './components/InstallButton';
import ForgotPasswordPage from './auth/ForgotPasswordPage';
import TermsOfService from './components/TermsOfService';
import { useAuth } from './auth/AuthContext';
import SecurityPage from './components/SecurityPage';
import AdminPayoutsPage from './components/AdminPayoutsPage';
import AdminReceiptsPage from './components/AdminReceiptsPage';
import AdminReportsPage from './components/AdminReportsPage';
import AdminAuditPage from './components/AdminAuditPage';
import AdminUsersPage from './components/AdminUsersPage';
import AdminSettingsPage from './components/AdminSettingsPage';
import AdminDisputesPage from './components/AdminDisputesPage';
import AdminDashboard from './components/AdminDashboard';
import AdminRevenuePage from './components/AdminRevenuePage';
import AdminSupportPage from './components/AdminSupportPage';
import AdminRefundsPage from './components/AdminRefundsPage';
import SupportPage from './components/SupportPage';
import MyListingsPage from './components/MyListingsPage';
import AssistantWidget from './components/AssistantWidget';
import BottomNav from './components/BottomNav';
import IntroOverlay from './components/IntroOverlay';
import QuickActions from './components/QuickActions';
import WalletPage from './components/WalletPage';
import { useI18n } from './i18n/I18nContext';
import Header from './components/Header';
import AdminNav from './components/AdminNav';
import GennaBanner from './components/GennaBanner';
import CheckoutReturnPage from './components/CheckoutReturnPage';
import KycPage from './components/KycPage';
import Marketplace from './components/Marketplace';
import OrdersPage from './components/OrdersPage';
import DashboardPage from './components/DashboardPage';
import AccountPage from './components/AccountPage';
import PrivacyPolicy from './components/PrivacyPolicy';
import InfoPage, { InfoFooterLinks } from './components/InfoPages'; // tm-infopages
import { useAppConfig } from './lib/config';
import SellListingPage from './components/SellListingPage';
import VisitTracker from './components/VisitTracker';

function Guard({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="p-10 text-center text-slate-500">Loading...</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Layout() {
  const { paymentsMode } = useAppConfig();
  const { t } = useI18n();
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <VisitTracker />
      {paymentsMode === 'demo' && (
        <p role="status" className="bg-red-100 px-3 py-1.5 text-center text-xs font-bold text-red-900">
          {t('DEMO MODE: no payment provider is connected. Payments are switched off and nothing is charged or paid out.')}
        </p>
      )}
      {paymentsMode === 'test' && (
        <p role="status" className="bg-amber-100 px-3 py-1.5 text-center text-xs font-bold text-amber-900">
          {t('TEST MODE: payments are not real. No money is charged or paid out.')}
        </p>
      )}
      {import.meta.env.VITE_BETA_BANNER !== 'off' && (
        <p role="status" className="bg-amber-100 px-3 py-1.5 text-center text-xs font-bold text-amber-900">
          {t('BETA TEST: not real money. Do not send real money or upload real ID photos. Data may be reset.')}
        </p>
      )}
      <Header />
      <GennaBanner />
      {pathname.startsWith('/admin') && <AdminNav />}
      <div className="flex-1">
        <Outlet />
      </div>
      {/* pb on mobile reserves the height of the fixed bottom tab bar (3.5rem + home indicator) */}
      <footer className="border-t border-slate-200 px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-6 text-center text-xs text-slate-500 md:pb-6">
        {t("Platforms may forbid selling accounts, so check each platform's rules before you buy or sell.")}{' '}
        <Link to="/terms" className="font-semibold underline">{t('Terms of Service')}</Link>{' · '}
        <Link to="/privacy" className="font-semibold underline">{t('Privacy Policy')}</Link>
        <InfoFooterLinks />
        <div><InstallButton /></div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('tm:show-intro'))}
          className="mt-2 text-xs underline"
        >
          {t('Watch intro again')}
        </button>
      </footer>
      <AssistantWidget />
      <QuickActions />
      <BottomNav />
      <IntroOverlay />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Marketplace />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/listing/:id" element={<ListingDetailPage />} />
        <Route path="/seller/:id" element={<SellerProfilePage />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/how-it-works" element={<InfoPage page="how" />} />
        <Route path="/faq" element={<InfoPage page="faq" />} />
        <Route path="/trust" element={<InfoPage page="trust" />} />
        <Route path="/refund-policy" element={<InfoPage page="refund" />} />
        <Route path="/dispute-policy" element={<InfoPage page="dispute" />} />
        <Route path="/contact" element={<InfoPage page="contact" />} />
        <Route path="/verify" element={<Guard><KycPage /></Guard>} />
        <Route path="/sell" element={<Guard><SellListingPage /></Guard>} />
        <Route path="/security" element={<Guard><SecurityPage /></Guard>} />
        <Route path="/dashboard" element={<Guard><DashboardPage /></Guard>} />
        <Route path="/account" element={<Guard><AccountPage /></Guard>} />
        <Route path="/wallet" element={<Guard><WalletPage /></Guard>} />
        <Route path="/orders" element={<Guard><OrdersPage /></Guard>} />
        <Route path="/checkout/return" element={<Guard><CheckoutReturnPage /></Guard>} />
        <Route path="/admin" element={<Guard admin><AdminDashboard /></Guard>} />
        <Route path="/admin/disputes" element={<Guard admin><AdminDisputesPage /></Guard>} />
        <Route path="/admin/payouts" element={<Guard admin><AdminPayoutsPage /></Guard>} />
        <Route path="/admin/receipts" element={<Guard admin><AdminReceiptsPage /></Guard>} />
        <Route path="/admin/reports" element={<Guard admin><AdminReportsPage /></Guard>} />
        <Route path="/admin/audit" element={<Guard admin><AdminAuditPage /></Guard>} />
        <Route path="/admin/users" element={<Guard admin><AdminUsersPage /></Guard>} />
        <Route path="/admin/settings" element={<Guard admin><AdminSettingsPage /></Guard>} />
        <Route path="/admin/revenue" element={<Guard admin><AdminRevenuePage /></Guard>} />
        <Route path="/admin/support" element={<Guard admin><AdminSupportPage /></Guard>} />
        <Route path="/admin/refunds" element={<Guard admin><AdminRefundsPage /></Guard>} />
        <Route path="/support" element={<Guard><SupportPage /></Guard>} />
        <Route path="/my-listings" element={<Guard><MyListingsPage /></Guard>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

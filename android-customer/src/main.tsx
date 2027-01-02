import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BookingProvider, useBooking } from '../../src/context/BookingContext';
import { Header } from '../../src/components/common/Header';
import { BottomNav } from '../../src/components/common/BottomNav';
import { GmpQuotaBanner } from '../../src/components/common/GmpQuotaBanner';
import { HomePage } from '../../src/pages/HomePage';
import { BookingPage } from '../../src/pages/BookingPage';
import { BookingSuccessPage } from '../../src/pages/BookingSuccessPage';
import { MyBookingsPage } from '../../src/pages/MyBookingsPage';
import { BookingDetailsPage } from '../../src/pages/BookingDetailsPage';
import { ProfilePage } from '../../src/pages/ProfilePage';
import { LoginPage } from '../../src/pages/LoginPage';
import { hasVerifiedCustomerSession } from '../../src/services/customerSession';
import { PrivacyPolicyPage, TermsAndConditionsPage, ReturnRefundPolicyPage, DisclaimerPage } from '../../src/pages/LegalPages';
import './style.css';

declare global {
  interface Window { AndroidPrint?: { print: () => void } }
}

if (window.AndroidPrint) window.print = () => window.AndroidPrint?.print();

function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-slate-100/80 text-slate-900 flex flex-col justify-between w-full max-w-full overflow-x-hidden">
    <Header />
    <main className="flex-1 w-full overflow-x-hidden pt-14 sm:pt-16 pb-20 md:pb-0">{children}</main>
    <BottomNav />
  </div>;
}

function LoginLayout({ children }: { children: React.ReactNode }) {
  return <div className="relative isolate flex min-h-[100dvh] flex-col overflow-hidden bg-[#080e1e] text-white">
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-64 w-72 -translate-x-1/2 rounded-full bg-amber-400/10 blur-3xl" />
    <header className="relative mx-auto flex w-full max-w-lg flex-col items-center px-6 pb-7 pt-8">
      <div className="h-36 w-36 overflow-hidden rounded-[28px] bg-white shadow-xl shadow-black/20 ring-1 ring-white/20">
        <img src="/assets/maari-gadi-logo.png" alt="Maari Gadi Taxi Services" className="h-full w-full scale-[1.28] object-contain" />
      </div>
      <p className="mt-5 text-sm font-medium tracking-wide text-amber-300">Aapki Apni Ride</p>
    </header>
    <main className="relative z-10 flex flex-1">{children}</main>
  </div>;
}

function RequireLogin({ children }: { children: React.ReactNode }) {
  const { userProfile } = useBooking();
  const location = useLocation();
  if (!userProfile.isLoggedIn || !hasVerifiedCustomerSession(userProfile.phone)) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  if (!userProfile.name.trim()) return <Navigate to="/login" replace />;
  return children;
}

function LoginEntry() {
  const { userProfile } = useBooking();
  const location = useLocation();
  if (userProfile.isLoggedIn && userProfile.name.trim() && hasVerifiedCustomerSession(userProfile.phone)) {
    const requested = new URLSearchParams(location.search).get('redirect') || '/';
    return <Navigate to={/^\/(?!\/)/.test(requested) && !requested.startsWith('/login') ? requested : '/'} replace />;
  }
  return <LoginLayout><LoginPage /></LoginLayout>;
}

createRoot(document.getElementById('root')!).render(
  <BookingProvider>
    <GmpQuotaBanner />
    <HashRouter>
      <Routes>
        <Route path="/" element={<RequireLogin><CustomerLayout><HomePage /></CustomerLayout></RequireLogin>} />
        <Route path="/book" element={<RequireLogin><CustomerLayout><BookingPage /></CustomerLayout></RequireLogin>} />
        <Route path="/booking-success" element={<RequireLogin><CustomerLayout><BookingSuccessPage /></CustomerLayout></RequireLogin>} />
        <Route path="/bookings" element={<RequireLogin><CustomerLayout><MyBookingsPage /></CustomerLayout></RequireLogin>} />
        <Route path="/bookings/:id" element={<RequireLogin><CustomerLayout><BookingDetailsPage /></CustomerLayout></RequireLogin>} />
        <Route path="/profile" element={<RequireLogin><CustomerLayout><ProfilePage /></CustomerLayout></RequireLogin>} />
        <Route path="/login" element={<LoginEntry />} />
        <Route path="/privacy-policy" element={<CustomerLayout><PrivacyPolicyPage /></CustomerLayout>} />
        <Route path="/terms-and-conditions" element={<CustomerLayout><TermsAndConditionsPage /></CustomerLayout>} />
        <Route path="/return-refund-policy" element={<CustomerLayout><ReturnRefundPolicyPage /></CustomerLayout>} />
        <Route path="/disclaimer" element={<CustomerLayout><DisclaimerPage /></CustomerLayout>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  </BookingProvider>,
);

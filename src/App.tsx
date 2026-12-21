import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { BookingProvider, useBooking } from './context/BookingContext';
import { Header } from './components/common/Header';
import { BottomNav } from './components/common/BottomNav';
import { Footer } from './components/common/Footer';

// Customer Pages
import { HomePage } from './pages/HomePage';
import { BookingPage } from './pages/BookingPage';
import { BookingSuccessPage } from './pages/BookingSuccessPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { BookingDetailsPage } from './pages/BookingDetailsPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { PrivacyPolicyPage, TermsAndConditionsPage, ReturnRefundPolicyPage } from './pages/LegalPages';

// Driver Pages
import { DriverLayout } from './components/driver/DriverResponsiveLayout';
import { DriverLoginPage } from './pages/driver/DriverLoginPage';
import { DriverSignupPage } from './pages/driver/DriverSignupPage';
import { DriverSubmittedPage } from './pages/driver/DriverSubmittedPage';
import { DriverDashboardPage } from './pages/driver/DriverDashboardContent';
import { DriverRidesPage } from './pages/driver/DriverRidesPage';
import { DriverPayoutsPage } from './pages/driver/DriverPayoutsPage';
import { DriverNotificationsPage } from './pages/driver/DriverNotificationsPage';
import { DriverProfilePage } from './pages/driver/DriverProfilePage';

// Admin Panel Modules (Separate Folder)
import { AdminAuthProvider } from './admin/context/AdminAuthContext';
import { AdminLayout } from './admin/components/AdminLayout';
import { AdminLoginPage } from './admin/pages/AdminLoginPage';
import { AdminDashboardPage } from './admin/pages/AdminDashboardPage';
import { AdminDriversPage } from './admin/pages/AdminDriversPage';
import { AdminWhatsAppPage } from './admin/pages/AdminWhatsAppPage';
import { AdminDriverDetailsPage } from './admin/pages/AdminDriverDetailsPage';
import { AdminCitiesPage } from './admin/pages/AdminCitiesPage';
import { AdminFleetPage } from './admin/pages/AdminFleetPage';
import { AdminFareConfigPage } from './admin/pages/AdminFareConfigPage';
import { AdminCustomersPage } from './admin/pages/AdminCustomersPage';
import { AdminRidesPage } from './admin/pages/AdminRidesPage';
import { AdminPaymentsPage } from './admin/pages/AdminPaymentsPage';
import { AdminCouponsPage } from './admin/pages/AdminCouponsPage';

import { AdminSettingsPage } from './admin/pages/AdminSettingsPage';

const GmpQuotaBanner: React.FC = () => {
  const [exceeded, setExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  if (!exceeded) return null;

  return (
    <div
      role="alert"
      className="sticky top-0 z-50 w-full bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm"
    >
      <div>
        <strong className="font-bold">Google Maps quota exceeded:</strong>{' '}
        Address suggestions or route calculation may be unavailable. Please try again later or contact support.
      </div>
      <button
        type="button"
        onClick={() => setExceeded(false)}
        className="px-2 py-0.5 rounded bg-amber-200/80 hover:bg-amber-300 font-bold text-[11px] cursor-pointer"
      >
        Dismiss
      </button>
    </div>
  );
};

const CustomerLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900 flex flex-col justify-between w-full max-w-full overflow-x-hidden">
      <Header />
      <main className="flex-1 w-full overflow-x-hidden">
        {children}
      </main>
      <Footer />
      <BottomNav />
    </div>
  );
};

export default function App() {
  return (
    <BookingProvider>
      <AdminAuthProvider>
        <GmpQuotaBanner />
        <BrowserRouter>
          <Routes>
            {/* Dedicated Admin Panel URL (/admin/*) */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="login" element={<AdminLoginPage />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="rides" element={<AdminRidesPage />} />
              <Route path="payments" element={<AdminPaymentsPage />} />
              <Route path="coupons" element={<AdminCouponsPage />} />
              <Route path="drivers" element={<AdminDriversPage />} />
              <Route path="whatsapp" element={<AdminWhatsAppPage />} />
              <Route path="drivers/:id" element={<AdminDriverDetailsPage />} />
              <Route path="cities" element={<AdminCitiesPage />} />
              <Route path="fleet" element={<AdminFleetPage />} />
              <Route path="fare-config" element={<AdminFareConfigPage />} />
              <Route path="customers" element={<AdminCustomersPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            {/* Driver Partner Experience */}
            <Route path="/driver" element={<DriverLayout />}>
              <Route index element={<Navigate to="/driver/dashboard" replace />} />
              <Route path="login" element={<DriverLoginPage />} />
              <Route path="signup" element={<DriverSignupPage />} />
              <Route path="submitted" element={<DriverSubmittedPage />} />
              <Route path="dashboard" element={<DriverDashboardPage />} />
              <Route path="rides" element={<DriverRidesPage />} />
              <Route path="payouts" element={<DriverPayoutsPage />} />
              <Route path="notifications" element={<DriverNotificationsPage />} />
              <Route path="profile" element={<DriverProfilePage />} />
            </Route>

            {/* Customer Screens */}
            <Route
              path="/"
              element={
                <CustomerLayout>
                  <HomePage />
                </CustomerLayout>
              }
            />
            <Route
              path="/book"
              element={
                <CustomerLayout>
                  <BookingPage />
                </CustomerLayout>
              }
            />
            <Route
              path="/booking-success"
              element={
                <CustomerLayout>
                  <BookingSuccessPage />
                </CustomerLayout>
              }
            />
            <Route
              path="/bookings"
              element={
                <CustomerLayout>
                  <MyBookingsPage />
                </CustomerLayout>
              }
            />
            <Route
              path="/bookings/:id"
              element={
                <CustomerLayout>
                  <BookingDetailsPage />
                </CustomerLayout>
              }
            />
            <Route
              path="/profile"
              element={
                <CustomerLayout>
                  <ProfilePage />
                </CustomerLayout>
              }
            />
            <Route
              path="/login"
              element={
                <CustomerLayout>
                  <LoginPage />
                </CustomerLayout>
              }
            />
            <Route path="/privacy-policy" element={<CustomerLayout><PrivacyPolicyPage /></CustomerLayout>} />
            <Route path="/terms-and-conditions" element={<CustomerLayout><TermsAndConditionsPage /></CustomerLayout>} />
            <Route path="/return-refund-policy" element={<CustomerLayout><ReturnRefundPolicyPage /></CustomerLayout>} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AdminAuthProvider>
    </BookingProvider>
  );
}

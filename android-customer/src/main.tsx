import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BookingProvider } from '../../src/context/BookingContext';
import { Header } from '../../src/components/common/Header';
import { BottomNav } from '../../src/components/common/BottomNav';
import { Footer } from '../../src/components/common/Footer';
import { HomePage } from '../../src/pages/HomePage';
import { BookingPage } from '../../src/pages/BookingPage';
import { BookingSuccessPage } from '../../src/pages/BookingSuccessPage';
import { MyBookingsPage } from '../../src/pages/MyBookingsPage';
import { BookingDetailsPage } from '../../src/pages/BookingDetailsPage';
import { ProfilePage } from '../../src/pages/ProfilePage';
import { LoginPage } from '../../src/pages/LoginPage';
import { PrivacyPolicyPage, TermsAndConditionsPage, ReturnRefundPolicyPage } from '../../src/pages/LegalPages';
import './style.css';

declare global {
  interface Window { AndroidPrint?: { print: () => void } }
}

if (window.AndroidPrint) window.print = () => window.AndroidPrint?.print();

function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-slate-100/80 text-slate-900 flex flex-col justify-between w-full max-w-full overflow-x-hidden">
    <Header />
    <main className="flex-1 w-full overflow-x-hidden">{children}</main>
    <Footer />
    <BottomNav />
  </div>;
}

createRoot(document.getElementById('root')!).render(
  <BookingProvider>
    <HashRouter>
      <Routes>
        <Route path="/" element={<CustomerLayout><HomePage /></CustomerLayout>} />
        <Route path="/book" element={<CustomerLayout><BookingPage /></CustomerLayout>} />
        <Route path="/booking-success" element={<CustomerLayout><BookingSuccessPage /></CustomerLayout>} />
        <Route path="/bookings" element={<CustomerLayout><MyBookingsPage /></CustomerLayout>} />
        <Route path="/bookings/:id" element={<CustomerLayout><BookingDetailsPage /></CustomerLayout>} />
        <Route path="/profile" element={<CustomerLayout><ProfilePage /></CustomerLayout>} />
        <Route path="/login" element={<CustomerLayout><LoginPage /></CustomerLayout>} />
        <Route path="/privacy-policy" element={<CustomerLayout><PrivacyPolicyPage /></CustomerLayout>} />
        <Route path="/terms-and-conditions" element={<CustomerLayout><TermsAndConditionsPage /></CustomerLayout>} />
        <Route path="/return-refund-policy" element={<CustomerLayout><ReturnRefundPolicyPage /></CustomerLayout>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  </BookingProvider>,
);

import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BookingProvider } from '../../src/context/BookingContext';
import { DriverLayout } from '../../src/components/driver/DriverResponsiveLayout';
import { DriverLoginPage } from '../../src/pages/driver/DriverLoginPage';
import { DriverSignupPage } from '../../src/pages/driver/DriverSignupPage';
import { DriverSubmittedPage } from '../../src/pages/driver/DriverSubmittedPage';
import { DriverDashboardPage } from '../../src/pages/driver/DriverDashboardContent';
import { DriverRidesPage } from '../../src/pages/driver/DriverRidesPage';
import { DriverPayoutsPage } from '../../src/pages/driver/DriverPayoutsPage';
import { DriverNotificationsPage } from '../../src/pages/driver/DriverNotificationsPage';
import { DriverProfilePage } from '../../src/pages/driver/DriverProfilePage';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <Routes>
      <Route path="/driver" element={<DriverLayout />}>
        <Route index element={<Navigate to="/driver/login" replace />} />
        <Route path="login" element={<DriverLoginPage />} />
        <Route path="signup" element={<BookingProvider><DriverSignupPage /></BookingProvider>} />
        <Route path="submitted" element={<DriverSubmittedPage />} />
        <Route path="dashboard" element={<DriverDashboardPage />} />
        <Route path="rides" element={<DriverRidesPage />} />
        <Route path="payouts" element={<DriverPayoutsPage />} />
        <Route path="notifications" element={<DriverNotificationsPage />} />
        <Route path="profile" element={<DriverProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/driver/login" replace />} />
    </Routes>
  </HashRouter>,
);

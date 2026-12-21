import React from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { DriverProvider, useDriver } from '../../context/DriverContext';

const links = [
  ['/driver/dashboard', 'Dashboard'],
  ['/driver/rides', 'Rides'],
  ['/driver/payouts', 'Payouts'],
  ['/driver/notifications', 'Notifications'],
  ['/driver/profile', 'Profile'],
] as const;

const DriverShell: React.FC = () => {
  const { driver, driverToken, logout } = useDriver();
  const { pathname } = useLocation();
  const publicPage = ['/driver/login', '/driver/signup', '/driver/submitted'].includes(pathname);
  if (!publicPage && !driverToken) return <Navigate to="/driver/login" replace />;

  return <div className="min-h-screen bg-slate-900 text-slate-100">
    <header className="border-b border-slate-800 bg-slate-950 px-4 py-4">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <Link to="/driver/dashboard" className="shrink-0 text-sm font-extrabold text-amber-400 sm:text-base">MaariGadi Driver</Link>
        <div className="flex min-w-0 items-center gap-3 text-xs sm:gap-4 sm:text-sm">
          {driver && <span className="hidden max-w-32 truncate text-slate-300 sm:inline">{driver.fullName}</span>}
          <Link to="/" className="whitespace-nowrap text-slate-300 hover:text-white">Customer site</Link>
          {driverToken && <button type="button" onClick={logout} className="whitespace-nowrap text-rose-400 hover:text-rose-300">Sign out</button>}
        </div>
      </div>
    </header>
    {!publicPage && <nav aria-label="Driver navigation" className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-4">
      {links.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `shrink-0 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${isActive ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}>{label}</NavLink>)}
    </nav>}
    <main className="mx-auto max-w-6xl px-4 py-4 sm:py-6"><Outlet /></main>
  </div>;
};

export const DriverLayout: React.FC = () => <DriverProvider><DriverShell /></DriverProvider>;

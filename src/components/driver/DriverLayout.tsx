import React from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { DriverProvider, useDriver } from '../../context/DriverContext';

const DriverShell: React.FC = () => {
  const { driver, driverToken, logout } = useDriver();
  const { pathname } = useLocation();
  const publicPage = ['/driver/login', '/driver/signup', '/driver/submitted'].includes(pathname);
  if (!publicPage && !driverToken) return <Navigate to="/driver/login" replace />;

  const links = [
    ['/driver/dashboard', 'Dashboard'],
    ['/driver/rides', 'Rides'],
    ['/driver/payouts', 'Payouts'],
    ['/driver/notifications', 'Notifications'],
    ['/driver/profile', 'Profile'],
  ];

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      <header className="bg-slate-950 border-b border-slate-800 px-4 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <Link to="/driver/dashboard" className="font-extrabold text-amber-400">MaariGadi Driver</Link>
          <div className="flex items-center gap-4 text-sm">
            {driver && <span>{driver.fullName}</span>}
            <Link to="/" className="text-slate-300">Customer site</Link>
            {driverToken && <button onClick={logout} className="text-rose-400">Sign out</button>}
          </div>
        </div>
      </header>
      {!publicPage && <nav className="max-w-6xl mx-auto flex flex-wrap gap-2 px-4 py-4">{links.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `rounded-xl px-3 py-2 text-sm font-semibold ${isActive ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'}`}>{label}</NavLink>)}</nav>}
      <main className="max-w-6xl mx-auto px-4 py-6"><Outlet /></main>
    </div>
  );
};

export const DriverLayout: React.FC = () => <DriverProvider><DriverShell /></DriverProvider>;

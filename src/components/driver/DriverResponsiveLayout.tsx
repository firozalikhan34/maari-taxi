import React from 'react';
import { Bell, CarFront, House, UserRound, Wallet, Route } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { DriverProvider, useDriver } from '../../context/DriverContext';
import { hasVerifiedDriverSession } from '../../services/driverSession';

const links = [
  { to: '/driver/dashboard', label: 'Home', desktop: 'Dashboard', icon: House },
  { to: '/driver/rides', label: 'Rides', desktop: 'Rides', icon: Route },
  { to: '/driver/payouts', label: 'Wallet', desktop: 'Payouts', icon: Wallet },
  { to: '/driver/notifications', label: 'Alerts', desktop: 'Notifications', icon: Bell },
  { to: '/driver/profile', label: 'Profile', desktop: 'Profile', icon: UserRound },
] as const;
const isDriverAndroid = import.meta.env.VITE_DRIVER_ANDROID === 'true';

const DriverShell: React.FC = () => {
  const { driver, driverToken, logout, assignedBookings, openRides } = useDriver();
  const { pathname } = useLocation();
  const publicPage = ['/driver/login', '/driver/signup', '/driver/submitted'].includes(pathname);
  if (!publicPage && (!driverToken || (isDriverAndroid && !hasVerifiedDriverSession(driverToken)))) return <Navigate to="/driver/login" replace />;
  const alertCount = assignedBookings.filter((ride) => ride.status === 'driver_offered').length + openRides.length;

  return <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0b1425] text-slate-100">
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b1425]/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
        <Link to="/driver/dashboard" className="flex min-w-0 items-center gap-2.5" aria-label="MaariGadi Driver home">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20"><CarFront className="h-6 w-6" strokeWidth={2.5} /></span>
          <span className="min-w-0 leading-tight"><strong className="block truncate text-base font-black tracking-tight text-white sm:text-lg">Maari<span className="text-amber-400">Gadi</span></strong><span className="block text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">Driver partner</span></span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          {!isDriverAndroid && <Link to="/" className="hidden text-slate-300 hover:text-white sm:inline">Customer site</Link>}
          {driverToken && <button type="button" onClick={logout} className="hidden text-rose-300 hover:text-rose-200 sm:inline">Sign out</button>}
          {!publicPage && <Link to="/driver/profile" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-400/30 bg-amber-400/10 text-sm font-black text-amber-300 sm:hidden" aria-label="Open driver profile">{driver?.fullName?.trim().charAt(0).toUpperCase() || <UserRound className="h-5 w-5" />}</Link>}
          {publicPage && !isDriverAndroid && <Link to="/" className="text-xs text-slate-300 sm:hidden">Customer site</Link>}
        </div>
      </div>
    </header>
    {!publicPage && <nav aria-label="Driver navigation" className="mx-auto hidden max-w-6xl gap-2 px-6 py-4 sm:flex">
      {links.map(({ to, desktop, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${isActive ? 'bg-amber-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'}`}><Icon className="h-4 w-4" />{desktop}</NavLink>)}
    </nav>}
    <main className={`mx-auto w-full max-w-6xl flex-1 px-4 pt-5 sm:px-6 sm:pt-4 ${publicPage ? 'pb-10' : 'pb-28 sm:pb-10'}`}><Outlet /></main>
    {!publicPage && <nav aria-label="Driver mobile navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#101c30]/98 px-1 pt-2 shadow-[0_-12px_32px_rgba(0,0,0,0.25)] backdrop-blur-xl sm:hidden" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 8px)' }}>
      <div className="mx-auto grid max-w-lg grid-cols-5 gap-0.5">
        {links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition-colors ${isActive ? 'bg-amber-500/15 text-amber-300' : 'text-slate-400 active:bg-white/10'}`}><Icon className="h-5 w-5" strokeWidth={2.2} /><span>{label}</span>{to === '/driver/notifications' && alertCount > 0 && <span className="absolute right-2 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] text-slate-950">{alertCount > 9 ? '9+' : alertCount}</span>}</NavLink>)}
      </div>
    </nav>}
    {!publicPage && !isDriverAndroid && <footer className="hidden border-t border-white/10 px-6 py-6 text-xs text-slate-500 sm:block"><div className="mx-auto flex max-w-6xl justify-between gap-4"><span>© MaariGadi Driver</span><Link to="/" className="hover:text-white">Customer site</Link></div></footer>}
  </div>;
};

export const DriverLayout: React.FC = () => <DriverProvider><DriverShell /></DriverProvider>;

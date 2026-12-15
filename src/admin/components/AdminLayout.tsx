import React, { useState } from 'react';
import { NavLink, Outlet, Link, Navigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  MapPin,
  Car,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Calculator,
  Navigation,
  Wallet,
  TicketPercent,
  MessageCircle,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';

export const AdminLayout: React.FC = () => {
  const { isAuthenticated, admin, logout } = useAdminAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  if (!isAuthenticated && location.pathname !== '/admin/login') {
    return <Navigate to="/admin/login" replace />;
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-center px-4 py-8">
        <Outlet />
      </div>
    );
  }

  const navItems = [
    { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/admin/rides', label: 'Rides & Bookings', icon: Navigation },
    { to: '/admin/payments', label: 'Payments & Settlements', icon: Wallet },
    { to: '/admin/coupons', label: 'Coupon Codes', icon: TicketPercent },
    { to: '/admin/drivers', label: 'Drivers & Approvals', icon: UserCheck },
    { to: '/admin/whatsapp', label: 'WhatsApp Messages', icon: MessageCircle },
    { to: '/admin/cities', label: 'Cities & Airports', icon: MapPin },
    { to: '/admin/fleet', label: 'Vehicle Types & Fleet', icon: Car },
    { to: '/admin/fare-config', label: 'Fare Configuration', icon: Calculator },
    { to: '/admin/settings', label: 'Website Settings', icon: Calculator },
    { to: '/admin/customers', label: 'Customer List', icon: Users },
  ];

  const SidebarContent = (
    <div className="flex min-h-full flex-col justify-between bg-slate-950 text-slate-200 border-r border-slate-800">
      <div>
        {/* Brand */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <Link to="/admin/dashboard" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-md">
              <ShieldCheck className="w-5 h-5 stroke-[2.4]" />
            </div>
            <div>
              <div className="text-base font-extrabold tracking-tight text-white font-display leading-none">
                Maari<span className="text-amber-400">Gadi</span>
              </div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400/90 mt-1">
                Admin Operations
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Management Console
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="px-3 pt-4 border-t border-slate-800/80 mx-3 space-y-2">
          <Link
            to="/"
            className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-300 border border-slate-800 transition-colors"
          >
            <span>Open Customer App</span>
            <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
          </Link>
          <Link
            to="/driver/login"
            className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-300 border border-slate-800 transition-colors"
          >
            <span>Open Driver Portal</span>
            <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
          </Link>
        </div>
      </div>

      {/* Admin Profile & Sign out */}
      <div className="p-4 border-t border-slate-800 space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 font-bold flex items-center justify-center text-xs shrink-0">
            {(admin?.name || 'AD')
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{admin?.name}</div>
            <div className="text-[11px] text-slate-400 truncate">{admin?.email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-rose-950/50 hover:border-rose-800/50 border border-slate-800 text-rose-400 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out Admin</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-slate-100 text-slate-900 lg:pl-64">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 overflow-y-auto overscroll-contain bg-slate-950 lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <div className="fixed inset-y-0 left-0 z-10 w-72 max-w-[85vw] overflow-y-auto overscroll-contain bg-slate-950 shadow-2xl">
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Mobile/Tablet Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 border border-amber-300">
                Admin Panel
              </span>
              <span className="hidden sm:inline text-xs text-slate-500 font-medium">
                Live Operations &amp; Fleet Control
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <Link
              to="/"
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5"
            >
              <span>Live Site</span>
              <ExternalLink className="w-3 h-3 text-amber-400" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

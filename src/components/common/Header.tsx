import { useSiteSettings } from '../../context/useSiteSettings';
import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Car, UserCheck, Menu, PhoneCall } from 'lucide-react';
import { useBooking } from '../../context/BookingContext';
import { CustomerDrawer } from './CustomerDrawer';

export const Header: React.FC = () => {
  const customerAndroid = import.meta.env.VITE_CUSTOMER_ANDROID === 'true';
  const settings = useSiteSettings();
  const location = useLocation();
  const { userProfile } = useBooking();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const isDriverRoute = location.pathname.startsWith('/driver');

  return (
    <>
      <header className={`${customerAndroid ? 'fixed inset-x-0 top-0' : 'sticky top-0'} z-40 bg-slate-950/95 text-white border-b border-slate-800 backdrop-blur-md`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Zone 1: Mobile Hamburger & Brand Wordmark */}
          <div className="flex items-center gap-2">
            {/* Native Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="md:hidden p-1.5 text-slate-300 hover:text-white rounded-xl active:scale-95 transition-all"
              aria-label="Open Sidebar Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              {customerAndroid ? <><img src="/assets/maari-gadi-logo.png" alt="Maari Gadi" className="h-11 w-11 object-contain" /><span className="text-base font-extrabold tracking-tight text-white">Maari Gadi</span></> : settings.logo ? <img src={settings.logo} alt="MaariGadi" className="max-h-10 max-w-40 object-contain" /> : <><div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 font-black shadow-xs group-hover:bg-amber-400 transition-colors">
                <Car className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div className="flex flex-col">
                <span className="text-base sm:text-lg font-extrabold tracking-tight font-display leading-none text-white">
                  Maari<span className="text-amber-400">Gadi</span>
                </span>
                <span className="text-[9px] uppercase tracking-widest text-slate-400 font-semibold leading-none mt-0.5 hidden xs:inline">
                  Chauffeur Cabs
                </span>
              </div>
            </>}
</Link>
          </div>

          {/* Zone 2: Navigation Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <Link
              to="/"
              className={`transition-colors hover:text-white whitespace-nowrap ${
                location.pathname === '/' ? 'text-amber-400 font-semibold' : ''
              }`}
            >
              Home
            </Link>
            <Link
              to="/book"
              className={`transition-colors hover:text-white whitespace-nowrap ${
                location.pathname.startsWith('/book') ? 'text-amber-400 font-semibold' : ''
              }`}
            >
              Book Taxi
            </Link>
            <Link
              to="/bookings"
              className={`transition-colors hover:text-white whitespace-nowrap ${
                location.pathname === '/bookings' ? 'text-amber-400 font-semibold' : ''
              }`}
            >
              My Bookings
            </Link>
            <Link
              to="/profile"
              className={`transition-colors hover:text-white whitespace-nowrap ${
                location.pathname === '/profile' ? 'text-amber-400 font-semibold' : ''
              }`}
            >
              Profile
            </Link>
            {!customerAndroid && <Link
              to="/driver/dashboard"
              className={`flex items-center gap-1.5 transition-colors hover:text-amber-300 whitespace-nowrap px-2.5 py-1 rounded-md ${
                isDriverRoute
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-amber-400/90'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Driver Portal</span>
            </Link>}
          </nav>

          {/* Zone 3: Quick Action & Support */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={"tel:"+settings.phone.replace(/[^+0-9]/g, "")}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-lg transition-colors"
              title="24x7 Customer Helpline"
            >
              <PhoneCall className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-amber-400 font-bold">{settings.phone}</span>
            </a>

            {/* Primary Action Button */}
            {location.pathname !== '/book' ? (
              <Link
                to="/book"
                className="px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shadow-xs"
              >
                Book Taxi
              </Link>
            ) : (
              <Link
                to="/bookings"
                className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                My Trips
              </Link>
            )}

            {/* Quick Driver Link for Mobile viewports */}
            {!customerAndroid && <Link
              to="/driver/dashboard"
              className="p-1.5 sm:p-2 text-amber-400 hover:text-amber-300 rounded-lg bg-slate-900 border border-slate-800 active:scale-95 transition-all"
              title="Driver Portal"
            >
              <UserCheck className="w-4 h-4" />
            </Link>}
          </div>
        </div>
      </header>

      {/* Customer Mobile Drawer */}
      <CustomerDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </>
  );
};

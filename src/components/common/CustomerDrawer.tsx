import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { 
  X, 
  Home, 
  CalendarPlus, 
  CarTaxiFront, 
  User, 
  UserCheck, 
  PhoneCall, 
  MessageSquare, 
  ShieldCheck, 
  LogOut, 
  LogIn, 
  ChevronRight,
  Car,
  Sparkles,
  HelpCircle,
  FileText,
  Info
} from 'lucide-react';
import { useBooking } from '../../context/BookingContext';

interface CustomerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({ isOpen, onClose }) => {
  const customerAndroid = import.meta.env.VITE_CUSTOMER_ANDROID === 'true';
  const navigate = useNavigate();
  const { userProfile, logoutUser, bookings } = useBooking();

  if (!isOpen) return null;

  const handleLogout = () => {
    logoutUser();
    onClose();
    navigate('/');
  };

  const navLinks = [
    { to: '/', label: 'Home', icon: Home, exact: true },
    { to: '/book', label: 'Book Taxi', icon: CalendarPlus, exact: false },
    { 
      to: '/bookings', 
      label: 'My Bookings', 
      icon: CarTaxiFront, 
      exact: false,
      badge: bookings.length > 0 ? bookings.length : undefined
    },
    { to: '/profile', label: 'My Profile', icon: User, exact: false },
    { to: '/privacy-policy', label: 'Privacy Policy', icon: ShieldCheck, exact: false },
    { to: '/terms-and-conditions', label: 'Terms & Conditions', icon: FileText, exact: false },
    { to: '/disclaimer', label: 'Disclaimer', icon: Info, exact: false },
    ...(!customerAndroid ? [{
      to: '/driver/dashboard', 
      label: 'Driver Partner Portal', 
      icon: UserCheck, 
      exact: false,
      highlight: true
    },
    {
      to: '/admin',
      label: 'Admin Control Panel',
      icon: ShieldCheck,
      exact: false,
    }] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Dimmed Backdrop */}
      <div 
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
      />

      {/* Slide-out Sidebar Drawer Panel */}
      <div className="fixed inset-y-0 left-0 max-w-[85vw] w-80 bg-slate-950 text-white shadow-2xl flex flex-col justify-between z-10 animate-in slide-in-from-left duration-250 border-r border-slate-800">
        {/* Top User Profile Header */}
        <div className="min-h-0 overflow-y-auto">
          <div className="p-5 bg-gradient-to-br from-slate-900 to-slate-950 border-b border-slate-800 relative">
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 active:scale-95 transition-all"
              title="Close menu"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Profile Avatar / Info */}
            <div className="flex items-center gap-3.5 pr-8">
              <div className="w-13 h-13 rounded-2xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-lg shadow-md shrink-0">
                {userProfile.isLoggedIn && userProfile.name ? (
                  userProfile.name.split(' ').map((n) => n[0]).join('')
                ) : (
                  <User className="w-6 h-6 stroke-[2.5]" />
                )}
              </div>

              <div className="min-w-0">
                {userProfile.isLoggedIn ? (
                  <>
                    <h3 className="text-sm font-extrabold text-white truncate font-display">
                      {userProfile.name}
                    </h3>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {userProfile.phone}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.2 rounded-full border border-emerald-500/20 mt-1">
                      <ShieldCheck className="w-3 h-3" />
                      Booking Contact
                    </span>
                  </>
                ) : (
                  <>
                    <h3 className="text-sm font-extrabold text-white">
                      Welcome Guest
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Sign in to track your rides
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate('/login');
                      }}
                      className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-400 hover:text-amber-300"
                    >
                      <span>Enter booking details</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Navigation Items List */}
          <div className="p-3 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-1">
              Menu Navigation
            </div>

            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-3 rounded-2xl text-xs font-bold transition-all active:scale-[0.98] ${
                      item.highlight
                        ? 'bg-gradient-to-r from-amber-500/15 to-transparent border border-amber-500/30 text-amber-300'
                        : isActive
                        ? 'bg-amber-500 text-slate-950 shadow-md font-extrabold'
                        : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                    }`
                  }
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>

                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                      {item.badge}
                    </span>
                  )}

                  {item.highlight && (
                    <span className="text-[9px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 px-1.5 py-0.5 rounded">
                      Driver App
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>

          {/* Customer Service & Guarantees */}
          <div className="p-3 border-t border-slate-800/80 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 py-1">
              24x7 Support &amp; Safety
            </div>

            <a
              href="tel:18002094234"
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-900 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <PhoneCall className="w-4 h-4 text-amber-400" />
                <span>Call Helpline: 1800-209-4234</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            </a>

            <a
              href="https://wa.me/919820044234"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-900 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp Booking Desk</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
            </a>

            <div className="p-3 rounded-2xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 space-y-1 mt-2">
              <div className="text-white font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Zero Surge Pricing Guarantee</span>
              </div>
              <p className="leading-relaxed">
                Clean sanitized cabs with verified commercial highway chauffeurs.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Drawer Footer */}
        <div className="p-4 border-t border-slate-800 space-y-2">
          {userProfile.isLoggedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-850 text-rose-400 font-bold text-xs flex items-center justify-center gap-2 border border-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out Account</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/login');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Enter Booking Contact</span>
            </button>
          )}

          <div className="text-[10px] text-slate-500 text-center">
            MaariGadi Cabs · Savaari-Grade Chauffeur Network
          </div>
        </div>
      </div>
    </div>
  );
};

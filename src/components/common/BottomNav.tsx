import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, CalendarPlus, CarTaxiFront, User } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const location = useLocation();

  // Hide on driver portal routes to keep driver experience completely separate
  if (location.pathname.startsWith('/driver')) {
    return null;
  }

  const navItems = [
    { to: '/', label: 'Home', icon: Home, exact: true },
    { to: '/book', label: 'Book Taxi', icon: CalendarPlus, exact: false },
    { to: '/bookings', label: 'My Bookings', icon: CarTaxiFront, exact: false },
    { to: '/profile', label: 'Profile', icon: User, exact: false },
  ];

  return (
    <nav 
      aria-label="Mobile Navigation" 
      className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 shadow-[0_-8px_25px_rgba(0,0,0,0.08)] px-2 pt-1 pb-2 sm:pb-3"
    >
      <div className="grid grid-cols-4 h-14 max-w-md mx-auto items-center">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact 
            ? location.pathname === item.to 
            : location.pathname.startsWith(item.to);

          return (
            <NavLink
              key={item.to}
              to={item.to}
              className="flex flex-col items-center justify-center min-h-[44px] py-1 transition-colors relative"
            >
              <div
                className={`p-1 rounded-xl transition-all ${
                  isActive ? 'text-slate-950 font-bold scale-110' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4] text-amber-500' : 'stroke-[1.8]'}`} />
              </div>
              <span
                className={`text-[10px] font-semibold tracking-tight transition-colors ${
                  isActive ? 'text-slate-900' : 'text-slate-500'
                }`}
              >
                {item.label}
              </span>
              {isActive && (
                <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

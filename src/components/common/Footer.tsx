import { useSiteSettings } from '../../context/useSiteSettings';
import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessageSquare, ShieldCheck, Car, Heart } from 'lucide-react';

export const Footer: React.FC = () => {
  const customerAndroid = import.meta.env.VITE_CUSTOMER_ANDROID === 'true';
  const settings = useSiteSettings();
  return (
    <footer className="bg-slate-950 text-slate-400 text-xs border-t border-slate-800 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
          {/* Brand Col */}
          <div className="md:col-span-1 space-y-3">
            <div className="flex items-center gap-2">
              {customerAndroid ? <><img src="/assets/maari-gadi-logo.png" alt="Maari Gadi" className="h-12 w-12 object-contain" /><span className="text-base font-extrabold text-white">Maari Gadi</span></> : settings.logo ? <img src={settings.logo} alt="MaariGadi" className="max-h-10 max-w-40 object-contain" /> : <><div className="w-7 h-7 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 font-black">
                <Car className="w-3.5 h-3.5 stroke-[2.5]" />
              </div>
              <span className="text-base font-extrabold text-white tracking-tight font-display">
                Maari<span className="text-amber-400">Gadi</span>
              </span>
            </>}
</div>
            <p className="text-slate-400 text-xs leading-relaxed">
              India&apos;s trusted chauffeur-driven cab booking service. Dedicated vehicles for outstation trips, local hourly packages, and airport transfers.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-emerald-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>100% Verified Chauffeurs & Clean Cabs</span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">Ride Services</h4>
            <ul className="space-y-1.5">
              <li>
                <Link to="/book" className="hover:text-amber-400 transition-colors">Outstation One Way Cabs</Link>
              </li>
              <li>
                <Link to="/book" className="hover:text-amber-400 transition-colors">Outstation Round Trips</Link>
              </li>
              <li>
                <Link to="/book" className="hover:text-amber-400 transition-colors">Local 8hr / 80km Rentals</Link>
              </li>
              <li>
                <Link to="/book" className="hover:text-amber-400 transition-colors">Airport Pickup & Drop</Link>
              </li>
            </ul>
          </div>

          {/* Driver Partner Col */}
          {!customerAndroid && <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">Driver Partners</h4>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Own a commercial car or fleet? Partner with MaariGadi for high-paying intercity and airport duties.
            </p>
              <Link
                to="/driver/dashboard"
                className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors font-medium text-xs"
              >
                Driver Dashboard &amp; Duty Roster
              </Link>
              <div className="flex items-center gap-3 text-[11px]">
                <Link
                  to="/driver/signup"
                  className="hover:text-amber-400 transition-colors underline underline-offset-2"
                >
                  Attach Cab / Signup
                </Link>
                <span>·</span>
                <Link
                  to="/driver/login"
                  className="hover:text-slate-200 transition-colors underline underline-offset-2"
                >
                  Partner Login
                </Link>
              </div>
          </div>}

          {/* 24x7 Support */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">24x7 Operations Support</h4>
            <p className="text-[11px] text-slate-400">
              Manual dispatch desk monitoring every ride live from start to finish.
            </p>
            <div className="space-y-2 pt-1">
              <a
                href={"tel:"+settings.phone.replace(/[^+0-9]/g, "")}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 transition-colors"
              >
                <div className="w-7 h-7 rounded-md bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                  <Phone className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">Toll-Free Helpline</div>
                  <div className="text-xs font-bold text-white">{settings.phone}</div>
                </div>
              </a>

              <div className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <div className="w-7 h-7 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">WhatsApp Support</div>
                  <div className="text-xs font-semibold text-white">{settings.whatsapp}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <nav aria-label="Legal policies" className="border-t border-slate-800/80 py-5 flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold">
          <Link to="/privacy-policy" className="text-slate-300 hover:text-amber-400 transition-colors">Privacy Policy</Link>
          <Link to="/terms-and-conditions" className="text-slate-300 hover:text-amber-400 transition-colors">Terms &amp; Conditions</Link>
          <Link to="/disclaimer" className="text-slate-300 hover:text-amber-400 transition-colors">Disclaimer</Link>
          <Link to="/return-refund-policy" className="text-slate-300 hover:text-amber-400 transition-colors">Return &amp; Refund Policy</Link>
        </nav>

        {/* Bottom bar */}
        <div className="pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-500 text-[11px]">
          <div>
            &copy; {new Date().getFullYear()} MaariGadi Travel Technologies Pvt. Ltd. All rights reserved.
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <span>Savaari-inspired Transparent Chauffeur Rentals</span>
            <span>·</span>
            <span>No Surge Pricing Guarantee</span>
            <span>·</span>
            {!customerAndroid && <Link to="/admin" className="text-amber-400/90 hover:text-amber-300 font-semibold underline underline-offset-2">
              Admin Panel
            </Link>}
          </div>
        </div>
      </div>
    </footer>
  );
};

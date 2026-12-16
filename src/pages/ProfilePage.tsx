import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  User, 
  Phone, 
  Mail, 
  MapPin, 
  ShieldCheck, 
  Save, 
  CheckCircle2, 
  Clock, 
  Car, 
  LogOut,
  Bell,
  LogIn,
  KeyRound,
  ArrowRight
} from 'lucide-react';
import { useBooking } from '../context/BookingContext';

export const ProfilePage: React.FC = () => {
  const { userProfile, updateUserProfile, logoutUser, bookings, refreshBookings } = useBooking();
  const [formData, setFormData] = useState(userProfile);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => { setFormData(userProfile); }, [userProfile]);
  useEffect(() => { if (userProfile.isLoggedIn) void refreshBookings().catch(() => {}); }, [userProfile.isLoggedIn, refreshBookings]);

  const completedTrips = bookings.filter((b) => b.status === 'completed').length;
  const activeTrips = bookings.filter((b) => b.status === 'pending_driver_assignment' || b.status === 'driver_assigned').length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    try {
      await updateUserProfile(formData);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save your profile.');
    }
  };

  if (!userProfile.isLoggedIn) {
    return (
      <div className="space-y-6 pb-20 max-w-md mx-auto px-4 py-8">
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-md text-center space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-amber-500/15 border border-amber-500/30 text-amber-600 flex items-center justify-center mx-auto">
            <User className="w-8 h-8 stroke-[2.5]" />
          </div>

          <div className="space-y-1">
            <h2 className="text-xl font-extrabold text-slate-900 font-display">
              You are signed out
            </h2>
            <p className="text-xs text-slate-500">
              Sign in with your mobile number to view personal trip sheets and manage rides.
            </p>
          </div>

          <Link
            to="/login"
            className="inline-flex items-center justify-center w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors"
          >
            <span>Continue with mobile number</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 max-w-2xl mx-auto px-3.5 sm:px-6 py-6 sm:py-8">
      {/* Profile Header */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-2xl shadow-sm shrink-0">
            {formData.name ? formData.name.split(' ').map((n) => n[0]).join('') : 'U'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-slate-900 font-display">
                {formData.name}
              </h1>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                Booking Contact
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{formData.phone}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={logoutUser}
          className="py-2 px-3.5 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {saveError && <p role="alert" className="text-sm text-rose-700">{saveError}</p>}
      {savedSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Profile details saved successfully!</span>
        </div>
      )}

      {/* Form Details */}
      <form onSubmit={handleSave} className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
          Contact Details &amp; City
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Legal Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={formData.phone}
                readOnly
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-medium text-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Primary City</label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                placeholder="e.g. Mumbai"
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>Save Profile Changes</span>
        </button>
      </form>
      <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
        <div className="flex items-center justify-between"><h2 className="font-bold text-slate-900">Ride history</h2><Link to="/bookings" className="text-sm font-semibold text-amber-700">All rides</Link></div>
        <p className="text-xs text-slate-500">{completedTrips} completed, {activeTrips} active</p>
        {bookings.length === 0 ? <p className="text-sm text-slate-500">Your rides will appear here after booking.</p> : bookings.map((ride) => <Link key={ride.id} to={`/bookings/${ride.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 hover:border-amber-300">
          <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{ride.pickupCity} → {ride.destinationCity || 'Local'}</span><span className="text-xs text-slate-500">{ride.pickupDate} · {ride.status.replaceAll('_', ' ')}</span></span>
          <span className="shrink-0 text-sm font-bold text-slate-900">₹{ride.fareBreakdown.totalFare.toLocaleString('en-IN')}</span>
        </Link>)}
      </section>
      <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
        <h2 className="font-bold text-slate-900">Payments</h2>
        {bookings.length === 0 ? <p className="text-sm text-slate-500">No payment records yet.</p> : bookings.map((ride) => <Link key={ride.id} to={`/bookings/${ride.id}`} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
          <span className="text-sm text-slate-700">{ride.id}<span className="block text-xs capitalize text-slate-500">{ride.paymentMethod || 'cash'} · {ride.paymentStatus || 'unpaid'}</span></span>
          <span className="text-sm font-bold text-slate-900">₹{ride.fareBreakdown.totalFare.toLocaleString('en-IN')}</span>
        </Link>)}
      </section>
      <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
        <h2 className="font-bold text-slate-900">Account settings</h2>
        <p className="text-sm text-slate-600">Update your name, email and city above. Your verified mobile number is used for ride history and cannot be changed here.</p>
        <button type="button" onClick={logoutUser} className="rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700">Sign out</button>
      </section>
    </div>
  );
};

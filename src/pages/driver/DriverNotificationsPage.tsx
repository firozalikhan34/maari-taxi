import React, { useEffect, useState } from 'react';
import { Bell, BellRing, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDriver } from '../../context/DriverContext';

export const DriverNotificationsPage: React.FC = () => {
  const { openRides, assignedBookings } = useDriver();
  const getPermission = () => window.AndroidDriver ? (window.AndroidDriver.notificationsEnabled() ? 'granted' : 'default') : typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const [permission, setPermission] = useState(getPermission);
  useEffect(() => {
    const refresh = () => setPermission(getPermission());
    window.addEventListener('driver-notification-permission', refresh);
    return () => window.removeEventListener('driver-notification-permission', refresh);
  }, []);
  const assigned = assignedBookings.filter((ride) => ride.status === 'driver_assigned' || ride.status === 'in_progress');
  const offers = assignedBookings.filter((ride) => ride.status === 'driver_offered');
  return <div className="max-w-2xl space-y-5"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">Stay updated</p><h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Notifications</h1><p className="mt-1 text-sm text-slate-400">New offers and ride updates appear automatically.</p></div>
    {permission === 'default' && <button type="button" onClick={async () => window.AndroidDriver ? window.AndroidDriver.requestNotifications() : setPermission(await Notification.requestPermission())} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-2 text-sm font-extrabold text-slate-950 sm:w-auto"><BellRing className="h-5 w-5" />Enable ride alerts</button>}
    {[...offers, ...openRides].map((ride) => <Link key={ride.id} to="/driver/rides" className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-[#142238] p-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300"><BellRing className="h-5 w-5" /></span><span className="min-w-0 flex-1"><strong className="block text-sm text-white">{ride.status === 'driver_offered' ? 'Direct ride offer' : 'New ride'} near {ride.pickupCity}</strong><span className="block break-all text-xs text-slate-400">{ride.pickupDate} at {ride.pickupTime} · #{ride.id}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-amber-300" /></Link>)}
    {assigned.map((ride) => <Link key={ride.id} to="/driver/rides" className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#142238] p-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-300"><Bell className="h-5 w-5" /></span><span className="min-w-0 flex-1"><strong className="block break-all text-sm text-white">{ride.status === 'in_progress' ? 'Ride in progress' : 'Ride assigned'} · #{ride.id}</strong><span className="block text-xs text-slate-400">{ride.pickupCity} → {ride.destinationCity || 'Local ride'}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-slate-400" /></Link>)}
    {!openRides.length && !offers.length && !assigned.length && <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.03] px-5 py-10 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5 text-slate-400"><Bell className="h-7 w-7" /></span><h2 className="mt-4 font-bold text-white">All caught up</h2><p className="mt-1 text-sm text-slate-400">New ride alerts will show here automatically.</p></div>}
  </div>;
};

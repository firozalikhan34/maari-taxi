import React, { useEffect, useState } from 'react';
import { CalendarDays, ChevronRight, MapPin, Navigation, RefreshCw } from 'lucide-react';
import { BookingRecord } from '../../types';
import { useDriver } from '../../context/DriverContext';

const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const routeAddress = (ride: BookingRecord, destination: boolean) => destination ? [ride.destinationAddress, ride.destinationCity].filter(Boolean).join(', ') : [ride.pickupAddress, ride.pickupCity].filter(Boolean).join(', ');

const RideCard: React.FC<{ ride: BookingRecord; action?: React.ReactNode; assigned?: boolean }> = ({ ride, action, assigned }) => {
  const [showMap, setShowMap] = useState(false);
  const [mapKey, setMapKey] = useState(import.meta.env.VITE_GOOGLE_MAPS_EMBED_API_KEY || '');
  useEffect(() => {
    if (!showMap) return;
    let active = true;
    fetch(`${apiBase}/maps/embed-config`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((value) => { if (active && value?.key) setMapKey(value.key); })
      .catch(() => {});
    return () => { active = false; };
  }, [showMap]);
  const destination = ride.status === 'in_progress';
  const place = routeAddress(ride, destination);
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}&travelmode=driving`;
  return <article className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-[#142238] p-4 sm:p-5">
    <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-base font-extrabold text-white">{ride.pickupCity} <span className="text-amber-400">→</span> {ride.destinationCity || 'Local ride'}</p><p className="mt-1 break-all text-xs text-slate-400">#{ride.id}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold capitalize ${ride.status === 'completed' ? 'bg-emerald-400/10 text-emerald-300' : ride.status === 'cancelled' ? 'bg-rose-400/10 text-rose-300' : 'bg-amber-400/10 text-amber-300'}`}>{ride.status.replace(/_/g, ' ')}</span></div>
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-300"><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-slate-400" />{ride.pickupDate} · {ride.pickupTime}</span><span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-slate-400" />{ride.pickupAddress || ride.pickupCity}</span></div>
    {assigned && ride.customerPhone && <p className="text-sm text-slate-300">Passenger: <strong className="text-white">{ride.customerName}</strong> · <a href={`tel:${ride.customerPhone}`} className="font-bold text-amber-300">{ride.customerPhone}</a></p>}
    {!assigned && <p className="text-xs text-slate-400">Passenger contact appears after you accept the ride.</p>}
    <div className="flex items-center justify-between border-t border-white/10 pt-3"><span className="text-xs text-slate-400">Booking fare</span><strong className="text-lg text-white">₹{ride.fareBreakdown.totalFare.toLocaleString('en-IN')}</strong></div>
    {assigned && ride.status !== 'completed' && ride.status !== 'cancelled' && <div className="space-y-2"><div className="grid gap-2 sm:grid-cols-2"><button type="button" onClick={() => setShowMap((old) => !old)} className="min-h-11 rounded-xl bg-white/5 px-3 py-2 text-sm font-semibold">{showMap ? 'Hide route preview' : 'Show route preview'}</button><a href={directionsUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-sm font-semibold"><Navigation className="h-4 w-4" />Open Google Maps</a></div>{showMap && (mapKey ? <iframe title={`Route for ${ride.id}`} src={`https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(mapKey)}&origin=${encodeURIComponent(routeAddress(ride, false))}&destination=${encodeURIComponent(routeAddress(ride, true))}&mode=driving`} allowFullScreen className="h-72 w-full rounded-xl border-0" /> : <p className="text-xs text-slate-400">Set a Google Maps Embed API key to see the route here. The Google Maps link is ready to use.</p>)}</div>}
    {action && <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-3 [&>button:only-child]:col-span-2">{action}</div>}
  </article>;
};

export const DriverRidesPage: React.FC = () => {
  const { driver, openRides, assignedBookings, isSyncingRides, error, refreshDriverRides, acceptOpenRide, rejectOpenRide, startAssignedBooking, completeAssignedBooking } = useDriver();
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const run = async (id: string, action: (id: string) => Promise<void>) => {
    setBusyId(id); setActionError('');
    try { await action(id); } catch (err) { setActionError(err instanceof Error ? err.message : 'Ride action failed.'); } finally { setBusyId(''); }
  };
  const active = assignedBookings.filter((ride) => !['completed', 'cancelled'].includes(ride.status));
  const history = assignedBookings.filter((ride) => ['completed', 'cancelled'].includes(ride.status));
  return <div className="max-w-4xl space-y-7">
    <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">Your trips</p><h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Rides</h1><p className="mt-1 text-sm text-slate-400">Active bookings and your ride history</p></div><button type="button" onClick={refreshDriverRides} disabled={isSyncingRides} aria-label="Refresh rides" className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/5 text-slate-200 disabled:opacity-50 sm:inline-flex"><RefreshCw className={`h-5 w-5 ${isSyncingRides ? 'animate-spin' : ''}`} /></button></div>
    {(error || actionError) && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{actionError || error}</p>}
    <section className="space-y-3"><h2 className="flex items-center justify-between text-lg font-extrabold">My current rides <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300">{active.length}</span></h2>{active.length ? active.map((ride) => <RideCard key={ride.id} ride={ride} assigned={ride.status !== 'driver_offered'} action={ride.status === 'driver_offered' ? <><button onClick={() => run(ride.id, acceptOpenRide)} disabled={!!busyId} className="min-h-11 rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">Accept offer</button><button onClick={() => run(ride.id, rejectOpenRide)} disabled={!!busyId} className="min-h-11 rounded-xl bg-white/10 px-3 py-2 text-sm font-bold disabled:opacity-50">Reject</button></> : ride.status === 'driver_assigned' ? <button onClick={() => run(ride.id, startAssignedBooking)} disabled={!!busyId} className="min-h-11 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">Start ride <ChevronRight className="ml-1 inline h-4 w-4" /></button> : ride.status === 'in_progress' ? <button onClick={() => run(ride.id, completeAssignedBooking)} disabled={!!busyId} className="min-h-11 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">Complete ride</button> : undefined} />) : <p className="rounded-2xl border border-dashed border-white/15 p-5 text-sm text-slate-400">No current rides. New offers will appear here automatically.</p>}</section>
    <section className="space-y-3"><h2 className="flex items-center justify-between text-lg font-extrabold">Open nearby <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300">{openRides.length}</span></h2><p className="text-xs text-slate-400">Available near {driver?.city || 'your city'}</p>{openRides.length ? openRides.map((ride) => <RideCard key={ride.id} ride={ride} action={<><button onClick={() => run(ride.id, acceptOpenRide)} disabled={!!busyId || !driver?.isAvailable} className="min-h-11 rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">Accept</button><button onClick={() => run(ride.id, rejectOpenRide)} disabled={!!busyId} className="min-h-11 rounded-xl bg-white/10 px-3 py-2 text-sm font-bold disabled:opacity-50">Reject</button></>} />) : <p className="rounded-2xl border border-dashed border-white/15 p-5 text-sm text-slate-400">No open rides nearby. Go online to receive new rides.</p>}</section>
    <section className="space-y-3"><h2 className="flex items-center justify-between text-lg font-extrabold">Ride history <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300">{history.length}</span></h2>{history.length ? history.map((ride) => <RideCard key={ride.id} ride={ride} assigned />) : <p className="rounded-2xl border border-dashed border-white/15 p-5 text-sm text-slate-400">Completed and cancelled rides will appear here.</p>}</section>
  </div>;
};

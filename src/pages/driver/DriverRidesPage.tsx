import React, { useEffect, useState } from 'react';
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
  return <article className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-3">
    <div className="flex justify-between gap-2"><span className="font-bold">{ride.pickupCity} → {ride.destinationCity || 'Local ride'}</span><span className="text-xs text-amber-400">{ride.status.replace(/_/g, ' ')}</span></div>
    <p className="text-sm text-slate-400">#{ride.id} · {ride.pickupDate} at {ride.pickupTime}</p>
    <p className="text-sm">Pickup: {ride.pickupAddress || ride.pickupCity}</p>
    {assigned && <p className="text-sm">Passenger: {ride.customerName} · <a href={`tel:${ride.customerPhone}`} className="text-amber-400">{ride.customerPhone}</a></p>}
    {!assigned && <p className="text-xs text-slate-400">Passenger contact appears after you accept the ride.</p>}
    <p className="text-sm">Booking fare: ₹{ride.fareBreakdown.totalFare.toLocaleString('en-IN')}</p>
    {assigned && ride.status !== 'completed' && <div className="space-y-2"><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowMap((old) => !old)} className="rounded-xl bg-slate-800 px-3 py-2 text-sm">{showMap ? 'Hide route preview' : 'Show route preview'}</button><a href={directionsUrl} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-800 px-3 py-2 text-sm">Navigate with Google Maps</a></div>{showMap && (mapKey ? <iframe title={`Route for ${ride.id}`} src={`https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(mapKey)}&origin=${encodeURIComponent(routeAddress(ride, false))}&destination=${encodeURIComponent(routeAddress(ride, true))}&mode=driving`} allowFullScreen className="h-72 w-full rounded-xl border-0" /> : <p className="text-xs text-slate-400">Set a Google Maps Embed API key to see the route here. The Google Maps link is ready to use.</p>)}</div>}
    {action}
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
  return <div className="space-y-6">
    <div className="flex justify-between gap-3"><div><h1 className="text-2xl font-bold">Rides</h1><p className="text-sm text-slate-400">Open rides near {driver?.city || 'your city'} and your assigned bookings</p></div><button onClick={refreshDriverRides} disabled={isSyncingRides} className="rounded-xl bg-slate-800 px-4 py-2 text-sm">Refresh</button></div>
    {(error || actionError) && <p role="alert" className="text-rose-400">{actionError || error}</p>}
    <section className="space-y-3"><h2 className="text-lg font-bold">Open rides ({openRides.length})</h2>{openRides.length ? openRides.map((ride) => <RideCard key={ride.id} ride={ride} action={<div className="flex gap-2"><button onClick={() => run(ride.id, acceptOpenRide)} disabled={!!busyId || !driver?.isAvailable} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">Accept</button><button onClick={() => run(ride.id, rejectOpenRide)} disabled={!!busyId} className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold disabled:opacity-50">Reject</button></div>} />) : <p className="text-sm text-slate-400">No open rides nearby. Go online to receive new rides.</p>}</section>
    <section className="space-y-3"><h2 className="text-lg font-bold">My rides & offers ({assignedBookings.length})</h2>{assignedBookings.length ? assignedBookings.map((ride) => <RideCard key={ride.id} ride={ride} assigned={ride.status !== 'driver_offered'} action={ride.status === 'driver_offered' ? <div className="flex gap-2"><button onClick={() => run(ride.id, acceptOpenRide)} disabled={!!busyId} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">Accept offer</button><button onClick={() => run(ride.id, rejectOpenRide)} disabled={!!busyId} className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold disabled:opacity-50">Reject offer</button></div> : ride.status === 'driver_assigned' ? <button onClick={() => run(ride.id, startAssignedBooking)} disabled={!!busyId} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold disabled:opacity-50">Start ride</button> : ride.status === 'in_progress' ? <button onClick={() => run(ride.id, completeAssignedBooking)} disabled={!!busyId} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold disabled:opacity-50">End ride</button> : undefined} />) : <p className="text-sm text-slate-400">No rides assigned yet.</p>}</section>
  </div>;
};

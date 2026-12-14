import React, { useState } from 'react';
import { BookingRecord } from '../../types';
import { useDriver } from '../../context/DriverContext';

const RideCard: React.FC<{ ride: BookingRecord; action?: React.ReactNode }> = ({ ride, action }) => <article className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2">
  <div className="flex justify-between gap-2"><span className="font-bold">{ride.pickupCity} → {ride.destinationCity || 'Local ride'}</span><span className="text-xs text-amber-400">{ride.status.replace(/_/g, ' ')}</span></div>
  <p className="text-sm text-slate-400">#{ride.id} · {ride.pickupDate} at {ride.pickupTime}</p>
  <p className="text-sm">Pickup: {ride.pickupAddress || ride.pickupCity}</p>
  <p className="text-sm">Passenger: {ride.customerName} · <a href={`tel:${ride.customerPhone}`} className="text-amber-400">{ride.customerPhone}</a></p>
  <p className="text-sm">Booking fare: ₹{ride.fareBreakdown.totalFare.toLocaleString('en-IN')}</p>
  {action}
</article>;

export const DriverRidesPage: React.FC = () => {
  const { driver, openRides, assignedBookings, isSyncingRides, error, refreshDriverRides, acceptOpenRide, completeAssignedBooking } = useDriver();
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const run = async (id: string, action: (id: string) => Promise<void>) => {
    setBusyId(id);
    setActionError('');
    try { await action(id); } catch (err) { setActionError(err instanceof Error ? err.message : 'Ride action failed.'); } finally { setBusyId(''); }
  };
  return <div className="space-y-6">
    <div className="flex justify-between gap-3"><div><h1 className="text-2xl font-bold">Rides</h1><p className="text-sm text-slate-400">Open rides near {driver?.city || 'your city'} and your assigned bookings</p></div><button onClick={refreshDriverRides} disabled={isSyncingRides} className="rounded-xl bg-slate-800 px-4 py-2 text-sm">Refresh</button></div>
    {(error || actionError) && <p role="alert" className="text-rose-400">{actionError || error}</p>}
    <section className="space-y-3"><h2 className="text-lg font-bold">Open rides ({openRides.length})</h2>{openRides.length ? openRides.map((ride) => <RideCard key={ride.id} ride={ride} action={<button onClick={() => run(ride.id, acceptOpenRide)} disabled={!!busyId || driver?.approvalStatus !== 'approved'} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">Accept ride</button>} />) : <p className="text-sm text-slate-400">No open rides nearby.</p>}</section>
    <section className="space-y-3"><h2 className="text-lg font-bold">My rides ({assignedBookings.length})</h2>{assignedBookings.length ? assignedBookings.map((ride) => <RideCard key={ride.id} ride={ride} action={ride.status === 'driver_assigned' ? <button onClick={() => run(ride.id, completeAssignedBooking)} disabled={!!busyId} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold disabled:opacity-50">Mark completed</button> : undefined} />) : <p className="text-sm text-slate-400">No rides assigned yet.</p>}</section>
  </div>;
};

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDriver } from '../../context/DriverContext';

export const DriverDashboardPage: React.FC = () => {
  const { driver, assignedBookings, openRides, error, isSyncingRides, refreshDriverRides, setAvailability } = useDriver();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const active = assignedBookings.filter((ride) => ride.status === 'driver_assigned' || ride.status === 'in_progress');
  const completed = assignedBookings.filter((ride) => ride.status === 'completed');
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">Driver dashboard</h1><p className="text-sm text-slate-400">{driver?.approvalStatus === 'approved' ? `Approved for ${driver.city}` : `Status: ${driver?.approvalStatus || 'Loading'}`}</p></div><div className="flex gap-2"><button type="button" disabled={busy || driver?.approvalStatus !== 'approved'} onClick={async () => { setBusy(true); setActionError(''); try { await setAvailability(!driver?.isAvailable); } catch (err) { setActionError(err instanceof Error ? err.message : 'Availability update failed.'); } finally { setBusy(false); } }} className={`rounded-xl px-4 py-2 text-sm font-bold ${driver?.isAvailable ? 'bg-emerald-600' : 'bg-slate-700'} disabled:opacity-50`}>{driver?.isAvailable ? 'Online' : 'Offline'}</button><button onClick={refreshDriverRides} disabled={isSyncingRides} className="rounded-xl bg-slate-800 px-4 py-2 text-sm">Refresh rides</button></div></div>
    {(error || actionError) && <p role="alert" className="text-rose-400">{actionError || error}</p>}
    <div className="grid gap-4 sm:grid-cols-4">{[['Direct offers', assignedBookings.filter((ride) => ride.status === 'driver_offered').length], ['Assigned', active.length], ['Open nearby', openRides.length], ['Completed', completed.length]].map(([label, count]) => <div key={label} className="rounded-2xl border border-slate-800 bg-slate-950 p-5"><div className="text-sm text-slate-400">{label}</div><div className="mt-2 text-3xl font-bold text-amber-400">{count}</div></div>)}</div>
    <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5"><h2 className="font-bold">Upcoming assigned rides</h2>{active.length ? <div className="mt-3 space-y-3">{active.slice(0, 3).map((ride) => <div key={ride.id} className="border-t border-slate-800 pt-3 text-sm"><div className="font-semibold">{ride.pickupCity} → {ride.destinationCity || 'Local ride'}</div><div className="text-slate-400">{ride.pickupDate} at {ride.pickupTime} · #{ride.id}</div></div>)}</div> : <p className="mt-3 text-sm text-slate-400">No rides assigned yet.</p>}<Link to="/driver/rides" className="mt-4 inline-block text-sm font-semibold text-amber-400">View all rides</Link></section>
  </div>;
};

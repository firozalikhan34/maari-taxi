import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDriver } from '../../context/DriverContext';

export const DriverNotificationsPage: React.FC = () => {
  const { openRides, assignedBookings } = useDriver();
  const [permission, setPermission] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const assigned = assignedBookings.filter((ride) => ride.status === 'driver_assigned' || ride.status === 'in_progress');
  const offers = assignedBookings.filter((ride) => ride.status === 'driver_offered');
  return <div className="max-w-2xl space-y-5"><div className="flex flex-wrap justify-between gap-3"><h1 className="text-2xl font-bold">Ride notifications</h1>{permission === 'default' && <button type="button" onClick={async () => setPermission(await Notification.requestPermission())} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950">Enable browser alerts</button>}</div>
    <p className="text-sm text-slate-400">New ride alerts appear while the driver portal is open. The ride list refreshes every 15 seconds.</p>
    {[...offers, ...openRides].map((ride) => <div key={ride.id} className="rounded-xl border border-amber-700 bg-slate-950 p-4"><strong>{ride.status === 'driver_offered' ? 'Direct ride offer' : 'New ride'} near {ride.pickupCity}</strong><p className="text-sm text-slate-400">{ride.pickupDate} at {ride.pickupTime} · #{ride.id}</p><Link to="/driver/rides" className="text-sm text-amber-400">View and accept</Link></div>)}
    {assigned.map((ride) => <div key={ride.id} className="rounded-xl border border-slate-800 bg-slate-950 p-4"><strong>{ride.status === 'in_progress' ? 'Ride in progress' : 'Ride assigned'}: #{ride.id}</strong><p className="text-sm text-slate-400">{ride.pickupCity} → {ride.destinationCity || 'Local ride'}</p><Link to="/driver/rides" className="text-sm text-amber-400">View ride</Link></div>)}
    {!openRides.length && !offers.length && !assigned.length && <p className="text-sm text-slate-400">No current ride alerts.</p>}
  </div>;
};

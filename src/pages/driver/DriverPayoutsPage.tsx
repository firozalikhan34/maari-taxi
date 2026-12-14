import React from 'react';
import { useDriver } from '../../context/DriverContext';

export const DriverPayoutsPage: React.FC = () => {
  const { assignedBookings } = useDriver();
  const completed = assignedBookings.filter((ride) => ride.status === 'completed');
  return <div className="max-w-2xl space-y-5"><h1 className="text-2xl font-bold">Payouts</h1><div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 space-y-3"><p className="text-slate-200">Payout statements are not available yet.</p><p className="text-sm text-slate-400">The current API does not provide settlements or bank transfer status. Contact operations for payout information.</p></div><section className="space-y-3"><h2 className="font-bold">Completed bookings ({completed.length})</h2>{completed.map((ride) => <div key={ride.id} className="rounded-xl border border-slate-800 p-4 text-sm"><div>{ride.pickupCity} → {ride.destinationCity || 'Local ride'}</div><div className="text-slate-400">#{ride.id} · Booking fare ₹{ride.fareBreakdown.totalFare.toLocaleString('en-IN')}</div></div>)}</section></div>;
};

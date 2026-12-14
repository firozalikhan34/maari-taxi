import React, { useEffect, useMemo, useState } from 'react';
import { useDriver } from '../../context/DriverContext';
import { publicApi } from '../../services/api';
import { DriverEarningsReport } from '../../types';

export const DriverPayoutsPage: React.FC = () => {
  const { driverToken, assignedBookings } = useDriver();
  const [report, setReport] = useState<DriverEarningsReport | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { if (driverToken) publicApi.getDriverEarnings(driverToken).then(setReport).catch((err) => setError(err instanceof Error ? err.message : 'Could not load earnings.')); }, [driverToken, assignedBookings]);
  const daily = useMemo(() => {
    const totals = new Map<string, number>();
    for (const ride of report?.rides || []) {
      const day = new Date(ride.completedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      totals.set(day, (totals.get(day) || 0) + ride.netEarning);
    }
    return Array.from(totals.entries());
  }, [report]);
  return <div className="max-w-3xl space-y-5"><h1 className="text-2xl font-bold">Earnings & wallet</h1>{error && <p role="alert" className="text-rose-400">{error}</p>}{!report ? <p className="text-slate-400">Loading earnings...</p> : <>
    <div className="grid gap-3 sm:grid-cols-3">{[['Net earnings', report.netTotal], ['Online amount payable', report.onlinePayable], ['Cash commission due', report.cashCommissionDue]].map(([label, amount]) => <div key={label} className="rounded-2xl border border-slate-800 bg-slate-950 p-5"><p className="text-sm text-slate-400">{label}</p><p className="mt-2 text-xl font-bold text-amber-400">₹{Number(amount).toLocaleString('en-IN')}</p></div>)}</div>
    <p className="text-xs text-slate-400">Commission: {report.commissionPercent}% of completed ride fare. Amounts due exclude settlements recorded by admin.</p>
    <section className="space-y-2"><h2 className="font-bold">Daily earnings</h2>{daily.length ? daily.map(([day, amount]) => <div key={day} className="flex justify-between rounded-xl border border-slate-800 p-3 text-sm"><span>{day}</span><strong>₹{amount.toLocaleString('en-IN')}</strong></div>) : <p className="text-sm text-slate-400">No completed rides yet.</p>}</section>
    <section className="space-y-2"><h2 className="font-bold">Completed rides</h2>{report.rides.map((ride) => <div key={ride.bookingId} className="rounded-xl border border-slate-800 p-4 text-sm"><div className="flex justify-between gap-2"><strong>#{ride.bookingId}</strong><span>{new Date(ride.completedAt).toLocaleDateString('en-IN')}</span></div><p className="mt-2 text-slate-400">Fare ₹{ride.fare.toLocaleString('en-IN')} · Commission ₹{ride.commission.toLocaleString('en-IN')} · {ride.paymentMethod}</p><p className="text-amber-400 font-bold">Your earning ₹{ride.netEarning.toLocaleString('en-IN')}</p><p className="text-xs text-slate-400">{ride.settledAt ? 'Settled' : ride.paymentMethod === 'online' ? 'Payout due' : 'Commission due'}</p></div>)}</section>
  </>}</div>;
};

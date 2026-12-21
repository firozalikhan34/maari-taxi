import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, IndianRupee, ReceiptText, Wallet } from 'lucide-react';
import { useDriver } from '../../context/DriverContext';
import { publicApi } from '../../services/api';
import { DriverEarningsReport } from '../../types';

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
const dateLabel = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const DriverPayoutsPage: React.FC = () => {
  const { driverToken, assignedBookings } = useDriver();
  const [report, setReport] = useState<DriverEarningsReport | null>(null);
  const [error, setError] = useState('');
  const completedIds = useMemo(() => assignedBookings.filter((ride) => ride.status === 'completed').map((ride) => ride.id).sort().join('|'), [assignedBookings]);
  useEffect(() => {
    if (!driverToken) { setReport(null); return; }
    let active = true;
    let polling = false;
    const refresh = () => {
      if (!active || polling || document.visibilityState === 'hidden') return;
      polling = true;
      void publicApi.getDriverEarnings(driverToken)
        .then((next) => { if (active) { setReport(next); setError(''); } })
        .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Could not load earnings.'); })
        .finally(() => { polling = false; });
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [driverToken, completedIds]);
  const daily = useMemo(() => {
    const totals = new Map<string, number>();
    for (const ride of report?.rides || []) {
      const day = new Date(ride.completedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      totals.set(day, (totals.get(day) || 0) + ride.netEarning);
    }
    return Array.from(totals.entries());
  }, [report]);
  const payouts = report?.rides.filter((ride) => ride.paymentMethod === 'online') || [];
  const commissions = report?.rides.filter((ride) => ride.paymentMethod === 'cash') || [];
  return <div className="max-w-4xl space-y-5 sm:space-y-7">
    <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">Your money</p><h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Earnings & wallet</h1><p className="mt-1 text-sm text-slate-400">Completed ride earnings and settlement history</p></div>
    {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    {!report ? <p className="rounded-2xl bg-white/5 p-5 text-sm text-slate-400">Loading earnings...</p> : <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 rounded-3xl bg-gradient-to-br from-amber-400 to-amber-600 p-5 text-slate-950 shadow-lg shadow-amber-500/10 sm:col-span-1"><IndianRupee className="h-6 w-6" /><p className="mt-4 text-sm font-semibold">Total net earnings</p><p className="mt-1 text-3xl font-black">{money(report.netTotal)}</p><p className="mt-1 text-xs">From {report.rides.length} completed rides</p></div>
        <div className="rounded-3xl border border-white/10 bg-[#142238] p-4 sm:p-5"><Wallet className="h-5 w-5 text-sky-300" /><p className="mt-4 text-xs text-slate-400">Payout due</p><p className="mt-1 text-xl font-extrabold text-white sm:text-2xl">{money(report.onlinePayable)}</p></div>
        <div className="rounded-3xl border border-white/10 bg-[#142238] p-4 sm:p-5"><ReceiptText className="h-5 w-5 text-rose-300" /><p className="mt-4 text-xs text-slate-400">Commission due</p><p className="mt-1 text-xl font-extrabold text-white sm:text-2xl">{money(report.cashCommissionDue)}</p></div>
      </div>
      <p className="text-xs leading-relaxed text-slate-400">Platform commission is {report.commissionPercent}% of completed ride fare. Settlement status updates after admin records the payment.</p>

      <section className="space-y-3" aria-labelledby="payout-history"><div className="flex items-center justify-between"><h2 id="payout-history" className="text-lg font-extrabold">Payout history</h2><span className="text-xs text-slate-400">{payouts.length} online rides</span></div>
        {payouts.length ? payouts.map((ride) => <article key={ride.bookingId} className="rounded-2xl border border-white/10 bg-[#142238] p-4"><div className="flex min-w-0 items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400/10 text-sky-300"><ArrowDownLeft className="h-5 w-5" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-1"><div><p className="font-bold text-white">Online ride payout</p><p className="break-all text-xs text-slate-400">#{ride.bookingId} · {dateLabel(ride.completedAt)}</p></div><strong className="text-lg text-white">{money(ride.netEarning)}</strong></div><div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs"><span className="text-slate-400">Fare {money(ride.fare)} · Commission {money(ride.commission)}</span><span className={`shrink-0 rounded-full px-2 py-1 font-bold ${ride.settledAt ? 'bg-emerald-400/10 text-emerald-300' : 'bg-amber-400/10 text-amber-300'}`}>{ride.settledAt ? 'Paid' : 'Due'}</span></div>{ride.settledAt && <p className="mt-2 text-xs text-slate-400">Paid {dateLabel(ride.settledAt)}</p>}</div></div></article>) : <p className="rounded-2xl border border-dashed border-white/15 p-5 text-sm text-slate-400">No online ride payouts yet.</p>}
      </section>

      <section className="space-y-3" aria-labelledby="commission-history"><div className="flex items-center justify-between"><h2 id="commission-history" className="text-lg font-extrabold">Commission history</h2><span className="text-xs text-slate-400">{commissions.length} cash rides</span></div>
        {commissions.length ? commissions.map((ride) => <article key={ride.bookingId} className="rounded-2xl border border-white/10 bg-[#142238] p-4"><div className="flex min-w-0 items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-400/10 text-rose-300"><ArrowUpRight className="h-5 w-5" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-1"><div><p className="font-bold text-white">Cash ride commission</p><p className="break-all text-xs text-slate-400">#{ride.bookingId} · {dateLabel(ride.completedAt)}</p></div><strong className="text-lg text-white">{money(ride.commission)}</strong></div><div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs"><span className="text-slate-400">Fare {money(ride.fare)} · You keep {money(ride.netEarning)}</span><span className={`shrink-0 rounded-full px-2 py-1 font-bold ${ride.settledAt ? 'bg-emerald-400/10 text-emerald-300' : 'bg-amber-400/10 text-amber-300'}`}>{ride.settledAt ? 'Received' : 'Due'}</span></div>{ride.settledAt && <p className="mt-2 text-xs text-slate-400">Received {dateLabel(ride.settledAt)}</p>}</div></div></article>) : <p className="rounded-2xl border border-dashed border-white/15 p-5 text-sm text-slate-400">No cash ride commissions yet.</p>}
      </section>

      <section className="space-y-3" aria-labelledby="daily-earnings"><h2 id="daily-earnings" className="flex items-center gap-2 text-lg font-extrabold"><CalendarDays className="h-5 w-5 text-amber-400" />Daily earnings</h2>{daily.length ? daily.map(([day, amount]) => <div key={day} className="flex justify-between rounded-2xl border border-white/10 bg-[#142238] p-4 text-sm"><span className="text-slate-300">{day}</span><strong>{money(amount)}</strong></div>) : <p className="text-sm text-slate-400">No completed rides yet.</p>}</section>
    </>}
  </div>;
};

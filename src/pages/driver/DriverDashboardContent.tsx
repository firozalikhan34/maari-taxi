import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Check, Clock3, IndianRupee, MapPin, Navigation, RefreshCw, Route, Wallet, X } from 'lucide-react';
import { useDriver } from '../../context/DriverContext';
import { publicApi } from '../../services/api';
import type { BookingRecord, DriverEarningsReport } from '../../types';

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
const dateLabel = (date: string) => {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const RideDetails: React.FC<{ ride: BookingRecord; showPassenger?: boolean }> = ({ ride, showPassenger = false }) => (
  <div className="space-y-4">
    <div className="relative space-y-4 pl-7 before:absolute before:bottom-6 before:left-[7px] before:top-5 before:w-px before:bg-slate-700">
      {[
        { label: 'Pickup', address: ride.pickupAddress || ride.pickupCity, city: ride.pickupCity, dot: 'rounded-full border-[3px] border-amber-400 bg-slate-950' },
        { label: 'Drop off', address: ride.destinationAddress || ride.destinationCity || 'Local ride', city: ride.destinationCity || ride.pickupCity, dot: 'rounded-sm bg-emerald-400' },
      ].map((stop) => <div key={stop.label} className="relative"><span className={`absolute -left-7 top-1.5 h-3.5 w-3.5 ${stop.dot}`} /><p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{stop.label}</p><p className="mt-0.5 font-semibold leading-snug text-white">{stop.address}</p>{stop.address !== stop.city && <p className="text-xs text-slate-400">{stop.city}</p>}</div>)}
    </div>
    <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
      {[
        ['Pickup date', dateLabel(ride.pickupDate)], ['Pickup time', ride.pickupTime],
        ['Distance', ride.estimatedDistanceKm ? `${ride.estimatedDistanceKm} km` : '—'], ['Passengers', String(ride.passengers)],
      ].map(([label, value]) => <div key={label} className="min-w-0 rounded-xl bg-slate-800/70 p-3"><span className="block text-slate-400">{label}</span><strong className="mt-1 block break-words text-white">{value}</strong></div>)}
    </div>
    <div className="flex flex-wrap gap-2 text-[11px] font-medium text-slate-300">
      <span className="rounded-full border border-slate-700 px-2.5 py-1">{ride.vehicle.name}</span>
      <span className="rounded-full border border-slate-700 px-2.5 py-1">{ride.paymentMethod === 'online' ? 'Online payment' : 'Cash on ride'}</span>
      {ride.returnDate && <span className="rounded-full border border-slate-700 px-2.5 py-1">Return {dateLabel(ride.returnDate)}</span>}
    </div>
    {showPassenger && ride.customerPhone && <p className="text-sm text-slate-300">Passenger: <span className="font-semibold text-white">{ride.customerName}</span> · <a href={`tel:${ride.customerPhone}`} className="font-semibold text-amber-300 underline underline-offset-2">{ride.customerPhone}</a></p>}
    {showPassenger && ride.specialInstructions && <p className="rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300">Note: {ride.specialInstructions}</p>}
  </div>
);

export const DriverDashboardPage: React.FC = () => {
  const { driver, driverToken, assignedBookings, openRides, error, isSyncingRides, refreshDriverRides, setAvailability, acceptOpenRide, rejectOpenRide, startAssignedBooking, completeAssignedBooking } = useDriver();
  const [report, setReport] = useState<DriverEarningsReport | null>(null);
  const [earningsError, setEarningsError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [availabilityBusy, setAvailabilityBusy] = useState(false);

  const directOffers = assignedBookings.filter((ride) => ride.status === 'driver_offered');
  const acceptedRides = assignedBookings.filter((ride) => ['driver_assigned', 'in_progress', 'completed'].includes(ride.status));
  const activeRides = acceptedRides.filter((ride) => ride.status === 'driver_assigned' || ride.status === 'in_progress');
  const currentRide = [...activeRides].sort((a, b) =>
    Number(b.status === 'in_progress') - Number(a.status === 'in_progress') ||
    `${a.pickupDate} ${a.pickupTime}`.localeCompare(`${b.pickupDate} ${b.pickupTime}`)
  )[0];
  const completedIds = useMemo(() => assignedBookings.filter((ride) => ride.status === 'completed').map((ride) => ride.id).sort().join('|'), [assignedBookings]);

  const loadEarnings = useCallback(async () => {
    if (!driverToken) return;
    try { setReport(await publicApi.getDriverEarnings(driverToken)); setEarningsError(''); }
    catch (err) { setEarningsError(err instanceof Error ? err.message : 'Could not load earnings.'); }
  }, [driverToken]);
  useEffect(() => {
    if (!driverToken) { setReport(null); return; }
    let active = true;
    let polling = false;
    const poll = () => {
      if (!active || polling || document.visibilityState === 'hidden') return;
      polling = true;
      void loadEarnings().finally(() => { polling = false; });
    };
    const onVisible = () => { if (document.visibilityState === 'visible') poll(); };
    poll();
    const timer = window.setInterval(poll, 30000);
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [driverToken, loadEarnings, completedIds]);

  const runRideAction = async (id: string, action: (id: string) => Promise<void>) => {
    setBusyId(id); setActionError('');
    try { await action(id); }
    catch (err) { setActionError(err instanceof Error ? err.message : 'Could not update this ride.'); }
    finally { setBusyId(''); }
  };
  const toggleAvailability = async () => {
    setAvailabilityBusy(true); setActionError('');
    try { await setAvailability(!driver?.isAvailable); }
    catch (err) { setActionError(err instanceof Error ? err.message : 'Availability update failed.'); }
    finally { setAvailabilityBusy(false); }
  };
  const refresh = async () => { await Promise.all([refreshDriverRides(), loadEarnings()]); };
  const destination = currentRide?.status === 'in_progress'
    ? [currentRide.destinationAddress, currentRide.destinationCity].filter(Boolean).join(', ')
    : [currentRide?.pickupAddress, currentRide?.pickupCity].filter(Boolean).join(', ');
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`;

  return <div className="space-y-4 sm:space-y-6">
    <section className="relative overflow-hidden rounded-3xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-5 shadow-2xl shadow-slate-950/20 sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">Driver workspace</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Welcome, {driver?.fullName?.split(' ')[0] || 'Driver'}</h1><p className="mt-1 text-sm text-slate-300">{driver?.approvalStatus === 'approved' ? `Ready for rides in ${driver.city}` : `Account status: ${driver?.approvalStatus || 'Loading'}`}</p></div>
        <div className="flex items-center gap-2"><button type="button" role="switch" aria-checked={!!driver?.isAvailable} aria-label="Available for new rides" onClick={() => void toggleAvailability()} disabled={availabilityBusy || driver?.approvalStatus !== 'approved'} className="inline-flex min-h-12 items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"><span className="min-w-16 text-left">{availabilityBusy ? 'Updating' : driver?.isAvailable ? 'Online' : 'Offline'}</span><span className={`relative h-7 w-12 rounded-full transition-colors ${driver?.isAvailable ? 'bg-emerald-500' : 'bg-slate-600'}`}><span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${driver?.isAvailable ? 'translate-x-5' : ''}`} /></span></button><button type="button" onClick={() => void refresh()} disabled={isSyncingRides} className="hidden min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50 sm:inline-flex"><RefreshCw className={`h-4 w-4 ${isSyncingRides ? 'animate-spin' : ''}`} />Refresh</button></div>
      </div>
    </section>

    {(error || actionError || earningsError) && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{actionError || error || earningsError}</div>}
    <section aria-label="Driver overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        { label: 'Total earnings', value: report ? money(report.netTotal) : '—', detail: 'Net from completed rides', icon: IndianRupee, tone: 'text-amber-400 bg-amber-400/10', to: '/driver/payouts' },
        { label: 'Payout due', value: report ? money(report.onlinePayable) : '—', detail: 'Online rides awaiting payout', icon: Wallet, tone: 'text-sky-400 bg-sky-400/10', to: '/driver/payouts' },
        { label: 'Total rides', value: String(acceptedRides.length), detail: `${acceptedRides.filter((ride) => ride.status === 'completed').length} completed`, icon: Route, tone: 'text-violet-400 bg-violet-400/10', to: '/driver/rides' },
        { label: 'Current ride', value: currentRide ? (currentRide.status === 'in_progress' ? 'In progress' : 'Upcoming') : 'None', detail: currentRide ? `#${currentRide.id}` : 'No active ride', icon: Navigation, tone: 'text-emerald-400 bg-emerald-400/10', to: '/driver/rides' },
      ].map(({ label, value, detail, icon: Icon, tone, to }) => <Link key={label} to={to} className="group min-w-0 rounded-2xl border border-slate-700/80 bg-slate-950/80 p-4 transition-colors hover:border-amber-500/50 hover:bg-slate-950 sm:p-5"><span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span><p className="mt-4 text-xs font-semibold text-slate-400">{label}</p><p className="mt-1 truncate text-xl font-extrabold text-white sm:text-2xl">{value}</p><p className="mt-1 truncate text-[11px] text-slate-400">{detail}</p></Link>)}
    </section>

    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
      <section className="min-w-0 rounded-3xl border border-slate-700/80 bg-slate-950/80 p-4 sm:p-6" aria-labelledby="offers-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4"><div><p className="text-xs font-bold uppercase tracking-widest text-amber-400">Action needed</p><h2 id="offers-title" className="mt-1 text-lg font-extrabold text-white sm:text-xl">New assigned bookings <span className="text-amber-400">({directOffers.length})</span></h2></div><Link to="/driver/rides" className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200">All rides <ArrowRight className="h-4 w-4" /></Link></div>
        {directOffers.length ? <div className="mt-4 space-y-4">{directOffers.map((ride) => <article key={ride.id} className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 to-slate-900 p-4 sm:p-5">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-2"><div><span className="inline-flex rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-slate-950">New direct offer</span><p className="mt-2 text-xs text-slate-400">Booking #{ride.id} · {ride.category.replace(/-/g, ' ')} · {ride.tripType.replace(/-/g, ' ')}</p></div><div className="text-left sm:text-right"><p className="text-[11px] text-slate-400">Booking fare</p><strong className="text-xl text-white">{money(ride.fareBreakdown.totalFare)}</strong></div></div>
          <RideDetails ride={ride} /><p className="mt-4 text-xs text-slate-400">Passenger contact appears after you accept this offer.</p>
          <div className="mt-5 grid gap-2 sm:grid-cols-2"><button type="button" onClick={() => void runRideAction(ride.id, acceptOpenRide)} disabled={!!busyId} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50"><Check className="h-4 w-4" />{busyId === ride.id ? 'Working...' : 'Accept booking'}</button><button type="button" onClick={() => void runRideAction(ride.id, rejectOpenRide)} disabled={!!busyId} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-50"><X className="h-4 w-4" />Decline booking</button></div>
        </article>)}</div> : <div className="py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-slate-400"><CalendarDays className="h-6 w-6" /></div><h3 className="mt-3 font-bold text-white">No new assigned bookings</h3><p className="mt-1 text-sm text-slate-400">New direct offers will appear here automatically.</p></div>}
      </section>

      <div className="space-y-5"><section className="rounded-3xl border border-slate-700/80 bg-slate-950/80 p-4 sm:p-6" aria-labelledby="current-title"><div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4"><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-400">Your schedule</p><h2 id="current-title" className="mt-1 text-lg font-extrabold text-white">Current ride</h2></div><Clock3 className="h-5 w-5 text-slate-500" /></div>
        {currentRide ? <div className="mt-4"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-bold text-emerald-300">{currentRide.status === 'in_progress' ? 'In progress' : 'Accepted'}</span><span className="text-xs text-slate-400">#{currentRide.id}</span></div><RideDetails ride={currentRide} showPassenger /><div className="mt-5 space-y-2"><button type="button" onClick={() => void runRideAction(currentRide.id, currentRide.status === 'in_progress' ? completeAssignedBooking : startAssignedBooking)} disabled={!!busyId} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">{busyId === currentRide.id ? 'Working...' : currentRide.status === 'in_progress' ? 'Complete ride' : 'Start ride'} <ArrowRight className="h-4 w-4" /></button><a href={directionsUrl} target="_blank" rel="noreferrer" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"><MapPin className="h-4 w-4" />Open Google Maps</a></div>{activeRides.length > 1 && <Link to="/driver/rides" className="mt-4 inline-block text-xs font-semibold text-amber-300">+{activeRides.length - 1} more accepted rides</Link>}</div> : <div className="py-9 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-slate-400"><Route className="h-6 w-6" /></div><p className="mt-3 font-bold text-white">No active ride</p><p className="mt-1 text-sm text-slate-400">Accepted bookings will show here.</p></div>}
      </section>
      <Link to="/driver/rides" className="flex items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-800/60 p-4 hover:bg-slate-800"><div><p className="font-bold text-white">Open rides nearby</p><p className="mt-0.5 text-xs text-slate-400">{openRides.length} available near {driver?.city || 'your city'}</p></div><ArrowRight className="h-5 w-5 shrink-0 text-amber-400" /></Link>
      <Link to="/driver/payouts" className="flex items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-800/60 p-4 hover:bg-slate-800"><div><p className="font-bold text-white">Payout details</p><p className="mt-0.5 text-xs text-slate-400">{report ? `${money(report.cashCommissionDue)} cash commission due` : 'View earnings and settlements'}</p></div><ArrowRight className="h-5 w-5 shrink-0 text-amber-400" /></Link></div>
    </div>
  </div>;
};

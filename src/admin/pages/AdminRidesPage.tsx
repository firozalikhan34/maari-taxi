import React, { useEffect, useState, useCallback } from 'react';
import {
  Navigation,
  Search,
  RefreshCw,
  MapPin,
  Calendar,
  Clock,
  Users,
  Briefcase,
  Phone,
  Car,
  Radio,
  UserCheck,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError } from '../services/adminApi';
import { BookingRecord, BookingStatus, DriverRecord } from '../../types';

export const AdminRidesPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [approvedDrivers, setApprovedDrivers] = useState<DriverRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | BookingStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDrivers, setSelectedDrivers] = useState<Record<string, string>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadRides = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [bRes, dRes] = await Promise.all([
        adminApi.getBookings(token),
        adminApi.getDrivers(token, { status: 'approved' }),
      ]);
      setBookings(bRes.bookings);
      setApprovedDrivers(dRes.drivers);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else {
        setBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to load rides.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    loadRides();
  }, [loadRides]);

  const handleDirectAssign = async (bookingId: string) => {
    const driverId = selectedDrivers[bookingId];
    if (!token || !driverId) {
      setBanner({ type: 'error', text: 'Please choose an approved driver first.' });
      return;
    }
    setBusyId(bookingId);
    setBanner(null);
    try {
      const res = await adminApi.assignDriverToBooking(token, bookingId, driverId);
      setBanner({
        type: 'success',
        text: `Ride #${bookingId} directly assigned to ${res.booking.assignedDriver?.name || 'selected driver'}.`,
      });
      await loadRides();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else {
        setBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to assign driver.',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleMakeOpenRide = async (booking: BookingRecord) => {
    if (!token) return;
    setBusyId(booking.id);
    setBanner(null);
    try {
      const res = await adminApi.makeRideOpen(token, booking.id);
      setBanner({
        type: 'success',
        text: `Ride #${booking.id} is now OPEN for ${booking.pickupCity} drivers (${res.nearbyDriversCount} approved nearby driver${res.nearbyDriversCount === 1 ? '' : 's'} notified). First to accept claims it.`,
      });
      await loadRides();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else {
        setBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to open ride.',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateStatus = async (bookingId: string, status: BookingStatus) => {
    if (!token) return;
    setBusyId(bookingId);
    setBanner(null);
    try {
      await adminApi.updateBookingStatus(token, bookingId, status);
      setBanner({
        type: 'success',
        text: `Ride #${bookingId} status updated to ${status === 'pending_driver_assignment' ? 'Pending' : status.replace(/_/g, ' ')}.`,
      });
      await loadRides();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else {
        setBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to update ride status.',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const isNearbyCity = (driverCity: string, pickupCity: string) => {
    const d = driverCity.trim().toLowerCase();
    const p = pickupCity.trim().toLowerCase();
    if (!d || !p) return false;
    return p.includes(d) || d.includes(p);
  };

  const sortedDriversForBooking = (pickupCity: string) => {
    return [...approvedDrivers].sort((a, b) => {
      const aMatch = isNearbyCity(a.city, pickupCity) ? 0 : 1;
      const bMatch = isNearbyCity(b.city, pickupCity) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.fullName.localeCompare(b.fullName);
    });
  };

  const counts = {
    all: bookings.length,
    pending_payment: bookings.filter((b) => b.status === 'pending_payment').length,
    pending_driver_assignment: bookings.filter((b) => b.status === 'pending_driver_assignment').length,
    openBroadcast: bookings.filter(
      (b) => b.status === 'pending_driver_assignment' && b.dispatchMode === 'open'
    ).length,
    driver_assigned: bookings.filter((b) => b.status === 'driver_assigned').length,
    driver_offered: bookings.filter((b) => b.status === 'driver_offered').length,
    in_progress: bookings.filter((b) => b.status === 'in_progress').length,
    completed: bookings.filter((b) => b.status === 'completed').length,
    cancelled: bookings.filter((b) => b.status === 'cancelled').length,
  };

  const filteredBookings = bookings.filter((bk) => {
    if (filterStatus !== 'all' && bk.status !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        bk.id.toLowerCase().includes(q) ||
        bk.customerName.toLowerCase().includes(q) ||
        bk.customerPhone.toLowerCase().includes(q) ||
        bk.pickupCity.toLowerCase().includes(q) ||
        bk.destinationCity.toLowerCase().includes(q) ||
        bk.pickupAddress.toLowerCase().includes(q) ||
        bk.destinationAddress.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display flex items-center gap-2">
            <Navigation className="w-5 h-5 text-amber-600" />
            <span>Rides &amp; Dispatch Queue</span>
          </h1>
          <p className="text-xs text-slate-500">
            Review pending customer rides and choose Option 1 (Direct Assign) or Option 2 (Open Ride for nearby drivers)
          </p>
        </div>

        <button
          type="button"
          onClick={loadRides}
          disabled={loading}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Rides</span>
        </button>
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="underline text-[11px] shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-500">Total Rides</div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{counts.all}</div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-amber-200 shadow-xs">
          <div className="text-[11px] font-semibold text-amber-700">Pending Dispatch</div>
          <div className="text-2xl font-black text-amber-900 mt-1 tabular-nums">
            {counts.pending_driver_assignment}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-blue-200 shadow-xs">
          <div className="text-[11px] font-semibold text-blue-700">Open Broadcasts</div>
          <div className="text-2xl font-black text-blue-900 mt-1 tabular-nums">
            {counts.openBroadcast}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-emerald-200 shadow-xs">
          <div className="text-[11px] font-semibold text-emerald-700">Driver Assigned</div>
          <div className="text-2xl font-black text-emerald-900 mt-1 tabular-nums">
            {counts.driver_assigned}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs col-span-2 sm:col-span-1">
          <div className="text-[11px] font-semibold text-slate-500">Completed</div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {counts.completed}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'pending_payment', label: `Payment Pending (${counts.pending_payment})` },
            { id: 'pending_driver_assignment', label: `Pending (${counts.pending_driver_assignment})` },
            { id: 'driver_assigned', label: `Assigned (${counts.driver_assigned})` },
            { id: 'driver_offered', label: `Offered (${counts.driver_offered})` },
            { id: 'in_progress', label: `In Progress (${counts.in_progress})` },
            { id: 'completed', label: `Completed (${counts.completed})` },
            { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id as 'all' | BookingStatus)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                filterStatus === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, city, address, passenger..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
          />
        </div>
      </div>

      {/* Rides List */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-2">
          <Car className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">No rides match this filter</div>
          <p className="text-xs text-slate-500">Try clearing search or choosing another ride status tab.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((bk) => {
            const isPending = bk.status === 'pending_driver_assignment';
            const isOpenBroadcast = isPending && bk.dispatchMode === 'open';
            const isExpanded = expandedId === bk.id;
            const driversSorted = sortedDriversForBooking(bk.pickupCity);
            const selectedDriverId = selectedDrivers[bk.id] || '';

            return (
              <div
                key={bk.id}
                className={`bg-white rounded-2xl border shadow-xs p-4 sm:p-5 space-y-4 ${
                  isOpenBroadcast
                    ? 'border-blue-300 ring-1 ring-blue-100'
                    : isPending
                    ? 'border-amber-300'
                    : 'border-slate-200'
                }`}
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black text-slate-900">#{bk.id}</span>
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {bk.category} · {bk.tripType.replace(/-/g, ' ')}
                      </span>
                      {bk.status === 'pending_driver_assignment' && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          Pending
                        </span>
                      )}
                      {bk.status === 'pending_payment' && <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">Payment Pending</span>}
                      {isOpenBroadcast && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                          <Radio className="w-3 h-3 animate-pulse" />
                          <span>OPEN BROADCAST ({bk.pickupCity})</span>
                        </span>
                      )}
                      {bk.status === 'driver_assigned' && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          Driver Assigned
                        </span>
                      )}
                      {bk.status === 'driver_offered' && <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">Awaiting driver acceptance</span>}
                      {bk.status === 'in_progress' && <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Ride in progress</span>}
                      {bk.status === 'completed' && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800">
                          Completed
                        </span>
                      )}
                      {bk.status === 'cancelled' && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          Cancelled
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Booked {new Date(bk.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-slate-600">{bk.paymentMethod === 'online' ? bk.paymentStatus === 'paid' ? 'Razorpay · Paid' : 'Razorpay · Awaiting payment' : 'Cash on ride · Collection not tracked'}</div>
                    {bk.razorpayPaymentId && <div className="text-[10px] font-mono text-slate-500">{bk.razorpayPaymentId}</div>}
                    <div className="text-lg font-black text-slate-900 tabular-nums">
                      ₹{bk.fareBreakdown.totalFare.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-slate-500 font-semibold">
                      {bk.estimatedDistanceKm} KM · {bk.estimatedHours || bk.fareBreakdown.billableHours || 4} Hrs · {bk.vehicle.name}
                    </div>
                  </div>
                </div>

                {/* Route & Passenger Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                  <div className="lg:col-span-2 p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-slate-900">Pickup: {bk.pickupCity}</div>
                        <div className="text-slate-600">{bk.pickupAddress || 'City pickup hub'}</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2 pt-1.5 border-t border-slate-200/70">
                      <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-slate-900">
                          Drop: {bk.destinationCity || bk.pickupCity}
                        </div>
                        <div className="text-slate-600">{bk.destinationAddress || 'City limits'}</div>
                      </div>
                    </div>
                    <div className="pt-1.5 border-t border-slate-200/70 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{bk.pickupDate}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{bk.pickupTime}</span>
                      </span>
                      {bk.returnDate && (
                        <span className="text-amber-700 font-semibold">
                          Return: {bk.returnDate} ({bk.returnTime || '06:00 PM'})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Passenger Details
                    </div>
                    <div className="font-bold text-slate-900 text-sm">{bk.customerName}</div>
                    <div className="flex items-center gap-1.5 text-slate-700 font-mono">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span>{bk.customerPhone}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-1">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {bk.passengers} Pax
                      </span>
                      <span className="flex items-center gap-1">
                        <Briefcase className="w-3.5 h-3.5" /> {bk.luggage} Bags
                      </span>
                    </div>
                    {bk.specialInstructions && (
                      <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200/70 mt-1">
                        Note: {bk.specialInstructions}
                      </div>
                    )}
                  </div>
                </div>

                {/* Assigned Driver Info */}
                {bk.assignedDriver && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-emerald-950 font-semibold">
                      <UserCheck className="w-4 h-4 text-emerald-600" />
                      <span>
                        Assigned Driver: <strong>{bk.assignedDriver.name}</strong> ({bk.assignedDriver.vehicleNumber}) ·{' '}
                        {bk.assignedDriver.phone}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white text-emerald-800 border border-emerald-200">
                      {bk.dispatchMode === 'open' ? 'Claimed from Open Ride' : 'Direct Assigned'}
                    </span>
                  </div>
                )}

                {/* TWO ADMIN DISPATCH OPTIONS FOR PENDING RIDES */}
                {isPending && (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-amber-950">
                        Admin Dispatch Options
                      </span>
                      <span className="text-[11px] text-amber-800">
                        Choose Direct Assignment or Open Broadcast for nearby {bk.pickupCity} drivers
                      </span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {/* Option 1: Direct Assign */}
                      <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                        <div className="text-[11px] font-bold text-slate-800">
                          Option 1: Direct Assign to Driver
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedDriverId}
                            disabled={busyId === bk.id}
                            onChange={(e) =>
                              setSelectedDrivers((prev) => ({ ...prev, [bk.id]: e.target.value }))
                            }
                            className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
                          >
                            <option value="">Select approved driver...</option>
                            {driversSorted.map((d) => {
                              const nearby = isNearbyCity(d.city, bk.pickupCity);
                              return (
                                <option key={d.id} value={d.id}>
                                  {nearby ? `[Nearby · ${d.city}] ` : `[${d.city}] `}
                                  {d.fullName} — {d.vehicleCategory.toUpperCase()} ({d.vehicleRegNumber})
                                </option>
                              );
                            })}
                          </select>
                          <button
                            type="button"
                            disabled={busyId === bk.id || !selectedDriverId}
                            onClick={() => handleDirectAssign(bk.id)}
                            className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 disabled:opacity-50 cursor-pointer"
                          >
                            Assign
                          </button>
                        </div>
                      </div>

                      {/* Option 2: Make Ride Open */}
                      <div className="p-3 bg-white rounded-xl border border-blue-200 space-y-2 flex flex-col justify-between">
                        <div>
                          <div className="text-[11px] font-bold text-blue-950 flex items-center justify-between">
                            <span>Option 2: Make Ride Open (Nearby Drivers)</span>
                            {isOpenBroadcast && (
                              <span className="text-[10px] font-extrabold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Broadcasts to approved drivers in <strong>{bk.pickupCity}</strong>. First driver to accept claims it exclusively.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === bk.id}
                          onClick={() => handleMakeOpenRide(bk)}
                          className={`w-full py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                            isOpenBroadcast
                              ? 'bg-blue-100 text-blue-900 border border-blue-300 hover:bg-blue-200'
                              : 'bg-blue-600 hover:bg-blue-500 text-white'
                          }`}
                        >
                          <Radio className="w-3.5 h-3.5" />
                          <span>
                            {isOpenBroadcast
                              ? `Open Broadcast Active (${bk.pickupCity}) — Re-Broadcast`
                              : `Make Ride Open (${bk.pickupCity} Drivers)`}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Fare Breakdown Toggle + Ride Status Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : bk.id)}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                  >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    <span>{isExpanded ? 'Hide Fare Breakdown' : 'View Fare Breakdown'}</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {(bk.status === 'driver_assigned' || bk.status === 'in_progress') && (
                      <button
                        type="button"
                        disabled={busyId === bk.id}
                        onClick={() => handleUpdateStatus(bk.id, 'completed')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Completed</span>
                      </button>
                    )}

                    {bk.status === 'driver_assigned' && (
                      <button
                        type="button"
                        disabled={busyId === bk.id}
                        onClick={() => handleUpdateStatus(bk.id, 'pending_driver_assignment')}
                        className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Revert to Pending</span>
                      </button>
                    )}

                    {bk.paymentMethod !== 'online' && bk.status !== 'cancelled' && bk.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={busyId === bk.id}
                        onClick={() => handleUpdateStatus(bk.id, 'cancelled')}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel Ride</span>
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                      <span className="text-slate-500">Billing Mode:</span>{' '}
                      <strong className="text-slate-900">
                        {bk.fareBreakdown.billingMode === 'km_and_hours' ? 'KM + Hours' : 'Hourly Rate'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Base Fare:</span>{' '}
                      <strong className="text-slate-900 tabular-nums">₹{bk.fareBreakdown.baseFare}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Distance Charge:</span>{' '}
                      <strong className="text-slate-900 tabular-nums">
                        ₹{bk.fareBreakdown.distanceCharge ?? 0}
                        {(bk.fareBreakdown.extraKmCharged ?? 0) > 0
                          ? ` (${bk.fareBreakdown.extraKmCharged} extra km)`
                          : ''}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Hourly Charge:</span>{' '}
                      <strong className="text-slate-900 tabular-nums">₹{bk.fareBreakdown.hourlyCharge ?? 0}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Driver Allowance:</span>{' '}
                      <strong className="text-slate-900 tabular-nums">₹{bk.fareBreakdown.driverAllowance}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">GST ({bk.fareBreakdown.gstPercentApplied ?? 5}%):</span>{' '}
                      <strong className="text-slate-900 tabular-nums">₹{bk.fareBreakdown.gstAmount}</strong>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

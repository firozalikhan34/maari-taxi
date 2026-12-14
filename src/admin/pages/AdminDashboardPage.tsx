import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  UserCheck,
  Clock,
  MapPin,
  Car,
  Users,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Calendar,
  RefreshCw,
  Radio,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError, AdminStats } from '../services/adminApi';
import { BookingRecord, DriverRecord } from '../../types';

export const AdminDashboardPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pendingDrivers, setPendingDrivers] = useState<DriverRecord[]>([]);
  const [approvedDrivers, setApprovedDrivers] = useState<DriverRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string>('');

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [sRes, dPending, dApproved, bRes] = await Promise.all([
        adminApi.getStats(token),
        adminApi.getDrivers(token, { status: 'pending' }),
        adminApi.getDrivers(token, { status: 'approved' }),
        adminApi.getBookings(token),
      ]);
      setStats(sRes.stats);
      setPendingDrivers(dPending.drivers);
      setApprovedDrivers(dApproved.drivers);
      setBookings(bRes.bookings);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else console.error(err);
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleQuickDriverAction = async (driverId: string, status: 'approved' | 'declined') => {
    if (!token) return;
    setBusyId(driverId);
    try {
      await adminApi.updateDriverStatus(token, driverId, {
        approvalStatus: status,
        statusNote:
          status === 'approved'
            ? 'Approved from Operations Overview Dashboard.'
            : 'Declined during compliance review.',
      });
      setBanner(`Driver ${driverId} marked as ${status.toUpperCase()}.`);
      await loadData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setBanner(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignDriver = async (bookingId: string, driverId: string) => {
    if (!token || !driverId) return;
    setBusyId(bookingId);
    try {
      await adminApi.assignDriverToBooking(token, bookingId, driverId);
      setBanner(`Driver assigned to Booking #${bookingId}.`);
      await loadData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setBanner(err instanceof Error ? err.message : 'Unable to assign driver.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMakeOpenRide = async (booking: BookingRecord) => {
    if (!token) return;
    setBusyId(booking.id);
    try {
      const res = await adminApi.makeRideOpen(token, booking.id);
      setBanner(
        `Booking #${booking.id} opened for nearby ${booking.pickupCity} drivers (${res.nearbyDriversCount} notified).`
      );
      await loadData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setBanner(err instanceof Error ? err.message : 'Unable to make ride open.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
            Operations Control Overview
          </h1>
          <p className="text-xs text-slate-500">
            Monitor driver approvals, dispatch rides, fleet availability, and customer bookings
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live Data</span>
        </button>
      </div>

      {banner && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center justify-between">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner('')} className="text-emerald-700 underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <Link
          to="/admin/drivers"
          className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-400 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Pending Drivers</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
            {stats?.driversPending ?? '—'}
          </div>
          <div className="text-[11px] text-amber-600 font-semibold mt-1">
            {stats?.driversApproved ?? 0} approved total
          </div>
        </Link>

        <Link
          to="/admin/drivers"
          className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-400 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Total Drivers</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
            {stats?.driversTotal ?? '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {stats?.driversDeclined ?? 0} declined
          </div>
        </Link>

        <Link
          to="/admin/cities"
          className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-400 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Service Cities</span>
            <MapPin className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
            {stats?.citiesTotal ?? '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Active booking hubs</div>
        </Link>

        <Link
          to="/admin/fleet"
          className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-400 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Fleet &amp; Types</span>
            <Car className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
            {stats?.vehiclesTotal ?? '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Across {stats?.vehicleTypesTotal ?? 0} categories
          </div>
        </Link>

        <Link
          to="/admin/customers"
          className="col-span-2 lg:col-span-1 bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-400 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Customers</span>
            <Users className="w-4 h-4 text-slate-700" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
            {stats?.customersTotal ?? '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {stats?.bookingsTotal ?? 0} total bookings
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Driver Approval Queue */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Pending Driver Approvals
              </h2>
              <p className="text-xs text-slate-500">
                Approve or decline driver signups immediately
              </p>
            </div>
            <Link
              to="/admin/drivers"
              className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1"
            >
              <span>Manage All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {pendingDrivers.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-200/80 text-center text-xs text-slate-500">
              All driver registrations have been reviewed.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingDrivers.map((drv) => (
                <div
                  key={drv.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {drv.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        +91 {drv.mobile} · {drv.vehicleRegNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {drv.city} · {drv.vehicleCategory.toUpperCase()} · DL: {drv.dlNumber}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                      Pending
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === drv.id}
                      onClick={() => handleQuickDriverAction(drv.id, 'approved')}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === drv.id}
                      onClick={() => handleQuickDriverAction(drv.id, 'declined')}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Customer Bookings & Manual Driver Dispatch */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Recent Ride Requests &amp; Dispatch
              </h2>
              <p className="text-xs text-slate-500">
                Assign approved chauffeurs to pending bookings
              </p>
            </div>
            <Link
              to="/admin/rides"
              className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1"
            >
              <span>View All Rides ({bookings.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {bookings.slice(0, 6).map((bk) => (
              <div
                key={bk.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="font-mono text-xs font-extrabold text-slate-900">
                      #{bk.id}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        bk.status === 'driver_assigned'
                          ? 'bg-emerald-100 text-emerald-800'
                          : bk.status === 'completed'
                          ? 'bg-slate-200 text-slate-700'
                          : bk.status === 'cancelled'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {bk.status === 'pending_driver_assignment' ? 'Pending' : bk.status.replace(/_/g, ' ')}
                    </span>
                    {bk.status === 'pending_driver_assignment' && bk.dispatchMode === 'open' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                        Open ({bk.pickupCity})
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-black text-slate-900 tabular-nums">
                    ₹{bk.fareBreakdown.totalFare.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="text-xs font-bold text-slate-800">
                  {bk.pickupCity} → {bk.destinationCity || 'Local'} ({bk.vehicle.name} · {bk.estimatedDistanceKm} KM)
                </div>
                <div className="text-[11px] text-slate-500">
                  {bk.customerName} ({bk.customerPhone}) · {bk.pickupDate} {bk.pickupTime}
                </div>

                {bk.assignedDriver ? (
                  <div className="text-[11px] text-emerald-700 font-semibold pt-1 border-t border-slate-200">
                    Assigned: {bk.assignedDriver.name} ({bk.assignedDriver.vehicleNumber})
                  </div>
                ) : bk.status === 'pending_driver_assignment' ? (
                  <div className="pt-1.5 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <select
                      defaultValue=""
                      disabled={busyId === bk.id}
                      onChange={(e) => {
                        if (e.target.value) handleAssignDriver(bk.id, e.target.value);
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:border-amber-500"
                    >
                      <option value="" disabled>
                        Direct Assign Driver...
                      </option>
                      {approvedDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName} — {d.vehicleCategory.toUpperCase()} ({d.city})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyId === bk.id}
                      onClick={() => handleMakeOpenRide(bk)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>{bk.dispatchMode === 'open' ? 'Open Active' : 'Make Open'}</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

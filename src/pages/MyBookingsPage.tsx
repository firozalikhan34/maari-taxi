import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  Car, 
  Calendar, 
  Clock, 
  MapPin, 
  ChevronRight, 
  Plus, 
  Filter, 
  AlertCircle,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { useBooking } from '../context/BookingContext';
import { BookingStatus } from '../types';

export const MyBookingsPage: React.FC = () => {
  const { bookings } = useBooking();
  const [filter, setFilter] = useState<'all' | 'payment' | 'pending' | 'assigned' | 'completed' | 'cancelled'>('all');

  const filteredBookings = bookings.filter((b) => {
    if (filter === 'payment') return b.status === 'pending_payment';
    if (filter === 'pending') {
      return b.status === 'pending_driver_assignment' || b.status === 'driver_offered';
    }
    if (filter === 'assigned') {
      return b.status === 'driver_assigned' || b.status === 'in_progress';
    }
    if (filter === 'completed') {
      return b.status === 'completed';
    }
    if (filter === 'cancelled') {
      return b.status === 'cancelled';
    }
    return true;
  });

  const getStatusBadge = (status: BookingStatus) => {
    switch (status) {
      case 'pending_payment':
        return <span className="inline-flex text-[11px] font-bold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full">Payment Pending</span>;
      case 'driver_assigned':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3 text-emerald-700" />
            <span>Driver Assigned</span>
          </span>
        );
      case 'in_progress':
        return <span className="inline-flex text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">Ride in progress</span>;
      case 'pending_driver_assignment':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
            <ShieldCheck className="w-3 h-3 text-amber-700" />
            <span>Pending</span>
          </span>
        );
      case 'driver_offered':
        return <span className="inline-flex text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">Awaiting driver acceptance</span>;
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-slate-200 px-2.5 py-0.5 rounded-full">
            <span>Trip Completed</span>
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full">
            <span>Cancelled</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 pb-20 max-w-4xl mx-auto px-3.5 sm:px-6 py-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
            My Bookings
          </h1>
          <p className="text-xs text-slate-500">
            View upcoming journeys, driver assignments, and trip receipts
          </p>
        </div>

        <Link
          to="/book"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors self-start sm:self-auto min-h-[40px]"
        >
          <Plus className="w-4 h-4" />
          <span>Book New Cab</span>
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            filter === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All ({bookings.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            filter === 'pending'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Pending ({bookings.filter((b) => b.status === 'pending_driver_assignment' || b.status === 'driver_offered').length})
        </button>
        <button type="button" onClick={() => setFilter('payment')} className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${filter === 'payment' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
          Payment Pending ({bookings.filter((b) => b.status === 'pending_payment').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('assigned')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            filter === 'assigned'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Assigned ({bookings.filter((b) => b.status === 'driver_assigned' || b.status === 'in_progress').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('completed')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            filter === 'completed'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Completed ({bookings.filter((b) => b.status === 'completed').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('cancelled')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            filter === 'cancelled'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Cancelled ({bookings.filter((b) => b.status === 'cancelled').length})
        </button>
      </div>

      {/* Bookings List */}
      {filteredBookings.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Car className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No bookings in this category</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Ready to plan your next roadtrip or airport ride? Choose Cash or secure online payment at checkout.
          </p>
          <Link
            to="/book"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 text-slate-950 font-bold text-xs rounded-xl shadow-xs hover:bg-amber-400 transition-colors mt-2"
          >
            <span>Book a Taxi Now</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredBookings.map((b) => (
            <Link
              key={b.id}
              to={`/bookings/${b.id}`}
              className="block bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs hover:border-amber-400 hover:shadow-md transition-all group"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded-md">
                    #{b.id}
                  </span>
                  <span className="text-xs text-slate-500 font-medium capitalize">
                    {b.category} · {b.tripType.replace('-', ' ')}
                  </span>
                </div>
                <div>{getStatusBadge(b.status)}</div>
              </div>

              <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-base font-bold text-slate-900 flex items-center gap-2 group-hover:text-amber-600 transition-colors">
                    <span>{b.pickupCity}</span>
                    <span className="text-slate-400">→</span>
                    <span>{b.destinationCity}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{b.pickupDate}</span>
                    </span>
                    <span>·</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{b.pickupTime}</span>
                    </span>
                    <span>·</span>
                    <span className="flex items-center gap-1 font-semibold text-slate-700">
                      <Car className="w-3.5 h-3.5 text-amber-600" />
                      <span>{b.vehicle.name}</span>
                    </span>
                  </div>
                </div>

                <div className="text-left sm:text-right pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 flex sm:flex-col items-center sm:items-end justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wide text-slate-400 block sm:inline">
                      Estimated Total
                    </span>
                    <div className="text-base sm:text-lg font-black text-slate-900 tabular-nums">
                      ₹{b.fareBreakdown.totalFare.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-amber-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 sm:mt-1">
                    <span>View Trip</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>

              {/* Driver Snippet if assigned */}
              {b.assignedDriver && (
                <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Chauffeur: <strong className="text-slate-900">{b.assignedDriver.name}</strong></span>
                    <span className="text-slate-400">({b.assignedDriver.vehicleNumber})</span>
                  </div>
                  <span className="font-semibold text-slate-800">{b.assignedDriver.phone}</span>
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

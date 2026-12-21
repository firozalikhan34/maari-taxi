import React from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { 
  CheckCircle2, 
  Calendar, 
  MapPin, 
  Clock, 
  ShieldCheck, 
  PhoneCall, 
  Printer, 
  ArrowRight,
  Car
} from 'lucide-react';
import { useBooking } from '../context/BookingContext';

export const BookingSuccessPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { bookings, resetDraft } = useBooking();
  const bookingId = searchParams.get('id');

  const booking = bookingId ? bookings.find((b) => b.id === bookingId) : bookings[0];

  const handleBookAnother = () => {
    resetDraft();
    navigate('/book');
  };

  const handlePrintSlip = () => {
    window.print();
  };

  if (!booking) {
    return (
      <div className="text-center py-16 space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Booking Not Found</h2>
        <Link to="/" className="text-amber-600 font-bold hover:underline">
          Return to Home
        </Link>
      </div>
    );
  }

  const awaitingDriver = booking.status === 'pending_driver_assignment' || booking.status === 'driver_offered';
  const statusLabel = booking.status === 'in_progress' ? 'Ride in progress'
    : booking.status === 'driver_assigned' ? 'Driver Assigned'
    : booking.status === 'driver_offered' ? 'Awaiting driver acceptance'
    : booking.status === 'pending_payment' ? 'Payment Pending'
    : booking.status === 'pending_driver_assignment' ? 'Pending'
    : booking.status === 'completed' ? 'Completed' : 'Cancelled';

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-20 px-3.5 sm:px-6 py-6 sm:py-8">
      {/* Confirmation Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-md text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
          <CheckCircle2 className="w-10 h-10 stroke-[2.2]" />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <span className="text-xs uppercase font-extrabold tracking-widest text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              Booking Submitted
            </span>
            <span className="text-xs uppercase font-extrabold tracking-widest text-amber-800 bg-amber-100 px-3 py-1 rounded-full border border-amber-300">
              Status: {statusLabel}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display mt-2">
            Trip Request #{booking.id}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Thank you, <strong className="text-slate-800">{booking.customerName}</strong>! Your booking is <strong className="text-slate-800">{statusLabel}</strong>. View the trip details for the latest updates.
          </p>
        </div>

        {/* Operational Notice Box */}
        {awaitingDriver && <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 text-left text-xs text-amber-950 space-y-1.5">
          <div className="font-bold flex items-center gap-1.5 text-amber-900">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <span>Driver Assignment in Progress</span>
          </div>
          <p className="leading-relaxed text-[11px] text-amber-900/90">
            The operations team will review this request. Check your booking details for driver assignment and vehicle information.
          </p>
        </div>}

        {/* Trip Receipt Card */}
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/90 text-left space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Trip Itinerary
            </span>
            <span className="text-xs font-semibold text-slate-700 capitalize">
              {booking.category} · {booking.tripType.replace('-', ' ')}
            </span>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs text-slate-400 block">From</span>
                <span className="font-bold text-slate-900">{booking.pickupCity}</span>
                {booking.pickupAddress && (
                  <span className="text-xs text-slate-500 block">{booking.pickupAddress}</span>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs text-slate-400 block">To</span>
                <span className="font-bold text-slate-900">{booking.destinationCity}</span>
                {booking.destinationAddress && (
                  <span className="text-xs text-slate-500 block">{booking.destinationAddress}</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-2 border-t border-slate-200">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>{booking.pickupDate}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{booking.pickupTime}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold text-slate-800">
                  {booking.vehicle.name} · {booking.estimatedDistanceKm} KM / {booking.estimatedHours || 4} Hrs
                </span>
              </div>
            </div>
          </div>

          {/* Fare Summary */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <div>
              <span className="text-slate-500">Estimated Total Fare</span>
              <span className="text-[10px] text-emerald-700 block">{booking.paymentMethod === 'online' ? 'Paid online with Razorpay' : 'Cash payment to driver after ride'}</span>
            </div>
            <div className="text-lg font-black text-slate-900 tabular-nums">
              ₹{booking.fareBreakdown.totalFare.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <Link
            to={`/bookings/${booking.id}`}
            className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>View Full Booking Details</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={handlePrintSlip}
            className="py-3 px-4 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Trip Slip</span>
          </button>
        </div>

        <div className="pt-2 flex items-center justify-center gap-4 text-xs">
          <button
            onClick={handleBookAnother}
            className="text-amber-600 font-bold hover:underline"
          >
            + Book Another Taxi
          </button>
          <span>·</span>
          <Link to="/" className="text-slate-500 font-medium hover:text-slate-800">
            Return to Home
          </Link>
        </div>
      </div>

      {/* 24x7 Helpdesk Box */}
      <div className="bg-slate-900 text-slate-300 rounded-2xl p-4 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2.5">
          <PhoneCall className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Need immediate route modification or assistance?</span>
        </div>
        <a
          href="tel:18002094234"
          className="font-bold text-white bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap"
        >
          1800-209-4234
        </a>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  ArrowLeft, 
  MapPin, 
  Calendar, 
  Clock, 
  Users, 
  Briefcase, 
  Car, 
  Phone, 
  Star, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Download, 
  Share2,
  PhoneCall
} from 'lucide-react';
import { useBooking } from '../context/BookingContext';
import { openRazorpayCheckout } from '../services/razorpayCheckout';
import { publicApi } from '../services/api';
import { useSiteSettings } from '../context/useSiteSettings';

export const BookingDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const settings = useSiteSettings();
  const { getBookingById, cancelBooking, syncBooking, refreshBookings } = useBooking();
  const [isPaying, setIsPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string>((location.state as { paymentError?: string } | null)?.paymentError || '');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Change of travel plan');
  const [cancelError, setCancelError] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [driverLocation, setDriverLocation] = useState<{ latitude: number; longitude: number; updatedAt: string } | null>(null);

  const booking = id ? getBookingById(id) : undefined;

  useEffect(() => { void refreshBookings().catch(() => {}); }, [refreshBookings]);
  useEffect(() => {
    if (!booking || !['driver_assigned', 'in_progress'].includes(booking.status)) return;
    const update = () => { void publicApi.getDriverLocation(booking.id, booking.customerPhone).then((res) => setDriverLocation(res.location)).catch(() => setDriverLocation(null)); };
    update(); const timer = window.setInterval(update, 20000); return () => window.clearInterval(timer);
  }, [booking?.id, booking?.customerPhone, booking?.status]);

  if (!booking) {
    return (
      <div className="text-center py-16 space-y-4">
        <h2 className="text-xl font-bold text-slate-800">Booking #{id} Not Found</h2>
        <p className="text-xs text-slate-500">The requested booking does not exist or was removed.</p>
        <Link
          to="/bookings"
          className="inline-flex items-center gap-1 px-4 py-2 bg-amber-500 text-slate-950 font-bold text-xs rounded-xl"
        >
          Back to Bookings
        </Link>
      </div>
    );
  }

  const handleConfirmCancel = async () => {
    setCancelError('');
    setIsCancelling(true);
    try {
      await cancelBooking(booking.id, cancelReason);
      setShowCancelModal(false);
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : 'Could not cancel this booking.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handlePayNow = async () => {
    if (!booking) return;
    setPaymentError('');
    setIsPaying(true);
    try {
      const paid = await openRazorpayCheckout(booking);
      if (paid) { syncBooking(paid); navigate(`/booking-success?id=${paid.id}`); }
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : 'Payment could not be verified. Please check again.');
    } finally { setIsPaying(false); }
  };

  const handleCheckPayment = async () => {
    if (!booking) return;
    setPaymentError('');
    setIsPaying(true);
    try {
      const result = await publicApi.getPaymentStatus(booking.id, booking.customerPhone);
      syncBooking(result.booking);
      if (result.booking.paymentStatus === 'paid') navigate(`/booking-success?id=${booking.id}`);
      else setPaymentError('Payment has not been captured yet. You can retry payment.');
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : 'Could not check payment status.');
    } finally { setIsPaying(false); }
  };

  const handleReview = async () => {
    setReviewBusy(true); setReviewError('');
    try { const result = await publicApi.reviewBooking(booking.id, booking.customerPhone, rating, review); syncBooking(result.booking); }
    catch (err) { setReviewError(err instanceof Error ? err.message : 'Could not save review.'); }
    finally { setReviewBusy(false); }
  };

  return (
    <div className="space-y-6 pb-20 max-w-3xl mx-auto px-3.5 sm:px-6 py-6 sm:py-8">
      {/* Top Bar Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/bookings')}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Bookings</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5"
            title="Print Trip Slip"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Receipt</span>
          </button>
        </div>
      </div>

      {/* Main Booking Header Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-extrabold text-slate-900">
                #{booking.id}
              </span>
              <span className="text-xs uppercase font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                {booking.category} · {booking.tripType.replace('-', ' ')}
              </span>
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Booked on {new Date(booking.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          </div>

          <div>
            {booking.status === 'pending_payment' ? (
              <span className="text-xs font-bold text-amber-900 bg-amber-100 px-3 py-1 rounded-full">Payment Pending</span>
            ) : booking.status === 'driver_assigned' || booking.status === 'in_progress' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>{booking.status === 'in_progress' ? 'Ride in progress' : 'Driver Assigned'}</span>
              </span>
            ) : booking.status === 'pending_driver_assignment' || booking.status === 'driver_offered' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 bg-amber-100 px-3 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                <span>{booking.status === 'driver_offered' ? 'Awaiting driver acceptance' : 'Pending'}</span>
              </span>
            ) : booking.status === 'completed' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-200 px-3 py-1 rounded-full">
                <span>Trip Completed</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800 bg-rose-100 px-3 py-1 rounded-full">
                <span>Cancelled</span>
              </span>
            )}
          </div>
        </div>

        {booking.status === 'pending_payment' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3">
            <p className="text-sm text-amber-950">Complete your online payment to send this ride for driver assignment.</p>
            {paymentError && <p role="alert" className="text-xs text-rose-700">{paymentError}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handlePayNow} disabled={isPaying} className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm disabled:opacity-60">
                {isPaying ? 'Checking payment...' : 'Pay now with Razorpay'}
              </button>
              <button type="button" onClick={handleCheckPayment} disabled={isPaying} className="px-4 py-2.5 rounded-xl border border-amber-300 text-amber-950 font-bold text-sm disabled:opacity-60">Check payment status</button>
            </div>
          </div>
        )}
        {booking.paymentMethod && (
          <p className="text-xs text-slate-600">Payment: {booking.paymentMethod === 'cash' ? 'Cash on ride' : booking.paymentStatus === 'paid' ? 'Paid online' : 'Online payment pending'}{booking.razorpayPaymentId ? ` · ${booking.razorpayPaymentId}` : ''}</p>
        )}

        {/* Chauffeur Assignment Section */}
        {booking.assignedDriver ? (
          <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Driver Assigned</span>
              </span>
              {booking.assignedDriver.rating > 0 && <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                <span>{booking.assignedDriver.rating} Rating</span>
              </span>}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-3.5">
                {booking.assignedDriver.driverPhotoUrl ? <img src={booking.assignedDriver.driverPhotoUrl} alt={booking.assignedDriver.name} className="w-12 h-12 rounded-full object-cover shrink-0" /> : <div className="w-12 h-12 rounded-full bg-emerald-200 text-emerald-900 font-bold flex items-center justify-center text-base shrink-0">{booking.assignedDriver.name.split(' ').map((n) => n[0]).join('')}</div>}
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">
                    {booking.assignedDriver.name}
                  </h3>
                  <div className="text-xs text-slate-600 mt-0.5 font-medium">
                    {booking.assignedDriver.vehicleModel}
                  </div>
                  <div className="text-xs font-bold text-slate-900 font-mono mt-0.5">
                    Plate: {booking.assignedDriver.vehicleNumber}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`tel:${booking.assignedDriver.phone}`}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Chauffeur</span>
                </a>
              </div>
            </div>

            <div className="text-[11px] text-emerald-800 pt-2 border-t border-emerald-200/60 flex items-center justify-between">
              {booking.assignedDriver.badgeNumber && <span>Chauffeur Badge: {booking.assignedDriver.badgeNumber}</span>}
              <span>Direct Phone: {booking.assignedDriver.phone}</span>
            </div>
            {driverLocation && <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${driverLocation.latitude},${driverLocation.longitude}`} className="block text-xs font-bold text-emerald-800 underline">View live driver location · updated {new Date(driverLocation.updatedAt).toLocaleTimeString('en-IN')}</a>}
          </div>
        ) : booking.status === 'pending_driver_assignment' || booking.status === 'driver_offered' ? (
          <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-2">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <span>Chauffeur Assignment in Progress</span>
            </div>
            <p className="text-xs text-amber-950/90 leading-relaxed">
              Your booking is awaiting driver assignment. Driver details will appear here once assigned.
            </p>
            <div className="text-[11px] text-amber-800 font-medium pt-1">
              Check this page for the latest booking status.
            </div>
          </div>
        ) : null}

        {/* Route Details */}
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex flex-col items-center mt-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="w-0.5 h-10 bg-slate-300 my-0.5" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            </div>
            <div className="flex-1 space-y-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Pickup Location</span>
                <div className="text-sm font-bold text-slate-900">{booking.pickupCity}</div>
                {booking.pickupAddress && (
                  <div className="text-xs text-slate-500">{booking.pickupAddress}</div>
                )}
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400">Destination</span>
                <div className="text-sm font-bold text-slate-900">{booking.destinationCity}</div>
                {booking.destinationAddress && (
                  <div className="text-xs text-slate-500">{booking.destinationAddress}</div>
                )}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{booking.pickupDate} at {booking.pickupTime}</span>
            </div>
            {booking.returnDate && (
              <div className="flex items-center gap-1.5 text-amber-700 font-medium">
                <span>Return: {booking.returnDate} ({booking.returnTime})</span>
              </div>
            )}
            <div>
              Est. Distance: <strong className="text-slate-900">{booking.estimatedDistanceKm} KM</strong>
              {booking.estimatedHours ? (
                <> · Duration: <strong className="text-slate-900">{booking.estimatedHours} Hrs</strong></>
              ) : null}
            </div>
          </div>
        </div>

        {/* Vehicle & Passenger Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Allocated Category
            </span>
            <div className="flex items-center gap-3">
              <div className="w-16 h-12 rounded-lg bg-slate-100 overflow-hidden border border-slate-200 shrink-0">
                <img
                  src={booking.vehicle.image}
                  alt={booking.vehicle.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">{booking.vehicle.name}</div>
                <div className="text-xs text-slate-500">{booking.vehicle.models}</div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Passenger & Luggage
            </span>
            <div className="space-y-1 text-xs text-slate-700">
              <div>Passenger: <strong className="text-slate-900">{booking.customerName}</strong></div>
              <div>Mobile: <strong className="text-slate-900">{booking.customerPhone}</strong></div>
              <div className="text-slate-500">
                {booking.passengers} Passengers · {booking.luggage} Bags
              </div>
            </div>
          </div>
        </div>

        {/* Fare Breakdown */}
        <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Fare Summary
            </h4>
            {booking.fareBreakdown.billingMode && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                {booking.fareBreakdown.billingMode === 'km_and_hours' ? 'KM + Hours' : 'Hourly Rate'}
              </span>
            )}
          </div>
          <div className="space-y-1.5 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Base Rental Charge</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                ₹{booking.fareBreakdown.baseFare.toLocaleString('en-IN')}
              </span>
            </div>
            {(booking.fareBreakdown.distanceCharge ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>
                  {(booking.fareBreakdown.extraKmCharged ?? 0) > 0
                    ? `Extra Distance (${booking.fareBreakdown.extraKmCharged} KM beyond pkg × ₹${booking.fareBreakdown.extraKmRate}/km)`
                    : `Distance Charge (${booking.fareBreakdown.billableKm ?? booking.estimatedDistanceKm} KM × ₹${booking.fareBreakdown.perKmRateApplied ?? booking.fareBreakdown.extraKmRate}/km)`}
                </span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  ₹{(booking.fareBreakdown.distanceCharge ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
            )}
            {(booking.fareBreakdown.hourlyCharge ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>
                  Hourly Charge ({booking.fareBreakdown.billableHours ?? booking.estimatedHours ?? 4} Hrs × ₹{booking.fareBreakdown.perHourRateApplied ?? 0}/hr)
                </span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  ₹{(booking.fareBreakdown.hourlyCharge ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Driver Allowance</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                ₹{booking.fareBreakdown.driverAllowance.toLocaleString('en-IN')}
              </span>
            </div>
            {(booking.fareBreakdown.nightCharge ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>Night Surcharge</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  ₹{(booking.fareBreakdown.nightCharge ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span>GST ({booking.fareBreakdown.gstPercentApplied ?? 5}%)</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                ₹{booking.fareBreakdown.gstAmount.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between text-sm">
              <span className="font-bold text-slate-900">Total Estimated Fare</span>
              <span className="text-base font-black text-slate-950 tabular-nums">
                ₹{booking.fareBreakdown.totalFare.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            Payment Method: {booking.paymentMethod === 'online' ? booking.paymentStatus === 'paid' ? 'Paid online with Razorpay.' : 'Online payment pending.' : 'Cash to driver after the ride.'}
          </div>
        </div>

        {/* Actions: Cancel Booking & Support */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <a
            href={`tel:${settings.phone.replace(/[^+0-9]/g, '')}`}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5 text-amber-400" />
            <span>24x7 Operations Helpline</span>
          </a>

          {booking.paymentMethod !== 'online' && booking.status !== 'cancelled' && booking.status !== 'completed' && booking.status !== 'in_progress' && (
            <button
              type="button"
              onClick={() => setShowCancelModal(true)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 font-bold text-xs transition-colors"
            >
              Cancel Booking
            </button>
          )}
        </div>
        {booking.paymentMethod === 'online' && booking.status !== 'completed' && booking.status !== 'cancelled' && (
          <p className="text-xs text-slate-600">
            To cancel a paid online booking, call support with your booking ID. See our <Link to="/return-refund-policy" className="font-semibold text-amber-800 underline underline-offset-2">Return &amp; Refund Policy</Link>.
          </p>
        )}
      </div>

      {booking.status === 'completed' && booking.assignedDriver && <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"><h2 className="text-lg font-bold">Rate your driver</h2>{booking.reviewRating ? <p className="text-sm">Your rating: {booking.reviewRating} / 5 {booking.reviewText && `· ${booking.reviewText}`}</p> : <><label className="block text-sm">Stars <select value={rating} onChange={(event) => setRating(Number(event.target.value))} className="ml-2 rounded border p-2">{[5,4,3,2,1].map((star) => <option key={star} value={star}>{star} / 5</option>)}</select></label><textarea value={review} onChange={(event) => setReview(event.target.value)} maxLength={1000} placeholder="Share your experience (optional)" className="w-full rounded-xl border border-slate-300 p-3 text-sm" />{reviewError && <p role="alert" className="text-sm text-rose-700">{reviewError}</p>}<button type="button" disabled={reviewBusy} onClick={handleReview} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold disabled:opacity-50">Submit review</button></>}</section>}

      {/* Cancel Confirmation Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-slate-900">Cancel Booking #{booking.id}?</h3>
              <p className="text-xs text-slate-500">
                Cancellation is 100% free with no cancellation penalty. Please tell us the reason:
              </p>
            </div>

            <div className="space-y-2">
              {[
                'Change of travel plan',
                'Need to reschedule for another date',
                'Booked another vehicle category',
                'Found alternate arrangement',
              ].map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                    cancelReason === reason ? 'border-amber-500 bg-amber-50/50 font-semibold' : 'border-slate-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancelReason"
                    checked={cancelReason === reason}
                    onChange={() => setCancelReason(reason)}
                    className="text-amber-500 focus:ring-amber-500"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            {cancelError && <p role="alert" className="text-xs text-rose-700">{cancelError}</p>}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 font-bold text-xs text-slate-700 hover:bg-slate-100"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={isCancelling}
                className="py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
              >
                {isCancelling ? 'Cancelling...' : 'Yes, Cancel Ride'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

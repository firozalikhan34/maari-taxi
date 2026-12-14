import React, { useState } from 'react';
import { 
  MapPin, 
  Calendar, 
  Clock, 
  Users, 
  Briefcase, 
  ShieldCheck, 
  Phone, 
  User, 
  Mail, 
  Info,
  Car,
  Lock,
  CheckCircle2,
  KeyRound,
  ArrowRight,
  LogOut,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { BookingDraft, FareBreakdown, Vehicle } from '../../types';
import { useBooking } from '../../context/BookingContext';

interface BookingSummaryViewProps {
  draft: BookingDraft;
  vehicle: Vehicle;
  estimatedDistanceKm: number;
  estimatedHours?: number;
  fareBreakdown: FareBreakdown;
  paymentMethod: 'cash' | 'online';
  onPaymentMethodChange: (method: 'cash' | 'online') => void;
  onlineAvailable: boolean;
  onChange: (updates: Partial<BookingDraft>) => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
  errors?: Record<string, string>;
}

export const BookingSummaryView: React.FC<BookingSummaryViewProps> = ({
  draft,
  vehicle,
  estimatedDistanceKm,
  estimatedHours,
  fareBreakdown,
  paymentMethod,
  onPaymentMethodChange,
  onlineAvailable,
  onChange,
  onConfirm,
  isSubmitting = false,
  errors = {},
}) => {
  const { userProfile, loginUser, logoutUser } = useBooking();

  // Inline login state
  const [loginPhone, setLoginPhone] = useState('');
  const [loginName, setLoginName] = useState('');
  const [loginError, setLoginError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = loginPhone.replace(/\D/g, '');
    if (clean.length !== 10 || !loginName.trim()) {
      setLoginError('Enter your name and a valid 10 digit mobile number.');
      return;
    }
    setLoginError('');
    try {
      await loginUser(loginPhone, loginName.trim());
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Unable to connect to the customer service.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Journey & Vehicle Overview */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
          Trip &amp; Vehicle Review
        </h3>

        {/* Route Card */}
        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/70 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex flex-col items-center mt-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="w-0.5 h-7 bg-slate-300 my-0.5" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            </div>
            <div className="flex-1 space-y-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Pickup</div>
                <div className="text-sm font-bold text-slate-900 leading-tight">
                  {draft.pickupCity}
                </div>
                {draft.pickupAddress && (
                  <div className="text-xs text-slate-500 mt-0.5">{draft.pickupAddress}</div>
                )}
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Destination</div>
                <div className="text-sm font-bold text-slate-900 leading-tight">
                  {draft.destinationCity || 'City Limits'}
                </div>
                {draft.destinationAddress && (
                  <div className="text-xs text-slate-500 mt-0.5">{draft.destinationAddress}</div>
                )}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between text-xs text-slate-600 gap-2">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{draft.pickupDate} at {draft.pickupTime}</span>
            </div>
            {draft.tripType === 'round-trip' && draft.returnDate && (
              <div className="flex items-center gap-1.5 text-amber-700 font-medium">
                <span>Return: {draft.returnDate} ({draft.returnTime || '06:00 PM'})</span>
              </div>
            )}
            <div className="text-slate-500">
              {draft.category === 'outstation' ? (
                <>
                  Est. Distance: <strong className="text-slate-800">{estimatedDistanceKm} KM</strong>
                  {' · '}
                  Duration: <strong className="text-slate-800">{estimatedHours || fareBreakdown.billableHours || 4} Hrs</strong>
                </>
              ) : (
                <>
                  Duration: <strong className="text-slate-800">{estimatedHours || fareBreakdown.billableHours || 4} Hrs</strong>
                  {' · '}
                  Est. Distance: <strong className="text-slate-800">{estimatedDistanceKm} KM</strong>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Selected Vehicle Snippet */}
        <div className="flex items-center gap-3.5 p-3 bg-slate-50 rounded-xl border border-slate-200/70">
          <img
            src={vehicle.image}
            alt={vehicle.name}
            className="w-16 h-12 object-cover rounded-lg border border-slate-200 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">{vehicle.name}</h4>
              <span className="text-[10px] uppercase font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">
                AC Chauffeur
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">{vehicle.models}</p>
            <div className="text-[11px] text-slate-600 font-medium mt-0.5">
              {vehicle.seatingCapacity} Seater · {vehicle.luggageCapacity} Bags
            </div>
          </div>
        </div>
      </div>

      {/* USER LOGIN SYSTEM FOR BOOK RIDE (Requirement) */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Passenger Account &amp; Contact
            </h3>
            {userProfile.isLoggedIn ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Contact saved
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                <Lock className="w-3 h-3 text-amber-600" />
                Contact required
              </span>
            )}
          </div>

          {userProfile.isLoggedIn && (
            <button
              type="button"
              onClick={logoutUser}
              className="text-[11px] text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Change Account</span>
            </button>
          )}
        </div>

        {!userProfile.isLoggedIn ? (
          <form onSubmit={handleLogin} className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
            <p className="text-xs text-slate-700">Enter the contact details for this booking.</p>
            {loginError && <p role="alert" className="text-xs text-rose-700">{loginError}</p>}
            <input id="booking-contact-name" type="text" value={loginName} onChange={(e) => setLoginName(e.target.value)} placeholder="Full name" required className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <input type="tel" inputMode="numeric" maxLength={10} value={loginPhone} onChange={(e) => setLoginPhone(e.target.value.replace(/\D/g, ''))} placeholder="10 digit mobile number" required className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            <button type="submit" className="w-full rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-slate-950">Continue</button>
          </form>
        ) : (
          /* Show the booking contact after it is saved */
          <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold text-emerald-950">
                  {userProfile.name} ({userProfile.phone})
                </span>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 uppercase">
                Booking Contact
              </span>
            </div>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              Check your booking details for the driver's assignment status.
            </p>
          </div>
        )}

        {/* Instructions input for driver */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Special Instructions for Chauffeur (Optional)
          </label>
          <textarea
            rows={2}
            value={draft.specialInstructions || ''}
            onChange={(e) => onChange({ specialInstructions: e.target.value })}
            placeholder="e.g. Luggage assistance needed, elderly passenger, prefer steady speed on expressway..."
            className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
          />
        </div>
      </div>

      {/* Fare Breakdown */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold text-slate-900">
            Estimated Fare Breakdown
          </h3>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
            {draft.category === 'outstation' ? 'Per KM Rate' : fareBreakdown.billingMode === 'km_and_hours' ? 'KM + Hours Rate' : 'Hourly Rate'}
          </span>
        </div>

        <div className="space-y-2 text-sm">
          {fareBreakdown.baseFare > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>Base Cab Rental Charge</span>
              <span className="tabular-nums font-semibold text-slate-900">
                ₹{fareBreakdown.baseFare.toLocaleString('en-IN')}
              </span>
            </div>
          )}

          {(fareBreakdown.distanceCharge ?? 0) > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>
                {(fareBreakdown.extraKmCharged ?? 0) > 0
                  ? `Extra Distance (${fareBreakdown.extraKmCharged} KM beyond pkg × ₹${fareBreakdown.extraKmRate}/km)`
                  : `Distance Charge (${fareBreakdown.billableKm ?? estimatedDistanceKm} KM × ₹${fareBreakdown.perKmRateApplied ?? fareBreakdown.extraKmRate}/km)`}
              </span>
              <span className="tabular-nums font-semibold text-slate-900">
                ₹{(fareBreakdown.distanceCharge ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}

          {(fareBreakdown.hourlyCharge ?? 0) > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>
                Hourly Charge ({fareBreakdown.billableHours ?? estimatedHours ?? 4} Hrs × ₹{fareBreakdown.perHourRateApplied ?? 0}/hr)
              </span>
              <span className="tabular-nums font-semibold text-slate-900">
                ₹{(fareBreakdown.hourlyCharge ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between text-slate-600">
            <span>Driver Chauffeur Allowance</span>
            <span className="tabular-nums font-semibold text-slate-900">
              ₹{fareBreakdown.driverAllowance.toLocaleString('en-IN')}
            </span>
          </div>

          {(fareBreakdown.nightCharge ?? 0) > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <span>Night Driving Surcharge</span>
              <span className="tabular-nums font-semibold text-slate-900">
                ₹{(fareBreakdown.nightCharge ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}
          {(fareBreakdown.tollTax ?? 0) > 0 && <div className="flex items-center justify-between text-slate-600"><span>Toll Tax</span><span>₹{fareBreakdown.tollTax?.toLocaleString('en-IN')}</span></div>}
          {(fareBreakdown.discountAmount ?? 0) > 0 && <div className="flex items-center justify-between text-emerald-700 font-bold"><span>Coupon {fareBreakdown.couponCode}</span><span>-₹{fareBreakdown.discountAmount?.toLocaleString('en-IN')}</span></div>}

          <div className="flex items-center justify-between text-slate-600">
            <span>Applicable GST ({fareBreakdown.gstPercentApplied ?? 5}%)</span>
            <span className="tabular-nums font-semibold text-slate-900">
              ₹{fareBreakdown.gstAmount.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-base font-extrabold text-slate-900">Total Estimated Fare</div>
              <div className="text-[11px] text-emerald-700 font-medium">{paymentMethod === 'cash' ? 'Pay the driver after your ride' : 'Pay securely with Razorpay now'}</div>
            </div>
            <div className="text-2xl font-black text-slate-950 tabular-nums">
              ₹{fareBreakdown.totalFare.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Savaari-style Transparent Inclusions note */}
        <div className="p-3 bg-amber-50/70 border border-amber-200/60 rounded-xl text-xs text-amber-950 space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-amber-700" />
            <span>Transparent Pricing Policy</span>
          </div>
          <p className="text-[11px] leading-relaxed">
            • Extra distance charged at ₹{fareBreakdown.extraKmRate}/KM
            {fareBreakdown.extraHourRate ? ` and extra time at ₹${fareBreakdown.extraHourRate}/Hr` : ''} if exceeded.
            <br />
            • Included toll tax is shown above. Additional parking and permit charges, if any, are payable against actual receipts.
          </p>
        </div>
      </div>

      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Payment method</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {([
            ['cash', 'Cash on ride', 'Pay the driver after your ride'],
            ['online', 'Online payment', onlineAvailable ? 'Pay now with Razorpay' : 'Available after payment setup'],
          ] as const).map(([method, title, description]) => (
            <label key={method} className={`flex items-start gap-3 p-3 rounded-xl border ${method === 'online' && !onlineAvailable ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${paymentMethod === method ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}>
              <input type="radio" name="paymentMethod" value={method} checked={paymentMethod === method} disabled={method === 'online' && !onlineAvailable} onChange={() => onPaymentMethodChange(method)} className="mt-1 accent-amber-600" />
              <span><strong className="block text-sm text-slate-900">{title}</strong><span className="text-xs text-slate-500">{description}</span></span>
            </label>
          ))}
        </div>
      </div>

      {/* Manual Driver Assignment Notice & Confirmation CTA */}
      <div className="space-y-3 pt-2">
        {errors.submit && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">{errors.submit}</p>}
        <div className="p-3.5 bg-slate-900 text-slate-200 rounded-2xl flex items-start gap-3 text-xs leading-relaxed">
          <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-white block font-semibold">Manual Dispatch &amp; Driver Assignment</strong>
            Driver contact and vehicle details will appear in your booking after assignment.
          </div>
        </div>

        {/* If not logged in, prompt sign in; if logged in, confirm booking */}
        {!userProfile.isLoggedIn ? (
          <button
            type="button"
            onClick={() => document.getElementById('booking-contact-name')?.focus()}
            className="w-full py-3.5 px-6 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-extrabold text-base transition-all shadow-md flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Sign In to Confirm Booking</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="w-full py-3.5 px-6 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-extrabold text-base transition-all shadow-md flex items-center justify-center gap-2 min-h-[48px] cursor-pointer disabled:opacity-70"
          >
            {isSubmitting ? 'Processing...' : paymentMethod === 'online' ? 'Continue to Secure Payment' : 'Confirm Cash Booking'}
          </button>
        )}
      </div>
    </div>
  );
};

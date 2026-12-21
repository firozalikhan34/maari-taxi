import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  ArrowLeft, 
  ArrowRight, 
  Check, 
  Sparkles, 
  ShieldCheck, 
  MapPin, 
  Clock, 
  Car, 
  FileText 
} from 'lucide-react';
import { useBooking } from '../context/BookingContext';
import { RideTypeSelector } from '../components/booking/RideTypeSelector';
import { TripTypeSelector } from '../components/booking/TripTypeSelector';
import { JourneyDetailsForm } from '../components/booking/JourneyDetailsForm';
import { VehicleCard } from '../components/booking/VehicleCard';
import { BookingSummaryView } from '../components/booking/BookingSummaryView';
import { publicApi } from '../services/api';
import { openRazorpayCheckout } from '../services/razorpayCheckout';
import {
  calculateDynamicFare,
  findMatchingFareRule,
  resolveDraftMetrics,
} from '../utils/fareCalculator';

export const BookingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { draft, updateDraft, createBookingFromDraft, syncBooking, userProfile, vehicleTypes, fareRules, isLoadingData } = useBooking();
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'online'>('cash');
  const [onlineAvailable, setOnlineAvailable] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; baseFare: number } | null>(null);
  const [couponMessage, setCouponMessage] = useState('');

  useEffect(() => {
    let active = true;
    publicApi.getPaymentConfig().then((config) => { if (active) setOnlineAvailable(config.onlineEnabled); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const initialStepParam = Number(searchParams.get('step') || '1');
  const clampedInitialStep =
    Number.isFinite(initialStepParam) && initialStepParam >= 1 && initialStepParam <= 5
      ? initialStepParam > 3 && draft.distanceSource !== 'Google Maps Routes API' ? 3 : initialStepParam
      : 1;

  // Current Step: 1 = Ride Type, 2 = Trip Type, 3 = Journey Details, 4 = Select Vehicle, 5 = Booking Summary
  const [currentStep, setCurrentStep] = useState<number>(clampedInitialStep);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingRoute, setIsCheckingRoute] = useState(false);

  const steps = [
    { num: 1, title: 'Ride Type', icon: Car },
    { num: 2, title: 'Trip Type', icon: Clock },
    { num: 3, title: 'Journey', icon: MapPin },
    { num: 4, title: 'Vehicle', icon: Car },
    { num: 5, title: 'Summary', icon: FileText },
  ];

  // Selected vehicle object
  const selectedVehicle = vehicleTypes.find((v) => v.id === draft.selectedVehicleId) || vehicleTypes[0];

  const { distanceKm: estimatedDistanceKm, hours: estimatedHours } = resolveDraftMetrics(draft);

  const routeRequest = () => ({
    category: draft.category, tripType: draft.tripType, pickupCity: draft.pickupCity,
    pickupAddress: draft.pickupAddress, destinationCity: draft.destinationCity,
    destinationAddress: draft.destinationAddress, pickupDate: draft.pickupDate, returnDate: draft.returnDate,
  });
  const latestRouteInput = useRef('');
  latestRouteInput.current = JSON.stringify(routeRequest());

  // Calculate dynamic fare breakdown using Admin-configured fare rules
  if (!selectedVehicle) {
    return <div className="max-w-xl mx-auto p-8 text-center text-slate-700">{isLoadingData ? 'Loading available vehicles...' : 'No vehicles are available. Please try again after the fleet is configured.'}</div>;
  }

  const calculateFare = (veh = selectedVehicle) => {
    const rule = findMatchingFareRule(fareRules, veh, draft.category);
    return calculateDynamicFare({
      vehicle: veh,
      rule,
      category: draft.category,
      tripType: draft.tripType,
      distanceKm: estimatedDistanceKm,
      hours: estimatedHours,
      pickupDate: draft.pickupDate,
      pickupTime: draft.pickupTime,
      returnDate: draft.returnDate,
    });
  };

  const fareBreakdown = calculateFare(selectedVehicle);
  const activeCoupon = appliedCoupon?.baseFare === fareBreakdown.totalFare ? appliedCoupon : null;
  const finalFareBreakdown = activeCoupon ? { ...fareBreakdown, couponCode: activeCoupon.code, discountAmount: activeCoupon.discount, totalFare: fareBreakdown.totalFare - activeCoupon.discount } : fareBreakdown;
  const applyCoupon = async () => {
    try { const result = await publicApi.validateCoupon(couponCode.trim(), fareBreakdown.totalFare); setAppliedCoupon({ ...result, baseFare: fareBreakdown.totalFare }); setCouponMessage(`Coupon applied: ₹${result.discount} off`); }
    catch (e) { setAppliedCoupon(null); setCouponMessage(e instanceof Error ? e.message : 'Coupon could not be applied.'); }
  };

  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};

    if (step === 3) {
      if (!draft.pickupCity.trim()) {
        newErrors.pickupCity = 'Please enter your pickup city';
      }
      if (draft.category !== 'local' && !draft.destinationCity.trim()) {
        newErrors.destinationCity = 'Please enter your destination';
      }
      if (!draft.pickupAddress.trim()) newErrors.pickupAddress = 'Please enter the exact pickup address or landmark';
      if (!draft.destinationAddress.trim()) newErrors.destinationAddress = 'Please enter the exact drop address or landmark';
      if (!draft.pickupDate) {
        newErrors.pickupDate = 'Please select a pickup date';
      }
      if (!draft.pickupTime) {
        newErrors.pickupTime = 'Please select a pickup time';
      }
      if (draft.tripType === 'round-trip' && !draft.returnDate) {
        newErrors.returnDate = 'Please select a return date';
      }
    }

    if (step === 5) {
      if (!userProfile.isLoggedIn || !userProfile.name) {
        newErrors.login = 'Please sign in with your mobile number to confirm your ride.';
      }
      if (!(draft.customerName || userProfile.name).trim()) {
        newErrors.customerName = 'Please enter passenger full name';
      }
      if (!userProfile.phone || userProfile.phone.replace(/\D/g, '').length < 10) {
        newErrors.customerPhone = 'Please enter a valid 10-digit mobile number';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = async () => {
    if (!validateStep(currentStep)) return;
    if (currentStep === 3) {
      setIsCheckingRoute(true);
      try {
        const requestedInput = latestRouteInput.current;
        const route = await publicApi.calculateDistance(routeRequest());
        if (latestRouteInput.current !== requestedInput) {
          setErrors({ route: 'Route changed while calculating. Please continue again.' });
          return;
        }
        updateDraft({ estimatedDistanceKm: route.distanceKm, estimatedHours: route.hours, distanceSource: route.providerLabel });
      } catch (error) {
        setErrors({ route: error instanceof Error ? error.message : 'Google Maps could not calculate this route.' });
        return;
      } finally { setIsCheckingRoute(false); }
    }
    if (currentStep < 5) {
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigate('/');
    }
  };

  const handleConfirmBooking = async () => {
    if (validateStep(5)) {
      setIsSubmitting(true);
      let createdId = '';
      try {
        const quote = await publicApi.calculateDistance(routeRequest());
        if (!quote.quoteToken) throw new Error('Could not verify the Google route. Please try again.');
        {
          const freshFare = calculateDynamicFare({
            vehicle: selectedVehicle,
            rule: findMatchingFareRule(fareRules, selectedVehicle, draft.category),
            category: draft.category, tripType: draft.tripType,
            distanceKm: quote.distanceKm, hours: quote.hours,
            pickupDate: draft.pickupDate, pickupTime: draft.pickupTime, returnDate: draft.returnDate,
          });
          if (freshFare.totalFare !== fareBreakdown.totalFare) {
            updateDraft({ estimatedDistanceKm: quote.distanceKm, estimatedHours: quote.hours, distanceSource: quote.providerLabel });
            setErrors({ submit: 'Route fare changed. Please review the updated amount and confirm again.' });
            return;
          }
        }
        const created = await createBookingFromDraft(paymentMethod, { distanceKm: quote.distanceKm, hours: quote.hours, quoteToken: quote.quoteToken }, activeCoupon?.code);
        if (created) {
          createdId = created.id;
          if (paymentMethod === 'cash') {
            navigate(`/booking-success?id=${created.id}`);
          } else {
            if (created.fareBreakdown.totalFare !== finalFareBreakdown.totalFare) {
              navigate(`/bookings/${created.id}`, { state: { paymentError: 'Fare changed while booking. Review the updated amount before paying.' } });
              return;
            }
            const paid = await openRazorpayCheckout(created);
            if (paid) {
              syncBooking(paid);
              navigate(`/booking-success?id=${created.id}`);
            } else {
              navigate(`/bookings/${created.id}`);
            }
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to register booking right now.';
        if (createdId) navigate(`/bookings/${createdId}`, { state: { paymentError: message } });
        else setErrors({ submit: message });
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="space-y-6 pb-20 max-w-4xl mx-auto px-3.5 sm:px-6 py-6 sm:py-8">
      {/* Top Header / Progress Indicator */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                Step {currentStep} of 5
              </div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                {currentStep === 1 && 'Select Ride Category'}
                {currentStep === 2 && 'Select Trip Duration & Type'}
                {currentStep === 3 && 'Enter Route & Timing Details'}
                {currentStep === 4 && 'Choose Your Preferred Vehicle'}
                {currentStep === 5 && 'Review Fare & Confirm Booking'}
              </h1>
            </div>
          </div>

          <div className="text-right hidden sm:block">
            <span className="text-xs font-semibold text-slate-500">
              {draft.category.toUpperCase()} · {draft.tripType.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Mobile Compact Progress Bar */}
        <div className="sm:hidden space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-amber-600">
              Step {currentStep}/5: {steps[currentStep - 1].title}
            </span>
            <span className="text-slate-400 font-medium">
              {Math.round((currentStep / 5) * 100)}% complete
            </span>
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all duration-300"
              style={{ width: `${(currentStep / 5) * 100}%` }}
            />
          </div>
        </div>

        {/* Tablet & Desktop 5-Step Progress Bar */}
        <div className="hidden sm:grid sm:grid-cols-5 gap-3">
          {steps.map((st) => {
            const isCompleted = currentStep > st.num;
            const isCurrent = currentStep === st.num;

            return (
              <button
                key={st.num}
                type="button"
                onClick={() => {
                  if (st.num < currentStep) {
                    setCurrentStep(st.num);
                  }
                }}
                disabled={st.num > currentStep}
                className="text-left group cursor-pointer disabled:cursor-not-allowed"
              >
                <div
                  className={`h-2 rounded-full transition-all ${
                    isCompleted
                      ? 'bg-emerald-500'
                      : isCurrent
                      ? 'bg-amber-500'
                      : 'bg-slate-200'
                  }`}
                />
                <div className="flex items-center gap-1 mt-1.5">
                  <span
                    className={`text-xs font-bold truncate ${
                      isCurrent
                        ? 'text-amber-600'
                        : isCompleted
                        ? 'text-emerald-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {st.title}
                  </span>
                  {isCompleted && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Contents */}
      <div>
        {/* Step 1: Select Ride Type */}
        {currentStep === 1 && (
          <div className="space-y-4">
            <RideTypeSelector
              selected={draft.category}
              onSelect={(category) => {
                updateDraft({ category });
              }}
            />
          </div>
        )}

        {/* Step 2: Select Trip Type */}
        {currentStep === 2 && (
          <div className="space-y-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                Choose Trip Type for {draft.category === 'outstation' ? 'Outstation Ride' : draft.category === 'local' ? 'Local City Rental' : 'Airport Transfer'}
              </h3>
              <TripTypeSelector
                category={draft.category}
                selected={draft.tripType}
                onSelect={(tripType) => updateDraft({ tripType })}
              />
            </div>
          </div>
        )}

        {/* Step 3: Journey Details */}
        {currentStep === 3 && (
          <JourneyDetailsForm
            draft={draft}
            onChange={updateDraft}
            errors={errors}
          />
        )}

        {/* Step 4: Select Vehicle */}
        {currentStep === 4 && (
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-900">{draft.pickupCity}</span>
                <span>→</span>
                <span className="font-bold text-slate-900">{draft.destinationCity || 'City Limits'}</span>
                <span className="text-slate-500 font-medium">
                  ({estimatedDistanceKm} KM · {estimatedHours} Hrs)
                </span>
                {draft.distanceSource && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {draft.distanceSource}
                  </span>
                )}
              </div>
              <span className="text-amber-700 font-semibold">{draft.pickupDate}</span>
            </div>

            <div className="space-y-3">
              {vehicleTypes.map((vehicle) => {
                const fareObj = calculateFare(vehicle);
                return (
                  <VehicleCard
                    key={vehicle.id}
                    vehicle={vehicle}
                    isSelected={draft.selectedVehicleId === vehicle.id}
                    onSelect={() => updateDraft({ selectedVehicleId: vehicle.id })}
                    estimatedFare={fareObj.totalFare}
                    fareBreakdown={fareObj}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Step 5: Booking Summary */}
        {currentStep === 5 && (
          <><div className="bg-white border border-slate-200 rounded-2xl p-4 mb-4"><label className="block text-sm font-bold mb-2">Coupon code</label><div className="flex gap-2"><input value={couponCode} onChange={e => { setCouponCode(e.target.value.toUpperCase()); setAppliedCoupon(null); setCouponMessage(''); }} placeholder="Enter code" className="min-w-0 flex-1 border rounded-xl px-3 py-2" /><button type="button" onClick={applyCoupon} className="bg-slate-900 text-white px-4 rounded-xl font-bold">Apply</button></div>{couponMessage && <p className="text-xs mt-2 text-slate-600">{couponMessage}</p>}{appliedCoupon && !activeCoupon && <p className="text-xs mt-2 text-amber-700">Fare changed. Apply the coupon again.</p>}</div><BookingSummaryView
            draft={draft}
            vehicle={selectedVehicle}
            estimatedDistanceKm={estimatedDistanceKm}
            estimatedHours={estimatedHours}
            fareBreakdown={finalFareBreakdown}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
            onlineAvailable={onlineAvailable}
            onChange={updateDraft}
            onConfirm={handleConfirmBooking}
            isSubmitting={isSubmitting}
            errors={errors}
          /></>
        )}
      </div>

      {/* Navigation Buttons (for steps 1-4) */}
      {currentStep === 3 && errors.route && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{errors.route}</p>}
      {currentStep < 5 && (
        <div className="flex items-center justify-between gap-3 pt-3">
          <button
            type="button"
            onClick={handleBack}
            className="px-5 py-3 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-sm transition-colors flex items-center gap-2 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{currentStep === 1 ? 'Cancel' : 'Previous Step'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleNext()}
            disabled={isCheckingRoute}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm transition-all shadow-md active:scale-[0.98] flex items-center gap-2 min-h-[44px] disabled:opacity-60"
          >
            <span>{isCheckingRoute ? 'Checking Google route...' : `Proceed to Step ${currentStep + 1}`}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

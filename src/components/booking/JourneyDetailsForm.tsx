import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Clock, Users, Briefcase, Plane, AlertCircle, Route, RefreshCw, Navigation } from 'lucide-react';
import { BookingDraft, DistanceCalculationResult } from '../../types';
import { CityAutocomplete } from './CityAutocomplete';
import { resolveDraftMetrics } from '../../utils/fareCalculator';
import { publicApi } from '../../services/api';

interface JourneyDetailsFormProps {
  draft: BookingDraft;
  onChange: (updates: Partial<BookingDraft>) => void;
  errors?: Record<string, string>;
}

export const JourneyDetailsForm: React.FC<JourneyDetailsFormProps> = ({
  draft,
  onChange,
  errors = {},
}) => {
  const isRoundTrip = draft.tripType === 'round-trip';
  const isAirport = draft.category === 'airport';
  const isToAirport = draft.tripType === 'to-airport';
  const isLocal = draft.category === 'local';
  const isOutstation = draft.category === 'outstation';
  const metrics = resolveDraftMetrics(draft);

  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);
  const [distanceMeta, setDistanceMeta] = useState<DistanceCalculationResult | null>(null);
  const [distanceError, setDistanceError] = useState('');

  const handleCalculateDistance = useCallback(async () => {
    if (!draft.pickupCity.trim()) return;
    if (!isLocal && !draft.destinationCity.trim() && !draft.destinationAddress.trim()) return;

    setIsCalculatingDistance(true);
    setDistanceError('');
    try {
      const res = await publicApi.calculateDistance({
        category: draft.category,
        tripType: draft.tripType,
        pickupCity: draft.pickupCity,
        pickupAddress: draft.pickupAddress,
        destinationCity: draft.destinationCity,
        destinationAddress: draft.destinationAddress,
        pickupDate: draft.pickupDate,
        returnDate: draft.returnDate,
      });
      setDistanceMeta(res);
      onChange({
        estimatedDistanceKm: res.distanceKm,
        estimatedHours: res.hours,
        distanceSource: res.providerLabel,
      });
    } catch (err) {
      setDistanceError(
        err instanceof Error ? err.message : 'Unable to fetch exact route distance right now.'
      );
    } finally {
      setIsCalculatingDistance(false);
    }
  }, [
    draft.category,
    draft.tripType,
    draft.pickupCity,
    draft.pickupAddress,
    draft.destinationCity,
    draft.destinationAddress,
    draft.pickupDate,
    draft.returnDate,
    isLocal,
    onChange,
  ]);

  useEffect(() => {
    if (!draft.pickupCity.trim()) return;
    if (!isLocal && !draft.destinationCity.trim()) return;
    const timer = window.setTimeout(() => {
      handleCalculateDistance();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    draft.category,
    draft.tripType,
    draft.pickupCity,
    draft.pickupAddress,
    draft.destinationCity,
    draft.destinationAddress,
    draft.pickupDate,
    draft.returnDate,
    isLocal,
    handleCalculateDistance,
  ]);

  // Quick time options
  const timePresets = [
    '06:00 AM', '07:30 AM', '09:00 AM', '11:00 AM', 
    '02:00 PM', '04:30 PM', '06:00 PM', '08:30 PM', '10:30 PM'
  ];

  return (
    <div className="space-y-5">
      {/* Location Section */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center justify-between border-b border-slate-100 pb-2">
          <span>Route &amp; Exact Addresses</span>
          <span className="text-[11px] text-slate-500 font-normal">Used for exact route KM &amp; fare calculation</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Pickup City & Address */}
          <div className="space-y-2">
            <CityAutocomplete
              label={isAirport && !isToAirport ? 'Airport Pickup Location' : 'Pickup City / Region'}
              value={draft.pickupCity}
              onChange={(val) => onChange({ pickupCity: val })}
              placeholder={isAirport && !isToAirport ? 'Select arrival airport' : 'Enter pickup city (e.g. Mumbai)'}
              isAirport={isAirport && !isToAirport}
              required
            />
            {errors.pickupCity && (
              <p className="text-xs text-rose-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.pickupCity}</span>
              </p>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Exact Pickup Address / Landmark
              </label>
              <input
                type="text"
                value={draft.pickupAddress}
                onChange={(e) => onChange({ pickupAddress: e.target.value })}
                placeholder="House/Society, Street, Area landmark"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
              />
            </div>
          </div>

          {/* Destination City & Address */}
          <div className="space-y-2">
            {isLocal ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Coverage Area
                </label>
                <div className="px-3.5 py-2.5 bg-amber-50/60 border border-amber-200/70 rounded-xl text-sm font-medium text-amber-950">
                  {draft.pickupCity || 'City'} Limits &amp; Suburbs ({draft.tripType === 'local-4hr-40km' ? '40 KM' : draft.tripType === 'local-12hr-120km' ? '120 KM' : '80 KM'} package limit)
                </div>
                <div className="mt-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Exact Drop / First Stop Address
                  </label>
                  <input
                    type="text"
                    value={draft.destinationAddress}
                    onChange={(e) => onChange({ destinationAddress: e.target.value })}
                    placeholder="e.g. BKC Complex, Bandra East, Mumbai"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
                  />
                </div>
              </div>
            ) : (
              <>
                <CityAutocomplete
                  label={isAirport && isToAirport ? 'Destination Airport' : 'Destination City'}
                  value={draft.destinationCity}
                  onChange={(val) => onChange({ destinationCity: val })}
                  placeholder={isAirport && isToAirport ? 'Select departure airport' : 'Enter destination city (e.g. Pune)'}
                  isAirport={isAirport && isToAirport}
                  required
                />
                {errors.destinationCity && (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{errors.destinationCity}</span>
                  </p>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Exact Drop-off Address / Landmark
                  </label>
                  <input
                    type="text"
                    value={draft.destinationAddress}
                    onChange={(e) => onChange({ destinationAddress: e.target.value })}
                    placeholder="Hotel, Society, Terminal, or Street drop landmark"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Date & Time Section */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center justify-between border-b border-slate-100 pb-2">
          <span>Schedule &amp; Departure</span>
          <span className="text-[11px] text-slate-500 font-normal">Drivers arrive 15 minutes before time</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Pickup Date */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Pickup Date <span className="text-amber-600">*</span>
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={draft.pickupDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => onChange({ pickupDate: e.target.value })}
                className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
              />
            </div>
            {errors.pickupDate && (
              <p className="text-xs text-rose-600 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{errors.pickupDate}</span>
              </p>
            )}
          </div>

          {/* Pickup Time */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
              Pickup Time <span className="text-amber-600">*</span>
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={draft.pickupTime}
                onChange={(e) => onChange({ pickupTime: e.target.value })}
                placeholder="e.g. 08:30 AM"
                className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
              />
            </div>

            {/* Quick time pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mt-2 pt-1">
              {timePresets.slice(0, 5).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onChange({ pickupTime: t })}
                  className={`px-2 py-1 text-[11px] rounded-lg border font-medium shrink-0 transition-colors ${
                    draft.pickupTime === t
                      ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Return Date & Time for Round Trips */}
          {isRoundTrip && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Return Date <span className="text-amber-600">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={draft.returnDate || ''}
                    min={draft.pickupDate || new Date().toISOString().split('T')[0]}
                    onChange={(e) => onChange({ returnDate: e.target.value })}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
                  />
                </div>
                {errors.returnDate && (
                  <p className="text-xs text-rose-600 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{errors.returnDate}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Return Journey Time
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={draft.returnTime || '06:00 PM'}
                    onChange={(e) => onChange({ returnTime: e.target.value })}
                    placeholder="e.g. 06:00 PM"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Live Distance API & Duration (Hours) Section */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Navigation className="w-4 h-4 text-amber-600" />
              <span>Live Distance &amp; Duration Calculator</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Calculated from exact pickup &amp; drop addresses{isRoundTrip ? ` (Round-Trip · ${distanceMeta?.tripDays || 2} days)` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(draft.distanceSource || distanceMeta?.providerLabel) && (
              <span className="text-[10px] font-bold px-2 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                {draft.distanceSource || distanceMeta?.providerLabel}
              </span>
            )}
            <button
              type="button"
              onClick={handleCalculateDistance}
              disabled={isCalculatingDistance}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isCalculatingDistance ? 'animate-spin' : ''}`} />
              <span>{isCalculatingDistance ? 'Calculating...' : 'Calculate Distance & Time'}</span>
            </button>
          </div>
        </div>

        {distanceMeta && (
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-bold">Route Estimate:</span>{' '}
              {isRoundTrip ? (
                <>
                  One-Way <strong className="tabular-nums">{distanceMeta.oneWayKm} KM</strong> × 2 ={' '}
                  <strong className="tabular-nums">{distanceMeta.distanceKm} KM Total</strong> ({distanceMeta.tripDays} days)
                </>
              ) : (
                <>
                  One-Way <strong className="tabular-nums">{distanceMeta.distanceKm} KM</strong>
                </>
              )}
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-800">
              {isOutstation ? 'Billed on KM + Hours' : isLocal ? 'Hourly Package + Excess KM' : 'Airport Hourly + Excess KM'}
            </span>
          </div>
        )}

        {distanceError && (
          <div className="text-xs text-rose-600 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{distanceError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Route className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <label className="block text-sm font-bold text-slate-900">Distance (KM)</label>
                <div className="text-[11px] text-slate-500 truncate">
                  {isRoundTrip ? 'Total round-trip route km' : 'Route pickup-to-drop km'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onChange({ estimatedDistanceKm: Math.max(5, metrics.distanceKm - 10) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                -
              </button>
              <input
                type="number"
                min={1}
                max={5000}
                value={metrics.distanceKm}
                onChange={(e) =>
                  onChange({ estimatedDistanceKm: Math.max(1, Math.min(5000, Number(e.target.value) || 1)) })
                }
                className="w-16 text-center py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-900 tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              <button
                type="button"
                onClick={() => onChange({ estimatedDistanceKm: Math.min(5000, metrics.distanceKm + 10) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                +
              </button>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <label className="block text-sm font-bold text-slate-900">
                  {isOutstation ? 'Trip Duration (Hours)' : isLocal ? 'Rental Hours' : 'Airport Trip Hours'}
                </label>
                <div className="text-[11px] text-slate-500">
                  {isOutstation
                    ? 'Total journey hours incl. halts'
                    : isLocal
                    ? `Package baseline (${draft.tripType === 'local-4hr-40km' ? '4 hrs' : draft.tripType === 'local-12hr-120km' ? '12 hrs' : '8 hrs'})`
                    : isRoundTrip
                    ? 'Includes return pickup & waiting'
                    : 'Includes pickup wait & terminal transit'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onChange({ estimatedHours: Math.max(1, metrics.hours - 1) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                -
              </button>
              <input
                type="number"
                min={1}
                max={240}
                value={metrics.hours}
                onChange={(e) =>
                  onChange({ estimatedHours: Math.max(1, Math.min(240, Number(e.target.value) || 1)) })
                }
                className="w-16 text-center py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-900 tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              <button
                type="button"
                onClick={() => onChange({ estimatedHours: Math.min(240, metrics.hours + 1) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Passengers & Luggage Section */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center justify-between border-b border-slate-100 pb-2">
          <span>Passengers & Baggage</span>
          <span className="text-[11px] text-slate-500 font-normal">Helps us allocate vehicle with adequate luggage space</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Passenger Stepper */}
          <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Passengers</div>
                <div className="text-xs text-slate-500">Including children</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onChange({ passengers: Math.max(1, draft.passengers - 1) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                -
              </button>
              <span className="w-6 text-center font-bold text-slate-900 tabular-nums text-sm">
                {draft.passengers}
              </span>
              <button
                type="button"
                onClick={() => onChange({ passengers: Math.min(16, draft.passengers + 1) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                +
              </button>
            </div>
          </div>

          {/* Luggage Stepper */}
          <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Luggage Bags</div>
                <div className="text-xs text-slate-500">Standard trolley bags</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onChange({ luggage: Math.max(0, draft.luggage - 1) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                -
              </button>
              <span className="w-6 text-center font-bold text-slate-900 tabular-nums text-sm">
                {draft.luggage}
              </span>
              <button
                type="button"
                onClick={() => onChange({ luggage: Math.min(10, draft.luggage + 1) })}
                className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100 flex items-center justify-center"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Airport Flight Number (optional) */}
        {isAirport && (
          <div className="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-1.5">
            <label className="block text-xs font-bold text-blue-950 flex items-center gap-1.5">
              <Plane className="w-4 h-4 text-blue-700" />
              <span>Flight Number (Optional for Airport Rides)</span>
            </label>
            <input
              type="text"
              value={draft.flightNumber || ''}
              onChange={(e) => onChange({ flightNumber: e.target.value.toUpperCase() })}
              placeholder="e.g. 6E-204, AI-805, UK-992"
              className="w-full px-3.5 py-2 bg-white border border-blue-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <p className="text-[11px] text-blue-800">
              Our operations room monitors live flight radar. If your flight is delayed, your chauffeur will adjust pickup timing automatically at no waiting charge.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

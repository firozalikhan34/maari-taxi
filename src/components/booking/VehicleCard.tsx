import React, { useState } from 'react';
import { Users, Briefcase, Wind, Check, ShieldCheck, Car } from 'lucide-react';
import { FareBreakdown, Vehicle } from '../../types';

interface VehicleCardProps {
  vehicle: Vehicle;
  isSelected: boolean;
  onSelect: () => void;
  estimatedFare: number;
  fareBreakdown?: FareBreakdown;
}

export const VehicleCard: React.FC<VehicleCardProps> = ({
  vehicle,
  isSelected,
  onSelect,
  estimatedFare,
  fareBreakdown,
}) => {
  const [imageError, setImageError] = useState(false);

  return (
    <div
      onClick={onSelect}
      className={`cursor-pointer rounded-2xl border-2 transition-all p-4 relative ${
        isSelected
          ? 'border-amber-500 bg-amber-50/30 shadow-md ring-2 ring-amber-500/20'
          : 'border-slate-200 bg-white hover:border-slate-300 shadow-xs'
      }`}
    >
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        {/* Left: Vehicle Image & Badges */}
        <div className="flex items-center gap-4 w-full sm:w-auto">
          <div className="w-28 h-20 sm:w-32 sm:h-22 rounded-xl bg-slate-100 overflow-hidden shrink-0 relative flex items-center justify-center border border-slate-200/70">
            {!imageError ? (
              <img
                src={vehicle.image}
                alt={vehicle.name}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400">
                <Car className="w-8 h-8 text-amber-500 mb-1" />
                <span className="text-[10px] font-bold text-slate-600">{vehicle.name}</span>
              </div>
            )}
            {vehicle.category === 'innova' && (
              <span className="absolute top-1 left-1 bg-slate-900/90 text-amber-400 text-[9px] font-extrabold px-1.5 py-0.5 rounded-sm">
                PREMIUM
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">{vehicle.name}</h3>
              {isSelected && (
                <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">{vehicle.models}</p>
            
            {/* Capacities */}
            <div className="flex items-center gap-3 mt-2 text-xs text-slate-600 font-medium">
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <span>{vehicle.seatingCapacity} Seats</span>
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                <span>{vehicle.luggageCapacity} Bags</span>
              </span>
              <span>·</span>
              <span className="flex items-center gap-1 text-emerald-700">
                <Wind className="w-3.5 h-3.5 text-emerald-600" />
                <span>AC</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Fare & Action */}
        <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
          <div className="text-left sm:text-right">
            <div className="text-[11px] text-slate-400 uppercase tracking-wide">Estimated Fare</div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums">
              ₹{estimatedFare.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-slate-500">
              {fareBreakdown?.billingMode === 'km_and_hours'
                ? `₹${fareBreakdown.perKmRateApplied ?? vehicle.ratePerKm}/km + ₹${fareBreakdown.perHourRateApplied ?? 0}/hr`
                : fareBreakdown?.billingMode === 'hours'
                ? `Hourly: ₹${fareBreakdown.perHourRateApplied ?? 0}/hr${
                    (fareBreakdown.extraKmCharged ?? 0) > 0
                      ? ` + ${fareBreakdown.extraKmCharged} extra km`
                      : ` · Base ₹${fareBreakdown.baseFare}`
                  }`
                : 'Tolls & GST details in next step'}
            </div>
          </div>

          <button
            type="button"
            className={`mt-2 px-4 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap min-h-[40px] flex items-center justify-center ${
              isSelected
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
            }`}
          >
            {isSelected ? 'Selected' : 'Select Vehicle'}
          </button>
        </div>
      </div>

      {/* Features bullet list on selection */}
      {isSelected && (
        <div className="mt-3 pt-3 border-t border-amber-200/60 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-700">
          {vehicle.features.map((feat, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

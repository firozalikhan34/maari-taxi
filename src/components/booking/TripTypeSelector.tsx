import React from 'react';
import { ArrowRight, RefreshCw, Clock, PlaneTakeoff, PlaneLanding } from 'lucide-react';
import { RideCategory, TripType } from '../../types';

interface TripTypeSelectorProps {
  category: RideCategory;
  selected: TripType;
  onSelect: (type: TripType) => void;
}

export const TripTypeSelector: React.FC<TripTypeSelectorProps> = ({
  category,
  selected,
  onSelect,
}) => {
  if (category === 'outstation') {
    return (
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onSelect('one-way')}
          className={`p-4 rounded-2xl border-2 text-left transition-all min-h-[44px] flex items-center gap-3 ${
            selected === 'one-way'
              ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              selected === 'one-way' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <ArrowRight className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 leading-tight">One Way</div>
            <div className="text-xs text-slate-500 mt-0.5">Point-to-point drop to destination</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelect('round-trip')}
          className={`p-4 rounded-2xl border-2 text-left transition-all min-h-[44px] flex items-center gap-3 ${
            selected === 'round-trip'
              ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              selected === 'round-trip' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <RefreshCw className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 leading-tight">Round Trip</div>
            <div className="text-xs text-slate-500 mt-0.5">Cab remains with you until return</div>
          </div>
        </button>
      </div>
    );
  }

  if (category === 'local') {
    const packages: { id: TripType; title: string; subtitle: string; popular?: boolean }[] = [
      { id: 'local-4hr-40km', title: '4 Hr / 40 Km', subtitle: 'Half day, quick city meetings' },
      { id: 'local-8hr-80km', title: '8 Hr / 80 Km', subtitle: 'Standard full day disposal', popular: true },
      { id: 'local-12hr-120km', title: '12 Hr / 120 Km', subtitle: 'Extended full day & multi-suburb' },
    ];

    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {packages.map((pkg) => {
          const isSelected = selected === pkg.id;
          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => onSelect(pkg.id)}
              className={`p-4 rounded-2xl border-2 text-left transition-all min-h-[44px] flex flex-col justify-between relative ${
                isSelected
                  ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              {pkg.popular && (
                <span className="absolute -top-2.5 right-3 bg-slate-900 text-amber-400 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  MOST POPULAR
                </span>
              )}
              <div className="flex items-center gap-2 mb-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                <span className="text-sm font-bold text-slate-900">{pkg.title}</span>
              </div>
              <p className="text-xs text-slate-500">{pkg.subtitle}</p>
            </button>
          );
        })}
      </div>
    );
  }

  // Airport Transfer
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <button
        type="button"
        onClick={() => onSelect('to-airport')}
        className={`p-4 rounded-2xl border-2 text-left transition-all min-h-[44px] flex items-center gap-3 ${
          selected === 'to-airport'
            ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20'
            : 'border-slate-200 bg-white hover:border-slate-300'
        }`}
      >
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            selected === 'to-airport' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-100 text-slate-600'
          }`}
        >
          <PlaneTakeoff className="w-5 h-5 stroke-[2.2]" />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-900 leading-tight">Drop to Airport</div>
          <div className="text-xs text-slate-500 mt-0.5">From address to flight terminal</div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelect('from-airport')}
        className={`p-4 rounded-2xl border-2 text-left transition-all min-h-[44px] flex items-center gap-3 ${
          selected === 'from-airport'
            ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20'
            : 'border-slate-200 bg-white hover:border-slate-300'
        }`}
      >
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            selected === 'from-airport' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-100 text-slate-600'
          }`}
        >
          <PlaneLanding className="w-5 h-5 stroke-[2.2]" />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-900 leading-tight">Pickup from Airport</div>
          <div className="text-xs text-slate-500 mt-0.5">Meet &amp; greet at arrival hall</div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelect('round-trip')}
        className={`p-4 rounded-2xl border-2 text-left transition-all min-h-[44px] flex items-center gap-3 ${
          selected === 'round-trip'
            ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/20'
            : 'border-slate-200 bg-white hover:border-slate-300'
        }`}
      >
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            selected === 'round-trip' ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-100 text-slate-600'
          }`}
        >
          <RefreshCw className="w-4 h-4 stroke-[2.2]" />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-900 leading-tight">Round Trip</div>
          <div className="text-xs text-slate-500 mt-0.5">Airport drop &amp; return pickup</div>
        </div>
      </button>
    </div>
  );
};

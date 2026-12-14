import React from 'react';
import { Compass, MapPin, Plane } from 'lucide-react';
import { RideCategory } from '../../types';

interface RideTypeSelectorProps {
  selected: RideCategory;
  onSelect: (category: RideCategory) => void;
}

export const RideTypeSelector: React.FC<RideTypeSelectorProps> = ({ selected, onSelect }) => {
  const options: {
    id: RideCategory;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ElementType;
  }[] = [
    {
      id: 'outstation',
      title: 'Outstation',
      subtitle: 'One-way drop or round trips between cities',
      badge: 'Intercity Chauffeur',
      icon: Compass,
    },
    {
      id: 'local',
      title: 'Local Hourly',
      subtitle: 'Cab & driver at disposal for 4, 8, or 12 hours',
      badge: 'City Rental',
      icon: MapPin,
    },
    {
      id: 'airport',
      title: 'Airport Transfer',
      subtitle: 'Fixed fare pickups and drops with flight tracking',
      badge: 'Assured Pickup',
      icon: Plane,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {options.map((opt) => {
        const Icon = opt.icon;
        const isSelected = selected === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            className={`p-4 rounded-2xl border-2 text-left transition-all min-h-[48px] flex flex-col justify-between relative ${
              isSelected
                ? 'border-amber-500 bg-amber-50/40 shadow-sm ring-2 ring-amber-500/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    isSelected ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Icon className="w-5 h-5 stroke-[2.2]" />
                </div>
                <span className="text-[10px] font-semibold tracking-wide uppercase text-slate-500">
                  {opt.badge}
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">{opt.title}</h3>
              <p className="text-xs text-slate-500 mt-1 leading-normal">{opt.subtitle}</p>
            </div>

            <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-700">
                {isSelected ? '✓ Selected' : 'Choose'}
              </span>
              <span className={`w-2 h-2 rounded-full ${isSelected ? 'bg-amber-500' : 'bg-slate-300'}`} />
            </div>
          </button>
        );
      })}
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import { MapPin, Plane, Building2, ChevronDown } from 'lucide-react';
import { useBooking } from '../../context/BookingContext';
import { publicApi } from '../../services/api';

interface CityAutocompleteProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  isAirport?: boolean;
  required?: boolean;
  theme?: 'light' | 'dark';
}

export const CityAutocomplete: React.FC<CityAutocompleteProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Enter city or airport',
  isAirport = false,
  required = false,
  theme = 'light',
}) => {
  const { cities } = useBooking();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [googlePredictions, setGooglePredictions] = useState<Array<{ placeId: string; description: string }>>([]);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleSession = useRef(crypto.randomUUID());
  const requestId = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    if (!isOpen || query.trim().length < 3) {
      setGooglePredictions([]);
      setGoogleLoading(false);
      return;
    }
    const current = ++requestId.current;
    const timer = window.setTimeout(async () => {
      setGoogleLoading(true);
      try {
        const result = await publicApi.autocompletePlace(query.trim(), googleSession.current, !isAirport);
        if (current === requestId.current) setGooglePredictions(result.predictions);
      } catch {
        if (current === requestId.current) setGooglePredictions([]);
      } finally {
        if (current === requestId.current) setGoogleLoading(false);
      }
    }, 350);
    return () => { window.clearTimeout(timer); requestId.current++; };
  }, [isOpen, isAirport, query]);

  const selectGoogle = (placeId: string, description: string) => {
    const selectedName = description.split(',')[0].trim();
    setQuery(selectedName);
    onChange(selectedName);
    setIsOpen(false);
    setGooglePredictions([]);
    void publicApi.getPlaceDetails(placeId, googleSession.current).catch(() => {}).finally(() => {
      googleSession.current = crypto.randomUUID();
    });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = cities.filter((item) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    const matchName = item.name.toLowerCase().includes(q);
    const matchState = item.state.toLowerCase().includes(q);
    const matchAirport = item.airport?.toLowerCase().includes(q);
    return matchName || matchState || matchAirport;
  });

  const isDark = theme === 'dark';

  return (
    <div className="relative" ref={containerRef}>
      <label
        className={`block text-xs font-semibold mb-1.5 uppercase tracking-wider ${
          isDark ? 'text-slate-300' : 'text-slate-700'
        }`}
      >
        {label} {required && <span className="text-amber-500">*</span>}
      </label>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          {isAirport ? <Plane className="w-4 h-4 text-amber-500" /> : <MapPin className="w-4 h-4 text-amber-500/80" />}
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            onChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className={`w-full pl-10 pr-9 py-2.5 rounded-xl text-sm font-medium transition-all shadow-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 ${
            isDark
              ? 'bg-slate-900/90 border border-slate-700 text-white placeholder-slate-400 focus:bg-slate-900'
              : 'bg-white border border-slate-200 text-slate-900 placeholder-slate-400 focus:bg-white'
          }`}
        />
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`absolute inset-y-0 right-0 pr-3 flex items-center transition-colors ${
            isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {isOpen && (
        <div
          className={`absolute z-50 mt-1 w-full rounded-xl shadow-2xl border max-h-56 overflow-y-auto py-1 ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {(googlePredictions.length > 0 || googleLoading) && <div className={`border-b ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
            <div className={`px-3 py-1.5 text-[11px] font-semibold uppercase ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Google city suggestions</div>
            {googleLoading && <div className="px-3 py-2 text-xs text-slate-500">Searching Google Maps...</div>}
            {!googleLoading && googlePredictions.map((place) => <button key={place.placeId} type="button" onClick={() => selectGoogle(place.placeId, place.description)} className={`block w-full text-left px-3 py-2 text-xs ${isDark ? 'hover:bg-slate-800' : 'hover:bg-amber-50'}`}>{place.description}</button>)}
            <div className={`px-3 py-1 text-right text-[10px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`} translate="no">Google Maps</div>
          </div>}
          <div
            className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider border-b ${
              isDark
                ? 'bg-slate-950/80 text-slate-400 border-slate-800'
                : 'bg-slate-50 text-slate-400 border-slate-100'
            }`}
          >
            Suggested Hubs &amp; Cities
          </div>
          {filtered.length === 0 ? (
            <div className={`p-3 text-xs text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              No matching hub found. You can still use &quot;{query}&quot;.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  const selectedName = isAirport && item.airport ? item.airport : item.name;
                  setQuery(selectedName);
                  onChange(selectedName);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-center justify-between border-b last:border-b-0 cursor-pointer ${
                  isDark
                    ? 'hover:bg-slate-800 border-slate-800/80 text-slate-200'
                    : 'hover:bg-amber-50/70 border-slate-50 text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-slate-800 text-amber-400' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isAirport ? <Plane className="w-3.5 h-3.5 text-amber-500" /> : <Building2 className="w-3.5 h-3.5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium leading-tight truncate">{item.name}</div>
                    {item.airport && (
                      <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {item.airport}
                      </div>
                    )}
                  </div>
                </div>
                <span className={`text-[11px] font-medium shrink-0 ml-2 ${isDark ? 'text-slate-400' : 'text-slate-400'}`}>
                  {item.state}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};

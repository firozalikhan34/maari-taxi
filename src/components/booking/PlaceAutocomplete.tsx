import React, { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { publicApi } from '../../services/api';

interface PlaceAutocompleteProps {
  label: string;
  value: string;
  city: string;
  onChange: (value: string) => void;
  placeholder: string;
}

const newSessionToken = () => crypto.randomUUID();

export function PlaceAutocomplete({ label, value, city, onChange, placeholder }: PlaceAutocompleteProps) {
  const [predictions, setPredictions] = useState<Array<{ placeId: string; description: string }>>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(false);
  const session = useRef(newSessionToken());
  const requestId = useRef(0);
  const selectionId = useRef(0);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  useEffect(() => {
    if (!open || selected || value.trim().length < 3) {
      setPredictions([]);
      setLoading(false);
      return;
    }
    const current = ++requestId.current;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const result = await publicApi.autocompletePlace(`${value.trim()}${city && !value.toLowerCase().includes(city.toLowerCase()) ? `, ${city}` : ''}`, session.current);
        if (current === requestId.current) {
          setPredictions(result.predictions);
          setMessage(result.predictions.length ? '' : 'No Google match found. You can enter the full address manually.');
        }
      } catch (error) {
        if (current === requestId.current) {
          setPredictions([]);
          setMessage(error instanceof Error ? error.message : 'Google address search is unavailable. Enter the address manually.');
        }
      } finally {
        if (current === requestId.current) setLoading(false);
      }
    }, 350);
    return () => { window.clearTimeout(timer); requestId.current++; };
  }, [city, open, selected, value]);

  const choose = async (placeId: string, description: string) => {
    const currentSelection = ++selectionId.current;
    requestId.current++;
    setOpen(false);
    setSelected(true);
    setPredictions([]);
    setMessage('');
    try {
      const result = await publicApi.getPlaceDetails(placeId, session.current);
      if (currentSelection === selectionId.current) onChange(result.address || description);
    } catch {
      if (currentSelection === selectionId.current) onChange(description);
    } finally {
      if (currentSelection === selectionId.current) session.current = newSessionToken();
    }
  };

  return <div className="relative" ref={container}>
    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor={`${label.replace(/\W/g, '-')}-address`}>{label} <span className="text-amber-600">*</span></label>
    <div className="relative">
      <MapPin className="absolute left-3 top-3 w-4 h-4 text-amber-600 pointer-events-none" />
      <input
        id={`${label.replace(/\W/g, '-')}-address`}
        type="text"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(event) => { selectionId.current++; setSelected(false); setMessage(''); onChange(event.target.value); setOpen(true); }}
        onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
      />
    </div>
    <p className="mt-1 text-[11px] text-slate-500">Select a Google suggestion, or type the complete address manually.</p>
    {open && value.trim().length >= 3 && !selected && <div className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
      {loading && <p className="px-3 py-2 text-xs text-slate-500">Searching Google Maps...</p>}
      {!loading && predictions.map((prediction) => <button key={prediction.placeId} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => void choose(prediction.placeId, prediction.description)} className="block w-full text-left px-3 py-2 text-sm text-slate-800 hover:bg-amber-50 border-b border-slate-100">{prediction.description}</button>)}
      {!loading && message && <p className="px-3 py-2 text-xs text-slate-600">{message}</p>}
      <div className="px-3 py-1.5 bg-slate-50 text-right text-[11px] font-semibold text-slate-500" translate="no">Google Maps</div>
    </div>}
  </div>;
}

import React, { useEffect, useState, useCallback } from 'react';
import { MapPin, Plus, Pencil, Trash2, Plane, X, CheckCircle2 } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError } from '../services/adminApi';
import { useBooking } from '../../context/BookingContext';
import { CityItem } from '../../types';

export const AdminCitiesPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const { refreshDynamicData } = useBooking();

  const [cities, setCities] = useState<CityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<CityItem | null>(null);
  const [name, setName] = useState('');
  const [stateName, setStateName] = useState('');
  const [airport, setAirport] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCities = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await adminApi.getCities(token);
      setCities(res.cities);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load cities' });
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    loadCities();
  }, [loadCities]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setStateName('');
    setAirport('');
    setIsActive(true);
    setShowModal(true);
  };

  const openEdit = (city: CityItem) => {
    setEditing(city);
    setName(city.name);
    setStateName(city.state);
    setAirport(city.airport || '');
    setIsActive(city.isActive);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      if (editing) {
        await adminApi.updateCity(token, editing.id, {
          name: name.trim(),
          state: stateName.trim(),
          airport: airport.trim(),
          isActive,
        });
        setMessage({ type: 'ok', text: `Updated city "${name.trim()}".` });
      } else {
        await adminApi.createCity(token, {
          name: name.trim(),
          state: stateName.trim(),
          airport: airport.trim(),
          isActive,
        });
        setMessage({ type: 'ok', text: `Added new city "${name.trim()}".` });
      }
      setShowModal(false);
      await loadCities();
      await refreshDynamicData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (city: CityItem) => {
    if (!token) return;
    try {
      await adminApi.updateCity(token, city.id, { isActive: !city.isActive });
      await loadCities();
      await refreshDynamicData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
    }
  };

  const handleDelete = async (city: CityItem) => {
    if (!token) return;
    try {
      await adminApi.deleteCity(token, city.id);
      setMessage({ type: 'ok', text: `Deleted city "${city.name}".` });
      await loadCities();
      await refreshDynamicData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
            Cities &amp; Airport Hubs
          </h1>
          <p className="text-xs text-slate-500">
            Changes sync immediately to customer booking search and driver registration dropdowns
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add City</span>
        </button>
      </div>

      {message && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} className="underline text-[11px]">
            Close
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading cities...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-bold">City</th>
                  <th className="py-3 px-4 font-bold">State</th>
                  <th className="py-3 px-4 font-bold">Airport Hub</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {cities.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900 flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>{c.name}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">{c.state}</td>
                    <td className="py-3 px-4 text-slate-500">
                      {c.airport ? (
                        <span className="inline-flex items-center gap-1">
                          <Plane className="w-3 h-3 text-blue-500 shrink-0" />
                          <span>{c.airport}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(c)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                          c.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {c.isActive ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-800 cursor-pointer"
                          title="Edit City"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 cursor-pointer"
                          title="Delete City"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {editing ? `Edit City: ${editing.name}` : 'Add Service City'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">City Name *</label>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Nashik"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">State *</label>
                <input
                  required
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="e.g. Maharashtra"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Airport Name (Optional)</label>
                <input
                  type="text"
                  value={airport}
                  onChange={(e) => setAirport(e.target.value)}
                  placeholder="e.g. Ozar Airport (ISK)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span className="font-semibold text-slate-700">Visible in customer city search</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update City' : 'Add City'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

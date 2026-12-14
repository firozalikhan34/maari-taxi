import React, { useEffect, useState, useCallback } from 'react';
import { Car, Plus, Pencil, Trash2, X, Users, Briefcase } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError } from '../services/adminApi';
import { useBooking } from '../../context/BookingContext';
import { CityItem, DriverRecord, FleetVehicle, Vehicle } from '../../types';

export const AdminFleetPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const { refreshDynamicData } = useBooking();

  const [tab, setTab] = useState<'types' | 'vehicles'>('types');
  const [vehicleTypes, setVehicleTypes] = useState<Vehicle[]>([]);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [drivers, setDrivers] = useState<DriverRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Vehicle Type Modal State
  const [showVtModal, setShowVtModal] = useState(false);
  const [editingVt, setEditingVt] = useState<Vehicle | null>(null);
  const [vtForm, setVtForm] = useState({
    name: '',
    slug: '',
    tagline: '',
    models: '',
    seatingCapacity: 4,
    luggageCapacity: 2,
    ratePerKm: 12,
    baseFareMultiplier: 1.0,
    image: '/src/assets/images/vehicle_sedan_1793900363262.jpg',
    recommendedFor: '',
    isActive: true,
  });

  // Individual Fleet Vehicle Modal State
  const [showVehModal, setShowVehModal] = useState(false);
  const [editingVeh, setEditingVeh] = useState<FleetVehicle | null>(null);
  const [vehForm, setVehForm] = useState({
    vehicleTypeId: '',
    regNumber: '',
    modelName: '',
    color: 'Pearl White',
    cityName: '',
    driverId: '',
    fuelType: 'Petrol/CNG',
    status: 'active' as 'active' | 'maintenance' | 'inactive',
  });

  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [vtRes, vehRes, cityRes, drvRes] = await Promise.all([
        adminApi.getVehicleTypes(token),
        adminApi.getVehicles(token),
        adminApi.getCities(token),
        adminApi.getDrivers(token, { status: 'approved' }),
      ]);
      setVehicleTypes(vtRes.vehicleTypes);
      setVehicles(vehRes.vehicles);
      setCities(cityRes.cities);
      setDrivers(drvRes.drivers);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Load failed' });
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Vehicle Type CRUD
  const openCreateVt = () => {
    setEditingVt(null);
    setVtForm({
      name: '',
      slug: '',
      tagline: 'Clean & spacious commercial taxi',
      models: '',
      seatingCapacity: 4,
      luggageCapacity: 2,
      ratePerKm: 13,
      baseFareMultiplier: 1.0,
      image: '/src/assets/images/vehicle_sedan_1793900363262.jpg',
      recommendedFor: 'Family & corporate outstation travel',
      isActive: true,
    });
    setShowVtModal(true);
  };

  const openEditVt = (vt: Vehicle) => {
    setEditingVt(vt);
    setVtForm({
      name: vt.name,
      slug: vt.slug || vt.category,
      tagline: vt.tagline,
      models: vt.models,
      seatingCapacity: vt.seatingCapacity,
      luggageCapacity: vt.luggageCapacity,
      ratePerKm: vt.ratePerKm,
      baseFareMultiplier: vt.baseFareMultiplier,
      image: vt.image,
      recommendedFor: vt.recommendedFor,
      isActive: vt.isActive !== false,
    });
    setShowVtModal(true);
  };

  const handleSaveVt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      if (editingVt) {
        await adminApi.updateVehicleType(token, editingVt.id, vtForm);
        setMessage({ type: 'ok', text: `Vehicle Type "${vtForm.name}" updated.` });
      } else {
        await adminApi.createVehicleType(token, vtForm);
        setMessage({ type: 'ok', text: `Vehicle Type "${vtForm.name}" added.` });
      }
      setShowVtModal(false);
      await loadAll();
      await refreshDynamicData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVt = async (vt: Vehicle) => {
    if (!token) return;
    try {
      await adminApi.deleteVehicleType(token, vt.id);
      setMessage({ type: 'ok', text: `Deleted vehicle type "${vt.name}".` });
      await loadAll();
      await refreshDynamicData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  // Individual Vehicle CRUD
  const openCreateVeh = () => {
    setEditingVeh(null);
    setVehForm({
      vehicleTypeId: vehicleTypes[0]?.id || '',
      regNumber: '',
      modelName: '',
      color: 'Pearl White',
      cityName: cities[0]?.name || '',
      driverId: '',
      fuelType: 'Petrol/CNG',
      status: 'active',
    });
    setShowVehModal(true);
  };

  const openEditVeh = (v: FleetVehicle) => {
    setEditingVeh(v);
    setVehForm({
      vehicleTypeId: v.vehicleTypeId,
      regNumber: v.regNumber,
      modelName: v.modelName,
      color: v.color,
      cityName: v.cityName,
      driverId: v.driverId || '',
      fuelType: v.fuelType,
      status: v.status,
    });
    setShowVehModal(true);
  };

  const handleSaveVeh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const payload = { ...vehForm, driverId: vehForm.driverId || null };
      if (editingVeh) {
        await adminApi.updateVehicle(token, editingVeh.id, payload);
        setMessage({ type: 'ok', text: `Vehicle ${vehForm.regNumber} updated.` });
      } else {
        await adminApi.createVehicle(token, payload);
        setMessage({ type: 'ok', text: `Vehicle ${vehForm.regNumber} added to fleet.` });
      }
      setShowVehModal(false);
      await loadAll();
      await refreshDynamicData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVeh = async (v: FleetVehicle) => {
    if (!token) return;
    try {
      await adminApi.deleteVehicle(token, v.id);
      setMessage({ type: 'ok', text: `Removed vehicle ${v.regNumber}.` });
      await loadAll();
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
            Vehicle Types &amp; Fleet Inventory
          </h1>
          <p className="text-xs text-slate-500">
            Manage cab categories shown in booking steps and individual commercial yellow-plate cabs
          </p>
        </div>

        <button
          type="button"
          onClick={tab === 'types' ? openCreateVt : openCreateVeh}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{tab === 'types' ? 'Add Vehicle Type' : 'Add Fleet Vehicle'}</span>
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

      {/* Tabs */}
      <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 w-fit shadow-xs">
        <button
          type="button"
          onClick={() => setTab('types')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            tab === 'types' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Vehicle Types ({vehicleTypes.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('vehicles')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            tab === 'vehicles' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Fleet Vehicles ({vehicles.length})
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-slate-200">
          Loading fleet inventory...
        </div>
      ) : tab === 'types' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {vehicleTypes.map((vt) => (
            <div
              key={vt.id}
              className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col justify-between space-y-3"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-24 h-16 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                  <img
                    src={vt.image}
                    alt={vt.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 truncate">{vt.name}</h3>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        vt.isActive !== false
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {vt.isActive !== false ? 'Active' : 'Hidden'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">{vt.models}</p>
                  <div className="flex items-center gap-3 mt-1.5 text-[11px] font-semibold text-slate-700">
                    <span className="flex items-center gap-1">
                      <Users className="w-3 h-3 text-slate-400" /> {vt.seatingCapacity} Seats
                    </span>
                    <span className="flex items-center gap-1">
                      <Briefcase className="w-3 h-3 text-slate-400" /> {vt.luggageCapacity} Bags
                    </span>
                    <span className="text-amber-700 font-bold">₹{vt.ratePerKm}/km</span>
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-[11px] font-mono text-slate-400">
                  Slug: {vt.slug || vt.category} · Mult: {vt.baseFareMultiplier}x
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditVt(vt)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-800 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteVt(vt)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-bold">Plate &amp; Model</th>
                  <th className="py-3 px-4 font-bold">Vehicle Type</th>
                  <th className="py-3 px-4 font-bold">City &amp; Fuel</th>
                  <th className="py-3 px-4 font-bold">Assigned Driver</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-extrabold text-slate-900">{v.regNumber}</div>
                      <div className="text-[11px] text-slate-500">
                        {v.modelName} ({v.color})
                      </div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {v.vehicleTypeName || v.vehicleTypeId}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{v.cityName}</div>
                      <div className="text-[11px] text-slate-400">{v.fuelType}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-medium">
                      {v.driverName || <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                          v.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : v.status === 'maintenance'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditVeh(v)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteVeh(v)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 cursor-pointer"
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
        </div>
      )}

      {/* Vehicle Type Modal */}
      {showVtModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingVt ? `Edit Vehicle Type: ${editingVt.name}` : 'Add Vehicle Type'}
              </h3>
              <button type="button" onClick={() => setShowVtModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVt} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Type Name *</label>
                  <input
                    required
                    type="text"
                    value={vtForm.name}
                    onChange={(e) => setVtForm({ ...vtForm, name: e.target.value })}
                    placeholder="e.g. Executive Sedan"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category Slug *</label>
                  <input
                    required
                    type="text"
                    value={vtForm.slug}
                    onChange={(e) => setVtForm({ ...vtForm, slug: e.target.value.toLowerCase() })}
                    placeholder="e.g. exec-sedan"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Representative Models *</label>
                <input
                  required
                  type="text"
                  value={vtForm.models}
                  onChange={(e) => setVtForm({ ...vtForm, models: e.target.value })}
                  placeholder="e.g. Honda City, Hyundai Verna"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Tagline</label>
                <input
                  type="text"
                  value={vtForm.tagline}
                  onChange={(e) => setVtForm({ ...vtForm, tagline: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Seats</label>
                  <input
                    type="number"
                    min={1}
                    value={vtForm.seatingCapacity}
                    onChange={(e) => setVtForm({ ...vtForm, seatingCapacity: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bags</label>
                  <input
                    type="number"
                    min={0}
                    value={vtForm.luggageCapacity}
                    onChange={(e) => setVtForm({ ...vtForm, luggageCapacity: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rate/km (₹)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    value={vtForm.ratePerKm}
                    onChange={(e) => setVtForm({ ...vtForm, ratePerKm: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Multiplier</label>
                  <input
                    type="number"
                    step="0.05"
                    min={0.5}
                    value={vtForm.baseFareMultiplier}
                    onChange={(e) => setVtForm({ ...vtForm, baseFareMultiplier: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={vtForm.isActive}
                  onChange={(e) => setVtForm({ ...vtForm, isActive: e.target.checked })}
                />
                <span className="font-semibold text-slate-700">Active for customer bookings</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowVtModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingVt ? 'Update Type' : 'Add Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fleet Vehicle Modal */}
      {showVehModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-amber-500" />
                <h3 className="text-base font-extrabold text-slate-900">
                  {editingVeh ? `Edit Vehicle: ${editingVeh.regNumber}` : 'Add Fleet Vehicle'}
                </h3>
              </div>
              <button type="button" onClick={() => setShowVehModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVeh} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Registration Plate *</label>
                  <input
                    required
                    type="text"
                    value={vehForm.regNumber}
                    onChange={(e) => setVehForm({ ...vehForm, regNumber: e.target.value.toUpperCase() })}
                    placeholder="MH 01 AB 1234"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vehicle Type *</label>
                  <select
                    required
                    value={vehForm.vehicleTypeId}
                    onChange={(e) => setVehForm({ ...vehForm, vehicleTypeId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    {vehicleTypes.map((vt) => (
                      <option key={vt.id} value={vt.id}>
                        {vt.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Model Name *</label>
                  <input
                    required
                    type="text"
                    value={vehForm.modelName}
                    onChange={(e) => setVehForm({ ...vehForm, modelName: e.target.value })}
                    placeholder="e.g. Toyota Innova Crysta"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Color</label>
                  <input
                    type="text"
                    value={vehForm.color}
                    onChange={(e) => setVehForm({ ...vehForm, color: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Base City</label>
                  <select
                    value={vehForm.cityName}
                    onChange={(e) => setVehForm({ ...vehForm, cityName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fuel Type</label>
                  <select
                    value={vehForm.fuelType}
                    onChange={(e) => setVehForm({ ...vehForm, fuelType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <option value="Petrol/CNG">Petrol/CNG</option>
                    <option value="Diesel">Diesel</option>
                    <option value="CNG">CNG</option>
                    <option value="Electric EV">Electric EV</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Assigned Driver</label>
                  <select
                    value={vehForm.driverId}
                    onChange={(e) => setVehForm({ ...vehForm, driverId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <option value="">Unassigned</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} ({d.city})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={vehForm.status}
                    onChange={(e) =>
                      setVehForm({
                        ...vehForm,
                        status: e.target.value as 'active' | 'maintenance' | 'inactive',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <option value="active">Active</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowVehModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingVeh ? 'Update Vehicle' : 'Add Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

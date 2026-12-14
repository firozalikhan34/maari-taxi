import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Calculator,
  Compass,
  Clock,
  Plane,
  Save,
  CheckCircle2,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError } from '../services/adminApi';
import { useBooking } from '../../context/BookingContext';
import {
  FareBillingMode,
  FareRule,
  RideCategory,
  TripType,
  Vehicle,
} from '../../types';
import {
  buildDefaultFareRule,
  calculateDynamicFare,
} from '../../utils/fareCalculator';

const CATEGORY_META: Record<
  RideCategory,
  {
    label: string;
    shortTag: string;
    description: string;
    defaultBillingMode: FareBillingMode;
    icon: React.ElementType;
  }
> = {
  outstation: {
    label: 'Outstation',
    shortTag: 'Per KM Billing',
    description:
      'One-way: KM x rate + driver allowance + toll. Round trip: at least 250 KM per day, plus allowance per day. Night charge applies for pickups from 11 PM to 5 AM.',
    defaultBillingMode: 'km_and_hours',
    icon: Compass,
  },
  local: {
    label: 'Local City',
    shortTag: 'Hourly Rate Billing',
    description:
      'Local city rentals charge primarily on an hourly rate basis with base fare, minimum hours, and extra hour/km overflow tariffs.',
    defaultBillingMode: 'hours',
    icon: Clock,
  },
  airport: {
    label: 'Airport Transfer',
    shortTag: 'Hourly Rate Billing',
    description:
      'Airport pickups and drops are included under hourly rate configuration with configurable minimum hours, base fare, and driver allowance.',
    defaultBillingMode: 'hours',
    icon: Plane,
  },
};

export const AdminFareConfigPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const { refreshDynamicData } = useBooking();

  const [activeCategory, setActiveCategory] = useState<RideCategory>('outstation');
  const [vehicleTypes, setVehicleTypes] = useState<Vehicle[]>([]);
  const [fareRules, setFareRules] = useState<FareRule[]>([]);
  const [drafts, setDrafts] = useState<Record<string, FareRule>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Live Fare Simulator State
  const [simVehicleId, setSimVehicleId] = useState<string>('');
  const [simTripType, setSimTripType] = useState<TripType>('one-way');
  const [simKm, setSimKm] = useState<number>(180);
  const [simHours, setSimHours] = useState<number>(5);
  const [simTime, setSimTime] = useState('08:00');

  const buildDraftMap = useCallback(
    (vts: Vehicle[], rules: FareRule[]): Record<string, FareRule> => {
      const map: Record<string, FareRule> = {};
      const categories: RideCategory[] = ['outstation', 'local', 'airport'];
      for (const vt of vts) {
        for (const cat of categories) {
          const existing = rules.find(
            (r) => r.vehicleTypeId === vt.id && r.rideCategory === cat
          );
          const key = `${vt.id}__${cat}`;
          map[key] = existing ? { ...existing } : buildDefaultFareRule(vt, cat);
        }
      }
      return map;
    },
    []
  );

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [vtRes, frRes] = await Promise.all([
        adminApi.getVehicleTypes(token),
        adminApi.getFareRules(token),
      ]);
      setVehicleTypes(vtRes.vehicleTypes);
      setFareRules(frRes.fareRules);
      setDrafts(buildDraftMap(vtRes.vehicleTypes, frRes.fareRules));
      if (vtRes.vehicleTypes.length > 0 && !simVehicleId) {
        setSimVehicleId(vtRes.vehicleTypes[0].id);
      }
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else {
        setMessage({
          type: 'err',
          text: err instanceof Error ? err.message : 'Failed to load fare configuration',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [token, logout, buildDraftMap, simVehicleId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Adjust simulator defaults when category switches
  const handleCategorySwitch = (cat: RideCategory) => {
    setActiveCategory(cat);
    if (cat === 'outstation') {
      setSimTripType('one-way');
      setSimKm(180);
      setSimHours(5);
    } else if (cat === 'local') {
      setSimTripType('local-8hr-80km');
      setSimKm(80);
      setSimHours(8);
    } else {
      setSimTripType('to-airport');
      setSimKm(35);
      setSimHours(2);
    }
  };

  const updateRuleField = (
    vtId: string,
    cat: RideCategory,
    updates: Partial<FareRule>
  ) => {
    const key = `${vtId}__${cat}`;
    setDrafts((prev) => {
      const current = prev[key];
      if (!current) return prev;
      return {
        ...prev,
        [key]: { ...current, ...updates },
      };
    });
  };

  const isDirty = (vtId: string, cat: RideCategory): boolean => {
    const key = `${vtId}__${cat}`;
    const draft = drafts[key];
    const saved = fareRules.find(
      (r) => r.vehicleTypeId === vtId && r.rideCategory === cat
    );
    if (!draft) return false;
    if (!saved) return true;
    return (
      draft.billingMode !== saved.billingMode ||
      draft.baseFare !== saved.baseFare ||
      draft.perKmRate !== saved.perKmRate ||
      draft.perHourRate !== saved.perHourRate ||
      draft.minKm !== saved.minKm ||
      draft.minHours !== saved.minHours ||
      draft.driverAllowance !== saved.driverAllowance ||
      draft.nightCharge !== saved.nightCharge ||
      draft.tollTax !== saved.tollTax ||
      draft.extraKmRate !== saved.extraKmRate ||
      draft.extraHourRate !== saved.extraHourRate ||
      draft.gstPercent !== saved.gstPercent ||
      draft.isActive !== saved.isActive
    );
  };

  const handleSaveRule = async (vt: Vehicle, cat: RideCategory) => {
    if (!token) return;
    const key = `${vt.id}__${cat}`;
    const draft = drafts[key];
    if (!draft) return;

    setSavingId(key);
    setMessage(null);
    try {
      const savedExisting = fareRules.find(
        (r) => r.vehicleTypeId === vt.id && r.rideCategory === cat
      );
      const payload: Partial<FareRule> = {
        vehicleTypeId: vt.id,
        rideCategory: cat,
        billingMode: draft.billingMode,
        baseFare: Number(draft.baseFare) || 0,
        perKmRate: Number(draft.perKmRate) || 0,
        perHourRate: Number(draft.perHourRate) || 0,
        minKm: Math.round(Number(draft.minKm) || 0),
        minHours: Math.max(1, Math.round(Number(draft.minHours) || 1)),
        driverAllowance: Number(draft.driverAllowance) || 0,
        nightCharge: Number(draft.nightCharge) || 0,
        tollTax: Number(draft.tollTax) || 0,
        extraKmRate: Number(draft.extraKmRate) || 0,
        extraHourRate: Number(draft.extraHourRate) || 0,
        gstPercent: Math.max(0, Math.min(50, Number(draft.gstPercent) || 0)),
        isActive: draft.isActive,
      };

      const res = savedExisting
        ? await adminApi.updateFareRule(token, savedExisting.id, payload)
        : await adminApi.upsertFareRule(token, payload);

      setFareRules((prev) => {
        const exists = prev.some((r) => r.id === res.fareRule.id);
        return exists
          ? prev.map((r) => (r.id === res.fareRule.id ? res.fareRule : r))
          : [...prev, res.fareRule];
      });
      setDrafts((prev) => ({ ...prev, [key]: { ...res.fareRule } }));
      setMessage({
        type: 'ok',
        text: `Saved ${CATEGORY_META[cat].label} fare tariff for ${vt.name}. Customer bookings updated live.`,
      });
      await refreshDynamicData();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else {
        setMessage({
          type: 'err',
          text: err instanceof Error ? err.message : 'Failed to save fare rule',
        });
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleResetDefault = (vt: Vehicle, cat: RideCategory) => {
    const def = buildDefaultFareRule(vt, cat);
    const key = `${vt.id}__${cat}`;
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...def,
        id: prev[key]?.id || def.id,
      },
    }));
  };

  const simVehicle = useMemo(
    () => vehicleTypes.find((v) => v.id === simVehicleId) || vehicleTypes[0],
    [vehicleTypes, simVehicleId]
  );

  const simResult = useMemo(() => {
    if (!simVehicle) return null;
    const key = `${simVehicle.id}__${activeCategory}`;
    const rule = drafts[key] || buildDefaultFareRule(simVehicle, activeCategory);
    return calculateDynamicFare({
      vehicle: simVehicle,
      rule,
      category: activeCategory,
      tripType: simTripType,
      distanceKm: simKm,
      hours: simHours,
      pickupTime: simTime,
    });
  }, [simVehicle, activeCategory, drafts, simTripType, simKm, simHours, simTime]);

  const activeMeta = CATEGORY_META[activeCategory];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display flex items-center gap-2">
            <Calculator className="w-6 h-6 text-amber-500" />
            <span>Fare Calculation Configuration</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Set dynamic KM &amp; Hourly tariffs for Outstation, and Hourly rates for Local &amp; Airport rides
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-1.5">
            {message.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{message.text}</span>
          </span>
          <button type="button" onClick={() => setMessage(null)} className="underline text-[11px] ml-2">
            Close
          </button>
        </div>
      )}

      {/* Ride Category Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(['outstation', 'local', 'airport'] as RideCategory[]).map((cat) => {
          const meta = CATEGORY_META[cat];
          const Icon = meta.icon;
          const isSelected = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategorySwitch(cat)}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                isSelected
                  ? 'border-amber-500 bg-white shadow-md ring-2 ring-amber-500/20'
                  : 'border-slate-200 bg-white/70 hover:bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    isSelected ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                    isSelected
                      ? 'bg-slate-900 text-amber-400'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {meta.shortTag}
                </span>
              </div>
              <div className="text-sm font-extrabold text-slate-900">{meta.label} Rides</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {cat === 'outstation'
                  ? 'Distance (KM) tariff'
                  : cat === 'local'
                  ? 'Hourly disposal tariff'
                  : 'Airport hourly tariff'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Category Explanation Banner */}
      <div className="p-4 rounded-2xl bg-slate-900 text-slate-200 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {activeMeta.label} Rule Engine · {activeMeta.shortTag}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
            {activeMeta.description}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Vehicle Type Tariff Forms (Left 8 cols) */}
        <div className="xl:col-span-8 space-y-4">
          {loading ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-slate-200">
              Loading vehicle tariff configurations...
            </div>
          ) : vehicleTypes.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-slate-200">
              No vehicle types found. Create a vehicle type first in Vehicle Types &amp; Fleet.
            </div>
          ) : (
            vehicleTypes.map((vt) => {
              const key = `${vt.id}__${activeCategory}`;
              const rule = drafts[key] || buildDefaultFareRule(vt, activeCategory);
              const dirty = isDirty(vt.id, activeCategory);
              const saving = savingId === key;
              const isKmAndHours = rule.billingMode === 'km_and_hours';

              return (
                <div
                  key={vt.id}
                  className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs space-y-4 transition-all ${
                    dirty ? 'border-amber-400 ring-1 ring-amber-400/30' : 'border-slate-200'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={vt.image}
                        alt={vt.name}
                        className="w-12 h-9 object-cover rounded-lg border border-slate-200 shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-extrabold text-slate-900">{vt.name}</h3>
                          {dirty && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                              Unsaved changes
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">{vt.models}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={rule.billingMode}
                        disabled={activeCategory === 'outstation'}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            billingMode: e.target.value as FareBillingMode,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500"
                      >
                        <option value="km_and_hours">Per KM / Standard</option>
                        <option value="hours">Hourly Billing Only</option>
                      </select>

                      <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rule.isActive}
                          onChange={(e) =>
                            updateRuleField(vt.id, activeCategory, { isActive: e.target.checked })
                          }
                          className="rounded text-amber-500"
                        />
                        <span>Active</span>
                      </label>
                    </div>
                  </div>

                  {/* Rate Inputs Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Base Fare (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={rule.baseFare}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            baseFare: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Per KM Rate (₹)
                        {!isKmAndHours && (
                          <span className="text-[10px] font-normal text-slate-400"> (opt)</span>
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={rule.perKmRate}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            perKmRate: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`w-full px-2.5 py-2 rounded-xl border font-bold tabular-nums focus:outline-none focus:border-amber-500 ${
                          isKmAndHours
                            ? 'border-amber-300 bg-amber-50/40 text-slate-900 focus:bg-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 focus:bg-white'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Per Hour Rate (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={rule.perHourRate}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            perHourRate: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-amber-300 bg-amber-50/40 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Min KM
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={rule.minKm}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            minKm: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Min Hours
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={rule.minHours}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            minHours: Math.max(1, Math.round(Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Driver Allowance (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={rule.driverAllowance}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            driverAllowance: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Night Charge (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={rule.nightCharge}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            nightCharge: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    {activeCategory === 'outstation' && <div>
                      <label className="block font-bold text-slate-600 mb-1">Toll Tax (₹)</label>
                      <input type="number" min={0} value={rule.tollTax ?? 0}
                        onChange={(e) => updateRuleField(vt.id, activeCategory, { tollTax: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900" />
                    </div>}
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Extra KM Rate (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={rule.extraKmRate}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            extraKmRate: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Extra Hr Rate (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={rule.extraHourRate}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            extraHourRate: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        GST (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step="0.5"
                        value={rule.gstPercent}
                        onChange={(e) =>
                          updateRuleField(vt.id, activeCategory, {
                            gstPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleResetDefault(vt, activeCategory)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Load Defaults</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveRule(vt, activeCategory)}
                      disabled={saving}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? 'Saving...' : `Save ${vt.name} ${activeMeta.label} Tariff`}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Live Fare Preview Calculator (Right 4 cols) */}
        <div className="xl:col-span-4 xl:sticky xl:top-20">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <div className="text-[10px] uppercase tracking-wider font-extrabold text-amber-600">
                Real-Time Verification
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                Live Customer Fare Calculator
              </h2>
              <p className="text-[11px] text-slate-500">
                Test how your {activeMeta.label} rates compute live customer totals
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Vehicle Category</label>
                <select
                  value={simVehicle?.id || ''}
                  onChange={(e) => setSimVehicleId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:outline-none focus:border-amber-500"
                >
                  {vehicleTypes.map((vt) => (
                    <option key={vt.id} value={vt.id}>
                      {vt.name}
                    </option>
                  ))}
                </select>
              </div>

              {activeCategory === 'outstation' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Trip Type</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSimTripType('one-way')}
                      className={`py-2 px-3 rounded-xl font-bold border cursor-pointer ${
                        simTripType === 'one-way'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      One Way
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimTripType('round-trip')}
                      className={`py-2 px-3 rounded-xl font-bold border cursor-pointer ${
                        simTripType === 'round-trip'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      Round Trip (2× Allow.)
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pickup time</label>
                  <input type="time" value={simTime} onChange={(e) => setSimTime(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Distance (KM)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={simKm}
                    onChange={(e) => setSimKm(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Duration (Hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={simHours}
                    onChange={(e) => setSimHours(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 tabular-nums focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            {simResult && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-500 pb-1.5 border-b border-slate-200">
                  <span className="font-bold text-slate-800">Fare Breakdown</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                    {activeCategory === 'outstation' ? 'Per KM' : simResult.billingMode === 'km_and_hours' ? 'KM + Hours' : 'Hourly'}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600">
                  <span>Base Fare</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    ₹{simResult.baseFare.toLocaleString('en-IN')}
                  </span>
                </div>

                {(simResult.distanceCharge ?? 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      Distance ({simResult.billableKm} km × ₹{simResult.perKmRateApplied}/km)
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      ₹{(simResult.distanceCharge ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {(simResult.hourlyCharge ?? 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      Hourly ({simResult.billableHours} hrs × ₹{simResult.perHourRateApplied}/hr)
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      ₹{(simResult.hourlyCharge ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-slate-600">
                  <span>Driver Allowance</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    ₹{simResult.driverAllowance.toLocaleString('en-IN')}
                  </span>
                </div>

                {(simResult.nightCharge ?? 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Night Charge</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      ₹{(simResult.nightCharge ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                {(simResult.tollTax ?? 0) > 0 && <div className="flex items-center justify-between"><span>Toll Tax</span><span>₹{simResult.tollTax?.toLocaleString('en-IN')}</span></div>}

                <div className="flex justify-between text-slate-600">
                  <span>GST ({simResult.gstPercentApplied ?? 5}%)</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    ₹{simResult.gstAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 text-sm">Customer Total</span>
                  <span className="text-xl font-black text-slate-950 tabular-nums">
                    ₹{simResult.totalFare.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

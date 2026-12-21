import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  Eye,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  X,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError } from '../services/adminApi';
import { CityItem, DriverApprovalStatus, DriverDocumentKind, DriverRecord, Vehicle } from '../../types';
import { CAR_PHOTOS, DRIVER_DOCUMENTS, readDriverDocuments } from '../../utils/driverDocuments';

interface DriverFormState {
  fullName: string;
  mobile: string;
  email: string;
  password: string;
  dlNumber: string;
  vehicleCategory: string;
  vehicleRegNumber: string;
  city: string;
  address: string;
  experienceYears: number;
  approvalStatus: DriverApprovalStatus;
  badgeNumber: string;
  statusNote: string;
}

const EMPTY_FORM: DriverFormState = {
  fullName: '',
  mobile: '',
  email: '',
  password: '',
  dlNumber: '',
  vehicleCategory: 'sedan',
  vehicleRegNumber: '',
  city: '',
  address: '',
  experienceYears: 3,
  approvalStatus: 'pending',
  badgeNumber: '',
  statusNote: '',
};

export const AdminDriversPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const [drivers, setDrivers] = useState<DriverRecord[]>([]);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [vehicleTypes, setVehicleTypes] = useState<Vehicle[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | DriverApprovalStatus>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingDriver, setEditingDriver] = useState<DriverRecord | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [form, setForm] = useState<DriverFormState>(EMPTY_FORM);
  const [files, setFiles] = useState<Partial<Record<DriverDocumentKind, File>>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [drvRes, cityRes, vtRes] = await Promise.allSettled([
        adminApi.getDrivers(token, { status: statusFilter, q: search }),
        adminApi.getCities(token),
        adminApi.getVehicleTypes(token),
      ]);
      const results = [drvRes, cityRes, vtRes];
      if (results.some((result) => result.status === 'rejected' && result.reason instanceof AdminAuthError)) {
        logout();
        return;
      }
      setDrivers(drvRes.status === 'fulfilled' ? drvRes.value.drivers : []);
      if (cityRes.status === 'fulfilled') setCities(cityRes.value.cities);
      if (vtRes.status === 'fulfilled') setVehicleTypes(vtRes.value.vehicleTypes);
      const failures = results.flatMap((result, index) => result.status === 'rejected'
        ? [`${['Drivers', 'Cities', 'Vehicle types'][index]}: ${result.reason instanceof Error ? result.reason.message : 'Load failed'}`]
        : []);
      setMessage(failures.length ? { type: 'err', text: failures.join(' ') } : null);
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Load failed' });
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, search, logout]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setEditingDriver(null);
    setFiles({});
    setFormError('');
    setForm({
      ...EMPTY_FORM,
      city: cities[0]?.name || '',
      vehicleCategory: vehicleTypes[0]?.slug || 'sedan',
    });
    setShowFormModal(true);
  };

  const openEditModal = (drv: DriverRecord) => {
    setEditingDriver(drv);
    setFiles({});
    setFormError('');
    setForm({
      fullName: drv.fullName,
      mobile: drv.mobile,
      email: drv.email,
      password: '',
      dlNumber: drv.dlNumber,
      vehicleCategory: drv.vehicleCategory,
      vehicleRegNumber: drv.vehicleRegNumber,
      city: drv.city,
      address: drv.address,
      experienceYears: drv.experienceYears,
      approvalStatus: drv.approvalStatus,
      badgeNumber: drv.badgeNumber,
      statusNote: drv.statusNote || '',
    });
    setShowFormModal(true);
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setMessage(null);
    setFormError('');
    try {
      if (editingDriver) {
        await adminApi.updateDriver(token, editingDriver.id, {
          fullName: form.fullName,
          mobile: form.mobile,
          email: form.email,
          dlNumber: form.dlNumber,
          vehicleCategory: form.vehicleCategory,
          vehicleRegNumber: form.vehicleRegNumber,
          city: form.city,
          address: form.address,
          experienceYears: form.experienceYears,
          approvalStatus: form.approvalStatus,
          badgeNumber: form.badgeNumber,
          statusNote: form.statusNote,
          ...(form.password.trim().length >= 6 ? { password: form.password.trim() } : {}),
        });
        setMessage({ type: 'ok', text: `Driver ${form.fullName} updated successfully.` });
      } else {
        if (DRIVER_DOCUMENTS.some((item) => item.required && !files[item.kind])) {
          throw new Error('Upload driver photo, driving licence, Aadhaar, vehicle RC and insurance.');
        }
        const documents = await readDriverDocuments(files);
        await adminApi.createDriver(token, {
          fullName: form.fullName,
          mobile: form.mobile,
          email: form.email,
          password: form.password,
          dlNumber: form.dlNumber,
          vehicleCategory: form.vehicleCategory,
          vehicleRegNumber: form.vehicleRegNumber,
          city: form.city,
          address: form.address,
          experienceYears: form.experienceYears,
          approvalStatus: form.approvalStatus,
          badgeNumber: form.badgeNumber,
          statusNote: form.statusNote,
          documents,
        });
        setMessage({ type: 'ok', text: `New driver ${form.fullName} created.` });
      }
      setShowFormModal(false);
      await loadAll();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (drv: DriverRecord, nextStatus: DriverApprovalStatus) => {
    if (!token) return;
    const statusNote =
      nextStatus === 'approved'
        ? 'Approved by MaariGadi Admin. Driver login and portal unlocked.'
        : nextStatus === 'declined'
        ? 'Declined by Admin during document compliance verification.'
        : nextStatus === 'blocked'
        ? 'Driver blocked by Admin.'
        : 'Moved to pending review queue.';
    try {
      await adminApi.updateDriverStatus(token, drv.id, {
        approvalStatus: nextStatus,
        statusNote,
      });
      setMessage({
        type: 'ok',
        text: `${drv.fullName} marked as ${nextStatus.toUpperCase()}.`,
      });
      await loadAll();
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  const handleDelete = async (drv: DriverRecord) => {
    if (!token) return;
    try {
      await adminApi.deleteDriver(token, drv.id);
      setMessage({ type: 'ok', text: `Driver ${drv.fullName} removed.` });
      await loadAll();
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
            Driver Registrations &amp; Fleet Roster
          </h1>
          <p className="text-xs text-slate-500">
            Approve or decline registered drivers, inspect documents, or create/update driver accounts
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Driver</span>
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

      {/* Filter Tabs + Search */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'pending', 'approved', 'declined', 'blocked'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition-colors cursor-pointer ${
                statusFilter === tab
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, plate, city..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Drivers Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading driver records...</div>
        ) : drivers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No drivers match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-bold">Driver</th>
                  <th className="py-3 px-4 font-bold">Vehicle &amp; DL</th>
                  <th className="py-3 px-4 font-bold">City</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {drivers.map((drv) => (
                  <tr key={drv.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <Link to={`/admin/drivers/${encodeURIComponent(drv.id)}`} className="font-bold text-slate-900 hover:text-amber-700 hover:underline">{drv.fullName}</Link>
                      <div className="text-[11px] font-mono text-slate-500">
                        +91 {drv.mobile} · {drv.id}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800 uppercase">
                        {drv.vehicleCategory} · <span className="font-mono">{drv.vehicleRegNumber}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">DL: {drv.dlNumber}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{drv.city}</td>
                    <td className="py-3 px-4">
                      {drv.approvalStatus === 'approved' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" /> Approved
                        </span>
                      )}
                      {drv.approvalStatus === 'pending' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                          <Clock className="w-3 h-3" /> Pending
                        </span>
                      )}
                      {drv.approvalStatus === 'declined' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          <XCircle className="w-3 h-3" /> Declined
                        </span>
                      )}
                      {drv.approvalStatus === 'blocked' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-white">Blocked</span>}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {drv.approvalStatus !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(drv, 'approved')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {drv.approvalStatus !== 'declined' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(drv, 'declined')}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] cursor-pointer"
                          >
                            Decline
                          </button>
                        )}
                        {drv.approvalStatus === 'approved' && <button type="button" onClick={() => handleStatusChange(drv, 'blocked')} className="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-bold text-[11px]">Block</button>}
                        <Link
                          to={`/admin/drivers/${encodeURIComponent(drv.id)}`}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="View Details"
                          aria-label={`View ${drv.fullName} details`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(drv)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-800 cursor-pointer"
                          title="Edit Driver"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(drv)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 cursor-pointer"
                          title="Delete Driver"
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

      {/* Create / Edit Driver Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-500" />
                <h3 className="text-lg font-extrabold text-slate-900">
                  {editingDriver ? `Update Driver (${editingDriver.id})` : 'Create New Driver'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDriver} className="space-y-4 text-xs">
              {formError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 font-semibold text-rose-700">{formError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    required
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">10-Digit Mobile *</label>
                  <input
                    required
                    type="tel"
                    maxLength={10}
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '') })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {editingDriver ? 'New Password (optional)' : 'Account Password (min 6 chars) *'}
                  </label>
                  <input
                    type="password"
                    required={!editingDriver}
                    minLength={editingDriver ? undefined : 6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingDriver ? 'Leave blank to keep existing' : 'Enter password'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">DL Number *</label>
                  <input
                    required
                    type="text"
                    value={form.dlNumber}
                    onChange={(e) => setForm({ ...form, dlNumber: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vehicle Plate Number *</label>
                  <input
                    required
                    type="text"
                    value={form.vehicleRegNumber}
                    onChange={(e) =>
                      setForm({ ...form, vehicleRegNumber: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vehicle Type</label>
                  <select
                    value={form.vehicleCategory}
                    onChange={(e) => setForm({ ...form, vehicleCategory: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  >
                    {vehicleTypes.map((vt) => (
                      <option key={vt.id} value={vt.slug || vt.category || vt.id}>
                        {vt.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Operating City</label>
                  <select
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Approval Status</label>
                  <select
                    value={form.approvalStatus}
                    onChange={(e) =>
                      setForm({ ...form, approvalStatus: e.target.value as DriverApprovalStatus })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending</option>
                    <option value="declined">Declined</option>
                    {editingDriver && <option value="blocked">Blocked</option>}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Experience (Years)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={form.experienceYears}
                    onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Garage / Address *</label>
                  <input
                    required
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {!editingDriver && <>
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-sm font-extrabold text-slate-900">Driver documents</h4>
                  <p className="mt-1 text-xs text-slate-500">All 5 documents are required. JPG or PNG for the driver photo; JPG, PNG or PDF for the others. Maximum 2 MB each.</p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {DRIVER_DOCUMENTS.map((item) => <label key={item.kind} className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-bold text-slate-700">
                      {item.label} *
                      <input type="file" accept={item.kind === 'profilePhoto' ? 'image/jpeg,image/png' : 'image/jpeg,image/png,application/pdf'} required onChange={(event) => setFiles((previous) => ({ ...previous, [item.kind]: event.target.files?.[0] }))} className="mt-2 block w-full text-xs font-normal" />
                    </label>)}
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-sm font-extrabold text-slate-900">Car photos <span className="font-normal text-slate-500">(optional)</span></h4>
                  <p className="mt-1 text-xs text-slate-500">Add up to 3 JPG or PNG photos, maximum 2 MB each.</p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {CAR_PHOTOS.map((item) => <label key={item.kind} className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-bold text-slate-700">
                      {item.label}
                      <input type="file" accept="image/jpeg,image/png" onChange={(event) => setFiles((previous) => ({ ...previous, [item.kind]: event.target.files?.[0] }))} className="mt-2 block w-full text-xs font-normal" />
                    </label>)}
                  </div>
                </div>
              </>}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingDriver ? 'Save Changes' : 'Create Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

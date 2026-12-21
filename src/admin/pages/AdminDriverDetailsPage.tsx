import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ExternalLink, FileText, ShieldCheck, XCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { DriverApprovalStatus, DriverDocumentKind, DriverRecord } from '../../types';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError } from '../services/adminApi';
import { CAR_PHOTOS } from '../../utils/driverDocuments';

const DOCUMENTS: { kind: DriverDocumentKind; label: string }[] = [
  { kind: 'profilePhoto', label: 'Profile photo' },
  { kind: 'drivingLicence', label: 'Driving licence' },
  { kind: 'aadhaar', label: 'Aadhaar card' },
  { kind: 'vehicleRc', label: 'Vehicle RC' },
  { kind: 'insurance', label: 'Insurance' },
];

const Detail: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 min-w-0">
    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
    <dd className="mt-1 text-sm font-semibold text-slate-900 break-words">{value || '—'}</dd>
  </div>
);

export const AdminDriverDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { token, logout } = useAdminAuth();
  const [driver, setDriver] = useState<DriverRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<DriverDocumentKind | null>(null);
  const [documentUrl, setDocumentUrl] = useState('');
  const [documentMime, setDocumentMime] = useState('');
  const [documentLoading, setDocumentLoading] = useState(false);
  const [documentError, setDocumentError] = useState('');
  const documentRequest = useRef(0);

  const loadDriver = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    setError('');
    try {
      const result = await adminApi.getDriver(token, id);
      setDriver(result.driver);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setError(err instanceof Error ? err.message : 'Could not load driver.');
    } finally {
      setLoading(false);
    }
  }, [id, token, logout]);

  useEffect(() => { void loadDriver(); }, [loadDriver]);
  useEffect(() => () => { if (documentUrl) URL.revokeObjectURL(documentUrl); }, [documentUrl]);
  useEffect(() => () => { documentRequest.current += 1; }, []);

  const viewDocument = async (kind: DriverDocumentKind) => {
    if (!token || !driver) return;
    const request = ++documentRequest.current;
    setSelectedDocument(kind);
    setDocumentUrl('');
    setDocumentMime('');
    setDocumentError('');
    setDocumentLoading(true);
    try {
      const blob = await adminApi.getDriverDocument(token, driver.id, kind);
      if (request !== documentRequest.current) return;
      if (!['image/jpeg', 'image/png', 'application/pdf'].includes(blob.type)) {
        throw new Error('This document format cannot be previewed.');
      }
      setDocumentMime(blob.type);
      setDocumentUrl(URL.createObjectURL(blob));
    } catch (err) {
      if (request !== documentRequest.current) return;
      if (err instanceof AdminAuthError) logout();
      else setDocumentError(err instanceof Error ? err.message : 'Could not open document.');
    } finally {
      if (request === documentRequest.current) setDocumentLoading(false);
    }
  };

  const changeStatus = async (status: DriverApprovalStatus) => {
    if (!token || !driver) return;
    setSavingStatus(true);
    setError('');
    const statusNote = status === 'approved'
      ? 'Approved by MaariGadi Admin. Driver login and portal unlocked.'
      : status === 'declined'
        ? 'Declined by Admin during document compliance verification.'
        : status === 'blocked'
          ? 'Driver blocked by Admin.'
          : 'Moved to pending review queue.';
    try {
      const result = await adminApi.updateDriverStatus(token, driver.id, { approvalStatus: status, statusNote });
      setDriver(result.driver);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else setError(err instanceof Error ? err.message : 'Could not update driver.');
    } finally {
      setSavingStatus(false);
    }
  };

  if (loading) return <div className="rounded-2xl bg-white border border-slate-200 p-8 text-slate-500">Loading driver details...</div>;
  if (!driver) return (
    <div className="space-y-4">
      <Link to="/admin/drivers" className="inline-flex items-center gap-2 text-sm font-bold text-slate-700 hover:text-slate-950"><ArrowLeft className="w-4 h-4" /> Back to drivers</Link>
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-rose-700">{error || 'Driver not found.'}</div>
    </div>
  );

  const selectedLabel = [...DOCUMENTS, ...CAR_PHOTOS].find(({ kind }) => kind === selectedDocument)?.label;
  const uploadedCount = DOCUMENTS.filter(({ kind }) => driver.documentsUploaded?.[kind]).length;

  return (
    <div className="space-y-6">
      <Link to="/admin/drivers" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-slate-950"><ArrowLeft className="w-4 h-4" /> Back to drivers</Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-mono font-bold text-slate-500 break-all">{driver.id}</p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-950 font-display">{driver.fullName}</h1>
            <p className="mt-1 text-sm text-slate-600">+91 {driver.mobile}{driver.email ? ` · ${driver.email}` : ''}</p>
          </div>
          <span className={`self-start rounded-full px-3 py-1.5 text-xs font-extrabold capitalize ${driver.approvalStatus === 'approved' ? 'bg-emerald-100 text-emerald-800' : driver.approvalStatus === 'pending' ? 'bg-amber-100 text-amber-900' : driver.approvalStatus === 'declined' ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-800'}`}>{driver.approvalStatus}</span>
        </div>
        {driver.statusNote && <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">{driver.statusNote}</p>}
        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {driver.approvalStatus !== 'approved' && <button type="button" disabled={savingStatus} onClick={() => void changeStatus('approved')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"><CheckCircle2 className="w-4 h-4" /> Approve Driver</button>}
          {driver.approvalStatus !== 'declined' && <button type="button" disabled={savingStatus} onClick={() => void changeStatus('declined')} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"><XCircle className="w-4 h-4" /> Decline Driver</button>}
          {driver.approvalStatus === 'approved' && <button type="button" disabled={savingStatus} onClick={() => void changeStatus('blocked')} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50">Block Driver</button>}
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs">
        <h2 className="mb-4 text-lg font-extrabold text-slate-900">Driver & vehicle details</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Driving licence number" value={driver.dlNumber} />
          <Detail label="Vehicle plate" value={driver.vehicleRegNumber} />
          <Detail label="Vehicle category" value={driver.vehicleCategory.toUpperCase()} />
          <Detail label="Operating city" value={driver.city} />
          <Detail label="Badge number" value={driver.badgeNumber || 'Pending'} />
          <Detail label="Experience" value={`${driver.experienceYears} years`} />
          <Detail label="Rating" value={driver.rating ? driver.rating.toFixed(1) : 'No ratings yet'} />
          <Detail label="Availability" value={driver.isAvailable ? 'Online' : 'Offline'} />
          <Detail label="Applied" value={driver.appliedAt ? new Date(driver.appliedAt).toLocaleString() : '—'} />
          <div className="sm:col-span-2 lg:col-span-3"><Detail label="Garage / residential address" value={driver.address} /></div>
        </dl>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-lg font-extrabold text-slate-900">Submitted documents</h2><p className="text-sm text-slate-500">Select an uploaded document to view it below.</p></div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{uploadedCount} of {DOCUMENTS.length} uploaded</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DOCUMENTS.map(({ kind, label }) => {
            const uploaded = Boolean(driver.documentsUploaded?.[kind]);
            return <div key={kind} className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3"><FileText className={`h-5 w-5 shrink-0 ${uploaded ? 'text-emerald-600' : 'text-slate-400'}`} /><div><p className="text-sm font-bold text-slate-900">{label}</p><p className={`text-xs ${uploaded ? 'text-emerald-700' : 'text-slate-500'}`}>{uploaded ? 'Uploaded' : 'Missing'}</p></div></div>
              {uploaded && <button type="button" onClick={() => void viewDocument(kind)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-amber-400">View</button>}
            </div>;
          })}
        </div>

        <h3 className="mb-3 mt-6 text-sm font-extrabold text-slate-900">Car photos</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAR_PHOTOS.map(({ kind, label }) => {
            const uploaded = Boolean(driver.documentsUploaded?.[kind]);
            return <div key={kind} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div><p className="text-sm font-bold text-slate-900">{label}</p><p className={`text-xs ${uploaded ? 'text-emerald-700' : 'text-slate-500'}`}>{uploaded ? 'Uploaded' : 'Not added'}</p></div>
              {uploaded && <button type="button" onClick={() => void viewDocument(kind)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-amber-400">View</button>}
            </div>;
          })}
        </div>

        {selectedDocument && <div className="mt-6 rounded-xl border border-slate-200 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h3 className="text-sm font-extrabold text-slate-900">{selectedLabel} preview</h3>
            {documentUrl && <a href={documentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-slate-950"><ExternalLink className="w-3.5 h-3.5" /> Open full size</a>}
          </div>
          {documentLoading && <p className="p-6 text-sm text-slate-500">Loading document...</p>}
          {documentError && <p role="alert" className="p-6 text-sm text-rose-700">{documentError}</p>}
          {documentUrl && (documentMime === 'application/pdf'
            ? <iframe title={`${selectedLabel} document`} src={documentUrl} className="h-[70vh] min-h-96 w-full bg-white" />
            : <div className="flex justify-center bg-slate-100 p-4"><img src={documentUrl} alt={`${selectedLabel} document`} className="max-h-[70vh] max-w-full object-contain" /></div>)}
        </div>}
      </section>
      <p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="w-4 h-4" /> Documents are available only to signed-in admins.</p>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut, UserRound } from 'lucide-react';
import { useDriver } from '../../context/DriverContext';
import { DriverDocumentKind, DriverReview } from '../../types';
import { DRIVER_DOCUMENTS, readDriverDocuments } from '../../utils/driverDocuments';
import { publicApi } from '../../services/api';

export const DriverProfilePage: React.FC = () => {
  const { driver, driverToken, logout, refreshDriverProfile } = useDriver();
  const navigate = useNavigate();
  const [files, setFiles] = useState<Partial<Record<DriverDocumentKind, File>>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState<DriverReview[]>([]);
  useEffect(() => { if (driverToken) publicApi.getDriverReviews(driverToken).then((result) => setReviews(result.reviews)).catch(() => {}); }, [driverToken]);
  if (!driver) return <p className="text-slate-400">Loading driver profile...</p>;
  const upload = async () => {
    if (!driverToken) return;
    setBusy(true); setMessage('');
    try { await publicApi.uploadDriverDocuments(driverToken, await readDriverDocuments(files)); await refreshDriverProfile(); setMessage('Documents uploaded for admin review.'); setFiles({}); }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Upload failed.'); }
    finally { setBusy(false); }
  };
  const openDocument = async (kind: DriverDocumentKind) => {
    if (!driverToken) return;
    try {
      const blob = await publicApi.getDriverDocument(driverToken, kind);
      if (window.AndroidDriver) {
        const reader = new FileReader();
        reader.onload = () => window.AndroidDriver?.openDocument(String(reader.result), blob.type);
        reader.onerror = () => setMessage('Could not open document.');
        reader.readAsDataURL(blob);
      } else {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Could not open document.'); }
  };
  const details = [
    ['Mobile', driver.mobile], ['Email', driver.email || 'Not provided'], ['City', driver.city],
    ['Driving licence', driver.dlNumber], ['Vehicle category', driver.vehicleCategory],
    ['Vehicle registration', driver.vehicleRegNumber], ['Experience', `${driver.experienceYears} years`],
    ['Approval', driver.approvalStatus], ['Status note', driver.statusNote || 'None'],
    ['Customer rating', driver.rating ? `${driver.rating} / 5` : 'No reviews yet'],
  ];
  return <div className="max-w-xl space-y-5"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">Your account</p><h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Driver profile</h1></div><div className="rounded-3xl border border-white/10 bg-[#142238] p-5"><div className="flex items-center gap-3"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300"><UserRound className="h-6 w-6" /></span><div className="min-w-0"><h2 className="truncate text-lg font-bold text-white">{driver.fullName}</h2><p className="break-all text-xs text-slate-400">{driver.id} · {driver.badgeNumber || 'Badge pending'}</p></div></div><dl className="mt-5 space-y-3">{details.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-t border-white/10 pt-3 text-sm"><dt className="shrink-0 text-slate-400">{label}</dt><dd className="min-w-0 break-words text-right">{value}</dd></div>)}</dl></div>
    <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 space-y-3"><h2 className="text-lg font-bold">Documents</h2><p className="text-xs text-slate-400">New uploads move an approved account back to admin review. JPG, PNG or PDF, up to 2 MB.</p>{DRIVER_DOCUMENTS.map((item) => <div key={item.kind} className="rounded-xl border border-slate-800 p-3"><div className="flex justify-between gap-2 text-sm"><span>{item.label} {item.required && '*'}</span>{driver.documentsUploaded[item.kind] && <button type="button" onClick={() => openDocument(item.kind)} className="text-amber-400">View uploaded</button>}</div><p className="text-xs text-slate-400">{driver.documentsUploaded[item.kind] ? 'Uploaded' : 'Missing'}</p><input type="file" accept={item.kind === 'profilePhoto' ? 'image/png,image/jpeg' : 'image/png,image/jpeg,application/pdf'} onChange={(event) => setFiles((old) => ({ ...old, [item.kind]: event.target.files?.[0] }))} className="mt-2 block w-full text-xs" /></div>)}{message && <p role="status" className="text-sm text-amber-300">{message}</p>}<button type="button" disabled={busy || !Object.values(files).some(Boolean)} onClick={upload} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">{busy ? 'Uploading...' : 'Upload selected files'}</button></section>
    <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 space-y-3"><h2 className="text-lg font-bold">Customer reviews</h2>{reviews.length ? reviews.map((item) => <div key={item.bookingId} className="border-t border-slate-800 pt-3 text-sm"><strong className="text-amber-400">{item.rating} / 5</strong><span className="ml-2 text-slate-400">#{item.bookingId} · {new Date(item.reviewedAt).toLocaleDateString('en-IN')}</span>{item.review && <p className="mt-1">{item.review}</p>}</div>) : <p className="text-sm text-slate-400">No customer reviews yet.</p>}</section>
    <div className="grid gap-2 sm:grid-cols-2"><Link to="/" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-bold text-white"><ExternalLink className="h-4 w-4" />Customer site</Link><button onClick={() => { logout(); navigate('/driver/login'); }} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-rose-500/10 px-4 text-sm font-bold text-rose-300"><LogOut className="h-4 w-4" />Sign out</button></div></div>;
};

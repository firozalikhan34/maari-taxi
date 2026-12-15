import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBooking } from '../../context/BookingContext';
import { DriverDocumentKind } from '../../types';
import { DRIVER_DOCUMENTS, readDriverDocuments } from '../../utils/driverDocuments';
import { useWhatsAppOtp } from '../../hooks/useWhatsAppOtp';

export const DriverSignupPage: React.FC = () => {
  const { cities, vehicleTypes, submitDriverApplication } = useBooking();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', mobile: '', email: '', password: '', dlNumber: '', vehicleCategory: '', vehicleRegNumber: '', city: '', address: '', experienceYears: 0 });
  const [files, setFiles] = useState<Partial<Record<DriverDocumentKind, File>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const otp = useWhatsAppOtp(form.mobile, 'driver_register');
  const change = (key: keyof typeof form, value: string | number) => setForm((previous) => ({ ...previous, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (form.mobile.length !== 10 || form.password.length < 6 || !form.city || !form.vehicleCategory) throw new Error('Complete all fields and use a password of at least 6 characters.');
      if (DRIVER_DOCUMENTS.some((item) => item.required && !files[item.kind])) throw new Error('Upload your photo, licence, Aadhaar, RC and insurance documents.');
      const documents = await readDriverDocuments(files);
      const driver = await submitDriverApplication({ ...form, documents, whatsappOptIn, ...(otp.required ? { otpRequestId: otp.requestId, otpCode: otp.code } : {}) });
      navigate(`/driver/submitted?id=${encodeURIComponent(driver.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally { setBusy(false); }
  };
  const input = (label: string, key: keyof typeof form, type = 'text') => <label className="block text-sm">{label}<input type={type} value={form[key]} onChange={(event) => change(key, type === 'number' ? Number(event.target.value) : type === 'tel' ? event.target.value.replace(/\D/g, '') : event.target.value)} required={key !== 'email'} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2" /></label>;
  return <div className="max-w-2xl mx-auto space-y-5"><h1 className="text-2xl font-bold">Driver registration</h1><p className="text-sm text-slate-400">Upload your documents for admin verification. JPG, PNG or PDF, up to 450 KB each.</p>{error && <p role="alert" className="text-rose-400">{error}</p>}{otp.error && <p role="alert" className="text-rose-400">{otp.error}</p>}<form onSubmit={submit} className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-5 sm:grid-cols-2">
    {input('Full name', 'fullName')}{input('Mobile number', 'mobile', 'tel')}{input('Email', 'email', 'email')}{input('Password', 'password', 'password')}{input('Driving licence number', 'dlNumber')}{input('Vehicle registration number', 'vehicleRegNumber')}
    <label className="block text-sm">Vehicle category<select value={form.vehicleCategory} onChange={(event) => change('vehicleCategory', event.target.value)} required className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2"><option value="">Choose a category</option>{vehicleTypes.map((vehicle) => <option key={vehicle.id} value={vehicle.slug || vehicle.id}>{vehicle.name}</option>)}</select></label>
    <label className="block text-sm">City<select value={form.city} onChange={(event) => change('city', event.target.value)} required className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2"><option value="">Choose a city</option>{cities.map((city) => <option key={city.id} value={city.name}>{city.name}</option>)}</select></label>
    {input('Address', 'address')}{input('Years of experience', 'experienceYears', 'number')}
    <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2">{DRIVER_DOCUMENTS.map((item) => <label key={item.kind} className="block rounded-xl border border-slate-700 p-3 text-sm">{item.label}{item.required ? ' *' : ' (optional)'}<input type="file" accept={item.kind === 'profilePhoto' ? 'image/png,image/jpeg' : 'image/png,image/jpeg,application/pdf'} required={item.required} onChange={(event) => setFiles((old) => ({ ...old, [item.kind]: event.target.files?.[0] }))} className="mt-2 block w-full text-xs" /></label>)}</div>
    {otp.required && <div className="sm:col-span-2 space-y-3"><button type="button" disabled={otp.sending || form.mobile.length !== 10} onClick={() => void otp.send()} className="w-full rounded-xl border border-amber-500 px-4 py-2.5 text-sm font-bold text-amber-400 disabled:opacity-50">{otp.sending ? 'Sending...' : otp.requestId ? 'Resend WhatsApp OTP' : 'Verify mobile with WhatsApp OTP'}</button>{otp.requestId && <label className="block text-sm">6 digit WhatsApp code<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp.code} onChange={(event) => otp.setCode(event.target.value.replace(/\D/g, ''))} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2" /></label>}</div>}
    <label className="sm:col-span-2 flex items-start gap-2 text-xs text-slate-400"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-0.5" /><span>I agree to receive ride updates and service messages from MaariGadi on WhatsApp.</span></label>
    <div className="sm:col-span-2"><button disabled={busy || !cities.length || !vehicleTypes.length || !otp.ready} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Submitting...' : 'Submit application'}</button>{(!cities.length || !vehicleTypes.length) && <p className="mt-2 text-sm text-amber-400">Registration opens after admin configures cities and vehicles.</p>}</div>
  </form><Link to="/driver/login" className="inline-block text-sm text-amber-400">Back to sign in</Link></div>;
};

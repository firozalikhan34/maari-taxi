import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError, WhatsAppConfig } from '../services/adminApi';
import { CustomerRecord, DriverRecord } from '../../types';

export const AdminWhatsAppPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const [config, setConfig] = useState<WhatsAppConfig | null>(null);
  const [drivers, setDrivers] = useState<DriverRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [type, setType] = useState<'driver' | 'customer'>('driver');
  const [recipientId, setRecipientId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    Promise.all([adminApi.getWhatsAppConfig(token), adminApi.getDrivers(token), adminApi.getCustomers(token)])
      .then(([settings, driverList, customerList]) => {
        setConfig(settings); setDrivers(driverList.drivers); setCustomers(customerList.customers);
      })
      .catch((err) => { if (err instanceof AdminAuthError) logout(); else setError(err instanceof Error ? err.message : 'Could not load WhatsApp settings.'); });
  }, [token, logout]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;
    setBusy(true); setError(''); setResult('');
    try {
      const response = await adminApi.sendWhatsAppMessage(token, { recipientType: type, recipientId, message: message.trim() });
      setResult(`Meta accepted the message (ID: ${response.messageId}). Delivery is not yet confirmed.`);
      setMessage('');
    } catch (err) { if (err instanceof AdminAuthError) logout(); else setError(err instanceof Error ? err.message : 'Could not send message.'); }
    finally { setBusy(false); }
  };

  const recipients = type === 'driver' ? drivers.map((driver) => ({ id: driver.id, label: `${driver.fullName} · ${driver.mobile}` })) : customers.map((customer) => ({ id: customer.id, label: `${customer.name} · ${customer.phone}` }));

  return <div className="space-y-6 max-w-3xl">
    <div className="flex items-center gap-3"><div className="rounded-xl bg-amber-100 p-3 text-amber-800"><MessageCircle className="h-6 w-6" /></div><div><h1 className="text-2xl font-extrabold text-slate-950">WhatsApp Messages</h1><p className="text-sm text-slate-500">Send an approved Meta template to a driver or customer.</p></div></div>
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="font-bold text-slate-900">Connection status</h2>
      {!config ? <p className="mt-2 text-sm text-slate-500">Loading settings...</p> : <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <p>Meta connection: <strong className={config.configured ? 'text-emerald-700' : 'text-amber-700'}>{config.configured ? 'Configured' : 'Not configured'}</strong></p>
        <p>OTP login: <strong>{config.otpRequired ? 'Enabled' : 'Not enabled'}</strong></p>
        <p>OTP template: <strong>{config.templates.otp ? 'Set' : 'Missing'}</strong></p>
        <p>Ride confirmed template: <strong>{config.templates.rideConfirmed ? 'Set' : 'Missing'}</strong></p>
        <p>Ride completed template: <strong>{config.templates.rideCompleted ? 'Set' : 'Missing'}</strong></p>
        <p>Admin message template: <strong>{config.templates.adminMessage ? 'Set' : 'Missing'}</strong></p>
      </div>}
      <p className="mt-3 text-xs text-slate-500">Manage credentials and template names in <Link to="/admin/settings" className="font-bold text-amber-700 underline">Website Settings</Link>. A template marked Set still needs Meta approval.</p>
    </div>

    <form onSubmit={send} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="font-bold text-slate-900">Send custom update</h2>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {result && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{result}</p>}
      <label className="block text-sm font-semibold text-slate-700">Recipient type<select value={type} onChange={(event) => { setType(event.target.value as 'driver' | 'customer'); setRecipientId(''); }} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2.5"><option value="driver">Driver</option><option value="customer">Customer</option></select></label>
      <label className="block text-sm font-semibold text-slate-700">Recipient<select required value={recipientId} onChange={(event) => setRecipientId(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2.5"><option value="">Choose {type}</option>{recipients.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.label}</option>)}</select></label>
      <label className="block text-sm font-semibold text-slate-700">Message<textarea required maxLength={500} rows={5} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Enter the update for this person" className="mt-1 block w-full rounded-xl border border-slate-300 p-3" /></label>
      <p className="text-xs text-slate-500">This text is sent as a variable in your approved admin message template. Meta may reject text that does not fit the approved template.</p>
      <button disabled={busy || !config?.configured || !config.templates.adminMessage || !recipientId || !message.trim()} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"><Send className="h-4 w-4" />{busy ? 'Sending...' : 'Send WhatsApp message'}</button>
    </form>
  </div>;
};

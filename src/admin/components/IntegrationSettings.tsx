import React, { useEffect, useState } from 'react';
import { useAdminAuth } from '../context/AdminAuthContext';

const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

interface IntegrationConfig {
  google: { hasServerKey: boolean; hasEmbedKey: boolean };
  whatsapp: {
    hasAccessToken: boolean;
    phoneNumberId: string;
    apiVersion: string;
    language: string;
    otpTemplate: string;
    rideConfirmedTemplate: string;
    rideCompletedTemplate: string;
    adminMessageTemplate: string;
    otpEnabled: boolean;
  };
}

const inputClass = 'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none';
const initialWhatsApp: IntegrationConfig['whatsapp'] = {
  hasAccessToken: false, phoneNumberId: '', apiVersion: 'v27.0', language: 'en_US',
  otpTemplate: '', rideConfirmedTemplate: '', rideCompletedTemplate: '', adminMessageTemplate: '', otpEnabled: false,
};

export const IntegrationSettings: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const [config, setConfig] = useState<IntegrationConfig | null>(null);
  const [serverKey, setServerKey] = useState('');
  const [embedKey, setEmbedKey] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [whatsapp, setWhatsApp] = useState(initialWhatsApp);
  const [busy, setBusy] = useState<'google' | 'whatsapp' | ''>('');
  const [googleMessage, setGoogleMessage] = useState('');
  const [whatsappMessage, setWhatsAppMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`${base}/admin/integrations`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) { logout(); throw new Error('Admin session expired.'); }
        if (!response.ok) throw new Error('Could not load integration settings.');
        return response.json() as Promise<IntegrationConfig>;
      })
      .then((value) => { if (active) { setConfig(value); setWhatsApp(value.whatsapp); } })
      .catch((error) => { if (active) setGoogleMessage(error instanceof Error ? error.message : 'Could not load settings.'); });
    return () => { active = false; };
  }, [token, logout]);

  const save = async (section: 'google' | 'whatsapp', payload: object) => {
    if (!token) return;
    setBusy(section);
    const setMessage = section === 'google' ? setGoogleMessage : setWhatsAppMessage;
    setMessage('');
    try {
      const response = await fetch(`${base}/admin/integrations`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ [section]: payload }),
      });
      if (response.status === 401) { logout(); throw new Error('Admin session expired.'); }
      const value = await response.json();
      if (!response.ok) throw new Error(value.error || 'Could not save settings.');
      setConfig(value as IntegrationConfig);
      setWhatsApp((value as IntegrationConfig).whatsapp);
      if (section === 'google') { setServerKey(''); setEmbedKey(''); }
      else setAccessToken('');
      setMessage(`${section === 'google' ? 'Google Maps' : 'WhatsApp'} settings saved.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save settings.');
    } finally {
      setBusy('');
    }
  };

  const updateWhatsApp = <K extends keyof IntegrationConfig['whatsapp']>(key: K, value: IntegrationConfig['whatsapp'][K]) =>
    setWhatsApp((old) => ({ ...old, [key]: value }));

  return <div className="max-w-2xl space-y-6">
    <form onSubmit={(event) => { event.preventDefault(); void save('google', { serverKey, embedKey }); }} className="space-y-4 rounded-xl bg-white p-6">
      <div><h2 className="text-xl font-bold">Google Maps Settings</h2><p className="mt-1 text-sm text-slate-500">Used for address suggestions, trip distance and route preview.</p></div>
      {googleMessage && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">{googleMessage}</p>}
      <label className="block text-sm font-semibold">Server API key
        <input type="password" autoComplete="new-password" value={serverKey} onChange={(event) => setServerKey(event.target.value)} placeholder={config?.google.hasServerKey ? 'Saved — leave blank to keep' : 'Enter key for Places and Routes'} className={inputClass} />
      </label>
      <p className="text-xs text-slate-500">Enable Places API (New) and Routes API for this server key.</p>
      <label className="block text-sm font-semibold">Maps Embed key (driver route preview)
        <input type="password" autoComplete="new-password" value={embedKey} onChange={(event) => setEmbedKey(event.target.value)} placeholder={config?.google.hasEmbedKey ? 'Saved — leave blank to keep' : 'Enter browser key for Maps Embed API'} className={inputClass} />
      </label>
      <p className="text-xs text-slate-500">This browser key appears in the map URL. Restrict it to your website domain and Maps Embed API.</p>
      <button type="submit" disabled={!config || !!busy} className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50">{busy === 'google' ? 'Saving...' : 'Save Google Maps settings'}</button>
    </form>

    <form onSubmit={(event) => { event.preventDefault(); void save('whatsapp', { ...whatsapp, accessToken }); }} className="space-y-4 rounded-xl bg-white p-6">
      <div><h2 className="text-xl font-bold">WhatsApp Configuration</h2><p className="mt-1 text-sm text-slate-500">Meta Cloud API credentials and approved template names.</p></div>
      {whatsappMessage && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">{whatsappMessage}</p>}
      <label className="block text-sm font-semibold">Access token
        <input type="password" autoComplete="new-password" value={accessToken} onChange={(event) => setAccessToken(event.target.value)} placeholder={config?.whatsapp.hasAccessToken ? 'Saved — leave blank to keep' : 'Enter Meta access token'} className={inputClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Phone number ID<input value={whatsapp.phoneNumberId} onChange={(event) => updateWhatsApp('phoneNumberId', event.target.value)} className={inputClass} /></label>
        <label className="block text-sm font-semibold">API version<input value={whatsapp.apiVersion} onChange={(event) => updateWhatsApp('apiVersion', event.target.value)} className={inputClass} /></label>
        <label className="block text-sm font-semibold">Template language<input value={whatsapp.language} onChange={(event) => updateWhatsApp('language', event.target.value)} className={inputClass} /></label>
        <label className="block text-sm font-semibold">OTP template<input value={whatsapp.otpTemplate} onChange={(event) => updateWhatsApp('otpTemplate', event.target.value)} className={inputClass} /></label>
        <label className="block text-sm font-semibold">Ride confirmed template<input value={whatsapp.rideConfirmedTemplate} onChange={(event) => updateWhatsApp('rideConfirmedTemplate', event.target.value)} className={inputClass} /></label>
        <label className="block text-sm font-semibold">Ride completed template<input value={whatsapp.rideCompletedTemplate} onChange={(event) => updateWhatsApp('rideCompletedTemplate', event.target.value)} className={inputClass} /></label>
        <label className="block text-sm font-semibold sm:col-span-2">Admin message template<input value={whatsapp.adminMessageTemplate} onChange={(event) => updateWhatsApp('adminMessageTemplate', event.target.value)} className={inputClass} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={whatsapp.otpEnabled} onChange={(event) => updateWhatsApp('otpEnabled', event.target.checked)} />Enable WhatsApp OTP</label>
      <p className="text-xs text-slate-500">Enable OTP after the token, phone number ID and approved OTP template are ready.</p>
      <button type="submit" disabled={!config || !!busy} className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50">{busy === 'whatsapp' ? 'Saving...' : 'Save WhatsApp settings'}</button>
    </form>
  </div>;
};

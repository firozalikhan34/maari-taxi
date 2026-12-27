import React, { useEffect, useId, useRef, useState } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { useBooking } from '../../context/BookingContext';
import { publicApi } from '../../services/api';
import { firebaseClientConfigured } from '../../services/firebaseConfig';
import { hasVerifiedCustomerSession } from '../../services/customerSession';

type Method = 'whatsapp' | 'firebase';
type AuthConfig = Awaited<ReturnType<typeof publicApi.getAuthConfig>>;

export const CustomerAuthForm: React.FC<{ onComplete?: () => void }> = ({ onComplete }) => {
  const customerAndroid = import.meta.env.VITE_CUSTOMER_ANDROID === 'true';
  const { userProfile, loginUser, updateUserProfile } = useBooking();
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [configRetry, setConfigRetry] = useState(0);
  const [method, setMethod] = useState<Method>('whatsapp');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [requestId, setRequestId] = useState('');
  const [name, setName] = useState('');
  const [needsName, setNeedsName] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmation = useRef<ConfirmationResult | null>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  const captchaId = `customer-recaptcha-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    let active = true;
    setError('');
    publicApi.getAuthConfig().then((value) => {
      if (!active) return;
      setConfig(value);
      const androidFirebaseReady = import.meta.env.VITE_CUSTOMER_ANDROID === 'true'
        && value.firebaseAvailable && firebaseClientConfigured();
      setMethod(androidFirebaseReady || !value.whatsappAvailable ? 'firebase' : 'whatsapp');
    }).catch(() => { if (active) setError('Could not load phone verification settings.'); });
    return () => { active = false; verifier.current?.clear(); };
  }, [configRetry]);

  useEffect(() => {
    setCode(''); setRequestId(''); confirmation.current = null; setError('');
    verifier.current?.clear(); verifier.current = null;
  }, [phone, method]);

  const firebaseAvailable = Boolean(config?.firebaseAvailable && firebaseClientConfigured());
  const otpAvailable = Boolean(config?.whatsappAvailable || firebaseAvailable);
  const codeSent = method === 'whatsapp' ? Boolean(requestId) : Boolean(confirmation.current);

  const sendCode = async () => {
    if (phone.length !== 10) { setError('Enter a 10 digit mobile number.'); return; }
    setBusy(true); setError(''); setCode('');
    try {
      if (method === 'whatsapp') {
        const response = await publicApi.requestOtp({ phone, purpose: 'customer_login' });
        setRequestId(response.requestId);
      } else {
        verifier.current?.clear();
        const { sendFirebasePhoneCode } = await import('../../services/firebasePhone');
        const sent = await sendFirebasePhoneCode(phone, captchaId);
        verifier.current = sent.verifier;
        confirmation.current = sent.confirmation;
        setRequestId('firebase-sent');
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send OTP.'); }
    finally { setBusy(false); }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code) || !codeSent) return;
    setBusy(true); setError('');
    try {
      let result: { needsName: boolean };
      if (method === 'firebase') {
        const credential = await confirmation.current!.confirm(code);
        const firebaseIdToken = await credential.user.getIdToken();
        result = await loginUser(phone, '', { firebaseIdToken }, whatsappOptIn);
      } else {
        result = await loginUser(phone, '', { otpRequestId: requestId, otpCode: code }, whatsappOptIn);
      }
      if (result.needsName) setNeedsName(true);
      else onComplete?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Phone verification failed.'); }
    finally { setBusy(false); }
  };

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setError('');
    try {
      await updateUserProfile({ name: name.trim() });
      setNeedsName(false);
      onComplete?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save your name.'); }
    finally { setBusy(false); }
  };

  if (needsName || (userProfile.isLoggedIn && !userProfile.name && (!customerAndroid || hasVerifiedCustomerSession(userProfile.phone)))) return <form onSubmit={saveName} className="space-y-3">
    <p className="text-sm text-slate-700">Number verified. Add your name to finish your account.</p>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" required maxLength={150} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900" />
    <button disabled={busy} className="w-full rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Saving...' : 'Continue to booking'}</button>
  </form>;

  if (!config) return error ? <div className="space-y-3">
    <p role="alert" className="text-sm text-rose-700">{error}</p>
    <button type="button" onClick={() => setConfigRetry((value) => value + 1)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Retry</button>
  </div> : <p className="text-sm text-slate-600">Loading phone verification...</p>;

  if (!otpAvailable && (config.customerOtpRequired || customerAndroid)) return <p role="alert" className="text-sm text-rose-700">Mobile OTP is not available yet. Please contact support to enable Firebase SMS or WhatsApp verification.</p>;

  if (!otpAvailable) return <form onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await loginUser(phone, name.trim()); onComplete?.(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not sign in.'); }
    finally { setBusy(false); }
  }} className="space-y-3">
    <p className="text-xs text-amber-800">OTP is awaiting provider setup. Existing contact sign-in is still available.</p>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name (new customers)" maxLength={150} className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
    <input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))} placeholder="10 digit mobile number" required className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
    <button disabled={busy || phone.length !== 10} className="w-full rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-slate-950 disabled:opacity-50">Continue</button>
  </form>;

  return <div className="space-y-3">
    <p className="text-sm text-slate-700">Verify your mobile number before booking. Returning customers do not need to enter their name again.</p>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))} placeholder="10 digit mobile number" className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
    {config.whatsappAvailable && firebaseAvailable && <div className="grid grid-cols-2 gap-2" role="group" aria-label="OTP method">
      <button type="button" onClick={() => setMethod('whatsapp')} className={`rounded-xl border p-2 text-sm font-semibold ${method === 'whatsapp' ? 'border-amber-500 bg-amber-50' : 'border-slate-300'}`}>WhatsApp OTP</button>
      <button type="button" onClick={() => setMethod('firebase')} className={`rounded-xl border p-2 text-sm font-semibold ${method === 'firebase' ? 'border-amber-500 bg-amber-50' : 'border-slate-300'}`}>Firebase SMS OTP</button>
    </div>}
    {method === 'firebase' && <div id={captchaId} className="min-h-4" />}
    <button type="button" disabled={busy || phone.length !== 10} onClick={() => void sendCode()} className="w-full rounded-xl border border-amber-500 px-4 py-2.5 font-bold text-amber-800 disabled:opacity-50">{busy ? 'Please wait...' : codeSent ? 'Resend OTP' : `Send ${method === 'firebase' ? 'SMS' : 'WhatsApp'} OTP`}</button>
    {codeSent && <form onSubmit={verify} className="space-y-3">
      <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="6 digit OTP" aria-label="6 digit OTP" className="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
      <label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-0.5" /><span>I agree to receive ride and service updates on WhatsApp.</span></label>
      <button disabled={busy || !/^\d{6}$/.test(code)} className="w-full rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Verifying...' : 'Verify and continue'}</button>
    </form>}
  </div>;
};

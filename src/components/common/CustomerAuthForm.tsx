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
  const phoneInput = <label className="block space-y-2">
    <span className="block text-sm font-semibold text-slate-900">Mobile number</span>
    <span className="flex min-h-14 items-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 transition-colors focus-within:border-amber-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-amber-100">
      <span className="border-r border-slate-200 px-4 py-3.5 text-base font-bold text-slate-800">+91</span>
      <input type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))} placeholder="Enter 10-digit number" required className="min-w-0 flex-1 bg-transparent px-4 py-3.5 text-base font-semibold text-slate-950 caret-amber-600 outline-none placeholder:font-normal placeholder:text-slate-400" />
    </span>
  </label>;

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
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not send OTP.';
      setError(method === 'firebase' && /sms.*region|region.*enabled/i.test(message)
        ? 'SMS verification is unavailable in this region right now. Please contact support.'
        : message);
    }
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
    <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" required maxLength={150} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-950 caret-amber-600 placeholder:text-slate-400" />
    <button disabled={busy} className="w-full rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Saving...' : 'Continue to booking'}</button>
  </form>;

  if (!config) return error ? <div className="space-y-3">
    <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>
    <button type="button" onClick={() => setConfigRetry((value) => value + 1)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800">Try again</button>
  </div> : <p className="text-sm text-slate-600">Getting sign-in ready...</p>;

  if (!otpAvailable && (config.customerOtpRequired || customerAndroid)) return <p role="alert" className="text-sm text-rose-700">Mobile OTP is not available yet. Please contact support to enable Firebase SMS or WhatsApp verification.</p>;

  if (!otpAvailable) return <form onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await loginUser(phone, name.trim()); onComplete?.(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not sign in.'); }
    finally { setBusy(false); }
  }} className="space-y-3">
    <p className="text-xs text-amber-800">OTP is awaiting provider setup. Existing contact sign-in is still available.</p>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name (new customers)" maxLength={150} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-950 caret-amber-600 placeholder:text-slate-400" />
    {phoneInput}
    <button disabled={busy || phone.length !== 10} className="w-full rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-slate-950 disabled:opacity-50">Continue</button>
  </form>;

  return <div className="space-y-5">
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-5 text-rose-800">{error}</p>}
    {phoneInput}
    {!codeSent && <p className="text-xs leading-5 text-slate-500">We'll send a one-time code to verify your number.</p>}
    {config.whatsappAvailable && firebaseAvailable && <div className="grid grid-cols-2 gap-2" role="group" aria-label="OTP method">
      <button type="button" onClick={() => setMethod('whatsapp')} className={`rounded-xl border px-3 py-3 text-sm font-semibold text-slate-900 ${method === 'whatsapp' ? 'border-amber-500 bg-amber-50' : 'border-slate-200 bg-white'}`}>WhatsApp OTP</button>
      <button type="button" onClick={() => setMethod('firebase')} className={`rounded-xl border px-3 py-3 text-sm font-semibold text-slate-900 ${method === 'firebase' ? 'border-amber-500 bg-amber-50' : 'border-slate-200 bg-white'}`}>SMS OTP</button>
    </div>}
    {method === 'firebase' && <div id={captchaId} className="flex min-h-4 justify-center" />}
    {codeSent && <form onSubmit={verify} className="space-y-3">
      <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-800">Code sent to +91 {phone}</p>
      <label className="block space-y-2"><span className="block text-sm font-semibold text-slate-900">Verification code</span><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="Enter 6-digit code" className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-base font-semibold text-slate-950 caret-amber-600 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-100 placeholder:font-normal placeholder:text-slate-400" /></label>
      <label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-0.5" /><span>I agree to receive ride and service updates on WhatsApp.</span></label>
      <button disabled={busy || !/^\d{6}$/.test(code)} className="min-h-14 w-full rounded-2xl bg-amber-400 px-4 py-3 text-base font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition active:scale-[0.99] disabled:shadow-none disabled:opacity-50">{busy ? 'Verifying...' : 'Verify & continue'}</button>
    </form>}
    <button type="button" disabled={busy || phone.length !== 10} onClick={() => void sendCode()} className={codeSent ? 'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 disabled:opacity-50' : 'min-h-14 w-full rounded-2xl bg-amber-400 px-4 py-3 text-base font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition active:scale-[0.99] disabled:shadow-none disabled:opacity-50'}>{busy ? 'Please wait...' : codeSent ? 'Resend code' : `Send ${method === 'firebase' ? 'SMS' : 'WhatsApp'} code`}</button>
  </div>;
};

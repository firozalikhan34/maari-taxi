import React, { useEffect, useId, useRef, useState } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useDriver } from '../../context/DriverContext';
import { publicApi } from '../../services/api';
import { firebaseClientConfigured } from '../../services/firebaseConfig';
import { hasVerifiedDriverSession } from '../../services/driverSession';

type Method = 'whatsapp' | 'firebase';
type AuthConfig = Awaited<ReturnType<typeof publicApi.getAuthConfig>>;

export const DriverLoginPage: React.FC = () => {
  const isDriverAndroid = import.meta.env.VITE_DRIVER_ANDROID === 'true';
  const { login, driverToken } = useDriver();
  const navigate = useNavigate();
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [configRetry, setConfigRetry] = useState(0);
  const [method, setMethod] = useState<Method>('whatsapp');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [requestId, setRequestId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const confirmation = useRef<ConfirmationResult | null>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  const firebaseIdToken = useRef('');
  const captchaId = `driver-recaptcha-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    let active = true;
    setError('');
    publicApi.getAuthConfig().then((value) => {
      if (!active) return;
      setConfig(value);
      const androidFirebaseReady = isDriverAndroid && value.firebaseAvailable && firebaseClientConfigured();
      setMethod(androidFirebaseReady || !value.whatsappAvailable ? 'firebase' : 'whatsapp');
    }).catch(() => { if (active) setError('Could not load phone verification settings. Please retry.'); });
    return () => { active = false; verifier.current?.clear(); };
  }, [configRetry, isDriverAndroid]);

  useEffect(() => {
    setRequestId(''); setCode(''); setError('');
    confirmation.current = null;
    firebaseIdToken.current = '';
    verifier.current?.clear(); verifier.current = null;
  }, [mobile, method]);

  const firebaseAvailable = Boolean(config?.firebaseAvailable && firebaseClientConfigured());
  const otpRequired = isDriverAndroid || Boolean(config?.driverOtpRequired);
  const otpAvailable = Boolean(config?.whatsappAvailable || firebaseAvailable);
  const codeSent = method === 'whatsapp' ? Boolean(requestId) : Boolean(confirmation.current);

  const sendCode = async () => {
    if (mobile.length !== 10 || !password) { setError('Enter your mobile number and password first.'); return; }
    setBusy(true); setError(''); setCode('');
    try {
      if (method === 'whatsapp') {
        const response = await publicApi.requestOtp({ phone: mobile, purpose: 'driver_login', password });
        setRequestId(response.requestId);
      } else {
        verifier.current?.clear();
        const { sendFirebasePhoneCode } = await import('../../services/firebasePhone');
        const sent = await sendFirebasePhoneCode(mobile, captchaId);
        verifier.current = sent.verifier;
        confirmation.current = sent.confirmation;
        firebaseIdToken.current = '';
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send OTP.'); }
    finally { setBusy(false); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(''); setBusy(true);
    try {
      let verification: { otpRequestId?: string; otpCode?: string; firebaseIdToken?: string } = {};
      if (otpRequired && method === 'firebase') {
        if (!firebaseIdToken.current) {
          const credential = await confirmation.current!.confirm(code);
          firebaseIdToken.current = await credential.user.getIdToken();
        }
        verification = { firebaseIdToken: firebaseIdToken.current };
      } else if (otpRequired) {
        verification = { otpRequestId: requestId, otpCode: code };
      }
      const response = await publicApi.loginDriver({ mobile, password, whatsappOptIn, ...verification });
      if (isDriverAndroid && !hasVerifiedDriverSession(response.driverToken)) throw new Error('Phone verification was not confirmed. Please request a new code.');
      login(response.driver, response.driverToken);
      navigate('/driver/dashboard', { replace: isDriverAndroid });
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to sign in.'); }
    finally { setBusy(false); }
  };

  if (isDriverAndroid && hasVerifiedDriverSession(driverToken)) return <Navigate to="/driver/dashboard" replace />;

  return <div className="max-w-md mx-auto rounded-3xl border border-slate-800 bg-slate-950 p-6 space-y-5">
    <h1 className="text-2xl font-bold">Driver sign in</h1>
    {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
    {!config && error && <button type="button" onClick={() => setConfigRetry((value) => value + 1)} className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200">Retry</button>}
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm">Mobile number<input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} value={mobile} onChange={(event) => setMobile(event.target.value.replace(/\D/g, ''))} required className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2" /></label>
      <label className="block text-sm">Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2" /></label>
      {config && otpRequired && !otpAvailable && <p role="alert" className="text-sm text-rose-400">Mobile OTP is not available yet. Please contact support to enable Firebase SMS or WhatsApp verification.</p>}
      {config && otpRequired && otpAvailable && <div className="space-y-3">
        {config.whatsappAvailable && firebaseAvailable && <div className="grid grid-cols-2 gap-2" role="group" aria-label="OTP method">
          <button type="button" onClick={() => setMethod('whatsapp')} className={`rounded-xl border p-2 text-sm font-semibold ${method === 'whatsapp' ? 'border-amber-500 bg-slate-900 text-amber-400' : 'border-slate-700 text-slate-300'}`}>WhatsApp OTP</button>
          <button type="button" onClick={() => setMethod('firebase')} className={`rounded-xl border p-2 text-sm font-semibold ${method === 'firebase' ? 'border-amber-500 bg-slate-900 text-amber-400' : 'border-slate-700 text-slate-300'}`}>Firebase SMS OTP</button>
        </div>}
        {method === 'firebase' && <div id={captchaId} className="min-h-4" />}
        <button type="button" disabled={busy || mobile.length !== 10 || !password} onClick={() => void sendCode()} className="w-full rounded-xl border border-amber-500 px-4 py-2.5 text-sm font-bold text-amber-400 disabled:opacity-50">{busy ? 'Sending...' : codeSent ? 'Resend OTP' : `Send ${method === 'firebase' ? 'SMS' : 'WhatsApp'} OTP`}</button>
        {codeSent && <label className="block text-sm">6 digit {method === 'firebase' ? 'SMS' : 'WhatsApp'} code<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2" /></label>}
      </div>}
      <label className="flex items-start gap-2 text-xs text-slate-400"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-0.5" /><span>I agree to receive ride updates and service messages from MaariGadi on WhatsApp.</span></label>
      <button disabled={busy || !config || mobile.length !== 10 || (otpRequired && (!otpAvailable || !codeSent || !/^\d{6}$/.test(code)))} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Signing in...' : 'Sign in'}</button>
    </form>
    <p className="text-sm text-slate-400">New driver? <Link to="/driver/signup" className="text-amber-400">Register here</Link>.</p>
  </div>;
};

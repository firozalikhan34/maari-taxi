import React, { useEffect, useId, useRef, useState } from 'react';
import type { ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';
import { ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole, ShieldCheck, Smartphone } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useDriver } from '../../context/DriverContext';
import { publicApi } from '../../services/api';
import { firebaseClientConfigured } from '../../services/firebaseConfig';
import { hasActiveDriverSession } from '../../services/driverSession';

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
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const confirmation = useRef<ConfirmationResult | null>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  const firebaseIdToken = useRef('');
  const captchaId = `driver-recaptcha-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    let active = true;
    setConfig(null);
    setError('');
    publicApi.getAuthConfig().then((value) => {
      if (!active) return;
      setConfig(value);
      const firebaseReady = value.firebaseAvailable && firebaseClientConfigured();
      setMethod(firebaseReady && (isDriverAndroid || !value.whatsappAvailable) ? 'firebase' : 'whatsapp');
    }).catch(() => { if (active) setError('Could not load sign-in settings. Check your connection and try again.'); });
    return () => { active = false; verifier.current?.clear(); };
  }, [configRetry, isDriverAndroid]);

  useEffect(() => {
    setRequestId(''); setCode(''); setOtpSent(false); setError('');
    confirmation.current = null;
    firebaseIdToken.current = '';
    verifier.current?.clear(); verifier.current = null;
  }, [mobile, password, method]);

  const firebaseAvailable = Boolean(config?.firebaseAvailable && firebaseClientConfigured());
  const otpRequired = Boolean(config?.driverOtpRequired);
  const otpAvailable = Boolean(config?.whatsappAvailable || firebaseAvailable);
  const codeSent = otpSent;
  const methodAvailable = method === 'whatsapp' ? Boolean(config?.whatsappAvailable) : firebaseAvailable;

  const readableError = (err: unknown, fallback: string) => {
    const message = err instanceof Error ? err.message : fallback;
    if (/auth\/invalid-verification-code/i.test(message)) return 'The code is incorrect. Check the SMS and try again.';
    if (/auth\/code-expired|auth\/session-expired/i.test(message)) return 'This code has expired. Please request a new one.';
    if (/auth\/too-many-requests/i.test(message)) return 'Too many attempts. Please wait a while before trying again.';
    if (/auth\/network-request-failed/i.test(message)) return 'Network error. Check your internet connection and try again.';
    if (/auth\/invalid-phone-number/i.test(message)) return 'Enter a valid 10-digit mobile number.';
    return message;
  };

  const sendCode = async () => {
    if (mobile.length !== 10 || !password.trim()) { setError('Enter your 10-digit mobile number and password first.'); return; }
    if (!methodAvailable) { setError('Phone verification is unavailable right now. Please try again later.'); return; }
    setBusy(true); setError(''); setCode(''); setOtpSent(false);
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
      setOtpSent(true);
    } catch (err) { setError(readableError(err, 'Could not send the code.')); }
    finally { setBusy(false); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!config || mobile.length !== 10 || !password || (otpRequired && (!methodAvailable || !codeSent || !/^\d{6}$/.test(code)))) return;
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
      if (isDriverAndroid && !hasActiveDriverSession(response.driverToken)) throw new Error('Driver session could not be verified. Please sign in again.');
      login(response.driver, response.driverToken);
      navigate('/driver/dashboard', { replace: isDriverAndroid });
    } catch (err) { setError(readableError(err, 'Unable to sign in.')); }
    finally { setBusy(false); }
  };

  if (isDriverAndroid && hasActiveDriverSession(driverToken)) return <Navigate to="/driver/dashboard" replace />;

  return <div className="mx-auto w-full max-w-lg pb-6">
    <div className="mb-7 px-1 pt-2">
      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300"><ShieldCheck className="h-4 w-4" /> Captain access</div>
      <h1 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">Welcome back, Captain</h1>
      <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">Sign in to see your rides, earnings and updates.</p>
    </div>

    <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#101c30] shadow-[0_24px_65px_rgba(0,0,0,0.24)]">
      <div className="h-1 bg-gradient-to-r from-amber-500 via-amber-300 to-amber-600" />
      <div className="space-y-5 p-5 sm:p-7">
        <div>
          <h2 className="text-lg font-bold text-white">Driver sign in</h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">Use the mobile number and password from your driver account.</p>
        </div>
        {error && <p role="alert" className="rounded-2xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm leading-5 text-rose-200">{error}</p>}
        {!config && (error ? <button type="button" onClick={() => setConfigRetry((value) => value + 1)} className="min-h-11 rounded-xl border border-slate-600 px-4 text-sm font-semibold text-white">Try again</button> : <p role="status" className="text-sm text-slate-400">Getting sign-in ready...</p>)}

        <form onSubmit={submit} className="space-y-5">
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-200">Mobile number</span>
            <span className="flex min-h-14 items-center overflow-hidden rounded-2xl border border-slate-600 bg-[#0b1425] transition-colors focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/20">
              <span className="flex items-center gap-2 border-r border-slate-700 px-3 text-sm font-bold text-slate-300"><Smartphone className="h-4 w-4 text-amber-400" /> +91</span>
              <input type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={mobile} onChange={(event) => setMobile(event.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile number" required className="min-w-0 flex-1 bg-transparent px-3 py-3.5 text-base text-white outline-none placeholder:text-slate-500" />
            </span>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-semibold text-slate-200">Password</span>
            <span className="flex min-h-14 items-center rounded-2xl border border-slate-600 bg-[#0b1425] transition-colors focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/20">
              <LockKeyhole className="ml-4 h-4 w-4 shrink-0 text-amber-400" />
              <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required className="min-w-0 flex-1 bg-transparent px-3 py-3.5 text-base text-white outline-none placeholder:text-slate-500" />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="flex h-12 w-12 shrink-0 items-center justify-center text-slate-400 active:text-white">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
            </span>
          </label>

          {config && otpRequired && !otpAvailable && <p role="alert" className="rounded-2xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm leading-5 text-amber-100">Phone verification is unavailable right now. Please contact support.</p>}
          {config && otpRequired && otpAvailable && <div className="space-y-4 border-t border-white/10 pt-5">
            <div><p className="text-sm font-bold text-white">Verify your number</p><p className="mt-1 text-xs leading-5 text-slate-400">We'll send a one-time code before signing you in.</p></div>
            {config.whatsappAvailable && firebaseAvailable && <div className="grid grid-cols-2 gap-2" role="group" aria-label="Verification method">
              <button type="button" aria-pressed={method === 'firebase'} onClick={() => setMethod('firebase')} className={`min-h-12 rounded-xl border px-2 text-sm font-semibold ${method === 'firebase' ? 'border-amber-400 bg-amber-400/10 text-amber-300' : 'border-slate-600 text-slate-300'}`}>SMS code</button>
              <button type="button" aria-pressed={method === 'whatsapp'} onClick={() => setMethod('whatsapp')} className={`min-h-12 rounded-xl border px-2 text-sm font-semibold ${method === 'whatsapp' ? 'border-amber-400 bg-amber-400/10 text-amber-300' : 'border-slate-600 text-slate-300'}`}>WhatsApp code</button>
            </div>}
            {method === 'firebase' && <div id={captchaId} className="flex min-h-4 justify-center" />}
            {codeSent && <div className="flex items-start gap-2 rounded-xl bg-emerald-400/10 px-3 py-2.5 text-sm text-emerald-200"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Code sent to +91 {mobile}</div>}
            {codeSent && <label className="block space-y-2"><span className="text-sm font-semibold text-slate-200">6-digit verification code</span><input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Enter code" className="min-h-14 w-full rounded-2xl border border-slate-600 bg-[#0b1425] px-4 text-base tracking-[0.2em] text-white outline-none placeholder:tracking-normal placeholder:text-slate-500 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20" /></label>}
            <button type="button" disabled={busy || mobile.length !== 10 || !password.trim() || !methodAvailable} onClick={() => void sendCode()} className={codeSent ? 'min-h-11 w-full rounded-xl border border-slate-600 px-4 text-sm font-semibold text-slate-200 disabled:opacity-50' : 'min-h-14 w-full rounded-2xl bg-amber-400 px-4 text-base font-extrabold text-slate-950 shadow-lg shadow-amber-500/15 disabled:opacity-50'}>{busy ? 'Please wait...' : codeSent ? 'Resend code' : `Send ${method === 'firebase' ? 'SMS' : 'WhatsApp'} code`}</button>
          </div>}

          <label className="flex items-start gap-3 text-xs leading-5 text-slate-400"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-amber-400" /><span>I agree to receive ride updates and service messages from MaariGadi on WhatsApp.</span></label>
          {config && (!otpRequired || codeSent) && <button type="submit" disabled={busy || mobile.length !== 10 || !password || (otpRequired && !/^\d{6}$/.test(code))} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-base font-extrabold text-slate-950 shadow-lg shadow-amber-500/15 transition active:scale-[0.99] disabled:opacity-50">{busy ? 'Signing in...' : otpRequired ? 'Verify & sign in' : 'Sign in'} {!busy && <ArrowRight className="h-5 w-5" />}</button>}
        </form>
      </div>
    </div>
    <p className="mt-6 text-center text-sm text-slate-400">New to MaariGadi? <Link to="/driver/signup" className="font-bold text-amber-300 underline-offset-4 hover:underline">Register as a driver</Link></p>
  </div>;
};

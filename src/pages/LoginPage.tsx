import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useBooking } from '../context/BookingContext';
import { useWhatsAppOtp } from '../hooks/useWhatsAppOtp';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { loginUser } = useBooking();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const otp = useWhatsAppOtp(phone, 'customer_login');
  const redirectTo = searchParams.get('redirect') || '/';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!name.trim() || phone.length !== 10) {
      setError('Enter your name and a 10 digit mobile number.');
      return;
    }
    setLoading(true);
    try {
      await loginUser(phone, name.trim(), otp.required ? { otpRequestId: otp.requestId, otpCode: otp.code } : undefined, whatsappOptIn);
      navigate(redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to the customer service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10 px-4">
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-md space-y-5">
        <h1 className="text-2xl font-extrabold text-slate-900">Customer details</h1>
        <p className="text-sm text-slate-600">Enter the contact details to use for your bookings.</p>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {otp.error && <p role="alert" className="text-sm text-rose-700">{otp.error}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-semibold text-slate-700">Full name
            <input value={name} onChange={(event) => setName(event.target.value)} required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">Mobile number
            <input type="tel" inputMode="numeric" maxLength={10} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))} required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900" />
          </label>
          {otp.required && <div className="space-y-3">
            <button type="button" disabled={otp.sending || phone.length !== 10} onClick={() => void otp.send()} className="w-full rounded-xl border border-amber-500 px-4 py-2.5 font-bold text-amber-700 disabled:opacity-50">{otp.sending ? 'Sending...' : otp.requestId ? 'Resend WhatsApp OTP' : 'Send WhatsApp OTP'}</button>
            {otp.requestId && <label className="block text-sm font-semibold text-slate-700">6 digit WhatsApp code<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp.code} onChange={(event) => otp.setCode(event.target.value.replace(/\D/g, ''))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2" /></label>}
          </div>}
          <label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-0.5" /><span>I agree to receive ride updates and service messages from MaariGadi on WhatsApp. I can opt out on my next sign-in.</span></label>
          <button disabled={loading || !otp.ready} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-slate-950 disabled:opacity-60">{loading ? 'Connecting...' : 'Continue'}</button>
        </form>
        <Link to="/" className="block text-center text-sm text-slate-600">Back to home</Link>
      </div>
    </div>
  );
};

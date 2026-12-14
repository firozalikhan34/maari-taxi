import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDriver } from '../../context/DriverContext';
import { publicApi } from '../../services/api';

export const DriverLoginPage: React.FC = () => {
  const { login } = useDriver();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await publicApi.loginDriver({ mobile, password });
      login(response.driver, response.driverToken);
      navigate('/driver/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };
  return <div className="max-w-md mx-auto rounded-3xl border border-slate-800 bg-slate-950 p-6 space-y-5"><h1 className="text-2xl font-bold">Driver sign in</h1>{error && <p role="alert" className="text-sm text-rose-400">{error}</p>}<form onSubmit={submit} className="space-y-4"><label className="block text-sm">Mobile number<input type="tel" inputMode="numeric" maxLength={10} value={mobile} onChange={(event) => setMobile(event.target.value.replace(/\D/g, ''))} required className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2" /></label><label className="block text-sm">Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2" /></label><button disabled={busy || mobile.length !== 10} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-slate-950 disabled:opacity-50">{busy ? 'Signing in...' : 'Sign in'}</button></form><p className="text-sm text-slate-400">New driver? <Link to="/driver/signup" className="text-amber-400">Register here</Link>.</p></div>;
};

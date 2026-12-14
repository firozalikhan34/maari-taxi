import React, { useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  ArrowRight,
  AlertCircle,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';

export const AdminLoginPage: React.FC = () => {
  const { isAuthenticated, status, loadingStatus, claimAdmin, login } = useAdminAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const isBootstrap = Boolean(status?.needsBootstrap);
  const isEnvMode = Boolean(status?.envPasscodeConfigured);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isBootstrap) {
      if (!name.trim() || !email.trim() || password.length < 6) {
        setError('Please enter your admin name, valid email, and a 6+ character password.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        await claimAdmin({ name: name.trim(), email: email.trim(), password });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to complete admin setup.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError('Please enter your admin password or passcode.');
      return;
    }
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md w-full mx-auto space-y-6">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center mx-auto shadow-lg">
          <ShieldCheck className="w-7 h-7 stroke-[2.4]" />
        </div>
        <h1 className="text-2xl font-extrabold text-white font-display">
          {isBootstrap ? 'Setup MaariGadi Admin Console' : 'MaariGadi Admin Panel'}
        </h1>
        <p className="text-xs text-slate-400">
          {isBootstrap
            ? 'First-run security setup: claim the administrator account for this workspace.'
            : 'Sign in to approve drivers, manage fleet vehicles, cities, and customers.'}
        </p>
      </div>

      <div className="bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-800 shadow-2xl space-y-5">
        {loadingStatus ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Checking server security status...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {isBootstrap && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-300">First-Run Admin Claim</div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    No admin account exists yet. Create your administrator credentials below to lock and access `/admin`.
                  </p>
                </div>
              </div>
            )}

            {isEnvMode && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300">
                Server `ADMIN_PASSCODE` environment protection is active. Enter your configured passcode below.
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {isBootstrap && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Administrator Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Operations Admin"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}

            {!isEnvMode && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@maarigadi.in"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {isEnvMode ? 'Admin Passcode' : isBootstrap ? 'Create Admin Password' : 'Admin Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isBootstrap ? 'Min 6 characters' : 'Enter admin password'}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {isBootstrap && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Confirm Admin Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Verifying...'
                  : isBootstrap
                  ? 'Claim Admin & Enter Panel'
                  : 'Sign In to Admin Panel'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-slate-800 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-400 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to MaariGadi Customer Site</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CustomerAuthForm } from '../components/common/CustomerAuthForm';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';
  return <div className="max-w-md mx-auto py-10 px-4">
    <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-md space-y-5">
      <div><h1 className="text-2xl font-extrabold text-slate-900">Mobile verification</h1><p className="mt-1 text-sm text-slate-600">Sign in to see your rides and payment details.</p></div>
      <CustomerAuthForm onComplete={() => navigate(redirect)} />
      <Link to="/" className="block text-center text-sm text-slate-600">Back to home</Link>
    </div>
  </div>;
};

import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CustomerAuthForm } from '../components/common/CustomerAuthForm';

export const LoginPage: React.FC = () => {
  const customerAndroid = import.meta.env.VITE_CUSTOMER_ANDROID === 'true';
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requested = searchParams.get('redirect') || '/';
  const redirect = /^\/(?!\/)/.test(requested) && !requested.startsWith('/login') ? requested : '/';
  return <div className="max-w-md mx-auto py-10 px-4">
    <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-md space-y-5">
      <div><h1 className="text-2xl font-extrabold text-slate-900">Login with mobile number</h1><p className="mt-1 text-sm text-slate-600">Verify your number to book rides and see your trip details.</p></div>
      <CustomerAuthForm onComplete={() => navigate(redirect, { replace: customerAndroid })} />
      {customerAndroid ? <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-slate-500">
        <Link to="/privacy-policy">Privacy Policy</Link>
        <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>
        <Link to="/disclaimer">Disclaimer</Link>
      </div> : <Link to="/" className="block text-center text-sm text-slate-600">Back to home</Link>}
    </div>
  </div>;
};

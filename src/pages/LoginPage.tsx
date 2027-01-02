import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CustomerAuthForm } from '../components/common/CustomerAuthForm';

export const LoginPage: React.FC = () => {
  const customerAndroid = import.meta.env.VITE_CUSTOMER_ANDROID === 'true';
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requested = searchParams.get('redirect') || '/';
  const redirect = /^\/(?!\/)/.test(requested) && !requested.startsWith('/login') ? requested : '/';
  const content = <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
    <div className="mb-7">
      {customerAndroid && <div aria-hidden="true" className="mb-4 h-1 w-10 rounded-full bg-amber-500" />}
      <h1 className="text-[1.75rem] font-extrabold leading-tight text-slate-950">{customerAndroid ? 'Welcome aboard' : 'Login with mobile number'}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">{customerAndroid ? 'Enter your mobile number to access your rides.' : 'Verify your number to book rides and see your trip details.'}</p>
    </div>
    <CustomerAuthForm onComplete={() => navigate(redirect, { replace: customerAndroid })} />
    {customerAndroid ? <div className="mt-auto pt-10 text-center">
      <p className="mb-4 text-xs text-slate-500">Your number is used only to keep your rides secure.</p>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600">
        <Link to="/privacy-policy" className="underline-offset-4 hover:underline">Privacy Policy</Link>
        <Link to="/terms-and-conditions" className="underline-offset-4 hover:underline">Terms &amp; Conditions</Link>
        <Link to="/disclaimer" className="underline-offset-4 hover:underline">Disclaimer</Link>
      </div>
    </div> : <Link to="/" className="mt-6 block text-center text-sm text-slate-600">Back to home</Link>}
  </div>;

  if (customerAndroid) return <div className="flex w-full flex-1 flex-col rounded-t-[32px] bg-white px-6 pb-8 pt-8 text-slate-950 shadow-[0_-16px_50px_rgba(0,0,0,0.16)]">{content}</div>;
  return <div className="mx-auto w-full max-w-md px-4 py-10"><div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-md">{content}</div></div>;
};

import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';

export const DriverSubmittedPage: React.FC = () => {
  const [params] = useSearchParams();
  const id = params.get('id');
  return <div className="max-w-xl mx-auto rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-4"><h1 className="text-2xl font-bold">Application submitted</h1><p className="text-sm text-slate-300">Your registration is pending admin review. Operations will arrange document verification separately.</p>{id && <p className="text-sm text-amber-400">Reference: {id}</p>}<Link to="/driver/login" className="inline-block rounded-xl bg-amber-500 px-4 py-2 font-bold text-slate-950">Go to sign in</Link></div>;
};

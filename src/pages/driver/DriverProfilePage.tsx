import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useDriver } from '../../context/DriverContext';

export const DriverProfilePage: React.FC = () => {
  const { driver, logout } = useDriver();
  const navigate = useNavigate();
  if (!driver) return <p className="text-slate-400">Loading driver profile...</p>;
  const details = [
    ['Mobile', driver.mobile], ['Email', driver.email || 'Not provided'], ['City', driver.city],
    ['Driving licence', driver.dlNumber], ['Vehicle category', driver.vehicleCategory],
    ['Vehicle registration', driver.vehicleRegNumber], ['Experience', `${driver.experienceYears} years`],
    ['Approval', driver.approvalStatus], ['Status note', driver.statusNote || 'None'],
  ];
  return <div className="max-w-xl space-y-5"><h1 className="text-2xl font-bold">Driver profile</h1><div className="rounded-2xl border border-slate-800 bg-slate-950 p-5"><h2 className="text-lg font-bold text-amber-400">{driver.fullName}</h2><p className="text-sm text-slate-400">{driver.id} · {driver.badgeNumber || 'Badge pending'}</p><dl className="mt-5 space-y-3">{details.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-t border-slate-800 pt-3 text-sm"><dt className="text-slate-400">{label}</dt><dd className="text-right">{value}</dd></div>)}</dl></div><button onClick={() => { logout(); navigate('/driver/login'); }} className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-bold">Sign out</button></div>;
};

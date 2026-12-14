import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, AdminAuthError, PaymentRow, PaymentSummary } from '../services/adminApi';
import { useAdminAuth } from '../context/AdminAuthContext';

const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const AdminPaymentsPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const load = useCallback(async () => {
    if (!token) return;
    try {
      const result = await adminApi.getPayments(token);
      setRows(result.payments); setSummary(result.summary); setError('');
    } catch (e) { if (e instanceof AdminAuthError) logout(); else setError(e instanceof Error ? e.message : 'Report failed to load.'); }
  }, [token, logout]);
  useEffect(() => { void load(); }, [load]);
  const settle = async (row: PaymentRow, kind: 'driver_paid' | 'cash_commission_collected') => {
    if (!token) return;
    setBusyId(row.bookingId); setError('');
    try { await adminApi.settlePayment(token, row.bookingId, kind); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not record settlement.'); }
    finally { setBusyId(''); }
  };
  const cards = summary ? [
    ['Online received', summary.onlineReceived], ['Cash commission received', summary.cashCommissionReceived],
    ['Cash commission due', summary.cashCommissionDue], ['Driver payout due', summary.driverPayable],
    ['Driver payout paid', summary.driverPaid],
  ] as const : [];
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-extrabold">Payments & Settlements</h1><p className="text-xs text-slate-500">Online receipts are captured payments. For cash rides, the driver retains the fare and owes the platform commission.</p></div>
    {error && <div role="alert" className="p-3 rounded-xl bg-rose-50 text-rose-800 text-sm">{error}</div>}
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{cards.map(([label, value]) => <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4"><div className="text-xs text-slate-500">{label}</div><div className="text-xl font-extrabold mt-1">{money(value)}</div></div>)}</div>
    <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto"><table className="w-full text-left text-xs min-w-[850px]"><thead className="bg-slate-50 text-slate-600 uppercase"><tr>{['Booking / customer', 'Driver', 'Fare', 'Method', 'Commission', 'Driver net', 'Settlement'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.bookingId} className="border-t border-slate-100"><td className="p-3"><div className="font-bold">{row.bookingId}</div>{row.customerName}<div className="text-slate-500">{row.status}</div></td><td className="p-3">{row.driverName || 'Unassigned'}</td><td className="p-3 font-bold">{money(row.fare)}</td><td className="p-3">{row.paymentMethod} / {row.paymentStatus}</td><td className="p-3">{row.status === 'completed' ? money(row.commission) : '—'}</td><td className="p-3">{row.status === 'completed' ? money(row.driverNet) : '—'}</td><td className="p-3">{row.status !== 'completed' ? 'Awaiting completion' : row.paymentMethod === 'online' ? row.driverPaidAt ? 'Driver paid' : row.paymentStatus === 'paid' ? <button disabled={busyId === row.bookingId} onClick={() => settle(row, 'driver_paid')} className="px-2 py-1 rounded bg-emerald-600 text-white font-bold disabled:opacity-50">Mark driver paid</button> : 'Payment pending' : row.cashCollectedAt ? 'Commission received' : <button disabled={busyId === row.bookingId} onClick={() => settle(row, 'cash_commission_collected')} className="px-2 py-1 rounded bg-amber-500 text-slate-900 font-bold disabled:opacity-50">Mark commission received</button>}</td></tr>)}</tbody></table>{rows.length === 0 && <div className="p-8 text-center text-slate-500 text-sm">No payments yet.</div>}</div>
  </div>;
};

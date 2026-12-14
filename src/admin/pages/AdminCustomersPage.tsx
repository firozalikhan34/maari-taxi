import React, { useEffect, useState, useCallback } from 'react';
import { Search, Users, Eye, X, Calendar, MapPin } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminApi, AdminAuthError } from '../services/adminApi';
import { BookingRecord, CustomerRecord } from '../../types';

export const AdminCustomersPage: React.FC = () => {
  const { token, logout } = useAdminAuth();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [customerBookings, setCustomerBookings] = useState<BookingRecord[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  const loadCustomers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await adminApi.getCustomers(token, search);
      setCustomers(res.customers);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else console.error(err);
    } finally {
      setLoading(false);
    }
  }, [token, search, logout]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const handleOpenHistory = async (cust: CustomerRecord) => {
    if (!token) return;
    setSelectedCustomer(cust);
    setLoadingBookings(true);
    try {
      const res = await adminApi.getCustomerBookings(token, cust.id);
      setCustomerBookings(res.bookings);
    } catch (err) {
      if (err instanceof AdminAuthError) logout();
      else console.error(err);
    } finally {
      setLoadingBookings(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
            Customer Directory
          </h1>
          <p className="text-xs text-slate-500">
            View registered customers, trip counts, lifetime spend, and booking history
          </p>
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email, city..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-amber-500 shadow-xs"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading customers...</div>
        ) : customers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No customers found matching your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-bold">Customer</th>
                  <th className="py-3 px-4 font-bold">Contact</th>
                  <th className="py-3 px-4 font-bold">City</th>
                  <th className="py-3 px-4 font-bold">Bookings</th>
                  <th className="py-3 px-4 font-bold">Total Value</th>
                  <th className="py-3 px-4 font-bold text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 font-bold flex items-center justify-center shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{c.name}</div>
                          <div className="text-[11px] font-mono text-slate-400">{c.id}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-slate-800">{c.phone}</div>
                      <div className="text-[11px] text-slate-500">{c.email || '—'}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{c.city || '—'}</td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900">{c.totalBookings} total</span>
                      <span className="text-[11px] text-emerald-700 block">
                        {c.completedBookings} completed
                      </span>
                    </td>
                    <td className="py-3 px-4 font-black text-slate-900 tabular-nums">
                      ₹{c.totalSpent.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenHistory(c)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-800 hover:text-amber-900 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Rides</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Bookings History Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">{selectedCustomer.name}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {selectedCustomer.phone} · {selectedCustomer.email || 'No email'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingBookings ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading ride history...</div>
            ) : customerBookings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                This customer has not placed any bookings yet.
              </div>
            ) : (
              <div className="space-y-3">
                {customerBookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900">#{bk.id}</span>
                      <span className="font-black text-slate-900 tabular-nums">
                        ₹{bk.fareBreakdown.totalFare.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>
                        {bk.pickupCity} → {bk.destinationCity || 'Local'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {bk.pickupDate} {bk.pickupTime}
                      </span>
                      <span className="capitalize font-semibold">{bk.status.replace(/_/g, ' ')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

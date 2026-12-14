import React from 'react';
import { Link } from 'react-router-dom';

export const DriverNotificationsPage: React.FC = () => <div className="max-w-2xl space-y-5"><h1 className="text-2xl font-bold">Notifications</h1><div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 space-y-3"><p>Notifications are not available yet.</p><p className="text-sm text-slate-400">The API does not currently store or deliver driver notifications. Check the rides page for current assignments and nearby open rides.</p><Link to="/driver/rides" className="inline-block text-sm font-bold text-amber-400">View rides</Link></div></div>;

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { BookingRecord, DriverRecord } from '../types';
import { publicApi } from '../services/api';

interface DriverContextValue {
  driver: DriverRecord | null;
  driverToken: string | null;
  openRides: BookingRecord[];
  assignedBookings: BookingRecord[];
  isSyncingRides: boolean;
  error: string;
  login: (driver: DriverRecord, token: string) => void;
  logout: () => void;
  refreshDriverRides: () => Promise<void>;
  acceptOpenRide: (bookingId: string) => Promise<void>;
  completeAssignedBooking: (bookingId: string) => Promise<void>;
}

const DriverContext = createContext<DriverContextValue | undefined>(undefined);
const TOKEN_KEY = 'maarigadi_v2_driver_token';

export const DriverProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [driverToken, setDriverToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [driver, setDriver] = useState<DriverRecord | null>(null);
  const [openRides, setOpenRides] = useState<BookingRecord[]>([]);
  const [assignedBookings, setAssignedBookings] = useState<BookingRecord[]>([]);
  const [isSyncingRides, setIsSyncingRides] = useState(false);
  const [error, setError] = useState('');

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setDriverToken(null);
    setDriver(null);
    setOpenRides([]);
    setAssignedBookings([]);
  }, []);

  const login = (record: DriverRecord, token: string) => {
    localStorage.setItem(TOKEN_KEY, token);
    setDriverToken(token);
    setDriver(record);
    setError('');
  };

  useEffect(() => {
    if (!driverToken) return;
    publicApi.getDriverProfile(driverToken)
      .then((response) => setDriver(response.driver))
      .catch(() => logout());
  }, [driverToken, logout]);

  const refreshDriverRides = useCallback(async () => {
    if (!driverToken) return;
    setIsSyncingRides(true);
    try {
      const [open, assigned] = await Promise.all([
        publicApi.getDriverOpenRides(driverToken),
        publicApi.getDriverMyRides(driverToken),
      ]);
      setOpenRides(open.rides);
      setAssignedBookings(assigned.rides);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rides.');
    } finally {
      setIsSyncingRides(false);
    }
  }, [driverToken]);

  useEffect(() => {
    if (!driverToken || !driver) return;
    refreshDriverRides();
    const timer = window.setInterval(refreshDriverRides, 15000);
    return () => window.clearInterval(timer);
  }, [driverToken, driver, refreshDriverRides]);

  const acceptOpenRide = async (bookingId: string) => {
    if (!driverToken) throw new Error('Please sign in again.');
    await publicApi.acceptOpenRide(driverToken, bookingId);
    await refreshDriverRides();
  };

  const completeAssignedBooking = async (bookingId: string) => {
    if (!driverToken) throw new Error('Please sign in again.');
    await publicApi.updateDriverRideStatus(driverToken, bookingId, 'completed');
    await refreshDriverRides();
  };

  return <DriverContext.Provider value={{ driver, driverToken, openRides, assignedBookings, isSyncingRides, error, login, logout, refreshDriverRides, acceptOpenRide, completeAssignedBooking }}>{children}</DriverContext.Provider>;
};

export const useDriver = () => {
  const value = useContext(DriverContext);
  if (!value) throw new Error('useDriver must be used within DriverProvider');
  return value;
};

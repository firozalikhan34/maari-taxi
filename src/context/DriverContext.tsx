import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BookingRecord, DriverRecord } from '../types';
import { publicApi } from '../services/api';
import { hasVerifiedDriverSession } from '../services/driverSession';

declare global {
  interface Window {
    AndroidDriver?: {
      notificationsEnabled: () => boolean;
      requestNotifications: () => void;
      notifyRide: (title: string, body: string) => void;
      openDocument: (dataUrl: string, mime: string) => void;
    };
  }
}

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
  startAssignedBooking: (bookingId: string) => Promise<void>;
  rejectOpenRide: (bookingId: string) => Promise<void>;
  setAvailability: (available: boolean) => Promise<void>;
  refreshDriverProfile: () => Promise<void>;
}

const DriverContext = createContext<DriverContextValue | undefined>(undefined);
const TOKEN_KEY = 'maarigadi_v2_driver_token';

export const DriverProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [driverToken, setDriverToken] = useState<string | null>(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (import.meta.env.VITE_DRIVER_ANDROID === 'true' && !hasVerifiedDriverSession(token)) {
      localStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return token;
  });
  const [driver, setDriver] = useState<DriverRecord | null>(null);
  const [openRides, setOpenRides] = useState<BookingRecord[]>([]);
  const [assignedBookings, setAssignedBookings] = useState<BookingRecord[]>([]);
  const [isSyncingRides, setIsSyncingRides] = useState(false);
  const [error, setError] = useState('');
  const seenOpenIds = useRef<Set<string> | null>(null);
  const seenOfferIds = useRef<Set<string> | null>(null);
  const rideRefreshId = useRef(0);
  const activeDriverToken = useRef(driverToken);
  activeDriverToken.current = driverToken;

  const logout = useCallback(() => {
    rideRefreshId.current++;
    activeDriverToken.current = null;
    localStorage.removeItem(TOKEN_KEY);
    setDriverToken(null);
    setDriver(null);
    setOpenRides([]);
    setAssignedBookings([]);
    setIsSyncingRides(false);
    seenOpenIds.current = null;
    seenOfferIds.current = null;
  }, []);

  const login = (record: DriverRecord, token: string) => {
    rideRefreshId.current++;
    activeDriverToken.current = token;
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
    const requestId = ++rideRefreshId.current;
    setIsSyncingRides(true);
    try {
      const [open, assigned] = await Promise.all([
        publicApi.getDriverOpenRides(driverToken),
        publicApi.getDriverMyRides(driverToken),
      ]);
      if (requestId !== rideRefreshId.current || activeDriverToken.current !== driverToken) return;
      setOpenRides(open.rides);
      if (seenOpenIds.current && open.rides.some((ride) => !seenOpenIds.current!.has(ride.id))) {
        if (window.AndroidDriver?.notificationsEnabled()) window.AndroidDriver.notifyRide('New MaariGadi ride', 'A new ride is available near your city.');
        else if ('Notification' in window && Notification.permission === 'granted') new Notification('New MaariGadi ride', { body: 'A new ride is available near your city.' });
      }
      seenOpenIds.current = new Set(open.rides.map((ride) => ride.id));
      const offers = assigned.rides.filter((ride) => ride.status === 'driver_offered');
      if (seenOfferIds.current && offers.some((ride) => !seenOfferIds.current!.has(ride.id))) {
        if (window.AndroidDriver?.notificationsEnabled()) window.AndroidDriver.notifyRide('New direct ride offer', 'Open Maari Gadi Captain to accept or reject.');
        else if ('Notification' in window && Notification.permission === 'granted') new Notification('New direct ride offer', { body: 'Open the driver portal to accept or reject.' });
      }
      seenOfferIds.current = new Set(offers.map((ride) => ride.id));
      setAssignedBookings(assigned.rides);
      setError('');
    } catch (err) {
      if (requestId === rideRefreshId.current && activeDriverToken.current === driverToken) {
        setError(err instanceof Error ? err.message : 'Unable to load rides.');
      }
    } finally {
      if (requestId === rideRefreshId.current && activeDriverToken.current === driverToken) setIsSyncingRides(false);
    }
  }, [driverToken]);

  useEffect(() => {
    if (!driverToken || !driver) return;
    let disposed = false;
    let polling = false;
    const poll = () => {
      if (disposed || polling || document.visibilityState === 'hidden') return;
      polling = true;
      void refreshDriverRides().finally(() => { polling = false; });
    };
    const onVisible = () => { if (document.visibilityState === 'visible') poll(); };
    poll();
    const timer = window.setInterval(poll, 15000);
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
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

  const startAssignedBooking = async (bookingId: string) => {
    if (!driverToken) throw new Error('Please sign in again.');
    await publicApi.updateDriverRideStatus(driverToken, bookingId, 'in_progress');
    await refreshDriverRides();
  };
  const rejectOpenRide = async (bookingId: string) => {
    if (!driverToken) throw new Error('Please sign in again.');
    await publicApi.rejectOpenRide(driverToken, bookingId);
    await refreshDriverRides();
  };
  const setAvailability = async (available: boolean) => {
    if (!driverToken) throw new Error('Please sign in again.');
    const result = await publicApi.setDriverAvailability(driverToken, available);
    setDriver(result.driver);
    await refreshDriverRides();
  };
  const refreshDriverProfile = async () => {
    if (!driverToken) return;
    const result = await publicApi.getDriverProfile(driverToken);
    setDriver(result.driver);
  };

  useEffect(() => {
    if (!driverToken || !assignedBookings.some((ride) => ride.status === 'in_progress')) return;
    if (!('geolocation' in navigator)) return;
    const watcher = navigator.geolocation.watchPosition((position) => {
      void publicApi.updateDriverLocation(driverToken, position.coords.latitude, position.coords.longitude).catch(() => {});
    }, () => {}, { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 });
    return () => navigator.geolocation.clearWatch(watcher);
  }, [driverToken, assignedBookings]);

  return <DriverContext.Provider value={{ driver, driverToken, openRides, assignedBookings, isSyncingRides, error, login, logout, refreshDriverRides, refreshDriverProfile, acceptOpenRide, rejectOpenRide, startAssignedBooking, completeAssignedBooking, setAvailability }}>{children}</DriverContext.Provider>;
};

export const useDriver = () => {
  const value = useContext(DriverContext);
  if (!value) throw new Error('useDriver must be used within DriverProvider');
  return value;
};

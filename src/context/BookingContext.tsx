import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  BookingDraft,
  BookingRecord,
  CityItem,
  DriverRecord,
  DriverDocumentUploads,
  FareRule,
  FleetVehicle,
  RideCategory,
  TripType,
  UserProfile,
  Vehicle,
} from '../types';
import { publicApi } from '../services/api';

interface DriverSignupInput {
  fullName: string;
  mobile: string;
  email: string;
  password: string;
  dlNumber: string;
  vehicleCategory: string;
  vehicleRegNumber: string;
  city: string;
  address: string;
  experienceYears: number;
  documents: DriverDocumentUploads;
  otpRequestId?: string;
  otpCode?: string;
  whatsappOptIn?: boolean;
}

interface BookingContextType {
  draft: BookingDraft;
  updateDraft: (updates: Partial<BookingDraft>) => void;
  resetDraft: (category?: RideCategory) => void;
  cities: CityItem[];
  vehicleTypes: Vehicle[];
  fleetVehicles: FleetVehicle[];
  fareRules: FareRule[];
  isLoadingData: boolean;
  refreshDynamicData: () => Promise<void>;
  bookings: BookingRecord[];
  refreshBookings: () => Promise<void>;
  syncBooking: (booking: BookingRecord) => void;
  createBookingFromDraft: (paymentMethod: 'cash' | 'online', quote: { distanceKm: number; hours: number; quoteToken: string }, couponCode?: string) => Promise<BookingRecord | null>;
  cancelBooking: (id: string, reason?: string) => Promise<boolean>;
  getBookingById: (id: string) => BookingRecord | undefined;
  userProfile: UserProfile;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<void>;
  loginUser: (phone: string, name?: string, otp?: { otpRequestId: string; otpCode: string } | { firebaseIdToken: string }, whatsappOptIn?: boolean) => Promise<{ needsName: boolean }>;
  logoutUser: () => void;
  submitDriverApplication: (appData: DriverSignupInput) => Promise<DriverRecord>;
  isMobilePreviewActive: boolean;
  toggleMobilePreview: () => void;
}

const DEFAULT_DRAFT: BookingDraft = {
  category: 'outstation',
  tripType: 'one-way',
  pickupCity: '',
  pickupAddress: '',
  destinationCity: '',
  destinationAddress: '',
  pickupDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
  pickupTime: '08:00 AM',
  returnDate: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
  returnTime: '06:00 PM',
  passengers: 3,
  luggage: 2,
  selectedVehicleId: '',
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  specialInstructions: '',
};

const DEFAULT_PROFILE: UserProfile = {
  name: '',
  phone: '',
  email: '',
  city: '',
  isLoggedIn: false,
};

const BookingContext = createContext<BookingContextType | undefined>(undefined);

export const BookingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [draft, setDraft] = useState<BookingDraft>(() => {
    try {
      const saved = localStorage.getItem('maarigadi_v2_draft');
      return saved ? JSON.parse(saved) : DEFAULT_DRAFT;
    } catch {
      return DEFAULT_DRAFT;
    }
  });

  const [cities, setCities] = useState<CityItem[]>([]);
  const [vehicleTypes, setVehicleTypes] = useState<Vehicle[]>([]);
  const [fleetVehicles, setFleetVehicles] = useState<FleetVehicle[]>([]);
  const [fareRules, setFareRules] = useState<FareRule[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);

  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('maarigadi_v2_profile');
      return saved ? JSON.parse(saved) : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  });
  const currentBookingPhone = userProfile.isLoggedIn ? userProfile.phone : '';
  const bookingPhoneRef = useRef(currentBookingPhone);
  const bookingRequestId = useRef(0);
  bookingPhoneRef.current = currentBookingPhone;

  useEffect(() => {
    if (!userProfile.isLoggedIn) return;
    let active = true;
    publicApi.getAuthConfig().then(({ customerOtpRequired }) => {
      if (!active || !customerOtpRequired) return;
      try {
        const token = localStorage.getItem('maarigadi_v2_customer_token') || '';
        const payload = JSON.parse(atob(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.role === 'customer' && payload.otpVerified === true && payload.exp > Date.now() && payload.phone === userProfile.phone) return;
      } catch { /* A missing or old session needs a fresh OTP. */ }
      localStorage.removeItem('maarigadi_v2_customer_token');
      setUserProfile(DEFAULT_PROFILE);
      setBookings([]);
    }).catch(() => {});
    return () => { active = false; };
  }, [userProfile.isLoggedIn, userProfile.phone]);

  useEffect(() => {
    const token = localStorage.getItem('maarigadi_v2_customer_token');
    if (!token || !userProfile.isLoggedIn) return;
    let active = true;
    publicApi.getCustomerProfile().then(({ customer }) => {
      if (!active || localStorage.getItem('maarigadi_v2_customer_token') !== token) return;
      setUserProfile((current) => current.name === customer.name && current.phone === customer.phone && current.email === (customer.email || '') && current.city === (customer.city || '')
        ? current : { name: customer.name, phone: customer.phone, email: customer.email || '', city: customer.city || '', isLoggedIn: true });
    }).catch(() => {
      if (!active || localStorage.getItem('maarigadi_v2_customer_token') !== token) return;
      localStorage.removeItem('maarigadi_v2_customer_token');
      setUserProfile(DEFAULT_PROFILE);
      setBookings([]);
    });
    return () => { active = false; };
  // Restore the saved server session once on page load.
  }, []);

  const refreshBookings = useCallback(async () => {
    if (!currentBookingPhone) return;
    const requestId = ++bookingRequestId.current;
    const result = await publicApi.getBookings(currentBookingPhone);
    if (requestId === bookingRequestId.current && bookingPhoneRef.current === currentBookingPhone) {
      setBookings(result.bookings);
    }
  }, [currentBookingPhone]);

  const [isMobilePreviewActive, setIsMobilePreviewActive] = useState<boolean>(false);

  const refreshDynamicData = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const [citiesRes, vtRes, vehRes, frRes] = await Promise.all([
        publicApi.getCities(),
        publicApi.getVehicleTypes(),
        publicApi.getVehicles(),
        publicApi.getFareRules(),
      ]);
      setCities(citiesRes.cities || []);
      setVehicleTypes(vtRes.vehicleTypes || []);
      setDraft((prev) => vtRes.vehicleTypes.some((vehicle) => vehicle.id === prev.selectedVehicleId)
        ? prev
        : { ...prev, selectedVehicleId: vtRes.vehicleTypes[0]?.id || '' });
      setFleetVehicles(vehRes.vehicles || []);
      setFareRules(frRes.fareRules || []);
    } catch (err) {
      console.error('Failed to load booking configuration:', err);
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!currentBookingPhone) {
      bookingRequestId.current++;
      setBookings([]);
      return;
    }
    let disposed = false;
    let polling = false;
    const poll = () => {
      if (disposed || polling || document.visibilityState === 'hidden') return;
      polling = true;
      void refreshBookings().catch(() => {}).finally(() => { polling = false; });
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
  }, [currentBookingPhone, refreshBookings]);

  useEffect(() => {
    refreshDynamicData();
  }, [refreshDynamicData]);

  useEffect(() => {
    localStorage.setItem('maarigadi_v2_draft', JSON.stringify(draft));
  }, [draft]);

  useEffect(() => {
    localStorage.setItem('maarigadi_v2_profile', JSON.stringify(userProfile));
  }, [userProfile]);

  const updateDraft = useCallback((updates: Partial<BookingDraft>) => {
    setDraft((prev) => {
      const updated = { ...prev, ...updates };
      if (updates.category && updates.category !== prev.category) {
        if (updates.category === 'local') {
          updated.tripType = 'local-8hr-80km';
        } else if (updates.category === 'airport') {
          updated.tripType = 'to-airport';
        } else {
          updated.tripType = 'one-way';
        }
      }

      const categoryOrTripChanged =
        (updates.category && updates.category !== prev.category) ||
        (updates.tripType && updates.tripType !== prev.tripType);
      const citiesChanged =
        (updates.pickupCity !== undefined && updates.pickupCity !== prev.pickupCity) ||
        (updates.destinationCity !== undefined && updates.destinationCity !== prev.destinationCity);
      const addressesChanged =
        (updates.pickupAddress !== undefined && updates.pickupAddress !== prev.pickupAddress) ||
        (updates.destinationAddress !== undefined && updates.destinationAddress !== prev.destinationAddress);
      const datesChanged =
        (updates.pickupDate !== undefined && updates.pickupDate !== prev.pickupDate) ||
        (updates.returnDate !== undefined && updates.returnDate !== prev.returnDate);

      if (
        (categoryOrTripChanged || citiesChanged || addressesChanged || datesChanged) &&
        updates.distanceSource === undefined
      ) {
        updated.distanceSource = undefined;
        updated.estimatedDistanceKm = undefined;
        updated.estimatedHours = undefined;
      }

      return updated;
    });
  }, []);

  const resetDraft = (category: RideCategory = 'outstation') => {
    let tripType: TripType = 'one-way';
    if (category === 'local') tripType = 'local-8hr-80km';
    if (category === 'airport') tripType = 'to-airport';

    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const dayAfter = new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0];
    const pickupCity = userProfile.city || '';
    const destinationCity = '';

    setDraft({
      category,
      tripType,
      pickupCity,
      pickupAddress: '',
      destinationCity,
      destinationAddress: '',
      pickupDate: tomorrow,
      pickupTime: '08:00 AM',
      returnDate: dayAfter,
      returnTime: '06:00 PM',
      passengers: 3,
      luggage: 2,
      selectedVehicleId: vehicleTypes[0]?.id || '',
      estimatedDistanceKm: undefined,
      estimatedHours: undefined,
      distanceSource: undefined,
      customerName: userProfile.name,
      customerPhone: userProfile.phone,
      customerEmail: userProfile.email,
      specialInstructions: '',
    });
  };

  const createBookingFromDraft = async (paymentMethod: 'cash' | 'online', quote: { distanceKm: number; hours: number; quoteToken: string }, couponCode?: string): Promise<BookingRecord | null> => {
    const res = await publicApi.createBooking({
      paymentMethod,
      couponCode,
      distanceQuoteToken: quote.quoteToken,
      category: draft.category,
      tripType: draft.tripType,
      pickupCity: draft.pickupCity,
      pickupAddress: draft.pickupAddress,
      destinationCity: draft.destinationCity,
      destinationAddress: draft.destinationAddress,
      pickupDate: draft.pickupDate,
      pickupTime: draft.pickupTime,
      returnDate: draft.returnDate,
      returnTime: draft.returnTime,
      passengers: draft.passengers,
      luggage: draft.luggage,
      flightNumber: draft.flightNumber,
      selectedVehicleId: draft.selectedVehicleId || vehicleTypes[0]?.id || '',
      estimatedDistanceKm: quote.distanceKm,
      estimatedHours: quote.hours,
      customerName: draft.customerName || userProfile.name,
      customerPhone: userProfile.phone,
      customerEmail: draft.customerEmail || userProfile.email,
      specialInstructions: draft.specialInstructions,
    });
    const created = res.booking;
    bookingRequestId.current++;
    setBookings((prev) => [created, ...prev]);
    return created;
  };

  const syncBooking = (booking: BookingRecord) => {
    bookingRequestId.current++;
    setBookings((prev) => prev.map((item) => item.id === booking.id ? booking : item));
  };

  const cancelBooking = async (id: string, reason?: string): Promise<boolean> => {
    if (!userProfile.isLoggedIn || !userProfile.phone) throw new Error('Enter your booking contact again.');
    const res = await publicApi.cancelBooking(id, userProfile.phone, reason);
    bookingRequestId.current++;
    setBookings((prev) => prev.map((b) => (b.id === id ? res.booking : b)));
    return true;
  };

  const getBookingById = (id: string) => {
    return bookings.find((b) => b.id === id);
  };

  const updateUserProfile = async (updates: Partial<UserProfile>) => {
    const next = { ...userProfile, ...updates };
    const response = await publicApi.updateCustomerProfile({ name: next.name, email: next.email, city: next.city });
    setUserProfile({
      name: response.customer.name,
      phone: response.customer.phone,
      email: response.customer.email || '',
      city: response.customer.city || '',
      isLoggedIn: true,
    });
  };

  const loginUser = async (phone: string, name: string = '', otp?: { otpRequestId: string; otpCode: string } | { firebaseIdToken: string }, whatsappOptIn = false): Promise<{ needsName: boolean }> => {
      const res = await publicApi.loginCustomer({
        phone,
        name,
        ...otp,
        whatsappOptIn,
      });
      localStorage.setItem('maarigadi_v2_customer_token', res.customerToken);
      const updatedProfile: UserProfile = {
        name: res.customer.name,
        phone: res.customer.phone,
        email: res.customer.email || '',
        city: res.customer.city || '',
        isLoggedIn: true,
      };
      if (updatedProfile.phone !== userProfile.phone) setBookings([]);
      setUserProfile(updatedProfile);
      setDraft((prev) => ({
        ...prev,
        customerName: updatedProfile.name,
        customerPhone: updatedProfile.phone,
        customerEmail: updatedProfile.email,
      }));
      return { needsName: res.needsName };
  };

  const logoutUser = () => {
    localStorage.removeItem('maarigadi_v2_customer_token');
    setUserProfile(DEFAULT_PROFILE);
    setBookings([]);
    setDraft((prev) => ({ ...prev, customerName: '', customerPhone: '', customerEmail: '' }));
  };

  const submitDriverApplication = async (appData: DriverSignupInput): Promise<DriverRecord> => {
    const res = await publicApi.registerDriver({
      fullName: appData.fullName,
      mobile: appData.mobile,
      email: appData.email,
      password: appData.password,
      dlNumber: appData.dlNumber,
      vehicleCategory: appData.vehicleCategory,
      vehicleRegNumber: appData.vehicleRegNumber,
      city: appData.city,
      address: appData.address,
      experienceYears: appData.experienceYears,
      documents: appData.documents,
      otpRequestId: appData.otpRequestId,
      otpCode: appData.otpCode,
      whatsappOptIn: appData.whatsappOptIn,
    });

    return res.driver;
  };

  const toggleMobilePreview = () => {
    setIsMobilePreviewActive((prev) => !prev);
  };

  return (
    <BookingContext.Provider
      value={{
        draft,
        updateDraft,
        resetDraft,
        cities,
        vehicleTypes,
        fleetVehicles,
        fareRules,
        isLoadingData,
        refreshDynamicData,
        bookings,
        refreshBookings,
        syncBooking,
        createBookingFromDraft,
        cancelBooking,
        getBookingById,
        userProfile,
        updateUserProfile,
        loginUser,
        logoutUser,
        submitDriverApplication,
        isMobilePreviewActive,
        toggleMobilePreview,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
};

export const useBooking = () => {
  const context = useContext(BookingContext);
  if (!context) {
    throw new Error('useBooking must be used within a BookingProvider');
  }
  return context;
};

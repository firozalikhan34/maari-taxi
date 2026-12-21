import {
  BookingRecord,
  CityItem,
  DistanceCalculationResult,
  DriverRecord,
  DriverDocumentKind,
  DriverDocumentUploads,
  DriverEarningsReport,
  DriverReview,
  FareRule,
  FleetVehicle,
  RideCategory,
  TripType,
  Vehicle,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const customerToken = localStorage.getItem('maarigadi_v2_customer_token');
  if (customerToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${customerToken}`);
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  // Tier 2: Detect Google Maps Platform quota exhaustion (429 / quotaExceeded)
  if (res.status === 429 || data?.quotaExceeded === true) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const publicApi = {
  getAuthConfig: () => requestJson<{ otpRequired: boolean; customerOtpRequired: boolean; driverOtpRequired: boolean; whatsappAvailable: boolean; firebaseAvailable: boolean }>('/auth/config'),
  requestOtp: (payload: { phone: string; purpose: 'customer_login' | 'driver_login' | 'driver_register'; password?: string }) =>
    requestJson<{ requestId: string; expiresInSeconds: number }>('/auth/otp/request', { method: 'POST', body: JSON.stringify(payload) }),
  getCities: () => requestJson<{ cities: CityItem[] }>('/cities'),
  getVehicleTypes: () => requestJson<{ vehicleTypes: Vehicle[] }>('/vehicle-types'),
  getVehicles: () => requestJson<{ vehicles: FleetVehicle[] }>('/vehicles'),
  getFareRules: () => requestJson<{ fareRules: FareRule[] }>('/fare-rules'),
  getPaymentConfig: () => requestJson<{ onlineEnabled: boolean }>('/payments/config'),
  autocompletePlace: (input: string, sessionToken: string, cityOnly = false) =>
    requestJson<{ predictions: Array<{ placeId: string; description: string }> }>('/places/autocomplete', {
      method: 'POST', body: JSON.stringify({ input, sessionToken, cityOnly }),
    }),
  getPlaceDetails: (placeId: string, sessionToken: string) =>
    requestJson<{ address: string }>('/places/details', {
      method: 'POST', body: JSON.stringify({ placeId, sessionToken }),
    }),
  validateCoupon: (code: string, fare: number) => requestJson<{ code: string; discount: number }>('/coupons/validate', { method: 'POST', body: JSON.stringify({ code, fare }) }),
  getBookings: (phone: string) => requestJson<{ bookings: BookingRecord[] }>(`/bookings?phone=${encodeURIComponent(phone)}`),

  calculateDistance: (payload: {
    category: RideCategory;
    tripType: TripType;
    pickupCity: string;
    pickupAddress?: string;
    destinationCity?: string;
    destinationAddress?: string;
    pickupDate?: string;
    returnDate?: string;
  }) =>
    requestJson<DistanceCalculationResult>('/distance', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createBooking: (payload: Record<string, unknown>) =>
    requestJson<{ booking: BookingRecord }>('/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  initiatePayment: (id: string, phone: string) =>
    requestJson<{ keyId: string; orderId: string; amount: number; currency: string; booking: BookingRecord }>(`/bookings/${encodeURIComponent(id)}/payment/order`, {
      method: 'POST', body: JSON.stringify({ phone }),
    }),

  verifyPayment: (id: string, phone: string, paymentId: string, signature: string) =>
    requestJson<{ booking: BookingRecord }>(`/bookings/${encodeURIComponent(id)}/payment/verify`, {
      method: 'POST', body: JSON.stringify({ phone, paymentId, signature }),
    }),

  getPaymentStatus: (id: string, phone: string) =>
    requestJson<{ booking: BookingRecord }>(`/bookings/${encodeURIComponent(id)}/payment/status`, {
      method: 'POST', body: JSON.stringify({ phone }),
    }),

  cancelBooking: (id: string, phone: string, reason?: string) =>
    requestJson<{ booking: BookingRecord }>(`/bookings/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ phone, reason }),
    }),
  reviewBooking: (id: string, phone: string, rating: number, review: string) => requestJson<{ booking: BookingRecord }>(`/bookings/${encodeURIComponent(id)}/review`, { method: 'POST', body: JSON.stringify({ phone, rating, review }) }),
  getDriverLocation: (id: string, phone: string) => requestJson<{ location: { latitude: number; longitude: number; updatedAt: string } | null }>(`/bookings/${encodeURIComponent(id)}/driver-location?phone=${encodeURIComponent(phone)}`),

  loginCustomer: (payload: { phone: string; name?: string; email?: string; city?: string; otpRequestId?: string; otpCode?: string; firebaseIdToken?: string; whatsappOptIn?: boolean }) =>
    requestJson<{
      customer: { id: string; name: string; phone: string; email: string; city: string };
      customerToken: string;
      needsName: boolean;
    }>('/customers/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCustomerProfile: () => requestJson<{ customer: { id: string; name: string; phone: string; email: string; city: string } }>('/customers/profile'),
  updateCustomerProfile: (payload: { name: string; email: string; city: string }) =>
    requestJson<{ customer: { id: string; name: string; phone: string; email: string; city: string } }>('/customers/profile', { method: 'PUT', body: JSON.stringify(payload) }),

  registerDriver: (payload: {
    fullName: string;
    mobile: string;
    email?: string;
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
  }) =>
    requestJson<{ driver: DriverRecord }>('/drivers/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginDriver: (payload: { mobile: string; password: string; otpRequestId?: string; otpCode?: string; firebaseIdToken?: string; whatsappOptIn?: boolean }) =>
    requestJson<{ driver: DriverRecord; driverToken: string }>('/drivers/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDriverProfile: (driverToken: string) =>
    requestJson<{ driver: DriverRecord }>('/driver/me', {
      headers: { Authorization: `Bearer ${driverToken}` },
    }),
  setDriverAvailability: (token: string, isAvailable: boolean) => requestJson<{ driver: DriverRecord }>('/driver/availability', { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ isAvailable }) }),
  uploadDriverDocuments: (token: string, documents: DriverDocumentUploads) => requestJson<{ driver: DriverRecord }>('/driver/documents', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ documents }) }),
  getDriverDocument: async (token: string, kind: DriverDocumentKind): Promise<Blob> => {
    const res = await fetch(`${API_BASE}/driver/documents/${kind}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error('Could not open document.');
    return res.blob();
  },
  updateDriverLocation: (token: string, latitude: number, longitude: number) => requestJson<{ ok: boolean }>('/driver/location', { method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ latitude, longitude }) }),
  getDriverEarnings: (token: string) => requestJson<DriverEarningsReport>('/driver/earnings', { headers: { Authorization: `Bearer ${token}` } }),
  getDriverReviews: (token: string) => requestJson<{ reviews: DriverReview[] }>('/driver/reviews', { headers: { Authorization: `Bearer ${token}` } }),

  getDriverOpenRides: (driverToken: string) =>
    requestJson<{ rides: BookingRecord[]; driverCity: string; approvalStatus: string }>(
      '/driver/open-rides',
      {
        headers: { Authorization: `Bearer ${driverToken}` },
      }
    ),

  getDriverMyRides: (driverToken: string) =>
    requestJson<{ rides: BookingRecord[] }>('/driver/my-rides', {
      headers: { Authorization: `Bearer ${driverToken}` },
    }),

  acceptOpenRide: (driverToken: string, bookingId: string) =>
    requestJson<{ booking: BookingRecord }>(
      `/driver/rides/${encodeURIComponent(bookingId)}/accept`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
      }
    ),
  rejectOpenRide: (token: string, id: string) => requestJson<{ ok: boolean }>(`/driver/rides/${encodeURIComponent(id)}/reject`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }),

  updateDriverRideStatus: (
    driverToken: string,
    bookingId: string,
    status: 'completed' | 'in_progress'
  ) =>
    requestJson<{ booking: BookingRecord }>(
      `/driver/rides/${encodeURIComponent(bookingId)}/status`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: JSON.stringify({ status }),
      }
    ),
};

import {
  BookingRecord,
  CityItem,
  DistanceCalculationResult,
  DriverRecord,
  FareRule,
  FleetVehicle,
  RideCategory,
  TripType,
  Vehicle,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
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
  getCities: () => requestJson<{ cities: CityItem[] }>('/cities'),
  getVehicleTypes: () => requestJson<{ vehicleTypes: Vehicle[] }>('/vehicle-types'),
  getVehicles: () => requestJson<{ vehicles: FleetVehicle[] }>('/vehicles'),
  getFareRules: () => requestJson<{ fareRules: FareRule[] }>('/fare-rules'),
  getPaymentConfig: () => requestJson<{ onlineEnabled: boolean }>('/payments/config'),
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

  loginCustomer: (payload: { phone: string; name?: string; email?: string; city?: string }) =>
    requestJson<{
      customer: { id: string; name: string; phone: string; email: string; city: string };
    }>('/customers/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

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
    documentsUploaded: {
      profilePhoto: boolean;
      drivingLicence: boolean;
      vehicleRc: boolean;
      insurance: boolean;
    };
  }) =>
    requestJson<{ driver: DriverRecord }>('/drivers/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginDriver: (payload: { mobile: string; password: string }) =>
    requestJson<{ driver: DriverRecord; driverToken: string }>('/drivers/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDriverProfile: (driverToken: string) =>
    requestJson<{ driver: DriverRecord }>('/driver/me', {
      headers: { Authorization: `Bearer ${driverToken}` },
    }),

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

  updateDriverRideStatus: (
    driverToken: string,
    bookingId: string,
    status: 'completed' | 'driver_assigned'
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

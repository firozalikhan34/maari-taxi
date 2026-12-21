import {
  BookingRecord,
  CityItem,
  CustomerRecord,
  DriverApprovalStatus,
  DriverRecord,
  DriverDocumentKind,
  DriverDocumentUploads,
  FareRule,
  FleetVehicle,
  Vehicle,
} from '../../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export interface AdminUser {
  id: string;
  email: string;
  name: string;
}

export interface AdminStatusResponse {
  needsBootstrap: boolean;
  envPasscodeConfigured: boolean;
  hasAdminUser: boolean;
}

export interface AdminStats {
  driversTotal: number;
  driversPending: number;
  driversApproved: number;
  driversDeclined: number;
  citiesTotal: number;
  vehicleTypesTotal: number;
  vehiclesTotal: number;
  customersTotal: number;
  bookingsTotal: number;
  bookingsPending: number;
}

export interface PaymentRow {
  bookingId: string; createdAt: string; customerName: string; driverName: string;
  status: string; paymentMethod: string; paymentStatus: string;
  fare: number; commission: number; driverNet: number;
  cashCollectedAt: string | null; driverPaidAt: string | null;
}
export interface PaymentSummary {
  onlineReceived: number; cashCommissionReceived: number; cashCommissionDue: number;
  driverPayable: number; driverPaid: number;
}
export interface CouponRecord { code: string; discountType: 'fixed' | 'percent'; discountValue: number; maxDiscount: number; expiresAt: string; isActive: boolean; }
export interface WhatsAppConfig { configured: boolean; otpRequired: boolean; templates: { otp: boolean; rideConfirmed: boolean; rideCompleted: boolean; adminMessage: boolean } }

export class AdminAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function adminRequest<T>(
  path: string,
  token: string | null,
  options?: RequestInit
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      throw new AdminAuthError(data.error || 'Admin session expired.', 401);
    }
    throw new Error(data.error || `Admin API error (${res.status})`);
  }
  return data as T;
}

export const adminApi = {
  getWhatsAppConfig: (token: string) => adminRequest<WhatsAppConfig>('/admin/whatsapp/config', token),
  sendWhatsAppMessage: (token: string, payload: { recipientType: 'driver' | 'customer'; recipientId: string; message: string }) =>
    adminRequest<{ messageId: string; status: 'accepted_by_meta' }>('/admin/whatsapp/messages', token, { method: 'POST', body: JSON.stringify(payload) }),
  getStatus: () => adminRequest<AdminStatusResponse>('/admin/status', null),

  bootstrap: (payload: { name: string; email: string; password: string }) =>
    adminRequest<{ token: string; admin: AdminUser }>('/admin/bootstrap', null, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    adminRequest<{ token: string; admin: AdminUser }>('/admin/login', null, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getStats: (token: string) => adminRequest<{ stats: AdminStats }>('/admin/stats', token),
  getPayments: (token: string) => adminRequest<{ payments: PaymentRow[]; summary: PaymentSummary }>('/admin/payments', token),
  settlePayment: (token: string, bookingId: string, kind: 'driver_paid' | 'cash_commission_collected') =>
    adminRequest<{ ok: boolean }>(`/admin/payments/${encodeURIComponent(bookingId)}/settlement`, token, { method: 'PATCH', body: JSON.stringify({ kind }) }),
  getCoupons: (token: string) => adminRequest<{ coupons: CouponRecord[] }>('/admin/coupons', token),
  createCoupon: (token: string, coupon: Omit<CouponRecord, 'isActive'>) => adminRequest<{ ok: boolean }>('/admin/coupons', token, { method: 'POST', body: JSON.stringify(coupon) }),
  setCouponActive: (token: string, code: string, isActive: boolean) => adminRequest<{ ok: boolean }>(`/admin/coupons/${encodeURIComponent(code)}`, token, { method: 'PATCH', body: JSON.stringify({ isActive }) }),

  // Drivers
  getDrivers: (token: string, params?: { status?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== 'all') sp.set('status', params.status);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return adminRequest<{ drivers: DriverRecord[] }>(
      `/admin/drivers${qs ? `?${qs}` : ''}`,
      token
    );
  },
  getDriver: (token: string, id: string) =>
    adminRequest<{ driver: DriverRecord }>(`/admin/drivers/${encodeURIComponent(id)}`, token),
  getDriverDocument: async (token: string, id: string, kind: DriverDocumentKind): Promise<Blob> => {
    const res = await fetch(`${API_BASE}/admin/drivers/${encodeURIComponent(id)}/documents/${kind}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) throw new AdminAuthError('Admin session expired.', 401);
    if (!res.ok) throw new Error(res.status === 404 ? 'Document not found on server.' : 'Could not open driver document.');
    return res.blob();
  },

  createDriver: (
    token: string,
    payload: {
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
      approvalStatus: DriverApprovalStatus;
      badgeNumber?: string;
      statusNote?: string;
      documents: DriverDocumentUploads;
    }
  ) =>
    adminRequest<{ driver: DriverRecord }>('/admin/drivers', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDriver: (
    token: string,
    id: string,
    payload: Partial<DriverRecord> & { password?: string }
  ) =>
    adminRequest<{ driver: DriverRecord }>(`/admin/drivers/${encodeURIComponent(id)}`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateDriverStatus: (
    token: string,
    id: string,
    payload: { approvalStatus: DriverApprovalStatus; statusNote?: string }
  ) =>
    adminRequest<{ driver: DriverRecord }>(
      `/admin/drivers/${encodeURIComponent(id)}/status`,
      token,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  deleteDriver: (token: string, id: string) =>
    adminRequest<{ ok: boolean }>(`/admin/drivers/${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    }),

  // Cities
  getCities: (token: string) => adminRequest<{ cities: CityItem[] }>('/admin/cities', token),

  createCity: (
    token: string,
    payload: { name: string; state: string; airport?: string; isActive?: boolean }
  ) =>
    adminRequest<{ city: CityItem }>('/admin/cities', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCity: (token: string, id: string, payload: Partial<CityItem>) =>
    adminRequest<{ city: CityItem }>(`/admin/cities/${encodeURIComponent(id)}`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCity: (token: string, id: string) =>
    adminRequest<{ ok: boolean }>(`/admin/cities/${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    }),

  // Vehicle Types
  getVehicleTypes: (token: string) =>
    adminRequest<{ vehicleTypes: Vehicle[] }>('/admin/vehicle-types', token),

  createVehicleType: (token: string, payload: Record<string, unknown>) =>
    adminRequest<{ vehicleType: Vehicle }>('/admin/vehicle-types', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateVehicleType: (token: string, id: string, payload: Record<string, unknown>) =>
    adminRequest<{ vehicleType: Vehicle }>(
      `/admin/vehicle-types/${encodeURIComponent(id)}`,
      token,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  deleteVehicleType: (token: string, id: string) =>
    adminRequest<{ ok: boolean }>(`/admin/vehicle-types/${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    }),

  // Fleet Vehicles
  getVehicles: (token: string) =>
    adminRequest<{ vehicles: FleetVehicle[] }>('/admin/vehicles', token),

  createVehicle: (token: string, payload: Record<string, unknown>) =>
    adminRequest<{ vehicle: FleetVehicle }>('/admin/vehicles', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateVehicle: (token: string, id: string, payload: Record<string, unknown>) =>
    adminRequest<{ vehicle: FleetVehicle }>(`/admin/vehicles/${encodeURIComponent(id)}`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteVehicle: (token: string, id: string) =>
    adminRequest<{ ok: boolean }>(`/admin/vehicles/${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    }),

  // Customers
  getCustomers: (token: string, q?: string) => {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    return adminRequest<{ customers: CustomerRecord[] }>(`/admin/customers${qs}`, token);
  },

  getCustomerBookings: (token: string, customerId: string) =>
    adminRequest<{ bookings: BookingRecord[] }>(
      `/admin/customers/${encodeURIComponent(customerId)}/bookings`,
      token
    ),

  // Bookings / Rides
  getBookings: (token: string, params?: { status?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== 'all') sp.set('status', params.status);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return adminRequest<{ bookings: BookingRecord[] }>(
      `/admin/bookings${qs ? `?${qs}` : ''}`,
      token
    );
  },

  updateBookingStatus: (
    token: string,
    bookingId: string,
    status: BookingRecord['status'],
    statusNote?: string
  ) =>
    adminRequest<{ booking: BookingRecord }>(
      `/admin/bookings/${encodeURIComponent(bookingId)}/status`,
      token,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, statusNote }),
      }
    ),

  assignDriverToBooking: (token: string, bookingId: string, driverId: string) =>
    adminRequest<{ booking: BookingRecord }>(
      `/admin/bookings/${encodeURIComponent(bookingId)}/assign-driver`,
      token,
      {
        method: 'PATCH',
        body: JSON.stringify({ driverId }),
      }
    ),

  makeRideOpen: (token: string, bookingId: string) =>
    adminRequest<{ booking: BookingRecord; nearbyDriversCount: number }>(
      `/admin/bookings/${encodeURIComponent(bookingId)}/open-ride`,
      token,
      {
        method: 'PATCH',
      }
    ),

  // Fare Rules Configuration (KM & Hours / Hourly)
  getFareRules: (token: string) =>
    adminRequest<{ fareRules: FareRule[] }>('/admin/fare-rules', token),

  upsertFareRule: (token: string, payload: Partial<FareRule>) =>
    adminRequest<{ fareRule: FareRule }>('/admin/fare-rules', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateFareRule: (token: string, id: string, payload: Partial<FareRule>) =>
    adminRequest<{ fareRule: FareRule }>(`/admin/fare-rules/${encodeURIComponent(id)}`, token, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteFareRule: (token: string, id: string) =>
    adminRequest<{ ok: boolean }>(`/admin/fare-rules/${encodeURIComponent(id)}`, token, {
      method: 'DELETE',
    }),
};

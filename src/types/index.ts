export type RideCategory = 'outstation' | 'local' | 'airport';

export type TripType = 
  | 'one-way' 
  | 'round-trip'
  | 'local-4hr-40km'
  | 'local-8hr-80km'
  | 'local-12hr-120km'
  | 'to-airport'
  | 'from-airport';

export interface CityItem {
  id: string;
  name: string;
  state: string;
  airport?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface Vehicle {
  id: string;
  slug?: string;
  name: string;
  category: string;
  tagline: string;
  models: string;
  seatingCapacity: number;
  luggageCapacity: number;
  ac: boolean;
  ratePerKm: number;
  baseFareMultiplier: number;
  image: string;
  features: string[];
  recommendedFor: string;
  isActive?: boolean;
}

export interface FleetVehicle {
  id: string;
  vehicleTypeId: string;
  vehicleTypeName?: string;
  vehicleCategory?: string;
  regNumber: string;
  modelName: string;
  color: string;
  cityName: string;
  driverId?: string | null;
  driverName?: string | null;
  fuelType: string;
  status: 'active' | 'maintenance' | 'inactive';
  createdAt: string;
}

export type FareBillingMode = 'km_and_hours' | 'hours';

export interface FareRule {
  id: string;
  vehicleTypeId: string;
  vehicleTypeName?: string;
  vehicleSlug?: string;
  rideCategory: RideCategory;
  billingMode: FareBillingMode;
  baseFare: number;
  perKmRate: number;
  perHourRate: number;
  minKm: number;
  minHours: number;
  driverAllowance: number;
  nightCharge: number;
  tollTax?: number;
  extraKmRate: number;
  extraHourRate: number;
  gstPercent: number;
  isActive: boolean;
  updatedAt?: string;
}

export interface FareBreakdown {
  baseFare: number;
  distanceCharge?: number;
  hourlyCharge?: number;
  driverAllowance: number;
  nightCharge?: number;
  tollTax?: number;
  gstAmount: number;
  discountAmount?: number;
  couponCode?: string;
  totalFare: number;
  extraKmRate: number;
  extraHourRate?: number;
  billableKm?: number;
  billableHours?: number;
  extraKmCharged?: number;
  billingMode?: FareBillingMode;
  perKmRateApplied?: number;
  perHourRateApplied?: number;
  gstPercentApplied?: number;
}

export interface DistanceCalculationResult {
  oneWayKm: number;
  oneWayMinutes: number;
  oneWayHours: number;
  distanceKm: number;
  hours: number;
  tripDays: number;
  provider: 'google_routes';
  providerLabel: string;
  originResolved: string;
  destinationResolved: string;
  quotaExceeded?: boolean;
  quoteToken: string;
}

export interface BookingDraft {
  category: RideCategory;
  tripType: TripType;
  pickupCity: string;
  pickupAddress: string;
  destinationCity: string;
  destinationAddress: string;
  pickupDate: string;
  pickupTime: string;
  returnDate?: string;
  returnTime?: string;
  estimatedDistanceKm?: number;
  estimatedHours?: number;
  distanceSource?: string;
  passengers: number;
  luggage: number;
  flightNumber?: string;
  selectedVehicleId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  specialInstructions?: string;
}

export type BookingStatus = 
  | 'pending_payment'
  | 'pending_driver_assignment'
  | 'driver_offered'
  | 'driver_assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type DispatchMode = 'direct' | 'open';

export interface AssignedDriver {
  id?: string;
  name: string;
  phone: string;
  rating: number;
  vehicleNumber: string;
  vehicleModel: string;
  driverPhotoUrl?: string;
  badgeNumber: string;
}

export interface BookingRecord {
  id: string;
  createdAt: string;
  category: RideCategory;
  tripType: TripType;
  pickupCity: string;
  pickupAddress: string;
  destinationCity: string;
  destinationAddress: string;
  pickupDate: string;
  pickupTime: string;
  returnDate?: string;
  returnTime?: string;
  passengers: number;
  luggage: number;
  flightNumber?: string;
  vehicle: Vehicle;
  estimatedDistanceKm: number;
  estimatedHours?: number;
  fareBreakdown: FareBreakdown;
  paymentMethod?: 'cash' | 'online';
  paymentStatus?: 'unpaid' | 'pending' | 'paid';
  razorpayPaymentId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  specialInstructions?: string;
  status: BookingStatus;
  dispatchMode?: DispatchMode;
  statusNote: string;
  assignedDriver?: AssignedDriver;
  rideStartedAt?: string;
  rideCompletedAt?: string;
  reviewRating?: number;
  reviewText?: string;
  couponCode?: string;
  discountAmount?: number;
}

export interface DriverApplication {
  id: string;
  appliedAt: string;
  fullName: string;
  mobile: string;
  email: string;
  dlNumber: string;
  vehicleCategory: string;
  vehicleRegNumber: string;
  city: string;
  address: string;
  experienceYears: number;
  documentsUploaded: {
    profilePhoto: boolean;
    drivingLicence: boolean;
    aadhaar: boolean;
    vehicleRc: boolean;
    insurance: boolean;
  };
  status: 'under_review' | 'approved' | 'rejected';
}

export type DriverApprovalStatus = 'pending' | 'approved' | 'declined' | 'blocked';

export type DriverDocumentKind = 'profilePhoto' | 'drivingLicence' | 'aadhaar' | 'vehicleRc' | 'insurance' | 'carPhoto1' | 'carPhoto2' | 'carPhoto3';
export type DriverDocumentUploads = Partial<Record<DriverDocumentKind, string>>;

export interface DriverEarning {
  bookingId: string;
  completedAt: string;
  fare: number;
  commission: number;
  netEarning: number;
  paymentMethod: string;
  settledAt?: string;
}

export interface DriverEarningsReport {
  commissionPercent: number;
  rides: DriverEarning[];
  netTotal: number;
  onlinePayable: number;
  cashCommissionDue: number;
}

export interface DriverReview {
  bookingId: string;
  rating: number;
  review: string;
  reviewedAt: string;
}

export interface DriverRecord {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  dlNumber: string;
  vehicleCategory: string;
  vehicleRegNumber: string;
  city: string;
  address: string;
  experienceYears: number;
  rating: number;
  badgeNumber: string;
  documentsUploaded: {
    profilePhoto: boolean;
    drivingLicence: boolean;
    aadhaar: boolean;
    vehicleRc: boolean;
    insurance: boolean;
    carPhoto1: boolean;
    carPhoto2: boolean;
    carPhoto3: boolean;
  };
  approvalStatus: DriverApprovalStatus;
  statusNote?: string;
  isAvailable: boolean;
  appliedAt: string;
  updatedAt: string;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  createdAt: string;
  lastActiveAt: string;
  totalBookings: number;
  completedBookings: number;
  totalSpent: number;
}

export interface UserProfile {
  name: string;
  phone: string;
  email: string;
  city: string;
  isLoggedIn: boolean;
}

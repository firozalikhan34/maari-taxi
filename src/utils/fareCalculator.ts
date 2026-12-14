import {
  BookingDraft,
  FareBreakdown,
  FareRule,
  RideCategory,
  TripType,
  Vehicle,
} from '../types';

const ROUTE_PRESETS: Array<{ from: string; to: string; km: number; hours: number }> = [
  { from: 'mumbai', to: 'pune', km: 155, hours: 4 },
  { from: 'delhi', to: 'agra', km: 230, hours: 5 },
  { from: 'delhi', to: 'jaipur', km: 280, hours: 6 },
  { from: 'bengaluru', to: 'mysuru', km: 145, hours: 4 },
  { from: 'ahmedabad', to: 'vadodara', km: 115, hours: 3 },
  { from: 'ahmedabad', to: 'surat', km: 265, hours: 6 },
  { from: 'jaipur', to: 'udaipur', km: 395, hours: 7 },
  { from: 'chandigarh', to: 'shimla', km: 115, hours: 4 },
];

export function calculateTripDays(
  tripType: TripType,
  pickupDate?: string,
  returnDate?: string
): number {
  if (tripType !== 'round-trip') return 1;
  if (pickupDate && returnDate) {
    const start = new Date(`${pickupDate}T00:00:00Z`).getTime();
    const end = new Date(`${returnDate}T00:00:00Z`).getTime();
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      return Math.max(2, Math.round((end - start) / 86400000) + 1);
    }
  }
  return 2;
}

export function suggestDistanceAndHours(
  category: RideCategory,
  tripType: TripType,
  pickupCity: string = '',
  destinationCity: string = '',
  pickupDate?: string,
  returnDate?: string
): { distanceKm: number; hours: number } {
  if (category === 'local') {
    if (tripType === 'local-4hr-40km') return { distanceKm: 40, hours: 4 };
    if (tripType === 'local-12hr-120km') return { distanceKm: 120, hours: 12 };
    if (tripType === 'round-trip') return { distanceKm: 80, hours: 8 };
    return { distanceKm: 80, hours: 8 };
  }

  if (category === 'airport') {
    if (tripType === 'round-trip') {
      return { distanceKm: 70, hours: 4 };
    }
    return { distanceKm: 35, hours: 2 };
  }

  const from = pickupCity.toLowerCase();
  const to = destinationCity.toLowerCase();
  const matched = ROUTE_PRESETS.find(
    (r) =>
      (from.includes(r.from) && to.includes(r.to)) ||
      (from.includes(r.to) && to.includes(r.from))
  );

  const oneWayKm = matched ? matched.km : 160;
  const oneWayHrs = matched ? matched.hours : 4;

  if (tripType === 'round-trip') {
    const tripDays = calculateTripDays(tripType, pickupDate, returnDate);
    return {
      distanceKm: oneWayKm * 2,
      hours: Math.max(oneWayHrs * 2 + 2, (tripDays - 1) * 12 + oneWayHrs),
    };
  }
  return { distanceKm: oneWayKm, hours: oneWayHrs };
}

export function buildDefaultFareRule(vehicle: Vehicle, rideCategory: RideCategory): FareRule {
  const mult = vehicle.baseFareMultiplier || 1;
  if (rideCategory === 'outstation') {
    return {
      id: `default_${vehicle.id}_outstation`,
      vehicleTypeId: vehicle.id,
      rideCategory: 'outstation',
      billingMode: 'km_and_hours',
      baseFare: 0,
      perKmRate: vehicle.ratePerKm,
      perHourRate: 0,
      minKm: 250,
      minHours: 4,
      driverAllowance: 300,
      nightCharge: 0,
      tollTax: 0,
      extraKmRate: vehicle.ratePerKm,
      extraHourRate: Math.round(130 * mult),
      gstPercent: 0,
      isActive: true,
    };
  }

  if (rideCategory === 'airport') {
    return {
      id: `default_${vehicle.id}_airport`,
      vehicleTypeId: vehicle.id,
      rideCategory: 'airport',
      billingMode: 'hours',
      baseFare: Math.round(350 * mult),
      perKmRate: 0,
      perHourRate: Math.round(280 * mult),
      minKm: 0,
      minHours: 2,
      driverAllowance: 150,
      nightCharge: 0,
      extraKmRate: vehicle.ratePerKm,
      extraHourRate: Math.round(300 * mult),
      gstPercent: 5,
      isActive: true,
    };
  }

  // local
  return {
    id: `default_${vehicle.id}_local`,
    vehicleTypeId: vehicle.id,
    rideCategory: 'local',
    billingMode: 'hours',
    baseFare: Math.round(350 * mult),
    perKmRate: 0,
    perHourRate: Math.round(240 * mult),
    minKm: 0,
    minHours: 4,
    driverAllowance: 150,
    nightCharge: 0,
    extraKmRate: vehicle.ratePerKm,
    extraHourRate: Math.round(260 * mult),
    gstPercent: 5,
    isActive: true,
  };
}

export function findMatchingFareRule(
  fareRules: FareRule[],
  vehicle: Vehicle,
  rideCategory: RideCategory
): FareRule {
  const found = fareRules.find(
    (r) =>
      (r.vehicleTypeId === vehicle.id || (vehicle.slug && r.vehicleSlug === vehicle.slug)) &&
      r.rideCategory === rideCategory &&
      r.isActive !== false
  );
  return found || buildDefaultFareRule(vehicle, rideCategory);
}

export function calculateDynamicFare(params: {
  vehicle: Vehicle;
  rule: FareRule;
  category: RideCategory;
  tripType: TripType;
  distanceKm: number;
  hours: number;
  pickupDate?: string;
  pickupTime?: string;
  returnDate?: string;
}): FareBreakdown {
  const { vehicle, rule, category, tripType, distanceKm, hours, pickupDate, pickupTime, returnDate } = params;

  const roundedKm = Math.max(0, Math.round(distanceKm));
  const tripDays = calculateTripDays(tripType, pickupDate, returnDate);
  const billableKm = category === 'outstation'
    ? tripType === 'round-trip' ? Math.max(roundedKm, Math.max(250, rule.minKm || 0) * tripDays) : roundedKm
    : rule.billingMode === 'km_and_hours'
      ? Math.max(Math.max(1, roundedKm), rule.minKm || 0)
      : roundedKm;

  let pkgMinHours = rule.minHours || 1;
  if (category === 'local') {
    if (tripType === 'local-4hr-40km') pkgMinHours = Math.max(pkgMinHours, 4);
    else if (tripType === 'local-12hr-120km') pkgMinHours = Math.max(pkgMinHours, 12);
    else pkgMinHours = Math.max(pkgMinHours, 8);
  } else if (category === 'airport' && tripType === 'round-trip') {
    pkgMinHours = Math.max(pkgMinHours * 2, 4);
  }
  const billableHours = Math.max(Math.max(1, Math.round(hours)), pkgMinHours);

  const baseFare = category === 'outstation' ? 0 : Math.round(rule.baseFare || 0);
  let distanceCharge = 0;
  let extraKmCharged = 0;

  if (category === 'outstation' || rule.billingMode === 'km_and_hours') {
    distanceCharge = Math.round(billableKm * (rule.perKmRate || 0));
  } else if ((rule.perKmRate || 0) > 0) {
    distanceCharge = Math.round(billableKm * (rule.perKmRate || 0));
  } else {
    // Hourly packages include standard city/airport KM radius; excess KM billed at extraKmRate
    const includedKm =
      category === 'local'
        ? tripType === 'local-4hr-40km'
          ? 40
          : tripType === 'local-12hr-120km'
          ? 120
          : 80
        : tripType === 'round-trip'
        ? 80
        : 40;
    if (billableKm > includedKm) {
      extraKmCharged = billableKm - includedKm;
      distanceCharge = Math.round(extraKmCharged * (rule.extraKmRate || vehicle.ratePerKm || 0));
    }
  }

  const hourlyCharge = category === 'outstation' ? 0 : Math.round(billableHours * (rule.perHourRate || 0));

  const allowanceMultiplier =
    tripType === 'round-trip' ? tripDays : 1;
  const driverAllowance = Math.round((rule.driverAllowance || 0) * allowanceMultiplier);
  const timeMatch = /^\s*(\d{1,2}):\d{2}\s*(AM|PM)?/i.exec(pickupTime || '');
  const hour = timeMatch ? (Number(timeMatch[1]) % (timeMatch[2] ? 12 : 24)) + (timeMatch[2]?.toUpperCase() === 'PM' ? 12 : 0) : NaN;
  const nightCharge = Number.isFinite(hour) && (hour >= 23 || hour < 5) ? Math.round(rule.nightCharge || 0) : 0;
  const tollTax = category === 'outstation' ? Math.round(rule.tollTax || 0) : 0;

  const subtotal = baseFare + distanceCharge + hourlyCharge + driverAllowance + nightCharge + tollTax;
  const gstPercent = category === 'outstation' ? 0 : Number(rule.gstPercent ?? 5);
  const gstAmount = Math.round(subtotal * (gstPercent / 100));
  const totalFare = subtotal + gstAmount;

  return {
    baseFare,
    distanceCharge,
    hourlyCharge,
    driverAllowance,
    nightCharge,
    tollTax,
    gstAmount,
    totalFare,
    extraKmRate: rule.extraKmRate || rule.perKmRate || vehicle.ratePerKm || 12,
    extraHourRate: rule.extraHourRate || rule.perHourRate || 200,
    billableKm,
    billableHours,
    extraKmCharged,
    billingMode: rule.billingMode,
    perKmRateApplied: rule.perKmRate,
    perHourRateApplied: rule.perHourRate,
    gstPercentApplied: gstPercent,
  };
}

export function resolveDraftMetrics(draft: BookingDraft): {
  distanceKm: number;
  hours: number;
} {
  const suggested = suggestDistanceAndHours(
    draft.category,
    draft.tripType,
    draft.pickupCity,
    draft.destinationCity,
    draft.pickupDate,
    draft.returnDate
  );

  if (draft.category === 'local') {
    const pkgHours =
      draft.tripType === 'local-4hr-40km'
        ? 4
        : draft.tripType === 'local-12hr-120km'
        ? 12
        : 8;
    const pkgKm =
      draft.tripType === 'local-4hr-40km'
        ? 40
        : draft.tripType === 'local-12hr-120km'
        ? 120
        : 80;
    return {
      distanceKm: draft.estimatedDistanceKm && draft.estimatedDistanceKm > 0 ? draft.estimatedDistanceKm : pkgKm,
      hours: draft.estimatedHours && draft.estimatedHours > 0 ? Math.max(draft.estimatedHours, pkgHours) : pkgHours,
    };
  }

  return {
    distanceKm:
      draft.estimatedDistanceKm && draft.estimatedDistanceKm > 0
        ? draft.estimatedDistanceKm
        : suggested.distanceKm,
    hours:
      draft.estimatedHours && draft.estimatedHours > 0
        ? draft.estimatedHours
        : suggested.hours,
  };
}

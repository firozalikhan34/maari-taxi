import assert from 'node:assert/strict';
import { startIsolatedApi, withGoogleQuote } from './google-test-helper.mjs';

const api = process.env.TEST_API_BASE ? { base: process.env.TEST_API_BASE } : await startIsolatedApi(3198);
const base = api.base;
async function call(path, method = 'GET', body, token, expected = 200) {
  const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}
try {
const admin = await call('/admin/bootstrap', 'POST', { name: 'Admin Test', email: 'admin-test@example.com', password: 'testpass123' }, undefined, 201);
const token = admin.token;
const vt = (await call('/admin/vehicle-types', 'POST', { name: 'Test Sedan', slug: 'sedan-test', models: 'Test', ratePerKm: 12 }, token, 201)).vehicleType;
const rule = (await call('/admin/fare-rules', 'GET', undefined, token)).fareRules.find(r => r.vehicleTypeId === vt.id && r.rideCategory === 'outstation');
assert.ok(rule);
await call(`/admin/fare-rules/${rule.id}`, 'PUT', { perKmRate: 12, driverAllowance: 300, nightCharge: 150, tollTax: 80, minKm: 250 }, token);
await call('/admin/coupons', 'POST', { code: 'SAVE10', discountType: 'percent', discountValue: 10, maxDiscount: 100, expiresAt: '' }, token, 201);
const pickupDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const returnDate = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10);
const booking = { category: 'outstation', pickupCity: 'Pune', pickupAddress: 'Pune Railway Station', destinationCity: 'Mumbai', destinationAddress: 'Mumbai Central Station', pickupDate, selectedVehicleId: vt.id, customerName: 'Test Passenger', customerPhone: '9999999999', paymentMethod: 'cash', estimatedDistanceKm: 1, estimatedHours: 1 };
const day = (await call('/bookings', 'POST', await withGoogleQuote(call, { ...booking, tripType: 'one-way', pickupTime: '10:00 AM' }), undefined, 201)).booking;
assert.equal(day.fareBreakdown.totalFare, 100 * 12 + 300 + 80);
assert.equal(day.fareBreakdown.nightCharge, 0);
const night = (await call('/bookings', 'POST', await withGoogleQuote(call, { ...booking, tripType: 'one-way', pickupTime: '11:30 PM', couponCode: 'SAVE10' }), undefined, 201)).booking;
assert.equal(night.fareBreakdown.nightCharge, 150);
assert.equal(night.fareBreakdown.discountAmount, 100);
assert.equal(night.fareBreakdown.totalFare, 100 * 12 + 300 + 80 + 150 - 100);
const round = (await call('/bookings', 'POST', await withGoogleQuote(call, { ...booking, tripType: 'round-trip', returnDate, pickupTime: '10:00 AM' }), undefined, 201)).booking;
assert.equal(round.fareBreakdown.billableKm, 500);
assert.equal(round.fareBreakdown.totalFare, 500 * 12 + 2 * 300 + 80);
const png = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(120)]).toString('base64')}`;
const driver = (await call('/drivers/register', 'POST', { fullName: 'Test Driver', mobile: '9876543210', password: 'testpass123', dlNumber: 'MH12345', vehicleCategory: 'sedan-test', vehicleRegNumber: 'MH12AB1234', city: 'Pune', address: 'Pune', experienceYears: 2, documents: { profilePhoto: png, drivingLicence: png, aadhaar: png, vehicleRc: png, insurance: png } }, undefined, 201)).driver;
await call(`/admin/drivers/${driver.id}/status`, 'PATCH', { approvalStatus: 'approved' }, token);
const driverToken = (await call('/drivers/login', 'POST', { mobile: '9876543210', password: 'testpass123' })).driverToken;
await call(`/admin/bookings/${day.id}/assign-driver`, 'PATCH', { driverId: driver.id }, token);
await call(`/admin/drivers/${driver.id}/status`, 'PATCH', { approvalStatus: 'blocked' }, token, 409);
await call(`/driver/rides/${day.id}/accept`, 'POST', undefined, driverToken);
await call(`/driver/rides/${day.id}/status`, 'PATCH', { status: 'in_progress' }, driverToken);
await call(`/driver/rides/${day.id}/status`, 'PATCH', { status: 'completed' }, driverToken);
const report = await call('/admin/payments', 'GET', undefined, token);
assert.equal(report.summary.cashCommissionDue > 0, true);
await call(`/admin/payments/${day.id}/settlement`, 'PATCH', { kind: 'cash_commission_collected' }, token);
const settled = await call('/admin/payments', 'GET', undefined, token);
assert.equal(settled.summary.cashCommissionDue, 0);
const wallet = await call('/driver/earnings', 'GET', undefined, driverToken);
assert.equal(wallet.cashCommissionDue, 0);
await call(`/admin/drivers/${driver.id}/status`, 'PATCH', { approvalStatus: 'blocked' }, token);
assert.equal((await call('/admin/drivers?status=blocked', 'GET', undefined, token)).drivers.some(d => d.id === driver.id), true);
await call('/driver/me', 'GET', undefined, driverToken, 403);
await call('/drivers/login', 'POST', { mobile: '9876543210', password: 'testpass123' }, undefined, 403);
console.log('Admin flow smoke test passed.');
} finally {
  await api.stop?.();
}

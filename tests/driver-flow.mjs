import assert from 'node:assert/strict';
import { startIsolatedApi, withGoogleQuote } from './google-test-helper.mjs';

const api = process.env.TEST_API_BASE ? { base: process.env.TEST_API_BASE } : await startIsolatedApi(3199);
const base = api.base;
async function call(path, method = 'GET', body, token, expected = 200) {
  const response = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}

try {
const png = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(120)]).toString('base64')}`;
const maxPng = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(2 * 1024 * 1024 - 8)]).toString('base64')}`;
const oversizedPng = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(2 * 1024 * 1024 - 7)]).toString('base64')}`;
const pickupDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const admin = await call('/admin/bootstrap', 'POST', { name: 'Test Admin', email: 'test@example.com', password: 'testpass123' }, undefined, 201);
const adminToken = admin.token;
await call('/admin/cities', 'POST', { name: 'Pune', state: 'Maharashtra' }, adminToken, 201);
const vehicle = await call('/admin/vehicle-types', 'POST', { name: 'Sedan', slug: 'sedan', models: 'Test Sedan', ratePerKm: 12 }, adminToken, 201);
const driverData = { fullName: 'Test Driver', mobile: '9876543210', password: 'testpass123', dlNumber: 'MH12345', vehicleCategory: 'sedan', vehicleRegNumber: 'MH12AB1234', city: 'Pune', address: 'Pune', experienceYears: 2 };
const incomplete = await call('/admin/drivers', 'POST', { ...driverData, mobile: '8888888888', vehicleRegNumber: 'MH12AB8888', approvalStatus: 'approved' }, adminToken, 201);
assert.equal(incomplete.driver.approvalStatus, 'pending');
await call(`/admin/drivers/${incomplete.driver.id}/status`, 'PATCH', { approvalStatus: 'approved' }, adminToken, 409);
const adminCreated = await call('/admin/drivers', 'POST', {
  ...driverData,
  mobile: '7777777777',
  vehicleRegNumber: 'MH12AB7777',
  approvalStatus: 'approved',
  documents: { profilePhoto: png, drivingLicence: png, aadhaar: png, vehicleRc: png, insurance: png, carPhoto1: maxPng, carPhoto2: png },
}, adminToken, 201);
assert.equal(adminCreated.driver.documentsUploaded.aadhaar, true);
assert.equal(adminCreated.driver.documentsUploaded.carPhoto1, true);
assert.equal(adminCreated.driver.documentsUploaded.carPhoto3, false);
assert.equal(adminCreated.driver.approvalStatus, 'approved');
const carPhoto = await fetch(`${base}/admin/drivers/${adminCreated.driver.id}/documents/carPhoto1`, { headers: { Authorization: `Bearer ${adminToken}` } });
assert.equal(carPhoto.status, 200);
assert.equal(carPhoto.headers.get('content-type'), 'image/png');
await call('/admin/drivers', 'POST', {
  ...driverData,
  mobile: '6666666666',
  vehicleRegNumber: 'MH12AB6666',
  documents: { profilePhoto: png, drivingLicence: png, aadhaar: png, vehicleRc: png, insurance: png, carPhoto1: oversizedPng },
}, adminToken, 400);
await call('/drivers/register', 'POST', driverData, undefined, 400);
await call('/drivers/register', 'POST', { ...driverData, documents: { drivingLicence: png, aadhaar: png, vehicleRc: png, insurance: png } }, undefined, 400);
const registration = await call('/drivers/register', 'POST', { ...driverData, documents: { profilePhoto: png, drivingLicence: png, aadhaar: png, vehicleRc: png, insurance: png } }, undefined, 201);
assert.equal(registration.driver.documentsUploaded.aadhaar, true);
await call(`/admin/drivers/${registration.driver.id}/status`, 'PATCH', { approvalStatus: 'approved' }, adminToken);
const login = await call('/drivers/login', 'POST', { mobile: driverData.mobile, password: driverData.password });
const driverToken = login.driverToken;
await call('/driver/availability', 'PUT', { isAvailable: false }, driverToken);
let offline = await call('/driver/open-rides', 'GET', undefined, driverToken);
assert.equal(offline.rides.length, 0);
await call('/driver/availability', 'PUT', { isAvailable: true }, driverToken);
const createRide = async () => {
  const result = await call('/bookings', 'POST', await withGoogleQuote(call, { category: 'outstation', tripType: 'one-way', pickupCity: 'Pune', pickupAddress: 'Pune Railway Station', destinationCity: 'Mumbai', destinationAddress: 'Mumbai Central Station', pickupDate, pickupTime: '10:00 AM', selectedVehicleId: vehicle.vehicleType.id, customerName: 'Test Passenger', customerPhone: '9999999999', paymentMethod: 'cash' }), undefined, 201);
  await call(`/admin/bookings/${result.booking.id}/open-ride`, 'PATCH', {}, adminToken);
  return result.booking.id;
};
const directBooking = await call('/bookings', 'POST', await withGoogleQuote(call, { category: 'outstation', tripType: 'one-way', pickupCity: 'Pune', pickupAddress: 'Pune Railway Station', destinationCity: 'Mumbai', destinationAddress: 'Mumbai Central Station', pickupDate, pickupTime: '10:00 AM', selectedVehicleId: vehicle.vehicleType.id, customerName: 'Test Passenger', customerPhone: '9999999999', paymentMethod: 'cash' }), undefined, 201);
await call(`/admin/bookings/${directBooking.booking.id}/assign-driver`, 'PATCH', { driverId: registration.driver.id }, adminToken);
await call(`/admin/bookings/${directBooking.booking.id}/status`, 'PATCH', { status: 'completed' }, adminToken, 409);
let direct = await call('/driver/my-rides', 'GET', undefined, driverToken);
assert.equal(direct.rides.find((ride) => ride.id === directBooking.booking.id)?.customerPhone, '');
const customerList = await call('/bookings?phone=9999999999');
assert.equal(customerList.bookings.find((ride) => ride.id === directBooking.booking.id)?.assignedDriver, undefined);
await call(`/driver/rides/${directBooking.booking.id}/accept`, 'POST', undefined, driverToken);
direct = await call('/driver/my-rides', 'GET', undefined, driverToken);
assert.equal(direct.rides.find((ride) => ride.id === directBooking.booking.id)?.customerPhone.includes('99999'), true);
const declinedOffer = await call('/bookings', 'POST', await withGoogleQuote(call, { category: 'outstation', tripType: 'one-way', pickupCity: 'Pune', pickupAddress: 'Pune Railway Station', destinationCity: 'Mumbai', destinationAddress: 'Mumbai Central Station', pickupDate, pickupTime: '10:00 AM', selectedVehicleId: vehicle.vehicleType.id, customerName: 'Test Passenger', customerPhone: '9999999999', paymentMethod: 'cash' }), undefined, 201);
await call(`/admin/bookings/${declinedOffer.booking.id}/assign-driver`, 'PATCH', { driverId: registration.driver.id }, adminToken);
await call(`/driver/rides/${declinedOffer.booking.id}/reject`, 'POST', undefined, driverToken);
direct = await call('/driver/my-rides', 'GET', undefined, driverToken);
assert.equal(direct.rides.some((ride) => ride.id === declinedOffer.booking.id), false);
const rejectedId = await createRide();
let rides = await call('/driver/open-rides', 'GET', undefined, driverToken);
assert.equal(rides.rides[0].customerPhone, '');
assert.equal(rides.rides[0].customerName, 'Passenger');
await call(`/driver/rides/${rejectedId}/reject`, 'POST', undefined, driverToken);
await call(`/driver/rides/${rejectedId}/accept`, 'POST', undefined, driverToken, 409);
rides = await call('/driver/open-rides', 'GET', undefined, driverToken);
assert.equal(rides.rides.length, 0);

const rideId = await createRide();
await call(`/driver/rides/${rideId}/accept`, 'POST', undefined, driverToken);
const assigned = await call('/driver/my-rides', 'GET', undefined, driverToken);
assert.equal(assigned.rides.find((ride) => ride.id === rideId)?.customerPhone.includes('99999'), true);
await call(`/driver/rides/${rideId}/status`, 'PATCH', { status: 'in_progress' }, driverToken);
await call('/driver/location', 'PUT', { latitude: 18.5204, longitude: 73.8567 }, driverToken);
const location = await call(`/bookings/${rideId}/driver-location?phone=9999999999`);
assert.equal(location.location.latitude, 18.5204);
await call(`/driver/rides/${rideId}/status`, 'PATCH', { status: 'completed' }, driverToken);
const earnings = await call('/driver/earnings', 'GET', undefined, driverToken);
assert.equal(earnings.rides.length, 1);
assert.equal(earnings.rides[0].netEarning, earnings.rides[0].fare - earnings.rides[0].commission);
const review = await call(`/bookings/${rideId}/review`, 'POST', { phone: '9999999999', rating: 5, review: 'Good ride' });
assert.equal(review.booking.reviewRating, 5);
const reviews = await call('/driver/reviews', 'GET', undefined, driverToken);
assert.equal(reviews.reviews[0].review, 'Good ride');
await call(`/bookings/${rideId}/review`, 'POST', { phone: '9999999999', rating: 1, review: '' }, undefined, 409);
console.log('Driver flow smoke test passed.');
} finally {
  await api.stop?.();
}

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startGoogleRoutesMock, withGoogleQuote } from './google-test-helper.mjs';

const firebase = createServer(async (req, res) => {
  const chunks = [];
  for await (const part of req) chunks.push(part);
  const { idToken } = JSON.parse(Buffer.concat(chunks).toString());
  let payload;
  try { payload = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()); } catch { payload = null; }
  if (!payload?.phone_number) { res.writeHead(400); res.end('{}'); return; }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ users: [{ phoneNumber: payload.phone_number }] }));
});
await new Promise((resolve) => firebase.listen(0, '127.0.0.1', resolve));
const firebasePort = firebase.address().port;
const google = await startGoogleRoutesMock();
const temp = await mkdtemp(path.join(tmpdir(), 'maarigadi-firebase-test-'));
const port = 3204;
const base = `http://127.0.0.1:${port}/api`;
const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  cwd: process.cwd(),
  env: { ...process.env, NODE_ENV: 'test', PORT: String(port), MAARIGADI_DB_PATH: path.join(temp, 'test.db'), GOOGLE_MAPS_API_KEY: 'test-key', GOOGLE_ROUTES_TEST_URL: google.url, WHATSAPP_OTP_ENABLED: '0', FIREBASE_WEB_API_KEY: 'test-key', FIREBASE_PROJECT_ID: 'test-project', FIREBASE_AUTH_TEST_BASE_URL: `http://127.0.0.1:${firebasePort}` },
  stdio: 'ignore',
});

async function call(route, method = 'GET', body, token, expected = 200) {
  const response = await fetch(`${base}${route}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(data)}`);
  return data;
}
function firebaseToken(phone, project = 'test-project') {
  return `header.${Buffer.from(JSON.stringify({ aud: project, phone_number: `+91${phone}` })).toString('base64url')}.signature`;
}
async function waitForHealth() {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${base}/health`)).ok) return; } catch { /* Starting. */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('API did not start');
}

try {
  await waitForHealth();
  const config = await call('/auth/config');
  assert.equal(config.customerOtpRequired, true);
  assert.equal(config.driverOtpRequired, true);
  assert.equal(config.firebaseAvailable, true);
  await call('/customers/login', 'POST', { phone: '9999999999', name: 'Bypass' }, undefined, 401);
  await call('/customers/login', 'POST', { phone: '9999999999', firebaseIdToken: firebaseToken('8888888888') }, undefined, 401);
  await call('/customers/login', 'POST', { phone: '9999999999', firebaseIdToken: firebaseToken('9999999999', 'other-project') }, undefined, 401);

  const first = await call('/customers/login', 'POST', { phone: '9999999999', firebaseIdToken: firebaseToken('9999999999') });
  assert.equal(first.needsName, true);
  assert.equal(first.customer.name, '');
  await call('/customers/profile', 'PUT', { name: 'Passenger', email: '', city: 'Pune' }, first.customerToken);
  const admin = await call('/admin/bootstrap', 'POST', { name: 'Admin', email: 'firebase-test@example.com', password: 'testpass123' }, undefined, 201);
  await call('/admin/cities', 'POST', { name: 'Pune', state: 'Maharashtra' }, admin.token, 201);
  const vehicle = await call('/admin/vehicle-types', 'POST', { name: 'Sedan', slug: 'sedan', models: 'Test', ratePerKm: 12 }, admin.token, 201);
  const pickupDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const bookingBody = await withGoogleQuote(call, { category: 'outstation', tripType: 'one-way', pickupCity: 'Pune', pickupAddress: 'Pune Railway Station', destinationCity: 'Mumbai', destinationAddress: 'Mumbai Central Station', pickupDate, pickupTime: '10:00 AM', selectedVehicleId: vehicle.vehicleType.id, customerName: 'Wrong Name', customerPhone: '9999999999', paymentMethod: 'cash' });
  await call('/bookings', 'POST', bookingBody, undefined, 401);
  const booking = (await call('/bookings', 'POST', bookingBody, first.customerToken, 201)).booking;
  assert.equal(booking.customerName, 'Passenger');

  const returning = await call('/customers/login', 'POST', { phone: '9999999999', firebaseIdToken: firebaseToken('9999999999') });
  assert.equal(returning.needsName, false);
  assert.equal(returning.customer.name, 'Passenger');
  const history = await call('/bookings?phone=9999999999', 'GET', undefined, returning.customerToken);
  assert.equal(history.bookings.length, 1);
  assert.equal(history.bookings[0].id, booking.id);
  assert.equal(history.bookings[0].paymentMethod, 'cash');
  await call('/bookings?phone=8888888888', 'GET', undefined, returning.customerToken, 403);

  const png = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(120)]).toString('base64')}`;
  const driverBody = { fullName: 'Test Driver', mobile: '9876543210', password: 'testpass123', dlNumber: 'MH12345', vehicleCategory: 'sedan', vehicleRegNumber: 'MH12AB1234', city: 'Pune', address: 'Pune', experienceYears: 2, documents: { profilePhoto: png, drivingLicence: png, aadhaar: png, vehicleRc: png, insurance: png } };
  const driver = (await call('/drivers/register', 'POST', driverBody, undefined, 201)).driver;
  await call(`/admin/drivers/${driver.id}/status`, 'PATCH', { approvalStatus: 'approved' }, admin.token);
  const driverLogin = { mobile: driverBody.mobile, password: driverBody.password };
  await call('/drivers/login', 'POST', driverLogin, undefined, 401);
  await call('/drivers/login', 'POST', { ...driverLogin, password: 'wrong', firebaseIdToken: firebaseToken(driverBody.mobile) }, undefined, 401);
  await call('/drivers/login', 'POST', { ...driverLogin, firebaseIdToken: firebaseToken('8888888888') }, undefined, 401);
  await call('/drivers/login', 'POST', { ...driverLogin, firebaseIdToken: firebaseToken(driverBody.mobile, 'other-project') }, undefined, 401);
  const signedInDriver = await call('/drivers/login', 'POST', { ...driverLogin, firebaseIdToken: firebaseToken(driverBody.mobile) });
  assert.equal(signedInDriver.driver.id, driver.id);
  assert.equal((await call('/driver/me', 'GET', undefined, signedInDriver.driverToken)).driver.id, driver.id);
  console.log('Firebase customer and driver verification flows passed.');
} finally {
  await new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', resolve);
    child.kill();
  });
  await new Promise((resolve) => firebase.close(resolve));
  await google.close();
  await rm(temp, { recursive: true, force: true });
}

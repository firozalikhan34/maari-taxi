import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startGoogleRoutesMock, withGoogleQuote } from './google-test-helper.mjs';

const messages = [];
const meta = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  messages.push(JSON.parse(Buffer.concat(chunks).toString()));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ messages: [{ id: `wamid.test.${messages.length}` }] }));
});
await new Promise((resolve) => meta.listen(0, '127.0.0.1', resolve));
const metaPort = meta.address().port;
const google = await startGoogleRoutesMock();
const temp = await mkdtemp(path.join(tmpdir(), 'maarigadi-whatsapp-test-'));
const port = 3203;
const base = `http://127.0.0.1:${port}/api`;
const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  cwd: process.cwd(),
  env: {
    ...process.env, NODE_ENV: 'test', PORT: String(port), MAARIGADI_DB_PATH: path.join(temp, 'test.db'), GOOGLE_MAPS_API_KEY: 'test-key', GOOGLE_ROUTES_TEST_URL: google.url,
    WHATSAPP_TEST_GRAPH_BASE_URL: `http://127.0.0.1:${metaPort}`,
    WHATSAPP_ACCESS_TOKEN: 'test-token', WHATSAPP_PHONE_NUMBER_ID: '12345', WHATSAPP_OTP_ENABLED: '1',
    WHATSAPP_TEMPLATE_OTP: 'otp_test', WHATSAPP_TEMPLATE_RIDE_CONFIRMED: 'ride_confirmed_test',
    WHATSAPP_TEMPLATE_RIDE_COMPLETED: 'ride_completed_test', WHATSAPP_TEMPLATE_ADMIN_MESSAGE: 'admin_message_test',
  }, stdio: 'ignore',
});

async function call(route, method = 'GET', body, token, expected = 200) {
  const response = await fetch(`${base}${route}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(data)}`);
  return data;
}
async function waitFor(predicate) {
  for (let i = 0; i < 100; i++) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Timed out waiting for WhatsApp events');
}
function lastCode() {
  const components = messages.at(-1).template.components;
  assert.equal(components[1].type, 'button');
  assert.equal(components[1].sub_type, 'url');
  assert.equal(components[1].parameters[0].text, components[0].parameters[0].text);
  return components[0].parameters[0].text;
}

try {
  await waitFor(async () => { try { return (await fetch(`${base}/health`)).ok; } catch { return false; } });
  assert.equal((await call('/auth/config')).otpRequired, true);
  const admin = await call('/admin/bootstrap', 'POST', { name: 'Admin', email: 'whatsapp-test@example.com', password: 'testpass123' }, undefined, 201);
  await call('/admin/cities', 'POST', { name: 'Pune', state: 'Maharashtra' }, admin.token, 201);
  const vehicle = await call('/admin/vehicle-types', 'POST', { name: 'Sedan', slug: 'sedan', models: 'Test', ratePerKm: 12 }, admin.token, 201);

  await call('/customers/login', 'POST', { phone: '9999999999', name: 'Passenger' }, undefined, 401);
  const customerOtp = await call('/auth/otp/request', 'POST', { phone: '9999999999', purpose: 'customer_login' });
  const customerCode = lastCode();
  await call('/customers/login', 'POST', { phone: '9999999999', name: 'Passenger', otpRequestId: customerOtp.requestId, otpCode: '000000' }, undefined, 401);
  const customer = await call('/customers/login', 'POST', { phone: '9999999999', otpRequestId: customerOtp.requestId, otpCode: customerCode, whatsappOptIn: true });
  assert.equal(customer.needsName, true);
  await call('/customers/profile', 'PUT', { name: 'Passenger', email: '', city: 'Pune' }, customer.customerToken);
  await call('/customers/login', 'POST', { phone: '9999999999', name: 'Passenger', otpRequestId: customerOtp.requestId, otpCode: customerCode }, undefined, 401);
  const pickupDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const bookingBody = await withGoogleQuote(call, { category: 'outstation', tripType: 'one-way', pickupCity: 'Pune', pickupAddress: 'Pune Railway Station', destinationCity: 'Mumbai', destinationAddress: 'Mumbai Central Station', pickupDate, pickupTime: '10:00 AM', selectedVehicleId: vehicle.vehicleType.id, customerName: 'Passenger', customerPhone: '9999999999', paymentMethod: 'cash' });
  await call('/bookings', 'POST', bookingBody, undefined, 401);
  const booking = (await call('/bookings', 'POST', bookingBody, customer.customerToken, 201)).booking;

  const driverOtp = await call('/auth/otp/request', 'POST', { phone: '9876543210', purpose: 'driver_register' });
  const driverCode = lastCode();
  const png = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(120)]).toString('base64')}`;
  const driverBody = { fullName: 'Driver', mobile: '9876543210', password: 'testpass123', dlNumber: 'MH12345', vehicleCategory: 'sedan', vehicleRegNumber: 'MH12AB1234', city: 'Pune', address: 'Pune', experienceYears: 2, documents: { profilePhoto: png, drivingLicence: png, aadhaar: png, vehicleRc: png, insurance: png }, otpRequestId: driverOtp.requestId, otpCode: driverCode, whatsappOptIn: true };
  const driver = (await call('/drivers/register', 'POST', driverBody, undefined, 201)).driver;
  await call(`/admin/drivers/${driver.id}/status`, 'PATCH', { approvalStatus: 'approved' }, admin.token);
  const db = new DatabaseSync(path.join(temp, 'test.db'));
  db.prepare('UPDATE otp_requests SET created_at = created_at - 61 WHERE phone = ?').run('9876543210');
  db.close();
  const driverLoginOtp = await call('/auth/otp/request', 'POST', { phone: '9876543210', purpose: 'driver_login', password: 'testpass123' });
  const driverLoginCode = lastCode();
  const login = await call('/drivers/login', 'POST', { mobile: '9876543210', password: 'testpass123', otpRequestId: driverLoginOtp.requestId, otpCode: driverLoginCode, whatsappOptIn: true });

  await call(`/admin/bookings/${booking.id}/assign-driver`, 'PATCH', { driverId: driver.id }, admin.token);
  await call(`/driver/rides/${booking.id}/accept`, 'POST', undefined, login.driverToken);
  await waitFor(() => messages.filter((msg) => msg.template.name === 'ride_confirmed_test').length === 2);
  await call(`/driver/rides/${booking.id}/status`, 'PATCH', { status: 'in_progress' }, login.driverToken);
  await call(`/driver/rides/${booking.id}/status`, 'PATCH', { status: 'completed' }, login.driverToken);
  await waitFor(() => messages.filter((msg) => msg.template.name === 'ride_completed_test').length === 2);
  assert.equal(messages.find((msg) => msg.template.name === 'ride_completed_test').template.components[0].parameters.length, 4);
  await call('/admin/whatsapp/messages', 'POST', { recipientType: 'customer', recipientId: customer.customer.id, message: 'Your receipt is ready.' }, admin.token);
  assert.equal(messages.at(-1).template.name, 'admin_message_test');
  console.log('WhatsApp OTP, ride and admin message flow passed.');
} finally {
  child.kill();
  await new Promise((resolve) => meta.close(resolve));
  await google.close();
  await rm(temp, { recursive: true, force: true });
}

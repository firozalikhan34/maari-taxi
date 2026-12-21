import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

let routeAvailable = true;
let autocompleteBody;
const google = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/places:autocomplete') {
    autocompleteBody = JSON.parse(Buffer.concat(chunks).toString());
    res.end(JSON.stringify({ suggestions: [{ placePrediction: { placeId: 'test_place_123', text: { text: 'Gateway of India, Mumbai, India' } } }] }));
  } else if (req.url?.startsWith('/places/test_place_123')) {
    res.end(JSON.stringify({ formattedAddress: 'Gateway of India, Mumbai, Maharashtra, India' }));
  } else if (req.url === '/routes' && routeAvailable) {
    res.end(JSON.stringify({ routes: [{ distanceMeters: 100000, duration: '7200s' }] }));
  } else {
    res.statusCode = 503;
    res.end(JSON.stringify({ error: { status: 'UNAVAILABLE' } }));
  }
});
await new Promise((resolve) => google.listen(0, '127.0.0.1', resolve));
const googlePort = google.address().port;
const temp = await mkdtemp(path.join(tmpdir(), 'maarigadi-google-test-'));
const port = 3205;
const base = `http://127.0.0.1:${port}/api`;
const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  cwd: process.cwd(),
  env: { ...process.env, NODE_ENV: 'test', PORT: String(port), MAARIGADI_DB_PATH: path.join(temp, 'test.db'), GOOGLE_MAPS_API_KEY: 'test-key', GOOGLE_PLACES_TEST_BASE_URL: `http://127.0.0.1:${googlePort}`, GOOGLE_ROUTES_TEST_URL: `http://127.0.0.1:${googlePort}/routes`, WHATSAPP_OTP_ENABLED: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
child.stdout.on('data', (chunk) => { serverOutput += chunk.toString(); });
child.stderr.on('data', (chunk) => { serverOutput += chunk.toString(); });

async function call(route, body, expected = 200, token) {
  const response = await fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, expected, `${route}: ${JSON.stringify(data)}`);
  return data;
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(`${base}/health`)).ok) { ready = true; break; } } catch { /* waiting */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`API did not start: ${serverOutput}`);
  const sessionToken = '123e4567-e89b-42d3-a456-426614174000';
  const suggestions = await call('/places/autocomplete', { input: 'Gateway of India', sessionToken });
  assert.equal(suggestions.predictions[0].placeId, 'test_place_123');
  await call('/places/autocomplete', { input: 'Mumbai', sessionToken: '123e4567-e89b-42d3-a456-426614174001', cityOnly: true });
  assert.deepEqual(autocompleteBody.includedPrimaryTypes, ['(cities)']);
  const details = await call('/places/details', { placeId: 'test_place_123', sessionToken });
  assert.match(details.address, /Gateway of India/);

  const admin = await call('/admin/bootstrap', { name: 'Admin', email: 'google-test@example.com', password: 'testpass123' }, 201);
  const vehicle = await call('/admin/vehicle-types', { name: 'Sedan', slug: 'google-sedan', models: 'Test', ratePerKm: 12 }, 201, admin.token);
  const route = { category: 'outstation', tripType: 'one-way', pickupCity: 'Pune', pickupAddress: 'Pune Railway Station, Pune', destinationCity: 'Mumbai', destinationAddress: details.address, pickupDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) };
  const quote = await call('/distance', route);
  assert.equal(quote.provider, 'google_routes');
  assert.equal(quote.distanceKm, 100);
  assert.equal(quote.hours, 2);
  assert.ok(quote.quoteToken);

  const booking = { ...route, pickupTime: '10:00 AM', selectedVehicleId: vehicle.vehicleType.id, customerName: 'Passenger', customerPhone: '9999999999', paymentMethod: 'cash' };
  await call('/bookings', { ...booking, estimatedDistanceKm: 1, estimatedHours: 1 }, 400);
  await call('/bookings', { ...booking, destinationAddress: 'Different Mumbai address', distanceQuoteToken: quote.quoteToken }, 400);
  const created = await call('/bookings', { ...booking, distanceQuoteToken: quote.quoteToken, estimatedDistanceKm: 1, estimatedHours: 1 }, 201);
  assert.equal(created.booking.estimatedDistanceKm, 100);
  assert.equal(created.booking.estimatedHours, 2);
  assert.equal(created.booking.fareBreakdown.billableKm, 100);

  routeAvailable = false;
  await call('/distance', route, 502);
  console.log('Google autocomplete, manual route, and locked fare flow passed.');
} finally {
  child.kill();
  await new Promise((resolve) => google.close(resolve));
  await rm(temp, { recursive: true, force: true });
}

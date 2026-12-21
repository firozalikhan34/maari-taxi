import assert from 'node:assert/strict';
import { startIsolatedApi } from './google-test-helper.mjs';

const oldSecret = process.env.SESSION_SECRET;
process.env.SESSION_SECRET = 'integration-test-stable-secret-123456';
const api = await startIsolatedApi(3207);
const call = async (path, method = 'GET', body, token, expected = 200) => {
  const response = await fetch(`${api.base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const value = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(value)}`);
  return value;
};

try {
  await call('/admin/integrations', 'GET', undefined, undefined, 401);
  const admin = await call('/admin/bootstrap', 'POST', { name: 'Admin', email: 'admin@example.com', password: 'secret123' }, undefined, 201);
  const token = admin.token;
  await call('/admin/integrations', 'PUT', { whatsapp: { otpEnabled: true } }, token, 400);
  const google = await call('/admin/integrations', 'PUT', { google: { serverKey: 'server-test-key', embedKey: 'embed-test-key' } }, token);
  assert.equal(google.google.hasServerKey, true);
  assert.equal(google.google.hasEmbedKey, true);
  assert.equal(JSON.stringify(google).includes('server-test-key'), false);
  assert.equal((await call('/maps/embed-config')).key, 'embed-test-key');
  const whatsapp = await call('/admin/integrations', 'PUT', { whatsapp: {
    accessToken: 'meta-test-access-token', phoneNumberId: '1234567890', apiVersion: 'v27.0', language: 'en_US',
    otpTemplate: 'otp_test', rideConfirmedTemplate: 'ride_confirmed_test',
    rideCompletedTemplate: 'ride_completed_test', adminMessageTemplate: 'admin_message_test', otpEnabled: true,
  } }, token);
  assert.equal(whatsapp.whatsapp.hasAccessToken, true);
  assert.equal(whatsapp.whatsapp.otpEnabled, true);
  assert.equal(JSON.stringify(whatsapp).includes('meta-test-access-token'), false);
  assert.equal((await call('/admin/whatsapp/config', 'GET', undefined, token)).templates.adminMessage, true);
  assert.equal((await call('/auth/config')).whatsappAvailable, true);
  await call('/admin/integrations', 'PUT', { google: { serverKey: '', embedKey: '' } }, token);
  assert.equal((await call('/admin/integrations', 'GET', undefined, token)).google.hasServerKey, true);
  console.log('Integration settings flow passed.');
} finally {
  await api.stop();
  if (oldSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = oldSecret;
}

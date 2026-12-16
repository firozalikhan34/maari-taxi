/** Verify a Firebase Phone Auth ID token with the Firebase Auth backend. */
export function firebasePhoneEnabled(): boolean {
  return Boolean(process.env.FIREBASE_WEB_API_KEY?.trim() && process.env.FIREBASE_PROJECT_ID?.trim());
}

export async function verifyFirebasePhoneToken(idToken: string, expectedPhone: string): Promise<boolean> {
  if (!firebasePhoneEnabled() || !idToken || idToken.length > 10000) return false;
  const base = process.env.NODE_ENV !== 'production' && process.env.FIREBASE_AUTH_TEST_BASE_URL
    ? process.env.FIREBASE_AUTH_TEST_BASE_URL.replace(/\/+$/, '') : 'https://identitytoolkit.googleapis.com';
  const response = await fetch(`${base}/v1/accounts:lookup?key=${encodeURIComponent(process.env.FIREBASE_WEB_API_KEY!.trim())}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return false;
  const data = await response.json() as { users?: Array<{ phoneNumber?: string; disabled?: boolean }> };
  const user = data.users?.[0];
  const verifiedPhone = String(user?.phoneNumber || '').replace(/\D/g, '');
  const expected = expectedPhone.replace(/\D/g, '');
  let tokenProject = '';
  try { tokenProject = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()).aud; } catch { return false; }
  return Boolean(user && !user.disabled && tokenProject === process.env.FIREBASE_PROJECT_ID && verifiedPhone === (expected.length === 10 ? `91${expected}` : expected));
}

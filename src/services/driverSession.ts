export function hasVerifiedDriverSession(token: string | null): boolean {
  try {
    const payload = JSON.parse(atob((token || '').split('.')[0].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.role === 'driver' && payload.otpVerified === true && payload.exp > Date.now();
  } catch { return false; }
}

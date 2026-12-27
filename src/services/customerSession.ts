export function hasVerifiedCustomerSession(phone: string): boolean {
  try {
    const token = localStorage.getItem('maarigadi_v2_customer_token') || '';
    const payload = JSON.parse(atob(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.role === 'customer' && payload.otpVerified === true
      && payload.exp > Date.now() && payload.phone === phone;
  } catch { return false; }
}

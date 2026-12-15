import { useEffect, useState } from 'react';
import { publicApi } from '../services/api';

type Purpose = 'customer_login' | 'driver_login' | 'driver_register';

export function useWhatsAppOtp(phone: string, purpose: Purpose, password?: string) {
  const [required, setRequired] = useState<boolean | null>(null);
  const [requestId, setRequestId] = useState('');
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    publicApi.getAuthConfig().then((config) => setRequired(config.otpRequired))
      .catch(() => { setRequired(null); setError('Could not check OTP settings. Please retry.'); });
  }, []);
  useEffect(() => { setRequestId(''); setCode(''); setError(''); }, [phone, password, purpose]);

  const send = async () => {
    if (phone.length !== 10) { setError('Enter a 10 digit mobile number.'); return; }
    setSending(true);
    setError('');
    try {
      const result = await publicApi.requestOtp({ phone, purpose, password });
      setRequestId(result.requestId);
      setCode('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send WhatsApp OTP.'); }
    finally { setSending(false); }
  };

  return { required, requestId, code, setCode, sending, error, send, ready: required === false || (Boolean(requestId) && /^\d{6}$/.test(code)) };
}

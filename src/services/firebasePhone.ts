import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import type { ConfirmationResult } from 'firebase/auth';
import { firebaseClientConfigured, firebaseWebConfig } from './firebaseConfig';

export async function sendFirebasePhoneCode(phone: string, containerId: string): Promise<{ confirmation: ConfirmationResult; verifier: RecaptchaVerifier }> {
  if (!firebaseClientConfigured()) throw new Error('Firebase phone login is not configured.');
  const app = getApps().length ? getApp() : initializeApp(firebaseWebConfig);
  const auth = getAuth(app);
  const verifier = new RecaptchaVerifier(auth, containerId, { size: 'normal' });
  try {
    const confirmation = await signInWithPhoneNumber(auth, `+91${phone}`, verifier);
    return { confirmation, verifier };
  } catch (error) {
    verifier.clear();
    throw error;
  }
}

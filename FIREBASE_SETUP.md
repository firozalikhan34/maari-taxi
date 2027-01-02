# Customer and driver phone verification setup

The booking summary and `/login` share one customer phone verification flow. Driver sign-in also supports Firebase SMS OTP. When both providers are configured, customers and drivers choose WhatsApp OTP or Firebase SMS OTP. Drivers still enter their password, and the API checks that Firebase verified the same mobile number as the driver account. The first verified customer sign-in creates an account and asks for a name once. Later customer sign-ins use only the phone number and OTP. Bookings, ride history, and payment status remain linked to that verified phone number.

For temporary password-only driver sign-in, set `DRIVER_PASSWORD_ONLY_LOGIN=1` on the API server. This affects all driver clients; customer phone verification stays on. Set it back to `0` or remove it to restore driver OTP.

## Firebase Console

1. Create a Firebase project and register the web app. Copy its web `apiKey`, `authDomain`, `projectId`, and `appId` into the matching `VITE_FIREBASE_*` build variables in `.env.example`.
2. Enable **Authentication → Sign-in method → Phone**. Set the SMS region policy for the intended countries and add the production website domain under authorized domains. Firebase's web SDK presents a reCAPTCHA during SMS sign-in.
3. Put the same web API key in `FIREBASE_WEB_API_KEY` and the same project ID in `FIREBASE_PROJECT_ID` in the **API server's** environment. For PHP, these must be visible to Apache/PHP-FPM, not only to Vite. Restart the API process after setting them.
4. Build and deploy the frontend with the `VITE_` values. Test a real number on the production authorized domain. Use Firebase Console's test phone numbers for non-production tests.

No Firebase service-account private key is needed for this flow. The API server sends the Firebase ID token to Firebase Authentication's `accounts:lookup` endpoint and accepts it only when Firebase returns the same phone number and project. Do not trust the browser's phone number alone.

## WhatsApp option

Set up the Meta account, approved authentication template, and `WHATSAPP_*` server variables described in `README.md`. For an existing MySQL database, run `SOURCE /opt/maarigadi/php-api/migrate_whatsapp.sql;` before enabling `WHATSAPP_OTP_ENABLED=1`. WhatsApp and Firebase can be enabled independently; customer and driver sign-in show both choices when both are ready. Driver registration continues to use WhatsApp OTP when WhatsApp OTP is enabled.

With neither provider configured, the old contact form remains available so an existing deployment does not unexpectedly stop taking bookings. Turn on at least one provider to require verified customer sessions. Existing unverified sessions then require a fresh OTP.

Reference: [Firebase web phone sign-in](https://firebase.google.com/docs/auth/web/phone-auth) and [Firebase Auth REST account lookup](https://firebase.google.com/docs/reference/rest/auth#section-get-account-info).

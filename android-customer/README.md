# MaariGadi Customer for Android

This is a separate Android project with a bundled customer UI. It reuses the web project's customer pages, booking state, fare calculations, and API client, so changes to those shared files flow into the next Android build. Driver and admin routes are excluded from the app. The Android UI keeps its header and bottom navigation fixed and omits the website footer. The Android shell provides back navigation, external phone/maps/WhatsApp links, and Android printing for receipts. The launcher icon, animated startup splash, and in-app brand logo use the transparent `maarigadi.png`; Android displays the app name as Maari Gadi. The native splash draws a dark city map, golden route and moving car, bouncing destination pin, then reveals a compact logo and "Aapki Apni Ride" tagline. It finishes in under three seconds while the bundled customer UI loads behind it.

The app opens at mobile login for signed-out customers. Home, booking, trip history, and profile require a server-issued session from Firebase SMS or WhatsApp OTP. A customer with an existing verified session opens Home after the splash. Legal pages remain available from login. If neither OTP provider is configured, Android shows a setup error instead of allowing unverified sign-in.

## Requirements

- Node and the repository's root `npm install`
- JDK 17, Android SDK Platform 35, and Build Tools 35. Android Studio and Gradle are optional for the offline debug build.
- A running MaariGadi API. The APK cannot reach your computer through `localhost`.

## Build and run

The default API base is `https://maarigadi.com/api/`, for Android phones and emulators with internet access. Build with:

```powershell
cd android-customer
npm run build:apk
```

Install `app/build/outputs/apk/debug/app-debug.apk` on a phone or emulator, or open `android-customer` in Android Studio and use its Gradle build when dependencies are available. For local emulator testing against the Node server on your computer, start the server with `npm run dev` and override the API base in `android-customer/.env.local`:

```text
VITE_API_BASE_URL=http://10.0.2.2:3000/api
```

The offline debug builder keeps its signing key at `app/build/debug.keystore` so subsequent debug APKs can update an installed app. APKs built before this change used a different one-time key and must be uninstalled once before installing the new build.

The URL is embedded into the web bundle at build time, so rebuild after changing it. Do not put API secrets in `.env.local`. The Node API allows the Android app's secure local origin for CORS; the PHP API already handles cross-origin requests. Keep the device online for API calls, WhatsApp OTP, and Razorpay checkout.

## Firebase SMS OTP

Add the Firebase **Web app** public values to `android-customer/.env.local` before building:

```text
VITE_FIREBASE_API_KEY=your-web-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_APP_ID=your-web-app-id
```

Enable Phone sign-in and the India SMS region in Firebase Authentication. The Android bundle uses the Firebase Hosting auth domain as its WebView origin, so Firebase's web phone reCAPTCHA runs on the project's authorized domain. The app bundles its own customer pages; it does not need the customer site deployed on Firebase Hosting. The backend must have matching `FIREBASE_WEB_API_KEY` and `FIREBASE_PROJECT_ID` values; it verifies the Firebase ID token before creating a customer session. The Firebase Web config is public client configuration. Keep server credentials out of the Android `.env.local` file.

The Android customer login selects Firebase SMS by default when both OTP providers are available. This project uses the Firebase Web SDK inside its bundled WebView, so `google-services.json` alone does not configure its Firebase client. That file is for the native Android SDK; use the Firebase project's Web app config here.

If Firebase values are absent, the app keeps the WhatsApp OTP or setup fallback behavior from the customer website. After changing Firebase values, rebuild the APK with `npm run build:apk`. Test SMS delivery and verification on an Android device using Firebase test numbers before sending live SMS.

For production, use an HTTPS API URL and a signed Android release build. The debug app permits cleartext HTTP for local emulator testing; the release manifest disables it. Set up the production signing key in Android Studio or Gradle before distributing the app. Test online payments, including UPI app handoff and return, on a physical device with Razorpay test keys before release. Cash booking and the rest of the customer flow use the same backend endpoints as the web frontend.

The shared customer booking screens now use Google Places address suggestions and a Google Routes quote token before booking. Configure the Maps integration on the API server; without it, route calculation and booking confirmation will fail. The customer app also includes the legal pages and shows the Google Maps quota alert. Rebuild the APK after customer UI or API client changes to include them.
Privacy Policy, Terms & Conditions, Disclaimer, and Return & Refund Policy are available from the app menu and footer. Review their wording against the deployed service and business details before publishing.

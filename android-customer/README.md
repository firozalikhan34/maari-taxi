# MaariGadi Customer for Android

This is a separate Android project with a bundled customer UI. It reuses the web project's customer pages, booking state, fare calculations, and API client, so changes to those shared files flow into the next Android build. Driver and admin routes are excluded from the app. The Android shell provides back navigation, external phone/maps/WhatsApp links, and Android printing for receipts.

## Requirements

- Node and the repository's root `npm install`
- JDK 17, Android SDK Platform 35, and Build Tools 35. Android Studio and Gradle are optional for the offline debug build.
- A running MaariGadi API. The APK cannot reach your computer through `localhost`.

## Build and run on an emulator

The default API base is `http://10.0.2.2:3000/api`, which reaches the Node server on the emulator host. Start the server in the repository root with `npm run dev`. Then:

```powershell
cd android-customer
npm run build:apk
```

Install `app/build/outputs/apk/debug/app-debug.apk` in the emulator, or open `android-customer` in Android Studio and use its Gradle build when dependencies are available. For a real phone, put an accessible HTTPS API URL in `android-customer/.env.local`:

```text
VITE_API_BASE_URL=https://your-domain.example/api
```

Use `/php-api` instead of `/api` when deploying the PHP backend at that path. The URL is embedded into the web bundle at build time, so rebuild after changing it. Do not put API secrets in this file. The Node API allows the Android app's secure local origin for CORS; the PHP API already handles cross-origin requests. Keep the device online for API calls, WhatsApp OTP, and Razorpay checkout.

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

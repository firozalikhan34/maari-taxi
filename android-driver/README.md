# Maari Gadi Captain for Android

This is the dedicated driver Android app. It bundles the existing driver frontend and API client from `../src` into a WebView, with its own Android package (`com.maarigadi.driver`) and app storage. It includes registration and document upload, WhatsApp or Firebase SMS login when configured, online/offline availability, open and direct ride offers, accept/decline, ride start/completion, passenger contact, Google Maps directions, ride history, earnings and payouts, reviews, profile, and document viewing.

The app opens at driver sign-in. A previous valid driver session goes straight to the dashboard. While the API server has `DRIVER_PASSWORD_ONLY_LOGIN=1`, drivers sign in with mobile number and password only. Remove or set the flag to `0` to restore Firebase SMS or WhatsApp OTP. Customer OTP is unaffected. Registration remains available from the sign-in screen.

## Build

Requirements: Node dependencies installed in the repository root, JDK 17, Android SDK Platform 35, and Build Tools 35. The debug builder works without Android Studio or Gradle.

```powershell
cd android-driver
npm.cmd run check
npm.cmd run build:apk
```

Install `app/build/outputs/apk/debug/app-debug.apk`. This is a debug signed APK; use a release signing configuration before distributing it. The app uses `https://maarigadi.com/api/` by default. For an emulator connected to a local Node server, put `VITE_API_BASE_URL=http://10.0.2.2:3000/api` in `android-driver/.env.local`, then rebuild. Use HTTPS for production. The APK bundles the frontend but needs the API and internet for live data.

When driver OTP is restored, Firebase SMS login uses the Firebase **Web app** configuration, not `google-services.json`. Set all four public `VITE_FIREBASE_*` values shown in `.env.example`; the backend must use matching Firebase verification settings. WhatsApp OTP remains available when that provider is enabled on the server.

Android's file picker handles registration and profile document uploads. The app asks for location permission when an in-progress ride starts sharing location. Ride alerts use Android notifications while the app is open and polling (about every 15 seconds); background push delivery is not implemented by the existing backend. The notifications screen requests Android notification permission. Test OTP, document upload/viewing, location, maps handoff, and ride actions with a real driver account on a device before release.

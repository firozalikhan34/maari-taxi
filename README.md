# MaariGadi taxi booking

React and TypeScript frontend with customer (`/`), driver (`/driver`), and admin (`/admin`) panels. The default API is the Express and SQLite server in `server.ts`. A PHP and MySQL API is available in `php-api/`.

The separate customer Android project is in [android-customer](android-customer/README.md). It packages the shared customer frontend and uses the same API endpoints.

## Run locally

Requires Node.js 24 or newer for `node:sqlite`.

```sh
npm install
npm run dev
```

Open `http://localhost:3000`. On a new database, open `/admin/login` to create the first admin account. Add cities and vehicle types, then review the generated fare rules before accepting bookings. New databases contain no sample customers, drivers, or bookings.

## Panel URLs

The three panels have separate URL paths on the same host:

| Panel | Local URL |
| --- | --- |
| Customer | `http://localhost:3000/` |
| Driver sign in | `http://localhost:3000/driver/login` |
| Driver registration | `http://localhost:3000/driver/signup` |
| Admin sign in and first setup | `http://localhost:3000/admin/login` |

The driver dashboard is under `/driver/dashboard` and the admin dashboard is under `/admin/dashboard`. Both redirect to their respective sign-in screens when there is no session. These paths also work on direct navigation and refresh when served by the Node server. If the frontend is hosted separately, configure that host to serve `index.html` for the panel paths.

The frontend uses `VITE_API_BASE_URL=/api` by default. Set it to your hosted PHP API base URL when using `php-api/`; import `php-api/schema.sql` into MySQL first. For an existing PHP database, run `php-api/migrate_driver_features.sql` and `php-api/migrate_admin_features.sql` before deploying this version. The optional `MAARIGADI_DB_PATH` environment variable selects the SQLite file for the Node API.

Driver registration requires a photo, licence, Aadhaar, RC and insurance files (JPG, PNG or PDF, at most 2 MB each). Files are stored in private database tables and can be viewed only by the driver or an admin. A replacement upload returns an approved driver to pending review. Drivers can go online/offline, accept or reject nearby open rides and direct offers, start/end accepted rides, and view net earnings after commission. Both open rides and direct offers hide customer contact details until accepted. Active drivers can share location while a ride is in progress, subject to browser location permission. Set `VITE_GOOGLE_MAPS_EMBED_API_KEY` with the Maps Embed API enabled for the embedded route map; the Google Maps navigation link works without it. Set `DRIVER_COMMISSION_PERCENT` on both API servers if changing the default 15%; each completed ride saves its commission rate and net earning.

## Current API coverage

Admin → Website Settings can save the Google Maps server key (Places API (New) and Routes API), a separate Maps Embed browser key, and WhatsApp Cloud API credentials and template names. Saved credentials are encrypted in the API database and take effect immediately; blank secret fields retain their saved values. Set a stable `SESSION_SECRET` of at least 16 characters before saving integration keys. Environment variables remain a fallback when no admin value is saved. The Maps Embed key is returned to the driver browser for route previews, so restrict it to the website domain and Maps Embed API.

Customer booking, driver registration and ride actions, and admin operations use API endpoints. Set `GOOGLE_MAPS_API_KEY` on the API server with billing, Places API (New), and Routes API enabled. Pickup and drop addresses use Google Places suggestions with a manual entry option. The server uses Google Routes distance and duration for a signed quote; both cash and online bookings require that quote, so booking is unavailable when Google routing or quota is unavailable. The customer can view but cannot edit the distance or hours used for fare calculation. Cash bookings enter the dispatch queue immediately after the quote is verified. Online bookings wait for captured Razorpay payment before dispatch. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` on the API server, and use a stable `SESSION_SECRET` for signed quotes. Configure a `payment.captured` webhook at `/api/payments/razorpay/webhook` (or `/php-api/payments/razorpay/webhook` for PHP). Enable automatic payment capture in the Razorpay Dashboard. The customer can retry checkout or check payment status from booking details if a browser callback is missed. Online booking cancellation and refunds require manual support handling. Test with test keys before switching to live keys. For an existing PHP database, run `php-api/migrate_payments.sql`; a new database gets the columns from `php-api/schema.sql`.

When WhatsApp OTP or Firebase Phone Auth is enabled, customer sign-in issues a verified session and booking actions require its matching phone number. Driver sign-in requires a password and either WhatsApp or Firebase phone verification when a provider is enabled. While both providers are unconfigured, legacy phone-only booking access remains active. See [FIREBASE_SETUP.md](FIREBASE_SETUP.md) for Firebase setup. Driver ride alerts work while the portal is open, with optional browser notifications; background push is not configured. Driver earnings show amounts due, but bank transfers and settlement status are not tracked.

Run `npm run lint` and `npm run build` to check the frontend. Run `php -l php-api/config.php` and `php -l php-api/index.php` to check PHP syntax.
For isolated Node API checks, run `node tests/google-booking-flow.mjs`, `node tests/driver-flow.mjs`, or `node tests/admin-flow.mjs`. Each starts a temporary API database and a local Google Routes mock; no live Maps key is needed. Set `TEST_API_BASE` to run the admin or driver checks against an already running test server instead.

If an existing PHP deployment returns 500 on the admin driver list and 409 when retrying a driver registration, deploy the updated PHP API. It checks for `driver_documents` on driver and admin driver requests and creates the table if absent, provided the API database user has `CREATE` permission. The driver migration can stop at its first `ALTER TABLE` when booking columns were already added, before it creates the document table. If the API user lacks `CREATE` permission, back up the database and apply the repeat-safe `php-api/repair_driver_documents.sql` manually. A driver whose earlier registration saved an account without all required documents can then resubmit with the same mobile and password; the API keeps that account and saves the documents atomically. Missing document files cannot be reconstructed automatically. A fully registered mobile still correctly receives 409. Check the PHP error log for `MaariGadi PHP API error:` if the admin list still returns 500.

For an existing database missing the driver ride/location and coupon tables, back it up and run `php-api/repair_missing_tables.sql` through MySQL. This repeat-safe script includes `driver_documents` and preserves existing rows. It creates tables only; use the applicable feature migrations for missing columns in `bookings`, `drivers`, or `fare_rules` after checking which columns already exist.

## Meta WhatsApp Cloud API

The integration supports WhatsApp OTP for customer sign-in and driver registration/sign-in, ride confirmation when a driver accepts, a completion message with the saved fare breakdown, and an admin message composer at `/admin/whatsapp`. It uses the official Meta Cloud API `/{phone-number-id}/messages` endpoint. Driver sign-in requires phone verification when either WhatsApp OTP or Firebase Phone Auth is enabled. Customer booking endpoints require a verified session when either provider is enabled. WhatsApp OTPs expire after five minutes, allow five attempts, and are rate-limited to five requests per phone per hour.

The Meta business account, business phone number, system-user access token with `whatsapp_business_messaging` permission, and approved templates must be set up separately in [Meta WhatsApp Manager](https://business.facebook.com/wa/manage/message-templates/). [WHATSAPP_TEMPLATES.md](WHATSAPP_TEMPLATES.md) contains copy-ready MaariGadi templates and sample values. Create these templates in the same language as `WHATSAPP_TEMPLATE_LANGUAGE` (default `en_US`), with **positional body parameters** in this exact order:

| Environment variable | Template category | Parameters sent by code |
| --- | --- | --- |
| `WHATSAPP_TEMPLATE_OTP` | Authentication, Copy code button | OTP code `{{1}}` in both body and button |
| `WHATSAPP_TEMPLATE_RIDE_CONFIRMED` | Utility | Recipient name `{{1}}`, booking ID `{{2}}`, route `{{3}}`, pickup date/time `{{4}}`, total fare `{{5}}` |
| `WHATSAPP_TEMPLATE_RIDE_COMPLETED` | Utility | Recipient name `{{1}}`, booking ID `{{2}}`, total fare `{{3}}`, fare breakdown `{{4}}` |
| `WHATSAPP_TEMPLATE_ADMIN_MESSAGE` | Utility for operational updates only | Recipient name `{{1}}`, admin update `{{2}}` |

Save the approved template names in Admin → Website Settings or the server environment. Meta may reject an overly broad admin template or a particular variable value; this composer is for service updates within the approved wording, not unrestricted promotional messages. Both customer and driver must explicitly opt in at sign-in/registration before ride updates or admin messages are sent. OTPs are sent in response to the person's own request. The admin page shows whether values are set; it cannot verify Meta's approval or eventual delivery. A successful API response means **accepted by Meta**, not delivered to the handset.

For the PHP/MySQL deployment, back up `maarigadi`, deploy the new code, then run `SOURCE /opt/maarigadi/php-api/migrate_whatsapp.sql;` and `SOURCE /opt/maarigadi/php-api/migrate_integration_settings.sql;` in MySQL. Set a stable `SESSION_SECRET` in the PHP process environment. Save WhatsApp values in Admin → Website Settings, or set the environment variables from `.env.example` as a fallback. Keep WhatsApp OTP disabled until the tables, approved templates, credentials and test phone delivery are ready. The built-in Node/SQLite server creates its tables automatically. Do not put the access token in `VITE_` variables.

The current implementation does not process Meta delivery-status webhooks or retry failed automatic notifications. Check the PHP/Node error log if an accepted ride or completed ride does not produce a WhatsApp message. For authentication, a send failure returns an error and does not allow OTP bypass.

The admin panel includes driver blocking, coupon codes, a payment/settlement report, and editable outstation rates. Outstation one-way fare is distance × per-KM rate + driver allowance + configured toll; round trips charge at least 250 KM per day plus driver allowance per day. A night charge applies when pickup is between 11 PM and 5 AM. Existing saved fare rules keep their configured allowance and rates; new outstation rules default to ₹300 allowance and 250 KM/day minimum. Cash rides leave the fare with the driver; the payment report tracks commission collected from the driver, while online rides track the driver's payout.

# MaariGadi taxi booking

React and TypeScript frontend with customer (`/`), driver (`/driver`), and admin (`/admin`) panels. The default API is the Express and SQLite server in `server.ts`. A PHP and MySQL API is available in `php-api/`.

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

Driver registration requires a photo, licence, Aadhaar, RC and insurance files (JPG, PNG or PDF, at most 450 KB each). Files are stored in private database tables and can be viewed only by the driver or an admin. A replacement upload returns an approved driver to pending review. Drivers can go online/offline, accept or reject nearby open rides and direct offers, start/end accepted rides, and view net earnings after commission. Both open rides and direct offers hide customer contact details until accepted. Active drivers can share location while a ride is in progress, subject to browser location permission. Set `VITE_GOOGLE_MAPS_EMBED_API_KEY` with the Maps Embed API enabled for the embedded route map; the Google Maps navigation link works without it. Set `DRIVER_COMMISSION_PERCENT` on both API servers if changing the default 15%; each completed ride saves its commission rate and net earning.

## Current API coverage

Customer booking, driver registration and ride actions, and admin operations use API endpoints. Cash bookings enter the dispatch queue immediately. Online bookings use a server-signed route quote and wait for captured Razorpay payment before dispatch. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` on the API server, and use a stable `SESSION_SECRET` for signed quotes. Configure a `payment.captured` webhook at `/api/payments/razorpay/webhook` (or `/php-api/payments/razorpay/webhook` for PHP). Enable automatic payment capture in the Razorpay Dashboard. The customer can retry checkout or check payment status from booking details if a browser callback is missed. Online booking cancellation and refunds require manual support handling. Test with test keys before switching to live keys. For an existing PHP database, run `php-api/migrate_payments.sql`; a new database gets the columns from `php-api/schema.sql`.

Customer details are stored by mobile number without SMS verification or customer authorization. A supplied phone number can still list and cancel eligible bookings, submit a review, and request active driver location when the booking ID is known, so add verified customer sessions before a public launch. Driver ride alerts work while the portal is open, with optional browser notifications; background push is not configured. Driver earnings show amounts due, but bank transfers and settlement status are not tracked.

Run `npm run lint` and `npm run build` to check the frontend. Run `php -l php-api/config.php` and `php -l php-api/index.php` to check PHP syntax.
For an isolated Node API flow check, start `npm run dev` with a fresh `MAARIGADI_DB_PATH`, then run `node tests/driver-flow.mjs` (default test URL: `http://localhost:3199/api`; override with `TEST_API_BASE`). The test creates an admin, driver and bookings in that database.

If an existing PHP deployment returns 500 on the admin driver list and 409 when retrying a driver registration, deploy the updated PHP API. It checks for `driver_documents` on driver and admin driver requests and creates the table if absent, provided the API database user has `CREATE` permission. The driver migration can stop at its first `ALTER TABLE` when booking columns were already added, before it creates the document table. If the API user lacks `CREATE` permission, back up the database and apply the repeat-safe `php-api/repair_driver_documents.sql` manually. A driver whose earlier registration saved an account without all required documents can then resubmit with the same mobile and password; the API keeps that account and saves the documents atomically. Missing document files cannot be reconstructed automatically. A fully registered mobile still correctly receives 409. Check the PHP error log for `MaariGadi PHP API error:` if the admin list still returns 500.

For an existing database missing the driver ride/location and coupon tables, back it up and run `php-api/repair_missing_tables.sql` through MySQL. This repeat-safe script includes `driver_documents` and preserves existing rows. It creates tables only; use the applicable feature migrations for missing columns in `bookings`, `drivers`, or `fare_rules` after checking which columns already exist.

The admin panel includes driver blocking, coupon codes, a payment/settlement report, and editable outstation rates. Outstation one-way fare is distance × per-KM rate + driver allowance + configured toll; round trips charge at least 250 KM per day plus driver allowance per day. A night charge applies when pickup is between 11 PM and 5 AM. Existing saved fare rules keep their configured allowance and rates; new outstation rules default to ₹300 allowance and 250 KM/day minimum. Cash rides leave the fare with the driver; the payment report tracks commission collected from the driver, while online rides track the driver's payout. An isolated Node admin check is `node tests/admin-flow.mjs` with a fresh database (default URL `http://localhost:3198/api`).

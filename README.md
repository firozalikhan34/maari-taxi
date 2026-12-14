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

The frontend uses `VITE_API_BASE_URL=/api` by default. Set it to your hosted PHP API base URL when using `php-api/`; import `php-api/schema.sql` into MySQL first. The optional `MAARIGADI_DB_PATH` environment variable selects the SQLite file for the Node API.

## Current API coverage

Customer booking, driver registration and ride actions, and admin operations use API endpoints. Cash bookings enter the dispatch queue immediately. Online bookings use a server-signed route quote and wait for captured Razorpay payment before dispatch. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` on the API server, and use a stable `SESSION_SECRET` for signed quotes. Configure a `payment.captured` webhook at `/api/payments/razorpay/webhook` (or `/php-api/payments/razorpay/webhook` for PHP). Enable automatic payment capture in the Razorpay Dashboard. The customer can retry checkout or check payment status from booking details if a browser callback is missed. Online booking cancellation and refunds require manual support handling. Test with test keys before switching to live keys. For an existing PHP database, run `php-api/migrate_payments.sql`; a new database gets the columns from `php-api/schema.sql`.

Customer details are stored by mobile number without SMS verification or customer authorization. A supplied phone number can still list and cancel eligible bookings, so add verified customer sessions before a public launch. Driver payouts, notifications, and document uploads have no backend endpoints.

Run `npm run lint` and `npm run build` to check the frontend. Run `php -l php-api/config.php` and `php -l php-api/index.php` to check PHP syntax.

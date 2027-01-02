import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { sendWhatsAppTemplate, whatsappConfigured, whatsappFareSummary, whatsappOtpEnabled, whatsappTemplateName } from './whatsapp';
import { firebasePhoneEnabled, verifyFirebasePhoneToken } from './firebase-auth';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const configuredDriverCommission = Number(process.env.DRIVER_COMMISSION_PERCENT ?? 15);
const DRIVER_COMMISSION_PERCENT = Math.min(100, Math.max(0, Number.isFinite(configuredDriverCommission) ? configuredDriverCommission : 15));
const DOCUMENT_KINDS = ['profilePhoto', 'drivingLicence', 'aadhaar', 'vehicleRc', 'insurance', 'carPhoto1', 'carPhoto2', 'carPhoto3'] as const;
type DocumentKind = typeof DOCUMENT_KINDS[number];
const REQUIRED_DOCUMENT_KINDS: DocumentKind[] = ['profilePhoto', 'drivingLicence', 'aadhaar', 'vehicleRc', 'insurance'];

function decodeDriverDocuments(input: unknown): Array<{ kind: DocumentKind; mime: string; bytes: Buffer }> {
  if (!input || typeof input !== 'object') throw new Error('Upload your photo, driving licence, Aadhaar, RC and insurance documents.');
  return DOCUMENT_KINDS.flatMap((kind) => {
    const dataUrl = (input as Record<string, unknown>)[kind];
    if (!dataUrl) return [];
    if (typeof dataUrl !== 'string') throw new Error(`Invalid ${kind} document.`);
    const match = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match || ((kind === 'profilePhoto' || kind.startsWith('carPhoto')) && match[1] === 'application/pdf')) throw new Error(`Invalid ${kind} file type.`);
    const bytes = Buffer.from(match[2], 'base64');
    const valid = match[1] === 'image/jpeg' ? bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      : match[1] === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      : bytes.subarray(0, 5).toString() === '%PDF-';
    if (!valid || bytes.length < 100 || bytes.length > 2 * 1024 * 1024) throw new Error(`${kind} must be a valid file of 2 MB or less.`);
    return [{ kind, mime: match[1], bytes }];
  });
}

function documentFlags(driverId: string): Record<DocumentKind, boolean> {
  const rows = db.prepare('SELECT kind FROM driver_documents WHERE driver_id = ?').all(driverId) as Array<{ kind: DocumentKind }>;
  const kinds = new Set(rows.map((row) => row.kind));
  return Object.fromEntries(DOCUMENT_KINDS.map((kind) => [kind, kinds.has(kind)])) as Record<DocumentKind, boolean>;
}

function driverPhotoDataUrl(driverId: string): string | undefined {
  const row = db.prepare("SELECT mime, content FROM driver_documents WHERE driver_id = ? AND kind = 'profilePhoto'").get(driverId) as { mime: string; content: Uint8Array } | undefined;
  return row ? `data:${row.mime};base64,${Buffer.from(row.content).toString('base64')}` : undefined;
}

function publicOpenRide(row: Record<string, unknown>) {
  const ride = mapBookingRow(row);
  return { ...ride, customerPhone: '', customerEmail: '', customerName: 'Passenger', specialInstructions: '' };
}

function publicCustomerBooking(row: Record<string, unknown>) {
  const ride = mapBookingRow(row);
  return ride.status === 'driver_offered' ? { ...ride, assignedDriver: undefined, statusNote: 'Awaiting driver acceptance.' } : ride;
}

const dbPath = path.resolve(process.env.MAARIGADI_DB_PATH || path.join(process.cwd(), 'data', 'maarigadi.db'));
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// ---------------------------------------------------------------------------
// Password & Token Helpers (scrypt + HMAC-SHA256)
// ---------------------------------------------------------------------------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

interface AdminTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'admin';
  exp: number;
}

function signAdminToken(payload: Omit<AdminTokenPayload, 'exp'>): string {
  const full: AdminTokenPayload = {
    ...payload,
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token: string): AdminTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (payload.role !== 'admin' || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  admin?: AdminTokenPayload;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = verifyAdminToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }
  req.admin = verified;
  next();
}

interface DriverTokenPayload {
  sub: string;
  mobile: string;
  name: string;
  role: 'driver';
  otpVerified?: boolean;
  exp: number;
}

function signDriverToken(payload: Omit<DriverTokenPayload, 'exp' | 'role'>): string {
  const full: DriverTokenPayload = {
    ...payload,
    role: 'driver',
    otpVerified: Boolean(payload.otpVerified),
    exp: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyDriverToken(token: string): DriverTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DriverTokenPayload;
    if (payload.role !== 'driver' || !payload.exp || payload.exp < Date.now() || (driverLoginOtpRequired() && !payload.otpVerified)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

interface DriverAuthedRequest extends Request {
  driverAuth?: DriverTokenPayload;
}

function requireDriver(req: DriverAuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verified = verifyDriverToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Driver authentication required' });
    return;
  }
  const current = db.prepare('SELECT approval_status FROM drivers WHERE id = ?').get(verified.sub) as { approval_status: string } | undefined;
  if (!current || current.approval_status === 'blocked') {
    res.status(403).json({ error: 'Driver account is blocked or unavailable.' });
    return;
  }
  req.driverAuth = verified;
  next();
}

function customerOtpRequired(): boolean { return whatsappOtpEnabled() || firebasePhoneEnabled(); }
function driverLoginOtpRequired(): boolean { return process.env.DRIVER_PASSWORD_ONLY_LOGIN !== '1' && (whatsappOtpEnabled() || firebasePhoneEnabled()); }

interface CustomerTokenPayload { sub: string; phone: string; role: 'customer'; otpVerified: boolean; exp: number }

function signCustomerToken(sub: string, phone: string, otpVerified: boolean): string {
  const encoded = Buffer.from(JSON.stringify({ sub, phone, role: 'customer', otpVerified, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function requireCustomer(req: Request, res: Response, next: NextFunction): void {
  const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return void res.status(401).json({ error: 'Customer verification required. Please sign in again.' });
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!timingSafeStringMatch(sig, expected)) return void res.status(401).json({ error: 'Customer verification required. Please sign in again.' });
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString()) as CustomerTokenPayload;
    if (payload.role !== 'customer' || payload.exp < Date.now() || (customerOtpRequired() && !payload.otpVerified)) throw new Error('Expired');
    (req as Request & { customerAuth?: CustomerTokenPayload }).customerAuth = payload;
    next();
  } catch { res.status(401).json({ error: 'Customer verification required. Please sign in again.' }); }
}

function cityMatchesNearby(driverCity: string, pickupCity: string): boolean {
  const d = String(driverCity || '').toLowerCase().trim();
  const p = String(pickupCity || '').toLowerCase().trim();
  if (!d || !p) return false;
  if (p.includes(d) || d.includes(p)) return true;

  const clusters = [
    ['mumbai', 'navi mumbai', 'thane', 'kalyan', 'bom'],
    ['delhi', 'delhi ncr', 'new delhi', 'noida', 'gurugram', 'gurgaon', 'faridabad', 'ghaziabad', 'del'],
    ['bengaluru', 'bangalore', 'blr', 'electronic city', 'whitefield'],
    ['pune', 'pimpri', 'chinchwad', 'pnq'],
    ['hyderabad', 'secunderabad', 'hyd'],
    ['chennai', 'tambaram', 'maa'],
    ['ahmedabad', 'gandhinagar', 'amd'],
    ['kolkata', 'howrah', 'ccu'],
    ['jaipur', 'jai'],
    ['goa', 'panaji', 'margao', 'goi'],
  ];

  return clusters.some((group) => {
    const dHit = group.some((kw) => d.includes(kw));
    const pHit = group.some((kw) => p.includes(kw));
    return dHit && pHit;
  });
}

// ---------------------------------------------------------------------------
// Schema & Seed Initialization
// ---------------------------------------------------------------------------
function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      state TEXT NOT NULL,
      airport TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicle_types (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      models TEXT NOT NULL,
      seating_capacity INTEGER NOT NULL,
      luggage_capacity INTEGER NOT NULL,
      ac INTEGER NOT NULL DEFAULT 1,
      rate_per_km REAL NOT NULL,
      base_fare_multiplier REAL NOT NULL DEFAULT 1.0,
      image TEXT NOT NULL,
      features_json TEXT NOT NULL,
      recommended_for TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      email TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      dl_number TEXT NOT NULL,
      vehicle_category TEXT NOT NULL,
      vehicle_reg_number TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      experience_years INTEGER NOT NULL DEFAULT 1,
      rating REAL NOT NULL DEFAULT 0,
      badge_number TEXT DEFAULT '',
      documents_json TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'pending',
      status_note TEXT DEFAULT '',
      is_available INTEGER NOT NULL DEFAULT 1,
      applied_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      vehicle_type_id TEXT NOT NULL,
      reg_number TEXT UNIQUE NOT NULL,
      model_name TEXT NOT NULL,
      color TEXT NOT NULL,
      city_name TEXT NOT NULL,
      driver_id TEXT,
      fuel_type TEXT NOT NULL DEFAULT 'Petrol/CNG',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      email TEXT DEFAULT '',
      city TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_requests (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_otp_phone_created ON otp_requests(phone, created_at);

    CREATE TABLE IF NOT EXISTS whatsapp_consents (
      recipient_type TEXT NOT NULL,
      phone TEXT NOT NULL,
      opted_in_at TEXT NOT NULL,
      PRIMARY KEY (recipient_type, phone)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      category TEXT NOT NULL,
      trip_type TEXT NOT NULL,
      pickup_city TEXT NOT NULL,
      pickup_address TEXT NOT NULL,
      destination_city TEXT NOT NULL,
      destination_address TEXT NOT NULL,
      pickup_date TEXT NOT NULL,
      pickup_time TEXT NOT NULL,
      return_date TEXT,
      return_time TEXT,
      passengers INTEGER NOT NULL,
      luggage INTEGER NOT NULL,
      flight_number TEXT,
      vehicle_type_id TEXT NOT NULL,
      vehicle_json TEXT NOT NULL,
      estimated_distance_km INTEGER NOT NULL,
      estimated_hours INTEGER NOT NULL DEFAULT 4,
      fare_breakdown_json TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      customer_id TEXT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT DEFAULT '',
      special_instructions TEXT DEFAULT '',
      status TEXT NOT NULL,
      dispatch_mode TEXT NOT NULL DEFAULT 'direct',
      status_note TEXT NOT NULL,
      assigned_driver_id TEXT,
      assigned_driver_json TEXT
    );

    CREATE TABLE IF NOT EXISTS fare_rules (
      id TEXT PRIMARY KEY,
      vehicle_type_id TEXT NOT NULL,
      ride_category TEXT NOT NULL,
      billing_mode TEXT NOT NULL,
      base_fare REAL NOT NULL DEFAULT 0,
      per_km_rate REAL NOT NULL DEFAULT 0,
      per_hour_rate REAL NOT NULL DEFAULT 0,
      min_km INTEGER NOT NULL DEFAULT 0,
      min_hours INTEGER NOT NULL DEFAULT 1,
      driver_allowance REAL NOT NULL DEFAULT 0,
      night_charge REAL NOT NULL DEFAULT 0,
      toll_tax REAL NOT NULL DEFAULT 0,
      extra_km_rate REAL NOT NULL DEFAULT 0,
      extra_hour_rate REAL NOT NULL DEFAULT 0,
      gst_percent REAL NOT NULL DEFAULT 5,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      UNIQUE(vehicle_type_id, ride_category)
    );

    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      discount_type TEXT NOT NULL,
      discount_value REAL NOT NULL,
      max_discount REAL NOT NULL DEFAULT 0,
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_documents (
      driver_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      mime TEXT NOT NULL,
      content BLOB NOT NULL,
      uploaded_at TEXT NOT NULL,
      PRIMARY KEY(driver_id, kind),
      FOREIGN KEY(driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS driver_ride_rejections (
      driver_id TEXT NOT NULL,
      booking_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(driver_id, booking_id),
      FOREIGN KEY(driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS driver_locations (
      driver_id TEXT PRIMARY KEY,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );
  `);

  // Safe migrations for pre-existing bookings tables
  const bookingCols = db.prepare('PRAGMA table_info(bookings)').all() as Array<{ name: string }>;
  if (!bookingCols.some((c) => c.name === 'estimated_hours')) {
    db.exec('ALTER TABLE bookings ADD COLUMN estimated_hours INTEGER NOT NULL DEFAULT 4;');
  }
  if (!bookingCols.some((c) => c.name === 'dispatch_mode')) {
    db.exec("ALTER TABLE bookings ADD COLUMN dispatch_mode TEXT NOT NULL DEFAULT 'direct';");
  }
  for (const [name, definition] of [
    ['payment_method', "TEXT NOT NULL DEFAULT 'cash'"],
    ['payment_status', "TEXT NOT NULL DEFAULT 'unpaid'"],
    ['razorpay_order_id', 'TEXT'],
    ['razorpay_payment_id', 'TEXT'],
    ['ride_started_at', 'TEXT'],
    ['ride_completed_at', 'TEXT'],
    ['review_rating', 'INTEGER'],
    ['review_text', 'TEXT'],
    ['reviewed_at', 'TEXT'],
    ['driver_commission_percent', 'REAL'],
    ['driver_net_earning', 'REAL'],
    ['driver_paid_at', 'TEXT'],
    ['cash_collected_at', 'TEXT'],
    ['coupon_code', 'TEXT'],
    ['discount_amount', 'REAL NOT NULL DEFAULT 0'],
  ]) {
    if (!bookingCols.some((c) => c.name === name)) db.exec(`ALTER TABLE bookings ADD COLUMN ${name} ${definition};`);
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_razorpay_order_id ON bookings(razorpay_order_id);');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_razorpay_payment_id ON bookings(razorpay_payment_id);');
  const fareCols = db.prepare('PRAGMA table_info(fare_rules)').all() as Array<{ name: string }>;
  if (!fareCols.some((c) => c.name === 'toll_tax')) db.exec('ALTER TABLE fare_rules ADD COLUMN toll_tax REAL NOT NULL DEFAULT 0;');

  const now = new Date().toISOString();

  // Seed Fare Rules if empty
  const frCount = db.prepare('SELECT COUNT(*) as cnt FROM fare_rules').get() as { cnt: number };
  if (frCount.cnt === 0) {
    const allVts = db.prepare('SELECT id, rate_per_km, base_fare_multiplier FROM vehicle_types').all() as Array<{
      id: string;
      rate_per_km: number;
      base_fare_multiplier: number;
    }>;
    for (const vt of allVts) {
      seedFareRulesForVehicleType(
        {
          id: String(vt.id),
          ratePerKm: Number(vt.rate_per_km),
          baseFareMultiplier: Number(vt.base_fare_multiplier),
        },
        now
      );
    }
  }
}

function seedFareRulesForVehicleType(
  vt: { id: string; ratePerKm: number; baseFareMultiplier: number },
  timestamp: string = new Date().toISOString()
): void {
  const mult = vt.baseFareMultiplier || 1;
  const outstationAllowance = 300;

  const insertRule = db.prepare(`
    INSERT OR IGNORE INTO fare_rules (
      id, vehicle_type_id, ride_category, billing_mode, base_fare, per_km_rate, per_hour_rate,
      min_km, min_hours, driver_allowance, night_charge, extra_km_rate, extra_hour_rate,
      gst_percent, is_active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  // 1. Outstation -> KM + Hours
  insertRule.run(
    `rule_${vt.id}_outstation`,
    vt.id,
    'outstation',
    'km_and_hours',
    0,
    vt.ratePerKm,
    0,
    250,
    4,
    outstationAllowance,
    0,
    vt.ratePerKm,
    Math.round(130 * mult),
    0,
    timestamp
  );

  // 2. Local -> Hourly
  insertRule.run(
    `rule_${vt.id}_local`,
    vt.id,
    'local',
    'hours',
    Math.round(350 * mult),
    0,
    Math.round(240 * mult),
    0,
    4,
    150,
    0,
    vt.ratePerKm,
    Math.round(260 * mult),
    5,
    timestamp
  );

  // 3. Airport -> Included in Hourly rate
  insertRule.run(
    `rule_${vt.id}_airport`,
    vt.id,
    'airport',
    'hours',
    Math.round(350 * mult),
    0,
    Math.round(280 * mult),
    0,
    2,
    150,
    0,
    vt.ratePerKm,
    Math.round(300 * mult),
    5,
    timestamp
  );
}

initDatabase();

const integrationKeys = [
  'GOOGLE_MAPS_API_KEY', 'GOOGLE_MAPS_EMBED_API_KEY',
  'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_API_VERSION',
  'WHATSAPP_TEMPLATE_LANGUAGE', 'WHATSAPP_TEMPLATE_OTP',
  'WHATSAPP_TEMPLATE_RIDE_CONFIRMED', 'WHATSAPP_TEMPLATE_RIDE_COMPLETED',
  'WHATSAPP_TEMPLATE_ADMIN_MESSAGE', 'WHATSAPP_OTP_ENABLED',
] as const;
type IntegrationKey = typeof integrationKeys[number];
type IntegrationValues = Partial<Record<IntegrationKey, string>>;
db.exec('CREATE TABLE IF NOT EXISTS integration_settings (id INTEGER PRIMARY KEY, encrypted_json TEXT NOT NULL)');

function integrationCipherKey(): Buffer {
  return crypto.createHash('sha256').update(`maarigadi-integrations-v1:${SESSION_SECRET}`).digest();
}

function storedIntegrations(strict = false): IntegrationValues {
  const row = db.prepare('SELECT encrypted_json FROM integration_settings WHERE id = 1').get() as { encrypted_json: string } | undefined;
  if (!row) return {};
  try {
    const raw = Buffer.from(row.encrypted_json, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', integrationCipherKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const decoded = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')) as Record<string, unknown>;
    return Object.fromEntries(integrationKeys.filter((key) => typeof decoded[key] === 'string').map((key) => [key, decoded[key]])) as IntegrationValues;
  } catch (error) {
    if (strict) throw new Error('Saved integration settings could not be decrypted. Check SESSION_SECRET before changing keys.');
    console.warn('Saved integration settings could not be decrypted. Check SESSION_SECRET.', error instanceof Error ? error.message : error);
    return {};
  }
}

function saveIntegrations(values: IntegrationValues): void {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', integrationCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(values), 'utf8'), cipher.final()]);
  const payload = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
  db.prepare('INSERT INTO integration_settings (id, encrypted_json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET encrypted_json = excluded.encrypted_json').run(payload);
  for (const key of integrationKeys) if (values[key] !== undefined) process.env[key] = values[key];
}

for (const [key, value] of Object.entries(storedIntegrations())) process.env[key] = value;

// ---------------------------------------------------------------------------
// Row Mappers
// ---------------------------------------------------------------------------
function mapCityRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    name: String(r.name),
    state: String(r.state),
    airport: String(r.airport || ''),
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at),
  };
}

function mapVehicleTypeRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    tagline: String(r.tagline),
    models: String(r.models),
    seatingCapacity: Number(r.seating_capacity),
    luggageCapacity: Number(r.luggage_capacity),
    ac: Boolean(r.ac),
    ratePerKm: Number(r.rate_per_km),
    baseFareMultiplier: Number(r.base_fare_multiplier),
    image: String(r.image),
    features: JSON.parse(String(r.features_json || '[]')) as string[],
    recommendedFor: String(r.recommended_for),
    isActive: Boolean(r.is_active),
  };
}

function mapFleetVehicleRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    vehicleTypeId: String(r.vehicle_type_id),
    vehicleTypeName: r.vehicle_type_name ? String(r.vehicle_type_name) : undefined,
    vehicleCategory: r.vehicle_category ? String(r.vehicle_category) : undefined,
    regNumber: String(r.reg_number),
    modelName: String(r.model_name),
    color: String(r.color),
    cityName: String(r.city_name),
    driverId: r.driver_id ? String(r.driver_id) : null,
    driverName: r.driver_name ? String(r.driver_name) : null,
    fuelType: String(r.fuel_type),
    status: String(r.status) as 'active' | 'maintenance' | 'inactive',
    createdAt: String(r.created_at),
  };
}

function mapDriverRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    fullName: String(r.full_name),
    mobile: String(r.mobile),
    email: String(r.email || ''),
    dlNumber: String(r.dl_number),
    vehicleCategory: String(r.vehicle_category),
    vehicleRegNumber: String(r.vehicle_reg_number),
    city: String(r.city),
    address: String(r.address),
    experienceYears: Number(r.experience_years),
    rating: Number(r.rating),
    badgeNumber: String(r.badge_number || ''),
    documentsUploaded: documentFlags(String(r.id)),
    approvalStatus: String(r.approval_status) as 'pending' | 'approved' | 'declined',
    statusNote: String(r.status_note || ''),
    isAvailable: Boolean(r.is_available),
    appliedAt: String(r.applied_at),
    updatedAt: String(r.updated_at),
  };
}

function mapFareRuleRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    vehicleTypeId: String(r.vehicle_type_id),
    vehicleTypeName: r.vehicle_type_name ? String(r.vehicle_type_name) : undefined,
    vehicleSlug: r.vehicle_slug ? String(r.vehicle_slug) : undefined,
    rideCategory: String(r.ride_category) as 'outstation' | 'local' | 'airport',
    billingMode: String(r.billing_mode) as 'km_and_hours' | 'hours',
    baseFare: Number(r.base_fare),
    perKmRate: Number(r.per_km_rate),
    perHourRate: Number(r.per_hour_rate),
    minKm: Number(r.min_km),
    minHours: Number(r.min_hours),
    driverAllowance: Number(r.driver_allowance),
    nightCharge: Number(r.night_charge),
    tollTax: Number(r.toll_tax || 0),
    extraKmRate: Number(r.extra_km_rate),
    extraHourRate: Number(r.extra_hour_rate),
    gstPercent: Number(r.gst_percent),
    isActive: Boolean(r.is_active),
    updatedAt: String(r.updated_at),
  };
}

function mapBookingRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    createdAt: String(r.created_at),
    category: String(r.category),
    tripType: String(r.trip_type),
    pickupCity: String(r.pickup_city),
    pickupAddress: String(r.pickup_address),
    destinationCity: String(r.destination_city),
    destinationAddress: String(r.destination_address),
    pickupDate: String(r.pickup_date),
    pickupTime: String(r.pickup_time),
    returnDate: r.return_date ? String(r.return_date) : undefined,
    returnTime: r.return_time ? String(r.return_time) : undefined,
    passengers: Number(r.passengers),
    luggage: Number(r.luggage),
    flightNumber: r.flight_number ? String(r.flight_number) : undefined,
    vehicle: JSON.parse(String(r.vehicle_json)),
    estimatedDistanceKm: Number(r.estimated_distance_km),
    estimatedHours: Number(r.estimated_hours || 4),
    fareBreakdown: JSON.parse(String(r.fare_breakdown_json)),
    paymentMethod: String(r.payment_method || 'cash'),
    paymentStatus: String(r.payment_status || 'unpaid'),
    razorpayPaymentId: r.razorpay_payment_id ? String(r.razorpay_payment_id) : undefined,
    customerName: String(r.customer_name),
    customerPhone: String(r.customer_phone),
    customerEmail: String(r.customer_email || ''),
    specialInstructions: String(r.special_instructions || ''),
    status: String(r.status),
    dispatchMode: (String(r.dispatch_mode || 'direct') === 'open' ? 'open' : 'direct') as 'direct' | 'open',
    statusNote: String(r.status_note),
    assignedDriver: r.assigned_driver_json ? JSON.parse(String(r.assigned_driver_json)) : undefined,
    rideStartedAt: r.ride_started_at ? String(r.ride_started_at) : undefined,
    rideCompletedAt: r.ride_completed_at ? String(r.ride_completed_at) : undefined,
    reviewRating: r.review_rating == null ? undefined : Number(r.review_rating),
    reviewText: r.review_text ? String(r.review_text) : undefined,
    couponCode: r.coupon_code ? String(r.coupon_code) : undefined,
    discountAmount: Number(r.discount_amount || 0),
  };
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return raw.trim();
}

function clean10Digits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

const paymentQuoteFields = (body: Record<string, unknown>) => ({
  category: String(body.category || '').trim(),
  tripType: String(body.tripType || '').trim(),
  pickupCity: String(body.pickupCity || '').trim(),
  pickupAddress: String(body.pickupAddress || '').trim(),
  destinationCity: String(body.destinationCity || '').trim(),
  destinationAddress: String(body.destinationAddress || '').trim(),
  pickupDate: String(body.pickupDate || '').trim(),
  returnDate: String(body.returnDate || '').trim(),
});

function signDistanceQuote(body: Record<string, unknown>, km: number, hours: number): string {
  const payload = Buffer.from(JSON.stringify({ ...paymentQuoteFields(body), km, hours, provider: 'google_routes', exp: Date.now() + 15 * 60_000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function readDistanceQuote(token: string, body: Record<string, unknown>): { km: number; hours: number } | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!timingSafeStringMatch(expected, signature)) return null;
  try {
    const quote = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (Number(quote.exp) < Date.now() || Number(quote.exp) > Date.now() + 15 * 60_000 || quote.provider !== 'google_routes') return null;
    for (const [key, value] of Object.entries(paymentQuoteFields(body))) if (quote[key] !== value) return null;
    const km = Number(quote.km), hours = Number(quote.hours);
    return Number.isInteger(km) && km > 0 && km <= 10000 && Number.isInteger(hours) && hours > 0 && hours <= 720 ? { km, hours } : null;
  } catch { return null; }
}

async function razorpayRequest(endpoint: string, method: 'GET' | 'POST', payload?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) throw new Error('Razorpay is not configured.');
  const response = await fetch(`https://api.razorpay.com/v1/${endpoint}`, {
    method,
    headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error('Razorpay request failed. Please try again.');
  return data;
}

function recordCapturedPayment(orderId: string, paymentId: string, amount: number, currency: string): Record<string, unknown> | null {
  const row = db.prepare('SELECT * FROM bookings WHERE razorpay_order_id = ?').get(orderId) as Record<string, unknown> | undefined;
  if (!row || row.payment_method !== 'online' || row.status === 'cancelled' ||
      amount !== Math.round(Number((JSON.parse(String(row.fare_breakdown_json)) as { totalFare: number }).totalFare) * 100) || currency !== 'INR') return null;
  if (row.payment_status === 'paid') return row.razorpay_payment_id === paymentId ? row : null;
  const updated = db.prepare("UPDATE bookings SET payment_status = 'paid', razorpay_payment_id = ?, status = 'pending_driver_assignment', status_note = 'Online payment captured. Awaiting driver assignment.' WHERE id = ? AND payment_status = 'pending' AND status = 'pending_payment'")
    .run(paymentId, String(row.id));
  return updated.changes ? db.prepare('SELECT * FROM bookings WHERE id = ?').get(String(row.id)) as Record<string, unknown> : null;
}

const paymentOrderLocks = new Set<string>();

function consumeWhatsAppOtp(id: string, phone: string, purpose: string, code: string): boolean {
  if (!/^[a-f0-9]{32}$/.test(id) || !/^\d{6}$/.test(code)) return false;
  const row = db.prepare('SELECT * FROM otp_requests WHERE id = ? AND phone = ? AND purpose = ?').get(id, phone, purpose) as Record<string, unknown> | undefined;
  const now = Math.floor(Date.now() / 1000);
  if (!row || row.consumed_at !== null || Number(row.expires_at) < now || Number(row.attempts) >= 5) return false;
  const expected = crypto.createHmac('sha256', `${SESSION_SECRET}:${id}`).update(code).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(String(row.code_hash)), Buffer.from(expected))) {
    db.prepare('UPDATE otp_requests SET attempts = attempts + 1 WHERE id = ?').run(id);
    return false;
  }
  return db.prepare('UPDATE otp_requests SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND attempts < 5 AND expires_at >= ?').run(now, id, now).changes === 1;
}

function setWhatsAppConsent(type: 'customer' | 'driver', phone: string, optedIn: boolean): void {
  if (!whatsappConfigured()) return;
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  if (!/^[1-9]\d{9,14}$/.test(normalized)) return;
  if (optedIn) db.prepare('INSERT INTO whatsapp_consents (recipient_type, phone, opted_in_at) VALUES (?, ?, ?) ON CONFLICT(recipient_type, phone) DO UPDATE SET opted_in_at = excluded.opted_in_at').run(type, normalized, new Date().toISOString());
  else db.prepare('DELETE FROM whatsapp_consents WHERE recipient_type = ? AND phone = ?').run(type, normalized);
}

function hasWhatsAppConsent(type: 'customer' | 'driver', phone: string): boolean {
  if (!whatsappConfigured()) return false;
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return Boolean(db.prepare('SELECT 1 FROM whatsapp_consents WHERE recipient_type = ? AND phone = ?').get(type, normalized));
}

function notifyWhatsAppRide(row: Record<string, unknown>, event: 'ride_confirmed' | 'ride_completed'): void {
  if (!whatsappConfigured() || !whatsappTemplateName(event)) return;
  const fare = JSON.parse(String(row.fare_breakdown_json || '{}')) as Record<string, unknown>;
  const route = `${String(row.pickup_city)} to ${String(row.destination_city || 'Local')}`;
  const driver = row.assigned_driver_id
    ? db.prepare('SELECT full_name, mobile FROM drivers WHERE id = ?').get(String(row.assigned_driver_id)) as { full_name: string; mobile: string } | undefined
    : undefined;
  const recipients: Array<{ type: 'customer' | 'driver'; phone: string; name: string }> = [{ type: 'customer', phone: String(row.customer_phone), name: String(row.customer_name) }, ...(driver ? [{ type: 'driver' as const, phone: driver.mobile, name: driver.full_name }] : [])];
  for (const recipient of recipients) {
    if (!hasWhatsAppConsent(recipient.type, recipient.phone)) continue;
    const values = event === 'ride_confirmed'
      ? [recipient.name, String(row.id), route, `${String(row.pickup_date)} ${String(row.pickup_time)}`, `Rs ${Number(fare.totalFare || 0).toLocaleString('en-IN')}`]
      : [recipient.name, String(row.id), `Rs ${Number(fare.totalFare || 0).toLocaleString('en-IN')}`, whatsappFareSummary(fare)];
    void sendWhatsAppTemplate(recipient.phone, event, values).catch((error) => console.error(`WhatsApp ${event} failed:`, error));
  }
}

// ---------------------------------------------------------------------------
// Express App & API Routes
// ---------------------------------------------------------------------------
async function startServer() {
  const app = express();
  // The bundled customer and driver Android apps use a secure local origin.
  // Their API calls still require the same bearer token checks as the web client.
  app.use('/api', (req, res, next) => {
    const androidOrigins = ['https://appassets.androidplatform.net'];
    if (process.env.FIREBASE_PROJECT_ID) {
      androidOrigins.push(`https://${process.env.FIREBASE_PROJECT_ID}.firebaseapp.com`);
      androidOrigins.push(`https://${process.env.FIREBASE_PROJECT_ID}.web.app`);
    }
    const origin = String(req.headers.origin || '');
    if (androidOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') return void res.sendStatus(204);
    }
    next();
  });
  app.use(express.json({ limit: '24mb', verify: (req, _res, buffer) => { (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer); } }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, engine: 'node-sqlite', timestamp: new Date().toISOString() });
  });

  app.get('/api/maps/embed-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ key: process.env.GOOGLE_MAPS_EMBED_API_KEY?.trim() || process.env.VITE_GOOGLE_MAPS_EMBED_API_KEY?.trim() || '' });
  });

  app.get('/api/auth/config', (_req, res) => res.json({ otpRequired: whatsappOtpEnabled(), customerOtpRequired: customerOtpRequired(), driverOtpRequired: driverLoginOtpRequired(), whatsappAvailable: whatsappOtpEnabled() && whatsappConfigured() && Boolean(whatsappTemplateName('otp')), firebaseAvailable: firebasePhoneEnabled() }));

  app.post('/api/auth/otp/request', async (req, res) => {
    if (!whatsappOtpEnabled() || !whatsappConfigured() || !whatsappTemplateName('otp')) return void res.status(503).json({ error: 'WhatsApp OTP is not configured.' });
    const phone = clean10Digits(String(req.body?.phone || ''));
    const purpose = String(req.body?.purpose || '');
    if (phone.length !== 10 || !['customer_login', 'driver_login', 'driver_register'].includes(purpose)) return void res.status(400).json({ error: 'Valid phone and OTP purpose are required.' });
    if (purpose === 'driver_login') {
      const driver = db.prepare('SELECT password_hash, approval_status FROM drivers WHERE mobile = ?').get(phone) as { password_hash: string; approval_status: string } | undefined;
      if (!driver || !verifyPassword(String(req.body?.password || ''), driver.password_hash)) return void res.status(401).json({ error: 'Invalid mobile number or password.' });
      if (driver.approval_status === 'blocked') return void res.status(403).json({ error: 'Driver account is blocked.' });
    }
    const now = Math.floor(Date.now() / 1000);
    const count = db.prepare('SELECT COUNT(*) AS total FROM otp_requests WHERE phone = ? AND created_at > ?').get(phone, now - 3600) as { total: number };
    if (count.total >= 5) return void res.status(429).json({ error: 'Too many OTP requests. Try again in one hour.' });
    const last = db.prepare('SELECT created_at FROM otp_requests WHERE phone = ? ORDER BY created_at DESC LIMIT 1').get(phone) as { created_at: number } | undefined;
    if (last && now - last.created_at < 60) return void res.status(429).json({ error: 'Please wait 60 seconds before requesting another OTP.' });
    const id = crypto.randomBytes(16).toString('hex');
    const code = String(crypto.randomInt(100000, 1000000));
    const hash = crypto.createHmac('sha256', `${SESSION_SECRET}:${id}`).update(code).digest('hex');
    db.prepare('INSERT INTO otp_requests (id, phone, purpose, code_hash, created_at, expires_at, attempts, consumed_at) VALUES (?, ?, ?, ?, ?, ?, 0, NULL)').run(id, phone, purpose, hash, now, now + 300);
    try {
      await sendWhatsAppTemplate(phone, 'otp', [code]);
      res.json({ requestId: id, expiresInSeconds: 300 });
    } catch (error) {
      db.prepare('DELETE FROM otp_requests WHERE id = ?').run(id);
      console.error('WhatsApp OTP send failed:', error);
      res.status(503).json({ error: 'Could not send WhatsApp OTP. Check the configured Meta template and try again.' });
    }
  });

  app.use('/api/bookings', (req, res, next) => {
    if (!customerOtpRequired()) return next();
    requireCustomer(req, res, () => {
      const auth = (req as Request & { customerAuth: CustomerTokenPayload }).customerAuth;
      const phone = req.method === 'GET' ? String(req.query.phone || '') : String(req.body?.phone || req.body?.customerPhone || '');
      if (normalizePhone(phone) !== normalizePhone(auth.phone)) return void res.status(403).json({ error: 'Booking contact does not match your verified number.' });
      next();
    });
  });

  app.get('/api/payments/config', (_req, res) => {
    res.json({ onlineEnabled: Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()) });
  });

  // =========================================================================
  // PUBLIC FRONTEND API ROUTES
  // =========================================================================

  // Cities
  app.get('/api/cities', (_req, res) => {
    const rows = db.prepare('SELECT * FROM cities WHERE is_active = 1 ORDER BY name ASC').all() as Record<string, unknown>[];
    res.json({ cities: rows.map(mapCityRow) });
  });

  // Vehicle Types (Categories)
  app.get('/api/vehicle-types', (_req, res) => {
    const rows = db.prepare('SELECT * FROM vehicle_types WHERE is_active = 1 ORDER BY rate_per_km ASC').all() as Record<string, unknown>[];
    res.json({ vehicleTypes: rows.map(mapVehicleTypeRow) });
  });

  // Fleet Vehicles
  app.get('/api/vehicles', (_req, res) => {
    const rows = db.prepare(`
      SELECT v.*, vt.name as vehicle_type_name, vt.slug as vehicle_category, d.full_name as driver_name
      FROM vehicles v
      LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id
      LEFT JOIN drivers d ON v.driver_id = d.id
      WHERE v.status = 'active'
      ORDER BY v.created_at DESC
    `).all() as Record<string, unknown>[];
    res.json({ vehicles: rows.map(mapFleetVehicleRow) });
  });

  // Public Fare Rules (KM + Hours for Outstation, Hourly for Local & Airport)
  app.get('/api/fare-rules', (_req, res) => {
    const rows = db.prepare(`
      SELECT fr.*, vt.name as vehicle_type_name, vt.slug as vehicle_slug
      FROM fare_rules fr
      LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id
      WHERE fr.is_active = 1
      ORDER BY fr.ride_category ASC, vt.rate_per_km ASC
    `).all() as Record<string, unknown>[];
    res.json({ fareRules: rows.map(mapFareRuleRow) });
  });

  const couponDiscount = (code: string, fare: number) => {
    const row = db.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1').get(code.toUpperCase()) as Record<string, unknown> | undefined;
    if (!row || (row.expires_at && String(row.expires_at) < new Date().toISOString().slice(0, 10))) return null;
    const raw = row.discount_type === 'percent' ? Math.round(fare * Number(row.discount_value) / 100) : Number(row.discount_value);
    return Math.min(fare, Number(row.max_discount) > 0 ? Math.min(raw, Number(row.max_discount)) : raw);
  };
  app.post('/api/coupons/validate', (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const fare = Number(req.body?.fare);
    if (!Number.isFinite(fare) || fare <= 0) return void res.status(400).json({ error: 'Valid fare required.' });
    const discount = couponDiscount(code, fare);
    if (discount === null) return void res.status(404).json({ error: 'Coupon is invalid or expired.' });
    res.json({ code, discount });
  });

  // Keep the Google key on the server; the customer app only receives predictions.
  app.post('/api/places/autocomplete', async (req, res) => {
    const input = String(req.body?.input || '').trim().slice(0, 160);
    const sessionToken = String(req.body?.sessionToken || '');
    const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!key) return void res.status(503).json({ error: 'Google address search is not configured. Enter the address manually.' });
    if (input.length < 3 || !/^[a-f0-9-]{36}$/i.test(sessionToken)) return void res.status(400).json({ error: 'Enter at least three address characters.' });
    try {
      const placesBase = process.env.NODE_ENV === 'test' && process.env.GOOGLE_PLACES_TEST_BASE_URL ? process.env.GOOGLE_PLACES_TEST_BASE_URL : 'https://places.googleapis.com/v1';
      const response = await fetch(`${placesBase}/places:autocomplete`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text' },
        body: JSON.stringify({ input, sessionToken, includedRegionCodes: ['in'], languageCode: 'en', ...(req.body?.cityOnly === true ? { includedPrimaryTypes: ['(cities)'] } : {}) }),
      });
      const data = await response.json() as { suggestions?: Array<{ placePrediction?: { placeId?: string; text?: { text?: string } } }>; error?: { message?: string } };
      if (!response.ok) return void res.status(response.status === 429 ? 429 : 502).json({ error: 'Google address search is unavailable. Enter the address manually.', quotaExceeded: response.status === 429 });
      res.json({ predictions: (data.suggestions || []).flatMap((item) => item.placePrediction?.placeId && item.placePrediction.text?.text ? [{ placeId: item.placePrediction.placeId, description: item.placePrediction.text.text }] : []).slice(0, 5) });
    } catch { res.status(502).json({ error: 'Google address search is unavailable. Enter the address manually.' }); }
  });

  app.post('/api/places/details', async (req, res) => {
    const placeId = String(req.body?.placeId || '');
    const sessionToken = String(req.body?.sessionToken || '');
    const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!key) return void res.status(503).json({ error: 'Google address search is not configured.' });
    if (!/^[A-Za-z0-9_-]{3,200}$/.test(placeId) || !/^[a-f0-9-]{36}$/i.test(sessionToken)) return void res.status(400).json({ error: 'Invalid address selection.' });
    try {
      const placesBase = process.env.NODE_ENV === 'test' && process.env.GOOGLE_PLACES_TEST_BASE_URL ? process.env.GOOGLE_PLACES_TEST_BASE_URL : 'https://places.googleapis.com/v1';
      const response = await fetch(`${placesBase}/places/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(sessionToken)}`, {
        headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'formattedAddress' },
      });
      const data = await response.json() as { formattedAddress?: string };
      if (!response.ok || !data.formattedAddress) return void res.status(502).json({ error: 'Could not load the selected address.' });
      res.json({ address: data.formattedAddress });
    } catch { res.status(502).json({ error: 'Could not load the selected address.' }); }
  });

  // Distance & Travel Duration API. Only Google Routes estimates can become booking quotes.
  app.post('/api/distance', async (req, res) => {
    try {
      const body = req.body || {};
      const sanitizeLoc = (v: unknown) =>
        String(v || '')
          .replace(/[\r\n\t]+/g, ' ')
          .trim()
          .slice(0, 160);

      const rawCategory = sanitizeLoc(body.category).toLowerCase();
      const category = ['outstation', 'local', 'airport'].includes(rawCategory) ? rawCategory : 'outstation';
      const tripType = sanitizeLoc(body.tripType) || (category === 'local' ? 'local-8hr-80km' : category === 'airport' ? 'to-airport' : 'one-way');

      const pickupCity = sanitizeLoc(body.pickupCity);
      const pickupAddress = sanitizeLoc(body.pickupAddress);
      let destinationCity = sanitizeLoc(body.destinationCity);
      const destinationAddress = sanitizeLoc(body.destinationAddress);
      if (!pickupCity || !pickupAddress || !destinationAddress || (category !== 'local' && !destinationCity)) {
        return void res.status(400).json({ error: 'Enter complete pickup and drop addresses before calculating the fare.' });
      }

      if (category === 'local' && !destinationCity) {
        destinationCity = pickupCity;
      }
      if (!destinationCity && !destinationAddress) {
        destinationCity = pickupCity;
      }

      const pickupDate = sanitizeLoc(body.pickupDate);
      const returnDate = sanitizeLoc(body.returnDate);

      let tripDays = 1;
      if (tripType === 'round-trip') {
        tripDays = 2;
        if (pickupDate && returnDate) {
          const s = new Date(`${pickupDate}T00:00:00Z`).getTime();
          const e = new Date(`${returnDate}T00:00:00Z`).getTime();
          if (Number.isFinite(s) && Number.isFinite(e) && e >= s) {
            tripDays = Math.max(2, Math.round((e - s) / 86400000) + 1);
          }
        }
      }

      const routeAddress = (address: string, city: string) => {
        const withCity = address.toLowerCase().includes(city.toLowerCase()) ? address : `${address}, ${city}`;
        return /\bIndia\s*$/i.test(withCity) ? withCity : `${withCity}, India`;
      };
      const originQuery = routeAddress(pickupAddress, pickupCity);
      const destBase = destinationCity || pickupCity;
      const destQuery = routeAddress(destinationAddress, destBase);

      let oneWayKm = 0;
      let oneWayMinutes = 0;
      const provider = 'google_routes';
      const providerLabel = 'Google Maps Routes API';
      let quotaExceeded = false;

      // 1. Primary: Google Maps Platform Routes API (v2:computeRoutes)
      const gmpKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
      if (!gmpKey) return void res.status(503).json({ error: 'Google route calculation is not configured. Please contact support.' });
      if (gmpKey) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 6500);
          const routesUrl = process.env.NODE_ENV === 'test' && process.env.GOOGLE_ROUTES_TEST_URL ? process.env.GOOGLE_ROUTES_TEST_URL : 'https://routes.googleapis.com/directions/v2:computeRoutes';
          const gResp = await fetch(routesUrl, {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': gmpKey,
              'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            },
            body: JSON.stringify({
              origin: { address: originQuery },
              destination: { address: destQuery },
              travelMode: 'DRIVE',
              routingPreference: 'TRAFFIC_AWARE',
              regionCode: 'in',
              languageCode: 'en-IN',
              units: 'METRIC',
            }),
          });
          clearTimeout(timeoutId);

          const gData = (await gResp.json().catch(() => ({}))) as {
            routes?: Array<{ distanceMeters?: number; duration?: string }>;
            error?: { status?: string; message?: string };
          };
          const firstRoute = gData.routes?.[0];

          if (gResp.status === 429 || gData?.error?.status === 'RESOURCE_EXHAUSTED') {
            quotaExceeded = true;
          } else if (gResp.ok && Number(firstRoute?.distanceMeters) > 0 && /^\d+(?:\.\d+)?s$/.test(String(firstRoute?.duration || ''))) {
            oneWayKm = Math.max(1, Math.ceil(Number(firstRoute?.distanceMeters) / 1000));
            const durSec = Number(String(firstRoute?.duration).replace(/s$/, ''));
            oneWayMinutes = Math.max(1, Math.ceil(durSec / 60));
          }
        } catch (err) {
          console.warn('Google Routes API request failed:', err instanceof Error ? err.message : err);
        }
      }

      if (oneWayKm <= 0) return void res.status(quotaExceeded ? 429 : 502).json({ error: quotaExceeded ? 'Google Maps quota is exhausted. Please try again later.' : 'Google Maps could not calculate this route. Check both addresses or use a nearby landmark.', quotaExceeded });

      const oneWayHours = Math.max(1, Math.ceil(oneWayMinutes / 60));
      let distanceKm = oneWayKm;
      let hours = oneWayHours;

      if (category === 'local') {
        const pkgHours = tripType === 'local-4hr-40km' ? 4 : tripType === 'local-12hr-120km' ? 12 : 8;
        distanceKm = oneWayKm;
        hours = Math.max(pkgHours, oneWayHours);
      } else if (category === 'airport') {
        if (tripType === 'round-trip') {
          distanceKm = oneWayKm * 2;
          hours = Math.max(4, oneWayHours * 2 + 1);
        } else {
          distanceKm = oneWayKm;
          hours = Math.max(2, oneWayHours);
        }
      } else {
        if (tripType === 'round-trip') {
          distanceKm = oneWayKm * 2;
          hours = Math.max(oneWayHours * 2 + 2, (tripDays - 1) * 12 + oneWayHours);
        } else {
          distanceKm = oneWayKm;
          hours = oneWayHours;
        }
      }

      res.json({
        oneWayKm,
        oneWayMinutes,
        oneWayHours,
        distanceKm,
        hours,
        tripDays,
        provider,
        providerLabel,
        originResolved: originQuery,
        destinationResolved: destQuery,
        quotaExceeded,
        quoteToken: signDistanceQuote(body, distanceKm, hours),
      });
    } catch (err) {
      console.error('Distance calculation error:', err);
      res.status(500).json({ error: 'Unable to calculate route distance right now.' });
    }
  });

  // Driver Registration (Public Signup)
  app.post('/api/drivers/register', (req, res) => {
    try {
      const body = req.body || {};
      const fullName = String(body.fullName || '').trim();
      const mobileDigits = clean10Digits(String(body.mobile || ''));
      const email = String(body.email || '').trim();
      const password = String(body.password || '');
      const dlNumber = String(body.dlNumber || '').trim().toUpperCase();
      const vehicleCategory = String(body.vehicleCategory || 'sedan').trim().toLowerCase();
      const vehicleRegNumber = String(body.vehicleRegNumber || '').trim().toUpperCase();
      const city = String(body.city || '').trim();
      const address = String(body.address || '').trim();
      const experienceYears = Math.max(0, Math.min(60, Number(body.experienceYears || 1)));
      const documents = decodeDriverDocuments(body.documents);
      if (REQUIRED_DOCUMENT_KINDS.some((kind) => !documents.some((doc) => doc.kind === kind))) {
        res.status(400).json({ error: 'Driver photo, driving licence, Aadhaar, RC and insurance files are required.' });
        return;
      }
      const docs = Object.fromEntries(DOCUMENT_KINDS.map((kind) => [kind, documents.some((doc) => doc.kind === kind)]));

      if (!fullName || mobileDigits.length !== 10 || !password || password.length < 6 || !dlNumber || !vehicleRegNumber || !city || !address) {
        res.status(400).json({ error: 'All required driver registration fields and a 6+ character password must be provided.' });
        return;
      }

      const existing = db.prepare('SELECT id FROM drivers WHERE mobile = ?').get(mobileDigits) as { id: string } | undefined;
      if (existing) {
        res.status(409).json({ error: 'A driver application with this mobile number already exists.' });
        return;
      }
      if (whatsappOtpEnabled() && !consumeWhatsAppOtp(String(body.otpRequestId || ''), mobileDigits, 'driver_register', String(body.otpCode || ''))) {
        return void res.status(401).json({ error: 'Invalid or expired WhatsApp OTP. Request a new code.' });
      }

      const now = new Date().toISOString();
      const year = new Date().getFullYear();
      const id = `DRV-APP-${year}-${crypto.randomBytes(8).toString('hex')}`;
      const passwordHash = hashPassword(password);

      db.prepare(`
        INSERT INTO drivers (
          id, full_name, mobile, email, password_hash, dl_number, vehicle_category,
          vehicle_reg_number, city, address, experience_years, rating, badge_number,
          documents_json, approval_status, status_note, is_available, applied_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?, ?)
      `).run(
        id,
        fullName,
        mobileDigits,
        email,
        passwordHash,
        dlNumber,
        vehicleCategory,
        vehicleRegNumber,
        city,
        address,
        experienceYears,
        0,
        '',
        JSON.stringify(docs),
        'Submitted online. Awaiting MaariGadi Admin verification.',
        now,
        now
      );

      const saveDocument = db.prepare('INSERT INTO driver_documents (driver_id, kind, mime, content, uploaded_at) VALUES (?, ?, ?, ?, ?)');
      for (const doc of documents) saveDocument.run(id, doc.kind, doc.mime, doc.bytes, now);

      const created = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>;
      if (whatsappOtpEnabled()) setWhatsAppConsent('driver', mobileDigits, Boolean(body.whatsappOptIn));
      res.status(201).json({ driver: mapDriverRow(created) });
    } catch (err) {
      const badInput = err instanceof Error && /document|file type|2 MB/i.test(err.message);
      if (!badInput) console.error('Driver registration error:', err);
      res.status(badInput ? 400 : 500).json({ error: badInput && err instanceof Error ? err.message : 'Failed to submit driver registration.' });
    }
  });

  // Driver Login (Checks DB approval_status & scrypt password)
  app.post('/api/drivers/login', async (req, res) => {
    const body = req.body || {};
    const mobileDigits = clean10Digits(String(body.mobile || ''));
    const password = String(body.password || '');

    if (mobileDigits.length !== 10 || !password) {
      res.status(400).json({ error: 'Valid 10-digit mobile number and password are required.' });
      return;
    }

    const row = db.prepare('SELECT * FROM drivers WHERE mobile = ?').get(mobileDigits) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(401).json({ error: 'No driver account found with this mobile number.' });
      return;
    }

    const storedHash = String(row.password_hash || '');

    if (!verifyPassword(password, storedHash)) {
      res.status(401).json({ error: 'Invalid mobile number or password.' });
      return;
    }
    if (row.approval_status === 'blocked') return void res.status(403).json({ error: 'Driver account is blocked. Contact support.' });
    let otpVerified = false;
    if (body.firebaseIdToken) {
      try { otpVerified = await verifyFirebasePhoneToken(String(body.firebaseIdToken), mobileDigits); }
      catch (error) { console.error('Driver Firebase phone verification failed:', error); }
    } else if (whatsappOtpEnabled()) {
      otpVerified = consumeWhatsAppOtp(String(body.otpRequestId || ''), mobileDigits, 'driver_login', String(body.otpCode || ''));
    }
    if (driverLoginOtpRequired() && !otpVerified) {
      return void res.status(401).json({ error: 'Invalid or expired phone verification. Request a new code.' });
    }
    if (otpVerified && whatsappConfigured()) setWhatsAppConsent('driver', mobileDigits, Boolean(body.whatsappOptIn));

    const driver = mapDriverRow(row);
    const driverToken = signDriverToken({
      sub: driver.id,
      mobile: driver.mobile,
      name: driver.fullName,
      otpVerified,
    });
    res.json({ driver, driverToken });
  });

  app.get('/api/driver/me', requireDriver, (req: DriverAuthedRequest, res) => {
    const row = db.prepare('SELECT * FROM drivers WHERE id = ?').get(req.driverAuth!.sub) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Driver profile not found.' });
      return;
    }
    res.json({ driver: mapDriverRow(row) });
  });

  app.put('/api/driver/availability', requireDriver, (req: DriverAuthedRequest, res) => {
    const available = req.body?.isAvailable;
    if (typeof available !== 'boolean') return void res.status(400).json({ error: 'Choose online or offline.' });
    const id = req.driverAuth!.sub;
    const row = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row || row.approval_status !== 'approved') return void res.status(403).json({ error: 'Only approved drivers can change availability.' });
    db.prepare('UPDATE drivers SET is_available = ?, updated_at = ? WHERE id = ?').run(available ? 1 : 0, new Date().toISOString(), id);
    res.json({ driver: mapDriverRow(db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>) });
  });

  app.post('/api/driver/documents', requireDriver, (req: DriverAuthedRequest, res) => {
    try {
      const documents = decodeDriverDocuments(req.body?.documents);
      if (!documents.length) return void res.status(400).json({ error: 'Choose at least one document.' });
      const id = req.driverAuth!.sub;
      const activeRide = db.prepare("SELECT id FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_offered', 'driver_assigned', 'in_progress') LIMIT 1").get(id);
      if (activeRide) return void res.status(409).json({ error: 'Finish your active ride before replacing documents.' });
      const save = db.prepare('INSERT INTO driver_documents (driver_id, kind, mime, content, uploaded_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(driver_id, kind) DO UPDATE SET mime = excluded.mime, content = excluded.content, uploaded_at = excluded.uploaded_at');
      for (const doc of documents) save.run(id, doc.kind, doc.mime, doc.bytes, new Date().toISOString());
      const row = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>;
      if (row.approval_status === 'approved') db.prepare("UPDATE drivers SET approval_status = 'pending', is_available = 0, status_note = 'Documents changed. Awaiting admin review.' WHERE id = ?").run(id);
      res.json({ driver: mapDriverRow(db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>) });
    } catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid document.' }); }
  });

  const sendDriverDocument = (driverId: string, kind: string, res: Response) => {
    if (!DOCUMENT_KINDS.includes(kind as DocumentKind)) return void res.status(404).json({ error: 'Document not found.' });
    const doc = db.prepare('SELECT mime, content FROM driver_documents WHERE driver_id = ? AND kind = ?').get(driverId, kind) as { mime: string; content: Uint8Array } | undefined;
    if (!doc) return void res.status(404).json({ error: 'Document not found.' });
    res.setHeader('Content-Type', doc.mime);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(Buffer.from(doc.content));
  };
  app.get('/api/driver/documents/:kind', requireDriver, (req: DriverAuthedRequest, res) => sendDriverDocument(req.driverAuth!.sub, String(req.params.kind), res));
  app.get('/api/admin/drivers/:id/documents/:kind', requireAdmin, (req, res) => sendDriverDocument(String(req.params.id), String(req.params.kind), res));

  app.put('/api/driver/location', requireDriver, (req: DriverAuthedRequest, res) => {
    const lat = Number(req.body?.latitude), lng = Number(req.body?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return void res.status(400).json({ error: 'Invalid location.' });
    const id = req.driverAuth!.sub;
    const driver = db.prepare('SELECT approval_status FROM drivers WHERE id = ?').get(id) as { approval_status: string } | undefined;
    if (driver?.approval_status !== 'approved') return void res.status(403).json({ error: 'Driver account is not approved.' });
    const active = db.prepare("SELECT id FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_assigned', 'in_progress') LIMIT 1").get(id);
    if (!active) return void res.status(409).json({ error: 'Location sharing requires an active assigned ride.' });
    db.prepare('INSERT INTO driver_locations (driver_id, latitude, longitude, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(driver_id) DO UPDATE SET latitude = excluded.latitude, longitude = excluded.longitude, updated_at = excluded.updated_at').run(id, lat, lng, new Date().toISOString());
    res.json({ ok: true });
  });

  // Driver Open Rides Broadcast Feed (nearby drivers matching registered city)
  app.get('/api/driver/open-rides', requireDriver, (req: DriverAuthedRequest, res) => {
    const driverId = req.driverAuth!.sub;
    const drv = db.prepare('SELECT * FROM drivers WHERE id = ?').get(driverId) as Record<string, unknown> | undefined;
    if (!drv) {
      res.status(404).json({ error: 'Driver profile not found.' });
      return;
    }

    const driverCity = String(drv.city || '');
    const approvalStatus = String(drv.approval_status || 'pending');
    const driverApproved = approvalStatus === 'approved';
    if (!driverApproved || !Boolean(drv.is_available)) {
      res.json({ rides: [], openRides: [], driverCity, approvalStatus, driverApproved: false });
      return;
    }

    const rows = db
      .prepare(
        "SELECT * FROM bookings WHERE status = 'pending_driver_assignment' AND dispatch_mode = 'open' AND assigned_driver_id IS NULL AND id NOT IN (SELECT booking_id FROM driver_ride_rejections WHERE driver_id = ?) ORDER BY created_at DESC"
      )
      .all(driverId) as Record<string, unknown>[];

    const nearby = rows
      .filter((r) => cityMatchesNearby(driverCity, String(r.pickup_city || '')))
      .map(publicOpenRide);

    res.json({ rides: nearby, openRides: nearby, driverCity, approvalStatus, driverApproved: true });
  });

  // Driver Assigned Rides Roster (Direct + Accepted Open Rides)
  app.get('/api/driver/my-rides', requireDriver, (req: DriverAuthedRequest, res) => {
    const driverId = req.driverAuth!.sub;
    const driver = db.prepare('SELECT approval_status FROM drivers WHERE id = ?').get(driverId) as { approval_status: string } | undefined;
    if (driver?.approval_status !== 'approved') return void res.json({ rides: [] });
    const rows = db
      .prepare('SELECT * FROM bookings WHERE assigned_driver_id = ? ORDER BY created_at DESC')
      .all(driverId) as Record<string, unknown>[];
    res.json({ rides: rows.map((row) => row.status === 'driver_offered' ? publicOpenRide(row) : mapBookingRow(row)) });
  });

  // Atomic First-Come-First-Served Open Ride Acceptance (Guarantees only ONE driver can claim)
  app.post('/api/driver/rides/:id/accept', requireDriver, (req: DriverAuthedRequest, res) => {
    const driverId = req.driverAuth!.sub;
    const bookingId = String(req.params.id);

    const drv = db.prepare('SELECT * FROM drivers WHERE id = ?').get(driverId) as Record<string, unknown> | undefined;
    if (!drv) {
      res.status(404).json({ error: 'Driver account not found.' });
      return;
    }
    if (String(drv.approval_status) !== 'approved' || !Boolean(drv.is_available)) {
      res.status(403).json({ error: 'Only admin-approved drivers can accept open rides.' });
      return;
    }

    const existingBk = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown> | undefined;
    if (!existingBk) {
      res.status(404).json({ error: 'Ride not found.' });
      return;
    }

    if (existingBk.status === 'driver_offered' && existingBk.assigned_driver_id === driverId) {
      const updated = db.prepare("UPDATE bookings SET status = 'driver_assigned', status_note = 'Direct ride offer accepted by driver.' WHERE id = ? AND status = 'driver_offered' AND assigned_driver_id = ?").run(bookingId, driverId);
      if (updated.changes !== 1) return void res.status(409).json({ error: 'Ride offer is no longer available.' });
      const confirmed = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
      notifyWhatsAppRide(confirmed, 'ride_confirmed');
      return void res.json({ booking: mapBookingRow(confirmed) });
    }

    if (!cityMatchesNearby(String(drv.city || ''), String(existingBk.pickup_city || ''))) {
      res.status(403).json({ error: `This open ride is only broadcast to drivers registered near ${String(existingBk.pickup_city)}.` });
      return;
    }

    if (String(existingBk.status) !== 'pending_driver_assignment' || existingBk.assigned_driver_id) {
      res.status(409).json({ error: 'This open ride has already been accepted by another driver.' });
      return;
    }

    if (String(existingBk.dispatch_mode || 'direct') !== 'open') {
      res.status(400).json({ error: 'This ride is not currently open for broadcast acceptance.' });
      return;
    }
    if (db.prepare('SELECT 1 FROM driver_ride_rejections WHERE driver_id = ? AND booking_id = ?').get(driverId, bookingId)) {
      return void res.status(409).json({ error: 'You rejected this ride.' });
    }

    const assignedDriver = {
      id: String(drv.id),
      name: String(drv.full_name),
      phone: normalizePhone(String(drv.mobile)),
      rating: Number(drv.rating),
      driverPhotoUrl: driverPhotoDataUrl(driverId),
      vehicleNumber: String(drv.vehicle_reg_number),
      vehicleModel: `${String(drv.vehicle_category).toUpperCase()} (${String(drv.vehicle_reg_number)})`,
      badgeNumber: String(drv.badge_number || ''),
    };

    const note = `Open ride accepted first by ${assignedDriver.name} (${String(drv.city)}). Locked and assigned exclusively.`;

    // Atomic conditional UPDATE: only 1 driver can ever transition assigned_driver_id from NULL
    const result = db
      .prepare(`
        UPDATE bookings SET
          status = 'driver_assigned',
          dispatch_mode = 'open',
          status_note = ?,
          assigned_driver_id = ?,
          assigned_driver_json = ?
        WHERE id = ?
          AND status = 'pending_driver_assignment'
          AND dispatch_mode = 'open'
          AND assigned_driver_id IS NULL
      `)
      .run(note, assignedDriver.id, JSON.stringify(assignedDriver), bookingId);

    if (result.changes !== 1) {
      res.status(409).json({ error: 'This open ride has already been accepted by another driver.' });
      return;
    }

    const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    notifyWhatsAppRide(updated, 'ride_confirmed');
    res.json({ booking: mapBookingRow(updated) });
  });

  app.post('/api/driver/rides/:id/reject', requireDriver, (req: DriverAuthedRequest, res) => {
    const id = String(req.params.id);
    const direct = db.prepare("UPDATE bookings SET status = 'pending_driver_assignment', assigned_driver_id = NULL, assigned_driver_json = NULL, status_note = 'Direct ride offer rejected by driver.' WHERE id = ? AND status = 'driver_offered' AND assigned_driver_id = ?").run(id, req.driverAuth!.sub);
    if (direct.changes === 1) return void res.json({ ok: true });
    const ride = db.prepare("SELECT id FROM bookings WHERE id = ? AND status = 'pending_driver_assignment' AND dispatch_mode = 'open' AND assigned_driver_id IS NULL").get(id);
    if (!ride) return void res.status(409).json({ error: 'Ride is no longer open.' });
    db.prepare('INSERT OR IGNORE INTO driver_ride_rejections (driver_id, booking_id, created_at) VALUES (?, ?, ?)').run(req.driverAuth!.sub, id, new Date().toISOString());
    res.json({ ok: true });
  });

  // Allow assigned driver to mark an accepted ride completed
  app.patch('/api/driver/rides/:id/status', requireDriver, (req: DriverAuthedRequest, res) => {
    const driverId = req.driverAuth!.sub;
    const bookingId = String(req.params.id);
    const status = String((req.body || {}).status || '').trim();
    if (!['in_progress', 'completed'].includes(status)) {
      res.status(400).json({ error: 'Drivers can only start or complete assigned rides.' });
      return;
    }
    const rideRow = db.prepare('SELECT fare_breakdown_json FROM bookings WHERE id = ? AND assigned_driver_id = ?').get(bookingId, driverId) as { fare_breakdown_json: string } | undefined;
    const fare = rideRow ? Number((JSON.parse(rideRow.fare_breakdown_json) as { totalFare: number }).totalFare) : 0;
    const netEarning = fare - Math.round(fare * DRIVER_COMMISSION_PERCENT / 100);
    const upd = status === 'in_progress'
      ? db.prepare("UPDATE bookings SET status = 'in_progress', ride_started_at = ?, status_note = 'Trip started by driver.' WHERE id = ? AND assigned_driver_id = ? AND status = 'driver_assigned'").run(new Date().toISOString(), bookingId, driverId)
      : db.prepare("UPDATE bookings SET status = 'completed', ride_completed_at = ?, driver_commission_percent = ?, driver_net_earning = ?, status_note = 'Trip completed by driver.' WHERE id = ? AND assigned_driver_id = ? AND status = 'in_progress'").run(new Date().toISOString(), DRIVER_COMMISSION_PERCENT, netEarning, bookingId, driverId);

    if (upd.changes !== 1) {
      res.status(409).json({ error: 'Only an active assigned ride can be completed.' });
      return;
    }

    const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    if (status === 'completed') notifyWhatsAppRide(updated, 'ride_completed');
    res.json({ booking: mapBookingRow(updated) });
  });

  app.get('/api/driver/earnings', requireDriver, (req: DriverAuthedRequest, res) => {
    const rows = db.prepare("SELECT * FROM bookings WHERE assigned_driver_id = ? AND status = 'completed' ORDER BY COALESCE(ride_completed_at, created_at) DESC").all(req.driverAuth!.sub) as Record<string, unknown>[];
    const rides = rows.map((row) => {
      const fare = Number((JSON.parse(String(row.fare_breakdown_json)) as { totalFare: number }).totalFare);
      const percent = row.driver_commission_percent == null ? DRIVER_COMMISSION_PERCENT : Number(row.driver_commission_percent);
      const commission = Math.round(fare * percent / 100);
      const netEarning = row.driver_net_earning == null ? fare - commission : Number(row.driver_net_earning);
      return { bookingId: String(row.id), completedAt: String(row.ride_completed_at || row.created_at), fare, commission, netEarning, paymentMethod: String(row.payment_method), settledAt: row.payment_method === 'cash' ? String(row.cash_collected_at || '') : String(row.driver_paid_at || '') };
    });
    res.json({ commissionPercent: DRIVER_COMMISSION_PERCENT, rides, netTotal: rides.reduce((sum, ride) => sum + ride.netEarning, 0), onlinePayable: rides.filter((ride) => ride.paymentMethod === 'online' && !ride.settledAt).reduce((sum, ride) => sum + ride.netEarning, 0), cashCommissionDue: rides.filter((ride) => ride.paymentMethod === 'cash' && !ride.settledAt).reduce((sum, ride) => sum + ride.commission, 0) });
  });

  app.get('/api/driver/reviews', requireDriver, (req: DriverAuthedRequest, res) => {
    const rows = db.prepare('SELECT id, review_rating, review_text, reviewed_at FROM bookings WHERE assigned_driver_id = ? AND review_rating IS NOT NULL ORDER BY reviewed_at DESC').all(req.driverAuth!.sub) as Array<{ id: string; review_rating: number; review_text: string | null; reviewed_at: string }>;
    res.json({ reviews: rows.map((row) => ({ bookingId: row.id, rating: row.review_rating, review: row.review_text || '', reviewedAt: row.reviewed_at })) });
  });

  // Customer Login / Upsert
  app.post('/api/customers/login', async (req, res) => {
    const body = req.body || {};
    const phoneRaw = String(body.phone || '').trim();
    const digits = clean10Digits(phoneRaw);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const city = String(body.city || '').trim();

    if (digits.length !== 10) {
      res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
      return;
    }
    let otpVerified = false;
    if (body.firebaseIdToken) {
      try { otpVerified = await verifyFirebasePhoneToken(String(body.firebaseIdToken), digits); }
      catch (error) { console.error('Firebase phone verification failed:', error); }
    } else if (whatsappOtpEnabled()) {
      otpVerified = consumeWhatsAppOtp(String(body.otpRequestId || ''), digits, 'customer_login', String(body.otpCode || ''));
    }
    if (customerOtpRequired() && !otpVerified) {
      return void res.status(401).json({ error: 'Invalid or expired phone verification. Request a new code.' });
    }

    const formattedPhone = normalizePhone(digits);
    const now = new Date().toISOString();
    const existing = db.prepare('SELECT * FROM customers WHERE phone = ?').get(formattedPhone) as Record<string, unknown> | undefined;

    if (!existing && !otpVerified && !name) return void res.status(400).json({ error: 'Name is required.' });
    const needsName = !existing || !String(existing.name || '').trim();
    if (existing) {
      db.prepare('UPDATE customers SET name = ?, email = COALESCE(NULLIF(?, \'\'), email), city = COALESCE(NULLIF(?, \'\'), city), last_active_at = ? WHERE id = ?')
        .run(name || String(existing.name || ''), email, city, now, String(existing.id));
    } else {
      const custId = `CUST-${crypto.randomBytes(8).toString('hex')}`;
      db.prepare('INSERT INTO customers (id, name, phone, email, city, created_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(custId, name, formattedPhone, email, city, now, now);
    }

    const saved = db.prepare('SELECT * FROM customers WHERE phone = ?').get(formattedPhone) as Record<string, unknown>;
    if (otpVerified && whatsappConfigured()) setWhatsAppConsent('customer', formattedPhone, Boolean(body.whatsappOptIn));
    res.json({
      customer: {
        id: String(saved.id),
        name: String(saved.name),
        phone: String(saved.phone),
        email: String(saved.email || ''),
        city: String(saved.city || ''),
      },
      customerToken: signCustomerToken(String(saved.id), String(saved.phone), otpVerified),
      needsName: needsName && !name,
    });
  });

  app.get('/api/customers/profile', requireCustomer, (req, res) => {
    const auth = (req as Request & { customerAuth: CustomerTokenPayload }).customerAuth;
    const saved = db.prepare('SELECT id, name, phone, email, city FROM customers WHERE id = ? AND phone = ?').get(auth.sub, auth.phone) as Record<string, unknown> | undefined;
    if (!saved) return void res.status(404).json({ error: 'Customer not found.' });
    res.json({ customer: saved });
  });

  app.put('/api/customers/profile', requireCustomer, (req, res) => {
    const auth = (req as Request & { customerAuth: CustomerTokenPayload }).customerAuth;
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim();
    const city = String(req.body?.city || '').trim();
    if (!name || name.length > 150 || email.length > 191 || city.length > 120) return void res.status(400).json({ error: 'Enter valid profile details.' });
    db.prepare('UPDATE customers SET name = ?, email = ?, city = ?, last_active_at = ? WHERE id = ? AND phone = ?').run(name, email, city, new Date().toISOString(), auth.sub, auth.phone);
    const saved = db.prepare('SELECT * FROM customers WHERE id = ? AND phone = ?').get(auth.sub, auth.phone) as Record<string, unknown> | undefined;
    if (!saved) return void res.status(404).json({ error: 'Customer not found.' });
    res.json({ customer: { id: String(saved.id), name: String(saved.name), phone: String(saved.phone), email: String(saved.email || ''), city: String(saved.city || '') } });
  });

  // Customer bookings are scoped to the supplied contact number.
  app.get('/api/bookings', (req, res) => {
    const phone = normalizePhone(String(req.query.phone || ''));
    if (clean10Digits(phone).length !== 10) {
      res.status(400).json({ error: 'Valid customer phone is required.' });
      return;
    }
    const rows = db.prepare('SELECT * FROM bookings WHERE customer_phone = ? ORDER BY created_at DESC').all(phone) as Record<string, unknown>[];
    res.json({ bookings: rows.map(publicCustomerBooking) });
  });

  app.get('/api/bookings/:id/driver-location', (req, res) => {
    const phone = normalizePhone(String(req.query.phone || ''));
    const row = db.prepare('SELECT assigned_driver_id, status FROM bookings WHERE id = ? AND customer_phone = ?').get(String(req.params.id), phone) as { assigned_driver_id: string | null; status: string } | undefined;
    if (!row || !row.assigned_driver_id || !['driver_assigned', 'in_progress'].includes(row.status)) return void res.status(404).json({ error: 'Active driver location not available.' });
    const location = db.prepare('SELECT latitude, longitude, updated_at FROM driver_locations WHERE driver_id = ?').get(row.assigned_driver_id) as { latitude: number; longitude: number; updated_at: string } | undefined;
    if (!location || Date.now() - Date.parse(location.updated_at) > 120_000) return void res.json({ location: null });
    res.json({ location: { latitude: location.latitude, longitude: location.longitude, updatedAt: location.updated_at } });
  });

  app.post('/api/bookings/:id/review', (req, res) => {
    const phone = normalizePhone(String(req.body?.phone || ''));
    const rating = Number(req.body?.rating);
    const review = String(req.body?.review || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || review.length > 1000) return void res.status(400).json({ error: 'Choose 1–5 stars and keep the review under 1000 characters.' });
    const row = db.prepare("SELECT * FROM bookings WHERE id = ? AND customer_phone = ? AND status = 'completed' AND assigned_driver_id IS NOT NULL").get(String(req.params.id), phone) as Record<string, unknown> | undefined;
    if (!row) return void res.status(404).json({ error: 'Completed booking not found.' });
    if (row.review_rating != null) return void res.status(409).json({ error: 'This ride already has a review.' });
    db.prepare('UPDATE bookings SET review_rating = ?, review_text = ?, reviewed_at = ? WHERE id = ?').run(rating, review, new Date().toISOString(), String(row.id));
    const avg = db.prepare('SELECT AVG(review_rating) AS rating FROM bookings WHERE assigned_driver_id = ? AND review_rating IS NOT NULL').get(String(row.assigned_driver_id)) as { rating: number };
    db.prepare('UPDATE drivers SET rating = ? WHERE id = ?').run(Math.round(avg.rating * 10) / 10, String(row.assigned_driver_id));
    res.json({ booking: mapBookingRow(db.prepare('SELECT * FROM bookings WHERE id = ?').get(String(row.id)) as Record<string, unknown>) });
  });

  // Create Booking
  app.post('/api/bookings', (req, res) => {
    try {
      const body = req.body || {};
      const paymentMethod = String(body.paymentMethod || 'cash');
      if (!['cash', 'online'].includes(paymentMethod)) {
        res.status(400).json({ error: 'Choose Cash or Online payment.' });
        return;
      }
      if (paymentMethod === 'online' && (!process.env.RAZORPAY_KEY_ID?.trim() || !process.env.RAZORPAY_KEY_SECRET?.trim())) {
        res.status(503).json({ error: 'Online payment is not configured yet.' });
        return;
      }
      const distanceQuote = readDistanceQuote(String(body.distanceQuoteToken || ''), body);
      if (!distanceQuote) {
        res.status(400).json({ error: 'Route quote expired. Please review your route and try again.' });
        return;
      }
      const vehicleTypeId = String(body.selectedVehicleId || '');
      const vtRow = db.prepare('SELECT * FROM vehicle_types WHERE is_active = 1 AND (id = ? OR slug = ?)').get(vehicleTypeId, vehicleTypeId) as Record<string, unknown> | undefined;
      const chosenVtRow = vtRow;

      if (!chosenVtRow) {
        res.status(400).json({ error: 'No vehicle category available.' });
        return;
      }

      const vehicle = mapVehicleTypeRow(chosenVtRow);
      const rawCategory = String(body.category || 'outstation').trim().toLowerCase();
      const category = ['outstation', 'local', 'airport'].includes(rawCategory) ? rawCategory : 'outstation';
      const tripType = String(body.tripType || (category === 'local' ? 'local-8hr-80km' : category === 'airport' ? 'to-airport' : 'one-way'));

      const distanceKm = distanceQuote.km;
      const estimatedHours = distanceQuote.hours;

      const ruleRow = db
        .prepare('SELECT * FROM fare_rules WHERE vehicle_type_id = ? AND ride_category = ? AND is_active = 1 LIMIT 1')
        .get(vehicle.id, category) as Record<string, unknown> | undefined;

      const mult = vehicle.baseFareMultiplier || 1;
      const rule = ruleRow
        ? mapFareRuleRow(ruleRow)
        : {
            billingMode: (category === 'outstation' ? 'km_and_hours' : 'hours') as 'km_and_hours' | 'hours',
            baseFare: category === 'outstation' ? 0 : Math.round(350 * mult),
            perKmRate: category === 'outstation' ? vehicle.ratePerKm : 0,
            perHourRate:
              category === 'outstation'
                ? 0
                : category === 'airport'
                ? Math.round(280 * mult)
                : Math.round(240 * mult),
            minKm: category === 'outstation' ? 250 : 0,
            minHours: category === 'airport' ? 2 : 4,
            driverAllowance: category === 'outstation' ? 300 : 150,
            nightCharge: 0,
            tollTax: 0,
            extraKmRate: vehicle.ratePerKm,
            extraHourRate: Math.round((category === 'outstation' ? 130 : category === 'airport' ? 300 : 260) * mult),
            gstPercent: category === 'outstation' ? 0 : 5,
          };

      let tripDays = tripType === 'round-trip' ? 2 : 1;
      if (tripType === 'round-trip' && body.pickupDate && body.returnDate) {
        const start = Date.parse(`${String(body.pickupDate)}T00:00:00Z`);
        const end = Date.parse(`${String(body.returnDate)}T00:00:00Z`);
        if (Number.isFinite(start) && Number.isFinite(end) && end >= start) tripDays = Math.max(2, Math.round((end - start) / 86400000) + 1);
      }
      const billableKm = category === 'outstation'
        ? tripType === 'round-trip' ? Math.max(distanceKm, Math.max(250, rule.minKm || 0) * tripDays) : distanceKm
        : rule.billingMode === 'km_and_hours' ? Math.max(1, distanceKm, rule.minKm || 0) : Math.max(0, distanceKm);

      let pkgMinHours = rule.minHours || 1;
      if (category === 'local') {
        if (tripType === 'local-4hr-40km') pkgMinHours = Math.max(pkgMinHours, 4);
        else if (tripType === 'local-12hr-120km') pkgMinHours = Math.max(pkgMinHours, 12);
        else pkgMinHours = Math.max(pkgMinHours, 8);
      } else if (category === 'airport' && tripType === 'round-trip') {
        pkgMinHours = Math.max(pkgMinHours * 2, 4);
      }
      const billableHours = Math.max(Math.max(1, estimatedHours), pkgMinHours);

      const baseFare = category === 'outstation' ? 0 : Math.round(rule.baseFare || 0);
      let distanceCharge = 0;
      let extraKmCharged = 0;
      if (category === 'outstation' || rule.billingMode === 'km_and_hours') {
        distanceCharge = Math.round(billableKm * (rule.perKmRate || 0));
      } else if ((rule.perKmRate || 0) > 0) {
        distanceCharge = Math.round(billableKm * (rule.perKmRate || 0));
      } else {
        const includedKm =
          category === 'local'
            ? tripType === 'local-4hr-40km'
              ? 40
              : tripType === 'local-12hr-120km'
              ? 120
              : 80
            : tripType === 'round-trip'
            ? 80
            : 40;
        if (billableKm > includedKm) {
          extraKmCharged = billableKm - includedKm;
          distanceCharge = Math.round(extraKmCharged * (rule.extraKmRate || vehicle.ratePerKm || 0));
        }
      }

      const hourlyCharge = category === 'outstation' ? 0 : Math.round(billableHours * (rule.perHourRate || 0));

      const driverAllowance = Math.round((rule.driverAllowance || 0) * tripDays);
      const pickupTimeMatch = /^\s*(\d{1,2}):\d{2}\s*(AM|PM)?/i.exec(String(body.pickupTime || ''));
      const pickupHour = pickupTimeMatch ? Number(pickupTimeMatch[1]) % (pickupTimeMatch[2] ? 12 : 24) + (pickupTimeMatch[2]?.toUpperCase() === 'PM' ? 12 : 0) : NaN;
      const nightCharge = Number.isFinite(pickupHour) && (pickupHour >= 23 || pickupHour < 5) ? Math.round(rule.nightCharge || 0) : 0;
      const tollTax = category === 'outstation' ? Math.round(rule.tollTax || 0) : 0;

      const subtotal = baseFare + distanceCharge + hourlyCharge + driverAllowance + nightCharge + tollTax;
      const gstPercent = category === 'outstation' ? 0 : Number(rule.gstPercent ?? 5);
      const gstAmount = Math.round(subtotal * (gstPercent / 100));
      const grossFare = subtotal + gstAmount;
      const couponCode = String(body.couponCode || '').trim().toUpperCase();
      const discountAmount = couponCode ? couponDiscount(couponCode, grossFare) : 0;
      if (discountAmount === null) return void res.status(400).json({ error: 'Coupon is invalid or expired.' });
      const totalFare = grossFare - discountAmount;

      const verifiedCustomer = customerOtpRequired() ? (req as Request & { customerAuth?: CustomerTokenPayload }).customerAuth : undefined;
      const account = verifiedCustomer ? db.prepare('SELECT name FROM customers WHERE id = ? AND phone = ?').get(verifiedCustomer.sub, verifiedCustomer.phone) as { name: string } | undefined : undefined;
      const customerName = verifiedCustomer ? String(account?.name || '').trim() : String(body.customerName || '').trim();
      const customerPhone = normalizePhone(verifiedCustomer?.phone || String(body.customerPhone || ''));
      const customerEmail = String(body.customerEmail || '').trim();
      const pickupCity = String(body.pickupCity || '').trim();

      const destinationCity = String(body.destinationCity || '').trim();
      if (!customerName || clean10Digits(customerPhone).length !== 10 || !pickupCity || (category !== 'local' && !destinationCity)) {
        res.status(400).json({ error: 'Customer name, valid 10-digit phone, pickup city, and destination for non-local rides are required.' });
        return;
      }

      const now = new Date().toISOString();

      // Upsert Customer
      let custRow = db.prepare('SELECT id FROM customers WHERE phone = ?').get(customerPhone) as { id: string } | undefined;
      let customerId: string;
      if (custRow) {
        customerId = custRow.id;
        db.prepare('UPDATE customers SET name = ?, email = COALESCE(NULLIF(?, \'\'), email), last_active_at = ? WHERE id = ?')
          .run(customerName, customerEmail, now, customerId);
      } else {
        customerId = `CUST-${crypto.randomBytes(8).toString('hex')}`;
        db.prepare('INSERT INTO customers (id, name, phone, email, city, created_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(customerId, customerName, customerPhone, customerEmail, pickupCity, now, now);
      }

      const bookingId = `MG-${crypto.randomBytes(8).toString('hex')}`;
      const fareBreakdown = {
        baseFare,
        distanceCharge,
        hourlyCharge,
        driverAllowance,
        nightCharge,
        tollTax,
        gstAmount,
        discountAmount,
        couponCode: couponCode || undefined,
        totalFare,
        extraKmRate: rule.extraKmRate || rule.perKmRate || vehicle.ratePerKm,
        extraHourRate: rule.extraHourRate || rule.perHourRate,
        billableKm,
        billableHours,
        extraKmCharged,
        billingMode: rule.billingMode,
        perKmRateApplied: rule.perKmRate,
        perHourRateApplied: rule.perHourRate,
        gstPercentApplied: gstPercent,
      };

      db.prepare(`
        INSERT INTO bookings (
          id, created_at, category, trip_type, pickup_city, pickup_address,
          destination_city, destination_address, pickup_date, pickup_time, return_date, return_time,
          passengers, luggage, flight_number, vehicle_type_id, vehicle_json, estimated_distance_km, estimated_hours,
          fare_breakdown_json, customer_id, customer_name, customer_phone, customer_email,
          special_instructions, status, status_note, payment_method, payment_status, coupon_code, discount_amount
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        bookingId,
        now,
        category,
        tripType,
        pickupCity,
        String(body.pickupAddress || '').trim(),
        destinationCity,
        String(body.destinationAddress || '').trim(),
        String(body.pickupDate || now.split('T')[0]),
        String(body.pickupTime || '08:00 AM'),
        tripType === 'round-trip' ? String(body.returnDate || '') : null,
        tripType === 'round-trip' ? String(body.returnTime || '') : null,
        Math.max(1, Number(body.passengers || 1)),
        Math.max(0, Number(body.luggage || 0)),
        body.flightNumber ? String(body.flightNumber) : null,
        vehicle.id,
        JSON.stringify(vehicle),
        distanceKm,
        estimatedHours,
        JSON.stringify(fareBreakdown),
        customerId,
        customerName,
        customerPhone,
        customerEmail,
        String(body.specialInstructions || ''),
        paymentMethod === 'online' ? 'pending_payment' : 'pending_driver_assignment',
        paymentMethod === 'online' ? 'Awaiting online payment.' : 'Booking request registered! Our operations desk will manually verify route details and assign a verified driver shortly.',
        paymentMethod,
        paymentMethod === 'online' ? 'pending' : 'unpaid',
        couponCode || null,
        discountAmount
      );

      const saved = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
      res.status(201).json({ booking: mapBookingRow(saved) });
    } catch (err) {
      console.error('Create booking error:', err);
      res.status(500).json({ error: 'Failed to create booking.' });
    }
  });

  app.post('/api/bookings/:id/payment/order', async (req, res) => {
    const id = String(req.params.id);
    const phone = normalizePhone(String(req.body?.phone || ''));
    const row = db.prepare('SELECT * FROM bookings WHERE id = ? AND customer_phone = ?').get(id, phone) as Record<string, unknown> | undefined;
    if (!row) return void res.status(404).json({ error: 'Booking not found.' });
    if (row.payment_method !== 'online' || row.payment_status !== 'pending' || row.status !== 'pending_payment')
      return void res.status(409).json({ error: 'This booking is not awaiting online payment.' });
    if (!process.env.RAZORPAY_KEY_ID?.trim() || !process.env.RAZORPAY_KEY_SECRET?.trim())
      return void res.status(503).json({ error: 'Online payment is not configured yet.' });
    if (paymentOrderLocks.has(id)) return void res.status(409).json({ error: 'Payment is being prepared. Please try again.' });
    paymentOrderLocks.add(id);
    try {
      let orderId = String(row.razorpay_order_id || '');
      const amount = Math.round(Number((JSON.parse(String(row.fare_breakdown_json)) as { totalFare: number }).totalFare) * 100);
      if (!Number.isSafeInteger(amount) || amount < 100) return void res.status(400).json({ error: 'Invalid fare for online payment.' });
      if (!orderId) {
        const order = await razorpayRequest('orders', 'POST', { amount, currency: 'INR', receipt: id, notes: { booking_id: id } });
        orderId = String(order.id || '');
        if (!/^order_[A-Za-z0-9]+$/.test(orderId) || Number(order.amount) !== amount || order.currency !== 'INR')
          throw new Error('Invalid Razorpay order response.');
        db.prepare('UPDATE bookings SET razorpay_order_id = ? WHERE id = ? AND razorpay_order_id IS NULL AND status = ?').run(orderId, id, 'pending_payment');
      }
      const saved = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<string, unknown>;
      res.json({ keyId: process.env.RAZORPAY_KEY_ID, orderId, amount, currency: 'INR', booking: mapBookingRow(saved) });
    } catch (error) {
      console.error('Create Razorpay order error:', error);
      res.status(502).json({ error: 'Could not start online payment. Please try again.' });
    } finally { paymentOrderLocks.delete(id); }
  });

  app.post('/api/bookings/:id/payment/verify', async (req, res) => {
    const id = String(req.params.id);
    const phone = normalizePhone(String(req.body?.phone || ''));
    const paymentId = String(req.body?.paymentId || '');
    const signature = String(req.body?.signature || '');
    const row = db.prepare('SELECT * FROM bookings WHERE id = ? AND customer_phone = ?').get(id, phone) as Record<string, unknown> | undefined;
    if (!row) return void res.status(404).json({ error: 'Booking not found.' });
    if (row.payment_status === 'paid' && row.razorpay_payment_id === paymentId) return void res.json({ booking: mapBookingRow(row) });
    if (row.status !== 'pending_payment' || row.payment_method !== 'online' || !row.razorpay_order_id ||
        !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^[a-f0-9]{64}$/i.test(signature) || !process.env.RAZORPAY_KEY_SECRET)
      return void res.status(400).json({ error: 'Invalid payment confirmation.' });
    const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET.trim()).update(`${row.razorpay_order_id}|${paymentId}`).digest('hex');
    if (!timingSafeStringMatch(expected, signature)) return void res.status(400).json({ error: 'Payment signature did not match.' });
    try {
      const payment = await razorpayRequest(`payments/${paymentId}`, 'GET');
      const updated = payment.status === 'captured' && payment.order_id === row.razorpay_order_id
        ? recordCapturedPayment(String(row.razorpay_order_id), paymentId, Number(payment.amount), String(payment.currency)) : null;
      if (!updated) return void res.status(409).json({ error: 'Payment is not captured yet. Please check again shortly.' });
      res.json({ booking: mapBookingRow(updated) });
    } catch (error) {
      console.error('Verify Razorpay payment error:', error);
      res.status(502).json({ error: 'Could not verify payment. Please check your booking shortly.' });
    }
  });

  app.post('/api/bookings/:id/payment/status', async (req, res) => {
    const id = String(req.params.id);
    const phone = normalizePhone(String(req.body?.phone || ''));
    const row = db.prepare('SELECT * FROM bookings WHERE id = ? AND customer_phone = ?').get(id, phone) as Record<string, unknown> | undefined;
    if (!row) return void res.status(404).json({ error: 'Booking not found.' });
    if (row.payment_method !== 'online' || row.payment_status === 'paid' || !row.razorpay_order_id)
      return void res.json({ booking: mapBookingRow(row) });
    try {
      const orderId = String(row.razorpay_order_id);
      const result = await razorpayRequest(`orders/${orderId}/payments`, 'GET');
      const payments = Array.isArray(result.items) ? result.items as Array<Record<string, unknown>> : [];
      let updated: Record<string, unknown> | null = null;
      for (const payment of payments) {
        if (payment.status === 'captured' && payment.order_id === orderId && /^pay_[A-Za-z0-9]+$/.test(String(payment.id || ''))) {
          updated = recordCapturedPayment(orderId, String(payment.id), Number(payment.amount), String(payment.currency));
          if (updated) break;
        }
      }
      res.json({ booking: mapBookingRow(updated || db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as Record<string, unknown>) });
    } catch (error) {
      console.error('Check Razorpay payment status error:', error);
      res.status(502).json({ error: 'Could not check payment status. Please try again.' });
    }
  });

  app.post('/api/payments/razorpay/webhook', (req, res) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    const signature = String(req.header('x-razorpay-signature') || '');
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!secret) return void res.status(503).json({ error: 'Webhook is not configured.' });
    if (!raw || !/^[a-f0-9]{64}$/i.test(signature) ||
        !timingSafeStringMatch(crypto.createHmac('sha256', secret).update(raw).digest('hex'), signature))
      return void res.status(401).json({ error: 'Invalid webhook signature.' });
    if (req.body?.event === 'payment.captured') {
      const payment = req.body?.payload?.payment?.entity;
      if (payment?.id && payment?.order_id) recordCapturedPayment(String(payment.order_id), String(payment.id), Number(payment.amount), String(payment.currency));
    }
    res.json({ ok: true });
  });

  // Cancel Booking
  app.post('/api/bookings/:id/cancel', (req, res) => {
    const bookingId = String(req.params.id || '');
    const reason = String((req.body || {}).reason || 'Cancelled by customer').trim();
    const phone = normalizePhone(String((req.body || {}).phone || ''));
    if (clean10Digits(phone).length !== 10) {
      res.status(400).json({ error: 'Booking contact phone is required.' });
      return;
    }
    const row = db.prepare('SELECT customer_phone, status, payment_method, payment_status, razorpay_order_id FROM bookings WHERE id = ?').get(bookingId) as { customer_phone: string; status: string; payment_method: string; payment_status: string; razorpay_order_id?: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (row.customer_phone !== phone) {
      res.status(403).json({ error: 'Booking contact does not match.' });
      return;
    }
    if (row.payment_method === 'online') {
      res.status(409).json({ error: 'Please contact support to cancel an online payment booking and arrange a refund.' });
      return;
    }
    const updatedCount = db.prepare("UPDATE bookings SET status = 'cancelled', status_note = ?, assigned_driver_id = CASE WHEN status = 'driver_offered' THEN NULL ELSE assigned_driver_id END, assigned_driver_json = CASE WHEN status = 'driver_offered' THEN NULL ELSE assigned_driver_json END WHERE id = ? AND customer_phone = ? AND status IN ('pending_payment', 'pending_driver_assignment', 'driver_offered', 'driver_assigned')")
      .run(`Cancelled by customer: ${reason}`, bookingId, phone).changes;
    if (updatedCount !== 1) {
      res.status(409).json({ error: 'This booking can no longer be cancelled.' });
      return;
    }
    const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    res.json({ booking: mapBookingRow(updated) });
  });

  // =========================================================================
  // ADMIN AUTH ROUTES (First-Run Claim OR Env Passcode + Bearer Token)
  // =========================================================================
  app.get('/api/admin/status', (_req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const adminRow = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').get() as { cnt: number };
    const hasAdminUser = adminRow.cnt > 0;
    res.json({
      needsBootstrap: !envConfigured && !hasAdminUser,
      envPasscodeConfigured: envConfigured,
      hasAdminUser,
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const adminRow = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').get() as { cnt: number };
    if (envConfigured || adminRow.cnt > 0) {
      res.status(403).json({ error: 'Admin account has already been claimed or configured.' });
      return;
    }

    const body = req.body || {};
    const name = String(body.name || 'Operations Admin').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !email.includes('@') || password.length < 6) {
      res.status(400).json({ error: 'Please provide a valid admin email and a password of at least 6 characters.' });
      return;
    }

    const id = `ADM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare('INSERT INTO admin_users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, email, name, passwordHash, now);

    const token = signAdminToken({ sub: id, email, name, role: 'admin' });
    res.status(201).json({
      token,
      admin: { id, email, name },
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const body = req.body || {};
    const email = String(body.email || 'admin@maarigadi.in').trim().toLowerCase();
    const password = String(body.password || '');

    if (!password) {
      res.status(400).json({ error: 'Password / passcode is required.' });
      return;
    }

    // 1. Check process.env.ADMIN_PASSCODE if set (always overrides fallback hash)
    const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
    if (envPasscode.length > 0) {
      if (timingSafeStringMatch(password, envPasscode)) {
        const token = signAdminToken({
          sub: 'ADM-ENV',
          email,
          name: 'Operations Admin',
          role: 'admin',
        });
        res.json({ token, admin: { id: 'ADM-ENV', email, name: 'Operations Admin' } });
        return;
      }
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }

    // 2. Check claimed admin_users table
    const row = db.prepare('SELECT * FROM admin_users WHERE email = ?').get(email) as Record<string, unknown> | undefined;
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    const admin = {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
    };
    const token = signAdminToken({ sub: admin.id, email: admin.email, name: admin.name, role: 'admin' });
    res.json({ token, admin });
  });

  app.get('/api/admin/me', requireAdmin, (req: AuthedRequest, res) => {
    res.json({ admin: req.admin });
  });

  const integrationResponse = () => ({
    google: {
      hasServerKey: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
      hasEmbedKey: Boolean(process.env.GOOGLE_MAPS_EMBED_API_KEY?.trim() || process.env.VITE_GOOGLE_MAPS_EMBED_API_KEY?.trim()),
    },
    whatsapp: {
      hasAccessToken: Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim()),
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '',
      apiVersion: process.env.WHATSAPP_API_VERSION?.trim() || 'v27.0',
      language: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en_US',
      otpTemplate: process.env.WHATSAPP_TEMPLATE_OTP?.trim() || '',
      rideConfirmedTemplate: process.env.WHATSAPP_TEMPLATE_RIDE_CONFIRMED?.trim() || '',
      rideCompletedTemplate: process.env.WHATSAPP_TEMPLATE_RIDE_COMPLETED?.trim() || '',
      adminMessageTemplate: process.env.WHATSAPP_TEMPLATE_ADMIN_MESSAGE?.trim() || '',
      otpEnabled: whatsappOtpEnabled(),
    },
  });

  app.get('/api/admin/integrations', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(integrationResponse());
  });

  app.put('/api/admin/integrations', requireAdmin, (req, res) => {
    if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.trim().length < 16) return void res.status(503).json({ error: 'Set a stable SESSION_SECRET of at least 16 characters on the API server before saving integration keys.' });
    const google = req.body?.google;
    const whatsapp = req.body?.whatsapp;
    if ((!google || typeof google !== 'object') && (!whatsapp || typeof whatsapp !== 'object')) return void res.status(400).json({ error: 'Google or WhatsApp settings are required.' });
    let next: IntegrationValues;
    try { next = storedIntegrations(true); }
    catch (error) { return void res.status(409).json({ error: error instanceof Error ? error.message : 'Saved settings could not be read.' }); }
    if (google && typeof google === 'object') {
      for (const [field, key] of [['serverKey', 'GOOGLE_MAPS_API_KEY'], ['embedKey', 'GOOGLE_MAPS_EMBED_API_KEY']] as const) {
        if (google[field] === undefined || google[field] === '') continue;
        const value = String(google[field]).trim();
        if (!/^[^\s]{8,256}$/.test(value)) return void res.status(400).json({ error: `${field} must be a valid key without spaces.` });
        next[key] = value;
      }
    }
    if (whatsapp && typeof whatsapp === 'object') {
      const fields = [
        ['accessToken', 'WHATSAPP_ACCESS_TOKEN'], ['phoneNumberId', 'WHATSAPP_PHONE_NUMBER_ID'],
        ['apiVersion', 'WHATSAPP_API_VERSION'], ['language', 'WHATSAPP_TEMPLATE_LANGUAGE'],
        ['otpTemplate', 'WHATSAPP_TEMPLATE_OTP'], ['rideConfirmedTemplate', 'WHATSAPP_TEMPLATE_RIDE_CONFIRMED'],
        ['rideCompletedTemplate', 'WHATSAPP_TEMPLATE_RIDE_COMPLETED'], ['adminMessageTemplate', 'WHATSAPP_TEMPLATE_ADMIN_MESSAGE'],
      ] as const;
      for (const [field, key] of fields) {
        if (whatsapp[field] === undefined || (field === 'accessToken' && whatsapp[field] === '')) continue;
        next[key] = String(whatsapp[field]).trim();
      }
      if (whatsapp.otpEnabled !== undefined) next.WHATSAPP_OTP_ENABLED = whatsapp.otpEnabled === true ? '1' : '0';
      const effective = (key: IntegrationKey) => next[key] ?? process.env[key] ?? '';
      if (effective('WHATSAPP_ACCESS_TOKEN').length > 2048 || (effective('WHATSAPP_PHONE_NUMBER_ID') && !/^\d{5,25}$/.test(effective('WHATSAPP_PHONE_NUMBER_ID'))) || !/^v\d+\.\d+$/.test(effective('WHATSAPP_API_VERSION') || 'v27.0') || !/^[a-z]{2,3}_[A-Z]{2}$/.test(effective('WHATSAPP_TEMPLATE_LANGUAGE') || 'en_US') || ['WHATSAPP_TEMPLATE_OTP', 'WHATSAPP_TEMPLATE_RIDE_CONFIRMED', 'WHATSAPP_TEMPLATE_RIDE_COMPLETED', 'WHATSAPP_TEMPLATE_ADMIN_MESSAGE'].some((key) => effective(key as IntegrationKey) && !/^[a-z0-9_]+$/.test(effective(key as IntegrationKey)))) return void res.status(400).json({ error: 'Check the WhatsApp phone ID, API version, language and template names.' });
      if (next.WHATSAPP_OTP_ENABLED === '1' && (!effective('WHATSAPP_ACCESS_TOKEN') || !effective('WHATSAPP_PHONE_NUMBER_ID') || !effective('WHATSAPP_TEMPLATE_OTP'))) return void res.status(400).json({ error: 'Add WhatsApp access token, phone number ID and OTP template before enabling OTP.' });
    }
    saveIntegrations(next);
    res.setHeader('Cache-Control', 'no-store');
    res.json(integrationResponse());
  });

  // =========================================================================
  // ADMIN PROTECTED CRUD ROUTES
  // =========================================================================

  // Dashboard Stats
  app.get('/api/admin/stats', requireAdmin, (_req, res) => {
    const driversTotal = (db.prepare('SELECT COUNT(*) as c FROM drivers').get() as { c: number }).c;
    const driversPending = (db.prepare("SELECT COUNT(*) as c FROM drivers WHERE approval_status = 'pending'").get() as { c: number }).c;
    const driversApproved = (db.prepare("SELECT COUNT(*) as c FROM drivers WHERE approval_status = 'approved'").get() as { c: number }).c;
    const driversDeclined = (db.prepare("SELECT COUNT(*) as c FROM drivers WHERE approval_status = 'declined'").get() as { c: number }).c;
    const citiesTotal = (db.prepare('SELECT COUNT(*) as c FROM cities').get() as { c: number }).c;
    const vehicleTypesTotal = (db.prepare('SELECT COUNT(*) as c FROM vehicle_types').get() as { c: number }).c;
    const vehiclesTotal = (db.prepare('SELECT COUNT(*) as c FROM vehicles').get() as { c: number }).c;
    const customersTotal = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
    const bookingsTotal = (db.prepare('SELECT COUNT(*) as c FROM bookings').get() as { c: number }).c;
    const bookingsPending = (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status = 'pending_driver_assignment'").get() as { c: number }).c;

    res.json({
      stats: {
        driversTotal,
        driversPending,
        driversApproved,
        driversDeclined,
        citiesTotal,
        vehicleTypesTotal,
        vehiclesTotal,
        customersTotal,
        bookingsTotal,
        bookingsPending,
      },
    });
  });

  // 1 & 2. DRIVERS CRUD + APPROVE / DECLINE
  app.get('/api/admin/whatsapp/config', requireAdmin, (_req, res) => res.json({
    configured: whatsappConfigured(), otpRequired: whatsappOtpEnabled(), templates: {
      otp: Boolean(whatsappTemplateName('otp')),
      rideConfirmed: Boolean(whatsappTemplateName('ride_confirmed')),
      rideCompleted: Boolean(whatsappTemplateName('ride_completed')),
      adminMessage: Boolean(whatsappTemplateName('admin_message')),
    },
  }));

  app.post('/api/admin/whatsapp/messages', requireAdmin, async (req, res) => {
    const recipientType = String(req.body?.recipientType || '');
    const id = String(req.body?.recipientId || '');
    const message = String(req.body?.message || '').trim();
    if (!['driver', 'customer'].includes(recipientType) || !id || !message || Buffer.byteLength(message) > 2000) return void res.status(400).json({ error: 'Choose one driver or customer and enter a message up to 500 characters.' });
    const recipient = recipientType === 'driver'
      ? db.prepare('SELECT full_name AS name, mobile AS phone FROM drivers WHERE id = ?').get(id) as { name: string; phone: string } | undefined
      : db.prepare('SELECT name, phone FROM customers WHERE id = ?').get(id) as { name: string; phone: string } | undefined;
    if (!recipient) return void res.status(404).json({ error: 'Recipient not found.' });
    if (!hasWhatsAppConsent(recipientType as 'driver' | 'customer', recipient.phone)) return void res.status(409).json({ error: 'Recipient has not opted in to WhatsApp updates.' });
    try { res.json(await sendWhatsAppTemplate(recipient.phone, 'admin_message', [recipient.name, message])); }
    catch (error) { console.error('Admin WhatsApp send failed:', error); res.status(503).json({ error: 'Meta did not accept the message. Check WhatsApp setup and template approval.' }); }
  });

  app.get('/api/admin/drivers', requireAdmin, (req, res) => {
    const statusFilter = String(req.query.status || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    let rows: Record<string, unknown>[];
    if (statusFilter && ['pending', 'approved', 'declined', 'blocked'].includes(statusFilter)) {
      rows = db.prepare('SELECT * FROM drivers WHERE approval_status = ? ORDER BY applied_at DESC').all(statusFilter) as Record<string, unknown>[];
    } else {
      rows = db.prepare('SELECT * FROM drivers ORDER BY applied_at DESC').all() as Record<string, unknown>[];
    }

    let drivers = rows.map(mapDriverRow);
    if (q) {
      drivers = drivers.filter(
        (d) =>
          d.fullName.toLowerCase().includes(q) ||
          d.mobile.includes(q) ||
          d.dlNumber.toLowerCase().includes(q) ||
          d.vehicleRegNumber.toLowerCase().includes(q) ||
          d.city.toLowerCase().includes(q)
      );
    }

    res.json({ drivers });
  });

  app.get('/api/admin/drivers/:id', requireAdmin, (req, res) => {
    const row = db.prepare('SELECT * FROM drivers WHERE id = ?').get(String(req.params.id)) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    res.json({ driver: mapDriverRow(row) });
  });

  app.post('/api/admin/drivers', requireAdmin, (req, res) => {
    try {
      const body = req.body || {};
      const fullName = String(body.fullName || '').trim();
      const mobileDigits = clean10Digits(String(body.mobile || ''));
      const email = String(body.email || '').trim();
      const password = String(body.password || '');
      const dlNumber = String(body.dlNumber || '').trim().toUpperCase();
      const vehicleCategory = String(body.vehicleCategory || 'sedan').trim().toLowerCase();
      const vehicleRegNumber = String(body.vehicleRegNumber || '').trim().toUpperCase();
      const city = String(body.city || '').trim();
      const address = String(body.address || '').trim();
      const experienceYears = Math.max(0, Math.min(60, Number(body.experienceYears || 2)));
      const badgeNumber = String(body.badgeNumber || `CH-${city.slice(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`).trim();
      const documents = body.documents === undefined ? [] : decodeDriverDocuments(body.documents);
      if (body.documents !== undefined && REQUIRED_DOCUMENT_KINDS.some((kind) => !documents.some((doc) => doc.kind === kind))) {
        res.status(400).json({ error: 'Driver photo, driving licence, Aadhaar, RC and insurance files are required.' });
        return;
      }
      const allRequiredDocuments = REQUIRED_DOCUMENT_KINDS.every((kind) => documents.some((doc) => doc.kind === kind));
      const requestedStatus = String(body.approvalStatus);
      const approvalStatus = requestedStatus === 'approved' && allRequiredDocuments
        ? 'approved'
        : ['pending', 'declined'].includes(requestedStatus) ? requestedStatus : 'pending';

      if (!fullName || mobileDigits.length !== 10 || !dlNumber || !vehicleRegNumber || !password || password.length < 6) {
        res.status(400).json({ error: 'Name, 10-digit mobile, 6+ char password, DL number, and vehicle reg number are required.' });
        return;
      }

      const dup = db.prepare('SELECT id FROM drivers WHERE mobile = ?').get(mobileDigits) as { id: string } | undefined;
      if (dup) {
        res.status(409).json({ error: 'Driver mobile number already registered.' });
        return;
      }

      const now = new Date().toISOString();
      const id = `DRV-${crypto.randomBytes(8).toString('hex')}`;
      const passwordHash = hashPassword(password);

      db.exec('BEGIN');
      try {
      db.prepare(`
        INSERT INTO drivers (
          id, full_name, mobile, email, password_hash, dl_number, vehicle_category,
          vehicle_reg_number, city, address, experience_years, rating, badge_number,
          documents_json, approval_status, status_note, is_available, applied_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        fullName,
        mobileDigits,
        email,
        passwordHash,
        dlNumber,
        vehicleCategory,
        vehicleRegNumber,
        city,
        address || `${city} Fleet Hub`,
        experienceYears,
        0,
        badgeNumber,
        JSON.stringify(Object.fromEntries(DOCUMENT_KINDS.map((kind) => [kind, documents.some((doc) => doc.kind === kind)]))),
        approvalStatus,
        String(body.statusNote || (approvalStatus === 'approved' ? 'Created & approved by Admin.' : 'Created by Admin.')),
        approvalStatus === 'approved' ? 1 : 0,
        now,
        now
      );
      const saveDocument = db.prepare('INSERT INTO driver_documents (driver_id, kind, mime, content, uploaded_at) VALUES (?, ?, ?, ?, ?)');
      for (const doc of documents) saveDocument.run(id, doc.kind, doc.mime, doc.bytes, now);
      db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }

      const created = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>;
      res.status(201).json({ driver: mapDriverRow(created) });
    } catch (err) {
      const badInput = err instanceof Error && /document|file type|2 MB/i.test(err.message);
      if (!badInput) console.error('Admin create driver error:', err);
      res.status(badInput ? 400 : 500).json({ error: badInput && err instanceof Error ? err.message : 'Failed to create driver.' });
    }
  });

  app.put('/api/admin/drivers/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }

    const body = req.body || {};
    const fullName = String(body.fullName ?? existing.full_name).trim();
    const mobileDigits = clean10Digits(String(body.mobile ?? existing.mobile));
    const email = String(body.email ?? existing.email).trim();
    const dlNumber = String(body.dlNumber ?? existing.dl_number).trim().toUpperCase();
    const vehicleCategory = String(body.vehicleCategory ?? existing.vehicle_category).trim().toLowerCase();
    const vehicleRegNumber = String(body.vehicleRegNumber ?? existing.vehicle_reg_number).trim().toUpperCase();
    const city = String(body.city ?? existing.city).trim();
    const address = String(body.address ?? existing.address).trim();
    const experienceYears = Math.max(0, Math.min(60, Number(body.experienceYears ?? existing.experience_years)));
    const rating = Math.max(1, Math.min(5, Number(body.rating ?? existing.rating)));
    const badgeNumber = String(body.badgeNumber ?? existing.badge_number).trim();
    const approvalStatus = ['pending', 'approved', 'declined', 'blocked'].includes(String(body.approvalStatus))
      ? String(body.approvalStatus)
      : String(existing.approval_status);
    if (approvalStatus === 'blocked' && db.prepare("SELECT 1 FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_offered', 'driver_assigned', 'in_progress') LIMIT 1").get(id)) return void res.status(409).json({ error: 'Reassign or finish the active ride before blocking this driver.' });
    const isAvailable = approvalStatus === 'approved'
      ? body.isAvailable !== undefined ? (body.isAvailable ? 1 : 0) : existing.approval_status === 'approved' ? Number(existing.is_available) : 1
      : 0;
    if (approvalStatus === 'approved' && REQUIRED_DOCUMENT_KINDS.some((kind) => !documentFlags(id)[kind])) {
      res.status(409).json({ error: 'Driver must upload photo, licence, Aadhaar, RC and insurance before approval.' });
      return;
    }
    const statusNote = String(body.statusNote ?? existing.status_note ?? '');
    const now = new Date().toISOString();

    if (mobileDigits.length !== 10 || !fullName) {
      res.status(400).json({ error: 'Valid name and 10-digit mobile number are required.' });
      return;
    }

    let passwordHash = String(existing.password_hash);
    if (body.password && String(body.password).length >= 6) {
      passwordHash = hashPassword(String(body.password));
    }

    db.prepare(`
      UPDATE drivers SET
        full_name = ?, mobile = ?, email = ?, password_hash = ?, dl_number = ?,
        vehicle_category = ?, vehicle_reg_number = ?, city = ?, address = ?,
        experience_years = ?, rating = ?, badge_number = ?, approval_status = ?,
        status_note = ?, is_available = ?, updated_at = ?
      WHERE id = ?
    `).run(
      fullName,
      mobileDigits,
      email,
      passwordHash,
      dlNumber,
      vehicleCategory,
      vehicleRegNumber,
      city,
      address,
      experienceYears,
      rating,
      badgeNumber,
      approvalStatus,
      statusNote,
      isAvailable,
      now,
      id
    );

    const updated = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ driver: mapDriverRow(updated) });
  });

  app.patch('/api/admin/drivers/:id/status', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }

    const body = req.body || {};
    const approvalStatus = String(body.approvalStatus || '');
    if (!['pending', 'approved', 'declined', 'blocked'].includes(approvalStatus)) {
      res.status(400).json({ error: 'Invalid driver status.' });
      return;
    }
    if (approvalStatus === 'blocked' && db.prepare("SELECT 1 FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_offered', 'driver_assigned', 'in_progress') LIMIT 1").get(id)) {
      return void res.status(409).json({ error: 'Reassign or finish the active ride before blocking this driver.' });
    }
    if (approvalStatus === 'approved' && REQUIRED_DOCUMENT_KINDS.some((kind) => !documentFlags(id)[kind])) {
      res.status(409).json({ error: 'Driver must upload photo, licence, Aadhaar, RC and insurance before approval.' });
      return;
    }

    const defaultNote =
      approvalStatus === 'approved'
        ? 'Approved by MaariGadi Admin. Driver portal access activated.'
        : approvalStatus === 'declined'
        ? 'Registration declined by Admin compliance review.'
        : approvalStatus === 'blocked'
        ? 'Driver blocked by Admin.'
        : 'Moved back to pending verification queue.';

    const statusNote = String(body.statusNote || defaultNote).trim();
    const isAvailable = approvalStatus === 'approved' ? 1 : 0;
    const badgeNumber =
      approvalStatus === 'approved' && (!existing.badge_number || String(existing.badge_number) === 'PENDING-AUDIT')
        ? `CH-${String(existing.city).slice(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
        : String(existing.badge_number || '');

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE drivers SET approval_status = ?, status_note = ?, is_available = ?, badge_number = ?, updated_at = ?
      WHERE id = ?
    `).run(approvalStatus, statusNote, isAvailable, badgeNumber, now, id);

    const updated = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ driver: mapDriverRow(updated) });
  });

  app.delete('/api/admin/drivers/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    db.prepare('UPDATE vehicles SET driver_id = NULL WHERE driver_id = ?').run(id);
    const info = db.prepare('DELETE FROM drivers WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // 3a. CITIES CRUD
  app.get('/api/admin/cities', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM cities ORDER BY name ASC').all() as Record<string, unknown>[];
    res.json({ cities: rows.map(mapCityRow) });
  });

  app.post('/api/admin/cities', requireAdmin, (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const state = String(body.state || '').trim();
    const airport = String(body.airport || '').trim();
    const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : 1;

    if (!name || !state) {
      res.status(400).json({ error: 'City name and state are required.' });
      return;
    }

    const id = `city_${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO cities (id, name, state, airport, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, name, state, airport, isActive, now);

    const created = db.prepare('SELECT * FROM cities WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ city: mapCityRow(created) });
  });

  app.put('/api/admin/cities/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT * FROM cities WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'City not found.' });
      return;
    }

    const body = req.body || {};
    const name = String(body.name ?? existing.name).trim();
    const state = String(body.state ?? existing.state).trim();
    const airport = String(body.airport ?? existing.airport).trim();
    const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : Number(existing.is_active);

    if (!name || !state) {
      res.status(400).json({ error: 'City name and state are required.' });
      return;
    }

    db.prepare('UPDATE cities SET name = ?, state = ?, airport = ?, is_active = ? WHERE id = ?')
      .run(name, state, airport, isActive, id);

    const updated = db.prepare('SELECT * FROM cities WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ city: mapCityRow(updated) });
  });

  app.delete('/api/admin/cities/:id', requireAdmin, (req, res) => {
    const info = db.prepare('DELETE FROM cities WHERE id = ?').run(String(req.params.id));
    if (info.changes === 0) {
      res.status(404).json({ error: 'City not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // 3b. VEHICLE TYPES CRUD
  app.get('/api/admin/vehicle-types', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM vehicle_types ORDER BY rate_per_km ASC').all() as Record<string, unknown>[];
    res.json({ vehicleTypes: rows.map(mapVehicleTypeRow) });
  });

  app.post('/api/admin/vehicle-types', requireAdmin, (req, res) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const slug = String(body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim();
      const tagline = String(body.tagline || 'Clean, sanitized commercial taxi').trim();
      const models = String(body.models || '').trim();
      const seatingCapacity = Math.max(1, Math.min(50, Number(body.seatingCapacity || 4)));
      const luggageCapacity = Math.max(0, Math.min(30, Number(body.luggageCapacity || 2)));
      const ac = body.ac !== undefined ? (body.ac ? 1 : 0) : 1;
      const ratePerKm = Math.max(1, Number(body.ratePerKm || 12));
      const baseFareMultiplier = Math.max(0.5, Number(body.baseFareMultiplier || 1.0));
      const image = String(body.image || '/src/assets/images/vehicle_sedan_1793900363262.jpg').trim();
      const recommendedFor = String(body.recommendedFor || 'Intercity & Airport rides').trim();
      const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : 1;
      const features = Array.isArray(body.features)
        ? body.features.map((f: unknown) => String(f))
        : ['Clean & sanitized cabin', 'Experienced highway chauffeur', '24x7 Operations Support'];

      if (!name || !slug || !models) {
        res.status(400).json({ error: 'Vehicle type name, slug, and sample models are required.' });
        return;
      }

      const id = `veh_${slug}_${crypto.randomBytes(2).toString('hex')}`;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO vehicle_types (
          id, slug, name, tagline, models, seating_capacity, luggage_capacity,
          ac, rate_per_km, base_fare_multiplier, image, features_json, recommended_for, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        slug,
        name,
        tagline,
        models,
        seatingCapacity,
        luggageCapacity,
        ac,
        ratePerKm,
        baseFareMultiplier,
        image,
        JSON.stringify(features),
        recommendedFor,
        isActive,
        now
      );

      seedFareRulesForVehicleType({ id, ratePerKm, baseFareMultiplier }, now);

      const created = db.prepare('SELECT * FROM vehicle_types WHERE id = ?').get(id) as Record<string, unknown>;
      res.status(201).json({ vehicleType: mapVehicleTypeRow(created) });
    } catch (err) {
      console.error('Create vehicle type error:', err);
      res.status(400).json({ error: 'Failed to create vehicle type. Slug may already exist.' });
    }
  });

  app.put('/api/admin/vehicle-types/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT * FROM vehicle_types WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Vehicle type not found.' });
      return;
    }

    const body = req.body || {};
    const name = String(body.name ?? existing.name).trim();
    const slug = String(body.slug ?? existing.slug).trim();
    const tagline = String(body.tagline ?? existing.tagline).trim();
    const models = String(body.models ?? existing.models).trim();
    const seatingCapacity = Math.max(1, Math.min(50, Number(body.seatingCapacity ?? existing.seating_capacity)));
    const luggageCapacity = Math.max(0, Math.min(30, Number(body.luggageCapacity ?? existing.luggage_capacity)));
    const ac = body.ac !== undefined ? (body.ac ? 1 : 0) : Number(existing.ac);
    const ratePerKm = Math.max(1, Number(body.ratePerKm ?? existing.rate_per_km));
    const baseFareMultiplier = Math.max(0.5, Number(body.baseFareMultiplier ?? existing.base_fare_multiplier));
    const image = String(body.image ?? existing.image).trim();
    const recommendedFor = String(body.recommendedFor ?? existing.recommended_for).trim();
    const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : Number(existing.is_active);
    const featuresJson = Array.isArray(body.features)
      ? JSON.stringify(body.features.map((f: unknown) => String(f)))
      : String(existing.features_json);

    db.prepare(`
      UPDATE vehicle_types SET
        slug = ?, name = ?, tagline = ?, models = ?, seating_capacity = ?, luggage_capacity = ?,
        ac = ?, rate_per_km = ?, base_fare_multiplier = ?, image = ?, features_json = ?,
        recommended_for = ?, is_active = ?
      WHERE id = ?
    `).run(
      slug,
      name,
      tagline,
      models,
      seatingCapacity,
      luggageCapacity,
      ac,
      ratePerKm,
      baseFareMultiplier,
      image,
      featuresJson,
      recommendedFor,
      isActive,
      id
    );

    const updated = db.prepare('SELECT * FROM vehicle_types WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ vehicleType: mapVehicleTypeRow(updated) });
  });

  app.delete('/api/admin/vehicle-types/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    db.prepare('DELETE FROM fare_rules WHERE vehicle_type_id = ?').run(id);
    const info = db.prepare('DELETE FROM vehicle_types WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Vehicle type not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // 3d. FARE CALCULATION CONFIGURATION (KM & Hours for Outstation, Hourly for Local & Airport)
  app.get('/api/admin/coupons', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all() as Record<string, unknown>[];
    res.json({ coupons: rows.map((r) => ({ code: r.code, discountType: r.discount_type, discountValue: Number(r.discount_value), maxDiscount: Number(r.max_discount), expiresAt: r.expires_at || '', isActive: Boolean(r.is_active) })) });
  });
  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const type = String(req.body?.discountType || '');
    const value = Number(req.body?.discountValue);
    const cap = Number(req.body?.maxDiscount || 0);
    const expiry = String(req.body?.expiresAt || '').trim();
    if (!/^[A-Z0-9_-]{3,24}$/.test(code) || !['fixed', 'percent'].includes(type) || !Number.isFinite(value) || value <= 0 || (type === 'percent' && value > 100) || !Number.isFinite(cap) || cap < 0 || (expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry))) return void res.status(400).json({ error: 'Check coupon code, discount and expiry.' });
    try {
      db.prepare('INSERT INTO coupons (code, discount_type, discount_value, max_discount, expires_at, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)').run(code, type, value, cap, expiry || null, new Date().toISOString());
      res.status(201).json({ ok: true });
    } catch { res.status(409).json({ error: 'Coupon code already exists.' }); }
  });
  app.patch('/api/admin/coupons/:code', requireAdmin, (req, res) => {
    const code = String(req.params.code).toUpperCase();
    if (typeof req.body?.isActive !== 'boolean') return void res.status(400).json({ error: 'isActive must be boolean.' });
    const result = db.prepare('UPDATE coupons SET is_active = ? WHERE code = ?').run(req.body.isActive ? 1 : 0, code);
    if (!result.changes) return void res.status(404).json({ error: 'Coupon not found.' });
    res.json({ ok: true });
  });

  app.get('/api/admin/fare-rules', requireAdmin, (_req, res) => {
    const rows = db.prepare(`
      SELECT fr.*, vt.name as vehicle_type_name, vt.slug as vehicle_slug
      FROM fare_rules fr
      LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id
      ORDER BY fr.ride_category ASC, vt.rate_per_km ASC
    `).all() as Record<string, unknown>[];
    res.json({ fareRules: rows.map(mapFareRuleRow) });
  });

  app.post('/api/admin/fare-rules', requireAdmin, (req, res) => {
    try {
      const body = req.body || {};
      const vehicleTypeId = String(body.vehicleTypeId || '').trim();
      const rideCategory = String(body.rideCategory || '').trim().toLowerCase();
      const billingMode = String(
        body.billingMode || (rideCategory === 'outstation' ? 'km_and_hours' : 'hours')
      ).trim().toLowerCase();

      if (!vehicleTypeId || !['outstation', 'local', 'airport'].includes(rideCategory)) {
        res.status(400).json({ error: 'Valid vehicleTypeId and rideCategory (outstation, local, airport) are required.' });
        return;
      }
      if (!['km_and_hours', 'hours'].includes(billingMode)) {
        res.status(400).json({ error: 'billingMode must be km_and_hours or hours.' });
        return;
      }

      const vtExists = db.prepare('SELECT id FROM vehicle_types WHERE id = ?').get(vehicleTypeId);
      if (!vtExists) {
        res.status(404).json({ error: 'Referenced vehicle type not found.' });
        return;
      }

      const num = (v: unknown, def = 0, min = 0, max = 100000) => {
        const parsed = Number(v);
        if (!Number.isFinite(parsed)) return def;
        return Math.max(min, Math.min(max, parsed));
      };

      const baseFare = num(body.baseFare, 0);
      const perKmRate = num(body.perKmRate, 0);
      const perHourRate = num(body.perHourRate, 0);
      const minKm = Math.round(num(body.minKm, 0));
      const minHours = Math.round(num(body.minHours, 1, 1, 720));
      const driverAllowance = num(body.driverAllowance, 0);
      const nightCharge = num(body.nightCharge, 0);
      const tollTax = num(body.tollTax, 0);
      const extraKmRate = num(body.extraKmRate, perKmRate);
      const extraHourRate = num(body.extraHourRate, perHourRate);
      const gstPercent = num(body.gstPercent, 5, 0, 50);
      const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : 1;
      const now = new Date().toISOString();

      const existing = db
        .prepare('SELECT id FROM fare_rules WHERE vehicle_type_id = ? AND ride_category = ?')
        .get(vehicleTypeId, rideCategory) as { id: string } | undefined;

      const ruleId = existing ? existing.id : `rule_${vehicleTypeId}_${rideCategory}`;

      if (existing) {
        db.prepare(`
          UPDATE fare_rules SET
            billing_mode = ?, base_fare = ?, per_km_rate = ?, per_hour_rate = ?,
            min_km = ?, min_hours = ?, driver_allowance = ?, night_charge = ?, toll_tax = ?,
            extra_km_rate = ?, extra_hour_rate = ?, gst_percent = ?, is_active = ?, updated_at = ?
          WHERE id = ?
        `).run(
          billingMode, baseFare, perKmRate, perHourRate,
          minKm, minHours, driverAllowance, nightCharge, tollTax,
          extraKmRate, extraHourRate, gstPercent, isActive, now, ruleId
        );
      } else {
        db.prepare(`
          INSERT INTO fare_rules (
            id, vehicle_type_id, ride_category, billing_mode, base_fare, per_km_rate, per_hour_rate,
            min_km, min_hours, driver_allowance, night_charge, toll_tax, extra_km_rate, extra_hour_rate,
            gst_percent, is_active, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          ruleId, vehicleTypeId, rideCategory, billingMode, baseFare, perKmRate, perHourRate,
          minKm, minHours, driverAllowance, nightCharge, tollTax, extraKmRate, extraHourRate,
          gstPercent, isActive, now
        );
      }

      const saved = db.prepare(`
        SELECT fr.*, vt.name as vehicle_type_name, vt.slug as vehicle_slug
        FROM fare_rules fr
        LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id
        WHERE fr.id = ?
      `).get(ruleId) as Record<string, unknown>;

      res.status(existing ? 200 : 201).json({ fareRule: mapFareRuleRow(saved) });
    } catch (err) {
      console.error('Upsert fare rule error:', err);
      res.status(500).json({ error: 'Failed to save fare rule.' });
    }
  });

  app.put('/api/admin/fare-rules/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT * FROM fare_rules WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Fare rule not found.' });
      return;
    }

    const body = req.body || {};
    const billingMode = ['km_and_hours', 'hours'].includes(String(body.billingMode))
      ? String(body.billingMode)
      : String(existing.billing_mode);

    const num = (v: unknown, fallback: number, min = 0, max = 100000) => {
      if (v === undefined || v === null || v === '') return fallback;
      const parsed = Number(v);
      if (!Number.isFinite(parsed)) return fallback;
      return Math.max(min, Math.min(max, parsed));
    };

    const baseFare = num(body.baseFare, Number(existing.base_fare));
    const perKmRate = num(body.perKmRate, Number(existing.per_km_rate));
    const perHourRate = num(body.perHourRate, Number(existing.per_hour_rate));
    const minKm = Math.round(num(body.minKm, Number(existing.min_km)));
    const minHours = Math.round(num(body.minHours, Number(existing.min_hours), 1, 720));
    const driverAllowance = num(body.driverAllowance, Number(existing.driver_allowance));
    const nightCharge = num(body.nightCharge, Number(existing.night_charge));
    const tollTax = num(body.tollTax, Number(existing.toll_tax || 0));
    const extraKmRate = num(body.extraKmRate, Number(existing.extra_km_rate));
    const extraHourRate = num(body.extraHourRate, Number(existing.extra_hour_rate));
    const gstPercent = num(body.gstPercent, Number(existing.gst_percent), 0, 50);
    const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : Number(existing.is_active);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE fare_rules SET
        billing_mode = ?, base_fare = ?, per_km_rate = ?, per_hour_rate = ?,
        min_km = ?, min_hours = ?, driver_allowance = ?, night_charge = ?, toll_tax = ?,
        extra_km_rate = ?, extra_hour_rate = ?, gst_percent = ?, is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(
      billingMode, baseFare, perKmRate, perHourRate,
      minKm, minHours, driverAllowance, nightCharge, tollTax,
      extraKmRate, extraHourRate, gstPercent, isActive, now, id
    );

    const updated = db.prepare(`
      SELECT fr.*, vt.name as vehicle_type_name, vt.slug as vehicle_slug
      FROM fare_rules fr
      LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id
      WHERE fr.id = ?
    `).get(id) as Record<string, unknown>;

    res.json({ fareRule: mapFareRuleRow(updated) });
  });

  app.delete('/api/admin/fare-rules/:id', requireAdmin, (req, res) => {
    const info = db.prepare('DELETE FROM fare_rules WHERE id = ?').run(String(req.params.id));
    if (info.changes === 0) {
      res.status(404).json({ error: 'Fare rule not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // 3c. INDIVIDUAL FLEET VEHICLES CRUD
  app.get('/api/admin/vehicles', requireAdmin, (_req, res) => {
    const rows = db.prepare(`
      SELECT v.*, vt.name as vehicle_type_name, vt.slug as vehicle_category, d.full_name as driver_name
      FROM vehicles v
      LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id
      LEFT JOIN drivers d ON v.driver_id = d.id
      ORDER BY v.created_at DESC
    `).all() as Record<string, unknown>[];
    res.json({ vehicles: rows.map(mapFleetVehicleRow) });
  });

  app.post('/api/admin/vehicles', requireAdmin, (req, res) => {
    try {
      const body = req.body || {};
      const vehicleTypeId = String(body.vehicleTypeId || '').trim();
      const regNumber = String(body.regNumber || '').trim().toUpperCase();
      const modelName = String(body.modelName || '').trim();
      const color = String(body.color || 'White').trim();
      const cityName = String(body.cityName || '').trim();
      const driverId = body.driverId ? String(body.driverId) : null;
      const fuelType = String(body.fuelType || 'Petrol/CNG').trim();
      const status = ['active', 'maintenance', 'inactive'].includes(String(body.status)) ? String(body.status) : 'active';

      if (!vehicleTypeId || !regNumber || !modelName) {
        res.status(400).json({ error: 'Vehicle type, registration number, and model name are required.' });
        return;
      }

      const id = `cab_${crypto.randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO vehicles (id, vehicle_type_id, reg_number, model_name, color, city_name, driver_id, fuel_type, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, vehicleTypeId, regNumber, modelName, color, cityName, driverId, fuelType, status, now);

      const created = db.prepare(`
        SELECT v.*, vt.name as vehicle_type_name, vt.slug as vehicle_category, d.full_name as driver_name
        FROM vehicles v
        LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id
        LEFT JOIN drivers d ON v.driver_id = d.id
        WHERE v.id = ?
      `).get(id) as Record<string, unknown>;
      res.status(201).json({ vehicle: mapFleetVehicleRow(created) });
    } catch (err) {
      console.error('Create vehicle error:', err);
      res.status(400).json({ error: 'Failed to add vehicle. Registration plate may already exist.' });
    }
  });

  app.put('/api/admin/vehicles/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }

    const body = req.body || {};
    const vehicleTypeId = String(body.vehicleTypeId ?? existing.vehicle_type_id).trim();
    const regNumber = String(body.regNumber ?? existing.reg_number).trim().toUpperCase();
    const modelName = String(body.modelName ?? existing.model_name).trim();
    const color = String(body.color ?? existing.color).trim();
    const cityName = String(body.cityName ?? existing.city_name).trim();
    const driverId = body.driverId !== undefined ? (body.driverId ? String(body.driverId) : null) : (existing.driver_id ? String(existing.driver_id) : null);
    const fuelType = String(body.fuelType ?? existing.fuel_type).trim();
    const status = ['active', 'maintenance', 'inactive'].includes(String(body.status)) ? String(body.status) : String(existing.status);

    db.prepare(`
      UPDATE vehicles SET
        vehicle_type_id = ?, reg_number = ?, model_name = ?, color = ?,
        city_name = ?, driver_id = ?, fuel_type = ?, status = ?
      WHERE id = ?
    `).run(vehicleTypeId, regNumber, modelName, color, cityName, driverId, fuelType, status, id);

    const updated = db.prepare(`
      SELECT v.*, vt.name as vehicle_type_name, vt.slug as vehicle_category, d.full_name as driver_name
      FROM vehicles v
      LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id
      LEFT JOIN drivers d ON v.driver_id = d.id
      WHERE v.id = ?
    `).get(id) as Record<string, unknown>;
    res.json({ vehicle: mapFleetVehicleRow(updated) });
  });

  app.delete('/api/admin/vehicles/:id', requireAdmin, (req, res) => {
    const info = db.prepare('DELETE FROM vehicles WHERE id = ?').run(String(req.params.id));
    if (info.changes === 0) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // 4. CUSTOMERS LIST & BOOKINGS
  app.get('/api/admin/customers', requireAdmin, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const customersRows = db.prepare('SELECT * FROM customers ORDER BY last_active_at DESC').all() as Record<string, unknown>[];
    const bookingRows = db.prepare('SELECT customer_id, customer_phone, status, fare_breakdown_json FROM bookings').all() as Record<string, unknown>[];

    let customers = customersRows.map((c) => {
      const cid = String(c.id);
      const cphone = String(c.phone);
      const matching = bookingRows.filter(
        (b) => String(b.customer_id || '') === cid || String(b.customer_phone || '') === cphone
      );
      const completed = matching.filter((b) => String(b.status) === 'completed').length;
      const totalSpent = matching
        .filter((b) => String(b.status) !== 'cancelled')
        .reduce((acc, b) => {
          try {
            const fb = JSON.parse(String(b.fare_breakdown_json || '{}'));
            return acc + Number(fb.totalFare || 0);
          } catch {
            return acc;
          }
        }, 0);

      return {
        id: cid,
        name: String(c.name),
        phone: cphone,
        email: String(c.email || ''),
        city: String(c.city || ''),
        createdAt: String(c.created_at),
        lastActiveAt: String(c.last_active_at),
        totalBookings: matching.length,
        completedBookings: completed,
        totalSpent,
      };
    });

    if (q) {
      customers = customers.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
      );
    }

    res.json({ customers });
  });

  app.get('/api/admin/customers/:id/bookings', requireAdmin, (req, res) => {
    const cid = String(req.params.id);
    const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(cid) as Record<string, unknown> | undefined;
    if (!cust) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const rows = db.prepare('SELECT * FROM bookings WHERE customer_id = ? OR customer_phone = ? ORDER BY created_at DESC')
      .all(cid, String(cust.phone)) as Record<string, unknown>[];
    res.json({ bookings: rows.map(mapBookingRow) });
  });

  // Admin Bookings, Ride Management & Driver Assignment
  app.get('/api/admin/bookings', requireAdmin, (req, res) => {
    const statusFilter = String(req.query.status || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    let rows: Record<string, unknown>[];
    if (statusFilter && ['pending_driver_assignment', 'driver_assigned', 'completed', 'cancelled'].includes(statusFilter)) {
      rows = db.prepare('SELECT * FROM bookings WHERE status = ? ORDER BY created_at DESC').all(statusFilter) as Record<string, unknown>[];
    } else {
      rows = db.prepare('SELECT * FROM bookings ORDER BY created_at DESC').all() as Record<string, unknown>[];
    }

    let bookings = rows.map(mapBookingRow);
    if (q) {
      bookings = bookings.filter(
        (b) =>
          b.id.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.customerPhone.toLowerCase().includes(q) ||
          b.pickupCity.toLowerCase().includes(q) ||
          b.destinationCity.toLowerCase().includes(q) ||
          b.pickupAddress.toLowerCase().includes(q) ||
          b.destinationAddress.toLowerCase().includes(q)
      );
    }

    res.json({ bookings });
  });

  app.get('/api/admin/payments', requireAdmin, (_req, res) => {
    const rows = db.prepare("SELECT b.*, d.full_name AS driver_name FROM bookings b LEFT JOIN drivers d ON d.id = b.assigned_driver_id ORDER BY b.created_at DESC").all() as Record<string, unknown>[];
    const payments = rows.map((row) => {
      const fare = Number((JSON.parse(String(row.fare_breakdown_json)) as { totalFare: number }).totalFare || 0);
      const completed = row.status === 'completed';
      const commissionPercent = Number(row.driver_commission_percent ?? DRIVER_COMMISSION_PERCENT);
      const commission = completed ? fare - Number(row.driver_net_earning ?? (fare - Math.round(fare * commissionPercent / 100))) : 0;
      const driverNet = completed ? fare - commission : 0;
      return {
        bookingId: String(row.id), createdAt: String(row.created_at), customerName: String(row.customer_name),
        driverName: row.driver_name ? String(row.driver_name) : '', status: String(row.status),
        paymentMethod: String(row.payment_method), paymentStatus: String(row.payment_status),
        fare, commission, driverNet, cashCollectedAt: row.cash_collected_at || null, driverPaidAt: row.driver_paid_at || null,
      };
    });
    const completed = payments.filter((p) => p.status === 'completed');
    const online = payments.filter((p) => p.paymentMethod === 'online' && p.paymentStatus === 'paid');
    const cash = completed.filter((p) => p.paymentMethod === 'cash');
    res.json({ payments, summary: {
      onlineReceived: online.reduce((sum, p) => sum + p.fare, 0),
      cashCommissionReceived: cash.filter((p) => p.cashCollectedAt).reduce((sum, p) => sum + p.commission, 0),
      cashCommissionDue: cash.filter((p) => !p.cashCollectedAt).reduce((sum, p) => sum + p.commission, 0),
      driverPayable: completed.filter((p) => p.paymentMethod === 'online' && p.paymentStatus === 'paid' && !p.driverPaidAt).reduce((sum, p) => sum + p.driverNet, 0),
      driverPaid: completed.filter((p) => p.paymentMethod === 'online' && p.driverPaidAt).reduce((sum, p) => sum + p.driverNet, 0),
    } });
  });

  app.patch('/api/admin/payments/:id/settlement', requireAdmin, (req, res) => {
    const row = db.prepare('SELECT status, payment_method, payment_status, driver_paid_at, cash_collected_at FROM bookings WHERE id = ?').get(String(req.params.id)) as Record<string, unknown> | undefined;
    if (!row || row.status !== 'completed') return void res.status(409).json({ error: 'Only completed rides can be settled.' });
    const kind = String(req.body?.kind || '');
    if (kind === 'driver_paid' && row.payment_method === 'online' && row.payment_status === 'paid' && !row.driver_paid_at) {
      db.prepare('UPDATE bookings SET driver_paid_at = ? WHERE id = ? AND driver_paid_at IS NULL').run(new Date().toISOString(), String(req.params.id));
    } else if (kind === 'cash_commission_collected' && row.payment_method === 'cash' && !row.cash_collected_at) {
      db.prepare('UPDATE bookings SET cash_collected_at = ? WHERE id = ? AND cash_collected_at IS NULL').run(new Date().toISOString(), String(req.params.id));
    } else return void res.status(409).json({ error: 'This settlement is not applicable or was already recorded.' });
    res.json({ ok: true });
  });

  app.patch('/api/admin/bookings/:id/status', requireAdmin, (req, res) => {
    const bookingId = String(req.params.id);
    const bk = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown> | undefined;
    if (!bk) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (bk.payment_method === 'online' && bk.payment_status !== 'paid' && String(req.body?.status) !== 'cancelled') {
      res.status(409).json({ error: 'Online payment must be captured before dispatch.' });
      return;
    }

    const body = req.body || {};
    const status = String(body.status || '').trim();
    if (status === 'cancelled' && bk.payment_method === 'online') {
      res.status(409).json({ error: 'Resolve the online payment and refund before cancelling this booking.' });
      return;
    }
    if (!['pending_driver_assignment', 'driver_offered', 'driver_assigned', 'in_progress', 'completed', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid ride status.' });
      return;
    }
    if (['driver_offered', 'driver_assigned', 'in_progress'].includes(status)) return void res.status(409).json({ error: 'Use driver assignment, acceptance or start actions for this status.' });
    if (status === 'completed' && (!bk.assigned_driver_id || !['driver_assigned', 'in_progress'].includes(String(bk.status)))) return void res.status(409).json({ error: 'An accepted ride is required before completion.' });

    const defaultNote =
      status === 'pending_driver_assignment'
        ? 'Ride marked Pending by Operations Desk. Awaiting driver dispatch.'
        : status === 'completed'
        ? 'Trip marked Completed by Admin Operations Desk.'
        : status === 'cancelled'
        ? 'Ride cancelled by Admin Operations Desk.'
        : 'Ride confirmed with assigned driver.';

    const statusNote = String(body.statusNote || defaultNote).trim();

    if (status === 'pending_driver_assignment') {
      db.prepare("UPDATE bookings SET status = ?, dispatch_mode = 'direct', status_note = ?, assigned_driver_id = NULL, assigned_driver_json = NULL WHERE id = ?")
        .run(status, statusNote, bookingId);
    } else {
      const fare = Number((JSON.parse(String(bk.fare_breakdown_json)) as { totalFare: number }).totalFare);
      const netEarning = fare - Math.round(fare * DRIVER_COMMISSION_PERCENT / 100);
      db.prepare('UPDATE bookings SET status = ?, status_note = ?, ride_completed_at = CASE WHEN ? = \'completed\' THEN COALESCE(ride_completed_at, ?) ELSE ride_completed_at END, driver_commission_percent = CASE WHEN ? = \'completed\' THEN COALESCE(driver_commission_percent, ?) ELSE driver_commission_percent END, driver_net_earning = CASE WHEN ? = \'completed\' THEN COALESCE(driver_net_earning, ?) ELSE driver_net_earning END WHERE id = ?')
        .run(status, statusNote, status, new Date().toISOString(), status, DRIVER_COMMISSION_PERCENT, status, netEarning, bookingId);
    }

    const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    if (status === 'completed' && bk.status !== 'completed') notifyWhatsAppRide(updated, 'ride_completed');
    res.json({ booking: mapBookingRow(updated) });
  });

  // Admin Option 2: Broadcast ride as Open to all nearby approved drivers registered in pickup city
  app.patch('/api/admin/bookings/:id/open-ride', requireAdmin, (req, res) => {
    const bookingId = String(req.params.id);
    const bk = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown> | undefined;
    if (!bk) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const curStatus = String(bk.status);
    if (curStatus === 'completed' || curStatus === 'cancelled' || curStatus === 'in_progress' || (bk.payment_method === 'online' && bk.payment_status !== 'paid')) {
      res.status(400).json({ error: 'Completed or cancelled rides cannot be opened to drivers.' });
      return;
    }

    const pickupCity = String(bk.pickup_city || 'City');
    const note = `Open Ride Broadcast active for nearby approved chauffeurs in ${pickupCity}. First driver to accept claims the ride.`;

    db.prepare(`
      UPDATE bookings SET
        status = 'pending_driver_assignment',
        dispatch_mode = 'open',
        status_note = ?,
        assigned_driver_id = NULL,
        assigned_driver_json = NULL
      WHERE id = ?
    `).run(note, bookingId);

    const approvedDrivers = db
      .prepare("SELECT id, city FROM drivers WHERE approval_status = 'approved' AND is_available = 1")
      .all() as Array<{ id: string; city: string }>;
    const nearbyDriversCount = approvedDrivers.filter((d) => cityMatchesNearby(d.city, pickupCity)).length;

    const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    res.json({ booking: mapBookingRow(updated), nearbyDriversCount });
  });

  // Admin Option 1: Direct Assign Ride to a specific approved driver
  app.patch('/api/admin/bookings/:id/assign-driver', requireAdmin, (req, res) => {
    const bookingId = String(req.params.id);
    const driverId = String((req.body || {}).driverId || '');
    const bk = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown> | undefined;
    if (bk?.payment_method === 'online' && bk.payment_status !== 'paid') {
      res.status(409).json({ error: 'Online payment must be captured before driver assignment.' });
      return;
    }
    if (!bk) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (['in_progress', 'completed', 'cancelled'].includes(String(bk.status))) {
      res.status(409).json({ error: 'This ride cannot be reassigned.' });
      return;
    }

    const drv = db.prepare("SELECT * FROM drivers WHERE id = ? AND approval_status = 'approved' AND is_available = 1").get(driverId) as Record<string, unknown> | undefined;
    if (!drv) {
      res.status(404).json({ error: 'Approved driver not found.' });
      return;
    }

    const assignedDriver = {
      id: String(drv.id),
      name: String(drv.full_name),
      phone: normalizePhone(String(drv.mobile)),
      rating: Number(drv.rating),
      driverPhotoUrl: driverPhotoDataUrl(driverId),
      vehicleNumber: String(drv.vehicle_reg_number),
      vehicleModel: `${String(drv.vehicle_category).toUpperCase()} (${String(drv.vehicle_reg_number)})`,
      badgeNumber: String(drv.badge_number || ''),
    };

    db.prepare(`
      UPDATE bookings SET
        status = 'driver_offered',
        dispatch_mode = 'direct',
        status_note = ?,
        assigned_driver_id = ?,
        assigned_driver_json = ?
      WHERE id = ?
    `).run(
      `Ride offered to ${assignedDriver.name}. Awaiting driver acceptance.`,
      assignedDriver.id,
      JSON.stringify(assignedDriver),
      bookingId
    );

    const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    res.json({ booking: mapBookingRow(updated) });
  });

  // -------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Assets (Prod)
  // -------------------------------------------------------------------------
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MaariGadi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/integration_settings.php';
require_once __DIR__ . '/payment.php';
require_once __DIR__ . '/whatsapp.php';
require_once __DIR__ . '/firebase_auth.php';

send_cors_headers();

$pdo = get_pdo();
integration_apply(integration_values());
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// Strip /api or /php-api prefix if mounted under a subfolder
$path = preg_replace('#^/(php-api|api)#', '', $uriPath) ?: '/';
if ($path === '') {
    $path = '/';
}

const DRIVER_DOCUMENT_KINDS = ['profilePhoto', 'drivingLicence', 'aadhaar', 'vehicleRc', 'insurance', 'carPhoto1', 'carPhoto2', 'carPhoto3'];
const REQUIRED_DRIVER_DOCUMENTS = ['profilePhoto', 'drivingLicence', 'aadhaar', 'vehicleRc', 'insurance'];

function driver_commission_percent(): float {
    $configured = getenv('DRIVER_COMMISSION_PERCENT');
    return max(0, min(100, is_numeric($configured) ? (float)$configured : 15));
}

function decode_driver_documents($input): array {
    if (!is_array($input)) json_response(['error' => 'Upload your photo, driving licence, Aadhaar, RC and insurance documents.'], 400);
    $result = [];
    foreach (DRIVER_DOCUMENT_KINDS as $kind) {
        if (empty($input[$kind])) continue;
        $data = $input[$kind];
        if (!is_string($data) || !preg_match('#^data:(image/jpeg|image/png|application/pdf);base64,([A-Za-z0-9+/=]+)$#D', $data, $m) || (($kind === 'profilePhoto' || str_starts_with($kind, 'carPhoto')) && $m[1] === 'application/pdf')) json_response(['error' => "Invalid {$kind} file type."], 400);
        $bytes = base64_decode($m[2], true);
        $valid = $m[1] === 'image/jpeg' ? str_starts_with($bytes ?: '', "\xFF\xD8\xFF") : ($m[1] === 'image/png' ? str_starts_with($bytes ?: '', "\x89PNG\r\n\x1A\n") : str_starts_with($bytes ?: '', '%PDF-'));
        if (!$bytes || strlen($bytes) < 100 || strlen($bytes) > 2 * 1024 * 1024 || !$valid) json_response(['error' => "{$kind} must be a valid file of 2 MB or less."], 400);
        $result[$kind] = ['mime' => $m[1], 'bytes' => $bytes];
    }
    return $result;
}

function ensure_driver_documents_table(): void {
    static $ready = false;
    if ($ready) return;
    $pdo = get_pdo();
    try {
        $pdo->query('SELECT 1 FROM driver_documents LIMIT 0');
    } catch (PDOException $e) {
        if ((string)$e->getCode() !== '42S02') throw $e;
        if ($pdo->inTransaction()) throw new RuntimeException('Driver document table is missing inside a transaction.', 0, $e);
        $pdo->exec("CREATE TABLE IF NOT EXISTS driver_documents (
            driver_id VARCHAR(64) NOT NULL,
            kind VARCHAR(32) NOT NULL,
            mime VARCHAR(32) NOT NULL,
            content MEDIUMBLOB NOT NULL,
            uploaded_at VARCHAR(40) NOT NULL,
            PRIMARY KEY (driver_id, kind),
            CONSTRAINT fk_driver_document_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $pdo->query('SELECT 1 FROM driver_documents LIMIT 0');
    }
    $ready = true;
}

function document_flags(string $driverId): array {
    ensure_driver_documents_table();
    $stmt = get_pdo()->prepare('SELECT kind FROM driver_documents WHERE driver_id = ?');
    $stmt->execute([$driverId]);
    $present = array_column($stmt->fetchAll(), 'kind');
    return array_replace(array_fill_keys(DRIVER_DOCUMENT_KINDS, false), array_fill_keys($present, true));
}

function has_required_documents(string $driverId): bool {
    $flags = document_flags($driverId);
    foreach (REQUIRED_DRIVER_DOCUMENTS as $kind) if (!$flags[$kind]) return false;
    return true;
}

function driver_photo(string $driverId): ?string {
    ensure_driver_documents_table();
    $stmt = get_pdo()->prepare("SELECT mime, content FROM driver_documents WHERE driver_id = ? AND kind = 'profilePhoto'");
    $stmt->execute([$driverId]);
    $row = $stmt->fetch();
    return $row ? 'data:' . $row['mime'] . ';base64,' . base64_encode($row['content']) : null;
}

function public_open_ride(array $row): array {
    $ride = map_booking($row);
    $ride['customerName'] = 'Passenger'; $ride['customerPhone'] = ''; $ride['customerEmail'] = ''; $ride['specialInstructions'] = '';
    return $ride;
}

function public_customer_booking(array $row): array {
    $ride = map_booking($row);
    if ($ride['status'] === 'driver_offered') { $ride['assignedDriver'] = null; $ride['statusNote'] = 'Awaiting driver acceptance.'; }
    return $ride;
}

function send_driver_document(string $id, string $kind): void {
    if (!in_array($kind, DRIVER_DOCUMENT_KINDS, true)) json_response(['error' => 'Document not found.'], 404);
    ensure_driver_documents_table();
    $stmt = get_pdo()->prepare('SELECT mime, content FROM driver_documents WHERE driver_id = ? AND kind = ?');
    $stmt->execute([$id, $kind]);
    $row = $stmt->fetch();
    if (!$row) json_response(['error' => 'Document not found.'], 404);
    header('Content-Type: ' . $row['mime']); header('Content-Disposition: inline'); header('Cache-Control: private, no-store');
    echo $row['content']; exit;
}

// ---------------------------------------------------------------------------
// Row Mappers
// ---------------------------------------------------------------------------
function map_city(array $r): array {
    return [
        'id' => (string)$r['id'],
        'name' => (string)$r['name'],
        'state' => (string)$r['state'],
        'airport' => (string)($r['airport'] ?? ''),
        'isActive' => (bool)$r['is_active'],
        'createdAt' => (string)$r['created_at'],
    ];
}

function map_vehicle_type(array $r): array {
    return [
        'id' => (string)$r['id'],
        'slug' => (string)$r['slug'],
        'name' => (string)$r['name'],
        'tagline' => (string)$r['tagline'],
        'models' => (string)$r['models'],
        'seatingCapacity' => (int)$r['seating_capacity'],
        'luggageCapacity' => (int)$r['luggage_capacity'],
        'ac' => (bool)$r['ac'],
        'ratePerKm' => (float)$r['rate_per_km'],
        'baseFareMultiplier' => (float)$r['base_fare_multiplier'],
        'image' => (string)$r['image'],
        'features' => json_decode((string)$r['features_json'], true) ?: [],
        'recommendedFor' => (string)$r['recommended_for'],
        'isActive' => (bool)$r['is_active'],
    ];
}

function map_fleet_vehicle(array $r): array {
    return [
        'id' => (string)$r['id'],
        'vehicleTypeId' => (string)$r['vehicle_type_id'],
        'vehicleTypeName' => $r['vehicle_type_name'] ?? null,
        'vehicleCategory' => $r['vehicle_category'] ?? null,
        'regNumber' => (string)$r['reg_number'],
        'modelName' => (string)$r['model_name'],
        'color' => (string)$r['color'],
        'cityName' => (string)$r['city_name'],
        'driverId' => $r['driver_id'] ?? null,
        'driverName' => $r['driver_name'] ?? null,
        'fuelType' => (string)$r['fuel_type'],
        'status' => (string)$r['status'],
        'createdAt' => (string)$r['created_at'],
    ];
}

function map_driver(array $r): array {
    return [
        'id' => (string)$r['id'],
        'fullName' => (string)$r['full_name'],
        'mobile' => (string)$r['mobile'],
        'email' => (string)($r['email'] ?? ''),
        'dlNumber' => (string)$r['dl_number'],
        'vehicleCategory' => (string)$r['vehicle_category'],
        'vehicleRegNumber' => (string)$r['vehicle_reg_number'],
        'city' => (string)$r['city'],
        'address' => (string)$r['address'],
        'experienceYears' => (int)$r['experience_years'],
        'rating' => (float)$r['rating'],
        'badgeNumber' => (string)($r['badge_number'] ?? ''),
        'documentsUploaded' => document_flags((string)$r['id']),
        'approvalStatus' => (string)$r['approval_status'],
        'statusNote' => (string)($r['status_note'] ?? ''),
        'isAvailable' => (bool)$r['is_available'],
        'appliedAt' => (string)$r['applied_at'],
        'updatedAt' => (string)$r['updated_at'],
    ];
}

function map_fare_rule(array $r): array {
    return [
        'id' => (string)$r['id'],
        'vehicleTypeId' => (string)$r['vehicle_type_id'],
        'vehicleTypeName' => $r['vehicle_type_name'] ?? null,
        'vehicleSlug' => $r['vehicle_slug'] ?? null,
        'rideCategory' => (string)$r['ride_category'],
        'billingMode' => (string)$r['billing_mode'],
        'baseFare' => (float)$r['base_fare'],
        'perKmRate' => (float)$r['per_km_rate'],
        'perHourRate' => (float)$r['per_hour_rate'],
        'minKm' => (int)$r['min_km'],
        'minHours' => (int)$r['min_hours'],
        'driverAllowance' => (float)$r['driver_allowance'],
        'nightCharge' => (float)$r['night_charge'],
        'tollTax' => (float)($r['toll_tax'] ?? 0),
        'extraKmRate' => (float)$r['extra_km_rate'],
        'extraHourRate' => (float)$r['extra_hour_rate'],
        'gstPercent' => (float)$r['gst_percent'],
        'isActive' => (bool)$r['is_active'],
        'updatedAt' => (string)$r['updated_at'],
    ];
}

function coupon_discount(PDO $pdo, string $code, float $fare): ?float {
    $stmt = $pdo->prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1');
    $stmt->execute([strtoupper($code)]); $row = $stmt->fetch();
    if (!$row || ($row['expires_at'] && $row['expires_at'] < gmdate('Y-m-d'))) return null;
    $raw = $row['discount_type'] === 'percent' ? round($fare * (float)$row['discount_value'] / 100) : (float)$row['discount_value'];
    return min($fare, (float)$row['max_discount'] > 0 ? min($raw, (float)$row['max_discount']) : $raw);
}

function seed_fare_rules_for_vehicle_type(PDO $pdo, string $vtId, float $ratePerKm, float $mult, string $now): void {
    $allowance = 300;
    $stmt = $pdo->prepare("
        INSERT IGNORE INTO fare_rules (
            id, vehicle_type_id, ride_category, billing_mode, base_fare, per_km_rate, per_hour_rate,
            min_km, min_hours, driver_allowance, night_charge, extra_km_rate, extra_hour_rate,
            gst_percent, is_active, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    ");
    $stmt->execute(["rule_{$vtId}_outstation", $vtId, 'outstation', 'km_and_hours', 0, $ratePerKm, 0, 250, 4, $allowance, 0, $ratePerKm, round(130 * $mult), 0, $now]);
    $stmt->execute(["rule_{$vtId}_local", $vtId, 'local', 'hours', round(350 * $mult), 0, round(240 * $mult), 0, 4, 150, 0, $ratePerKm, round(260 * $mult), 5, $now]);
    $stmt->execute(["rule_{$vtId}_airport", $vtId, 'airport', 'hours', round(350 * $mult), 0, round(280 * $mult), 0, 2, 150, 0, $ratePerKm, round(300 * $mult), 5, $now]);
}

function map_booking(array $r): array {
    return [
        'id' => (string)$r['id'],
        'createdAt' => (string)$r['created_at'],
        'category' => (string)$r['category'],
        'tripType' => (string)$r['trip_type'],
        'pickupCity' => (string)$r['pickup_city'],
        'pickupAddress' => (string)$r['pickup_address'],
        'destinationCity' => (string)$r['destination_city'],
        'destinationAddress' => (string)$r['destination_address'],
        'pickupDate' => (string)$r['pickup_date'],
        'pickupTime' => (string)$r['pickup_time'],
        'returnDate' => $r['return_date'] ?: null,
        'returnTime' => $r['return_time'] ?: null,
        'passengers' => (int)$r['passengers'],
        'luggage' => (int)$r['luggage'],
        'flightNumber' => $r['flight_number'] ?: null,
        'vehicle' => json_decode((string)$r['vehicle_json'], true),
        'estimatedDistanceKm' => (int)$r['estimated_distance_km'],
        'estimatedHours' => (int)($r['estimated_hours'] ?? 4),
        'fareBreakdown' => json_decode((string)$r['fare_breakdown_json'], true),
        'paymentMethod' => (string)($r['payment_method'] ?? 'cash'),
        'paymentStatus' => (string)($r['payment_status'] ?? 'unpaid'),
        'razorpayPaymentId' => $r['razorpay_payment_id'] ?? null,
        'customerName' => (string)$r['customer_name'],
        'customerPhone' => (string)$r['customer_phone'],
        'customerEmail' => (string)($r['customer_email'] ?? ''),
        'specialInstructions' => (string)($r['special_instructions'] ?? ''),
        'status' => (string)$r['status'],
        'dispatchMode' => (string)($r['dispatch_mode'] ?? 'direct'),
        'statusNote' => (string)$r['status_note'],
        'assignedDriver' => $r['assigned_driver_json'] ? json_decode((string)$r['assigned_driver_json'], true) : null,
        'rideStartedAt' => $r['ride_started_at'] ?? null,
        'rideCompletedAt' => $r['ride_completed_at'] ?? null,
        'reviewRating' => isset($r['review_rating']) ? (int)$r['review_rating'] : null,
        'reviewText' => $r['review_text'] ?? null,
        'couponCode' => $r['coupon_code'] ?? null,
        'discountAmount' => (float)($r['discount_amount'] ?? 0),
    ];
}

try {
    if ($path === '/maps/embed-config' && $method === 'GET') {
        header('Cache-Control: no-store');
        json_response(['key' => trim((string)(getenv('GOOGLE_MAPS_EMBED_API_KEY') ?: getenv('VITE_GOOGLE_MAPS_EMBED_API_KEY') ?: ''))]);
    }

    if ($path === '/admin/integrations') {
        require_admin();
        header('Cache-Control: no-store');
        if ($method === 'PUT') {
            if (strlen(trim((string)getenv('SESSION_SECRET'))) < 16) json_response(['error' => 'Set a stable SESSION_SECRET of at least 16 characters on the API server before saving integration keys.'], 503);
            $body = read_json_body();
            $google = $body['google'] ?? null;
            $whatsapp = $body['whatsapp'] ?? null;
            if (!is_array($google) && !is_array($whatsapp)) json_response(['error' => 'Google or WhatsApp settings are required.'], 400);
            try { $next = integration_values(true); }
            catch (RuntimeException $error) { json_response(['error' => $error->getMessage()], 409); }
            if (is_array($google)) {
                foreach (['serverKey' => 'GOOGLE_MAPS_API_KEY', 'embedKey' => 'GOOGLE_MAPS_EMBED_API_KEY'] as $field => $key) {
                    if (!isset($google[$field]) || $google[$field] === '') continue;
                    $value = trim((string)$google[$field]);
                    if (!preg_match('/^[^\s]{8,256}$/D', $value)) json_response(['error' => "{$field} must be a valid key without spaces."], 400);
                    $next[$key] = $value;
                }
            }
            if (is_array($whatsapp)) {
                $fields = [
                    'accessToken' => 'WHATSAPP_ACCESS_TOKEN', 'phoneNumberId' => 'WHATSAPP_PHONE_NUMBER_ID',
                    'apiVersion' => 'WHATSAPP_API_VERSION', 'language' => 'WHATSAPP_TEMPLATE_LANGUAGE',
                    'otpTemplate' => 'WHATSAPP_TEMPLATE_OTP', 'rideConfirmedTemplate' => 'WHATSAPP_TEMPLATE_RIDE_CONFIRMED',
                    'rideCompletedTemplate' => 'WHATSAPP_TEMPLATE_RIDE_COMPLETED', 'adminMessageTemplate' => 'WHATSAPP_TEMPLATE_ADMIN_MESSAGE',
                ];
                foreach ($fields as $field => $key) {
                    if (!array_key_exists($field, $whatsapp) || ($field === 'accessToken' && $whatsapp[$field] === '')) continue;
                    $next[$key] = trim((string)$whatsapp[$field]);
                }
                if (array_key_exists('otpEnabled', $whatsapp)) $next['WHATSAPP_OTP_ENABLED'] = $whatsapp['otpEnabled'] === true ? '1' : '0';
                $effective = static fn(string $key): string => (string)($next[$key] ?? (getenv($key) ?: ''));
                if (strlen($effective('WHATSAPP_ACCESS_TOKEN')) > 2048
                    || ($effective('WHATSAPP_PHONE_NUMBER_ID') !== '' && !preg_match('/^\d{5,25}$/D', $effective('WHATSAPP_PHONE_NUMBER_ID')))
                    || !preg_match('/^v\d+\.\d+$/D', $effective('WHATSAPP_API_VERSION') ?: 'v27.0')
                    || !preg_match('/^[a-z]{2,3}_[A-Z]{2}$/D', $effective('WHATSAPP_TEMPLATE_LANGUAGE') ?: 'en_US')) json_response(['error' => 'Check the WhatsApp phone ID, API version and language.'], 400);
                foreach (['WHATSAPP_TEMPLATE_OTP', 'WHATSAPP_TEMPLATE_RIDE_CONFIRMED', 'WHATSAPP_TEMPLATE_RIDE_COMPLETED', 'WHATSAPP_TEMPLATE_ADMIN_MESSAGE'] as $key) {
                    if ($effective($key) !== '' && !preg_match('/^[a-z0-9_]+$/D', $effective($key))) json_response(['error' => 'WhatsApp template names must use lowercase letters, numbers or underscores.'], 400);
                }
                if (($next['WHATSAPP_OTP_ENABLED'] ?? (getenv('WHATSAPP_OTP_ENABLED') ?: '0')) === '1'
                    && (!$effective('WHATSAPP_ACCESS_TOKEN') || !$effective('WHATSAPP_PHONE_NUMBER_ID') || !$effective('WHATSAPP_TEMPLATE_OTP'))) json_response(['error' => 'Add WhatsApp access token, phone number ID and OTP template before enabling OTP.'], 400);
            }
            integration_save($next);
        } elseif ($method !== 'GET') json_response(['error' => 'Method not allowed'], 405);
        json_response([
            'google' => [
                'hasServerKey' => trim((string)getenv('GOOGLE_MAPS_API_KEY')) !== '',
                'hasEmbedKey' => trim((string)(getenv('GOOGLE_MAPS_EMBED_API_KEY') ?: getenv('VITE_GOOGLE_MAPS_EMBED_API_KEY') ?: '')) !== '',
            ],
            'whatsapp' => [
                'hasAccessToken' => trim((string)getenv('WHATSAPP_ACCESS_TOKEN')) !== '',
                'phoneNumberId' => trim((string)getenv('WHATSAPP_PHONE_NUMBER_ID')),
                'apiVersion' => trim((string)(getenv('WHATSAPP_API_VERSION') ?: 'v27.0')),
                'language' => trim((string)(getenv('WHATSAPP_TEMPLATE_LANGUAGE') ?: 'en_US')),
                'otpTemplate' => trim((string)getenv('WHATSAPP_TEMPLATE_OTP')),
                'rideConfirmedTemplate' => trim((string)getenv('WHATSAPP_TEMPLATE_RIDE_CONFIRMED')),
                'rideCompletedTemplate' => trim((string)getenv('WHATSAPP_TEMPLATE_RIDE_COMPLETED')),
                'adminMessageTemplate' => trim((string)getenv('WHATSAPP_TEMPLATE_ADMIN_MESSAGE')),
                'otpEnabled' => whatsapp_otp_enabled(),
            ],
        ]);
    }

    if ((whatsapp_otp_enabled() || firebase_phone_enabled()) && ($path === '/bookings' || preg_match('#^/bookings/[^/]+/(driver-location|review|payment/order|payment/verify|payment/status|cancel)$#', $path))) {
        $customerAuth = require_customer();
        $bodyPhone = $method === 'GET' ? (string)($_GET['phone'] ?? '') : (string)(read_json_body()['phone'] ?? read_json_body()['customerPhone'] ?? '');
        if (normalize_phone($bodyPhone) !== normalize_phone((string)($customerAuth['phone'] ?? ''))) json_response(['error' => 'Booking contact does not match your verified number.'], 403);
    }

    // Payment credentials are encrypted at rest using the server session secret.
    $pdo->exec("CREATE TABLE IF NOT EXISTS payment_settings (id INT PRIMARY KEY, key_id VARCHAR(100) NOT NULL, secret TEXT NOT NULL, webhook TEXT NOT NULL, enabled TINYINT NOT NULL)");
    $paymentSettings = $pdo->query('SELECT * FROM payment_settings WHERE id=1')->fetch();
    $cryptKey = hash('sha256', 'maarigadi-payment-v1:' . get_session_secret(), true);
    $encrypt = static function(string $value) use ($cryptKey): string {
        $iv = random_bytes(12);
        $cipher = openssl_encrypt($value, 'aes-256-gcm', $cryptKey, OPENSSL_RAW_DATA, $iv, $tag);
        if ($cipher === false) throw new RuntimeException('Encryption failed');
        return base64_encode($iv . $tag . $cipher);
    };
    $decrypt = static function(string $value) use ($cryptKey): string {
        $raw = base64_decode($value, true);
        if ($raw === false || strlen($raw)<28) throw new RuntimeException('Invalid encrypted settings');
        $plain = openssl_decrypt(substr($raw,28), 'aes-256-gcm', $cryptKey, OPENSSL_RAW_DATA, substr($raw,0,12), substr($raw,12,16));
        if ($plain === false) throw new RuntimeException('Decryption failed');
        return $plain;
    };
    if ($path === '/admin/payment-settings') {
        require_admin();
        header('Cache-Control: no-store');
        if ($method === 'PUT') {
            $b = read_json_body();
            $key = trim((string)($b['keyId'] ?? ''));
            $secret = trim((string)($b['keySecret'] ?? ''));
            $webhook = trim((string)($b['webhookSecret'] ?? ''));
            $enabled = !empty($b['enabled']);
            $oldKey = $paymentSettings['key_id'] ?? (getenv('RAZORPAY_KEY_ID') ?: '');
            if ($key !== $oldKey && $secret === '') json_response(['error'=>'Enter the secret for the new key ID'],400);
            if ($secret === '') $secret = $paymentSettings ? $decrypt($paymentSettings['secret']) : (getenv('RAZORPAY_KEY_SECRET') ?: '');
            if ($webhook === '') $webhook = $paymentSettings ? $decrypt($paymentSettings['webhook']) : (getenv('RAZORPAY_WEBHOOK_SECRET') ?: '');
            if (($key !== '' && !preg_match('/^rzp_(test|live)_[A-Za-z0-9]+$/D',$key)) || strlen($secret)>256 || strlen($webhook)>256 || ($enabled && (!$key || !$secret || !$webhook))) json_response(['error'=>'Valid key ID, key secret and webhook secret required to enable payments'],400);
            if ($key !== $oldKey || ($paymentSettings && $secret !== $decrypt($paymentSettings['secret'])) || (!$paymentSettings && $secret !== (getenv('RAZORPAY_KEY_SECRET') ?: ''))) {
                if ((int)$pdo->query("SELECT COUNT(*) FROM bookings WHERE payment_method='online' AND payment_status='pending'")->fetchColumn()>0) json_response(['error'=>'Resolve pending online payments before rotating keys'],409);
            }
            $stmt=$pdo->prepare('INSERT INTO payment_settings VALUES (1,?,?,?,?) ON DUPLICATE KEY UPDATE key_id=VALUES(key_id),secret=VALUES(secret),webhook=VALUES(webhook),enabled=VALUES(enabled)');
            $stmt->execute([$key,$encrypt($secret),$encrypt($webhook),(int)$enabled]);
            $paymentSettings=$pdo->query('SELECT * FROM payment_settings WHERE id=1')->fetch();
        } elseif ($method !== 'GET') json_response(['error'=>'Method not allowed'],405);
        json_response(['keyId'=>$paymentSettings['key_id'] ?? (getenv('RAZORPAY_KEY_ID') ?: ''),'hasSecret'=>$paymentSettings ? $decrypt($paymentSettings['secret']) !== '' : (bool)getenv('RAZORPAY_KEY_SECRET'),'hasWebhook'=>$paymentSettings ? $decrypt($paymentSettings['webhook']) !== '' : (bool)getenv('RAZORPAY_WEBHOOK_SECRET'),'enabled'=>$paymentSettings ? (bool)$paymentSettings['enabled'] : (bool)(getenv('RAZORPAY_KEY_ID') && getenv('RAZORPAY_KEY_SECRET'))]);
    }
    if ($paymentSettings) {
        putenv('RAZORPAY_KEY_ID='.$paymentSettings['key_id']);
        putenv('RAZORPAY_KEY_SECRET='.$decrypt($paymentSettings['secret']));
        putenv('RAZORPAY_WEBHOOK_SECRET='.$decrypt($paymentSettings['webhook']));
    }
    $onlineEnabled = (!$paymentSettings || (bool)$paymentSettings['enabled']) && (bool)getenv('RAZORPAY_KEY_ID') && (bool)getenv('RAZORPAY_KEY_SECRET');

    if ($path === '/site-settings' || $path === '/admin/site-settings') {
        $adminSettings = $path === '/admin/site-settings';
        if ($adminSettings) require_admin();
        $pdo->exec("CREATE TABLE IF NOT EXISTS site_settings (id INT PRIMARY KEY, logo MEDIUMTEXT NOT NULL, phone VARCHAR(30) NOT NULL, whatsapp VARCHAR(30) NOT NULL)");
        if ($method === 'PUT' && $adminSettings) {
            $b = read_json_body();
            $logo = (string)($b['logo'] ?? '');
            $phone = trim((string)($b['phone'] ?? ''));
            $whatsapp = trim((string)($b['whatsapp'] ?? ''));
            if (!preg_match('/^\\+?[0-9 ()-]{7,25}$/D', $phone) || !preg_match('/^\\+?[0-9 ()-]{7,25}$/D', $whatsapp)) json_response(['error'=>'Invalid contact number'],400);
            if ($logo !== '') {
                if (strlen($logo)>900000 || !preg_match('#^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$#D',$logo,$m)) json_response(['error'=>'Invalid logo'],400);
                $raw = base64_decode($m[2],true);
                $info = $raw === false ? false : @getimagesizefromstring($raw);
                if (!$info || $info['mime'] !== 'image/'.$m[1] || $info[0]>4096 || $info[1]>4096) json_response(['error'=>'Invalid image'],400);
            }
            $stmt=$pdo->prepare('INSERT INTO site_settings VALUES (1,?,?,?) ON DUPLICATE KEY UPDATE logo=VALUES(logo),phone=VALUES(phone),whatsapp=VALUES(whatsapp)');
            $stmt->execute([$logo,$phone,$whatsapp]);
        } elseif ($method !== 'GET') { json_response(['error'=>'Method not allowed'],405); }
        header('Cache-Control: no-store');
        json_response($pdo->query('SELECT logo,phone,whatsapp FROM site_settings WHERE id=1')->fetch() ?: ['logo'=>'','phone'=>'1800-209-4234','whatsapp'=>'+91 98200 44234']);
    }
    // Health
    if ($method === 'GET' && $path === '/auth/config') {
        json_response(['otpRequired' => whatsapp_otp_enabled(), 'customerOtpRequired' => whatsapp_otp_enabled() || firebase_phone_enabled(), 'driverOtpRequired' => driver_login_otp_required(), 'whatsappAvailable' => whatsapp_otp_enabled() && whatsapp_configured() && whatsapp_template_name('otp') !== '', 'firebaseAvailable' => firebase_phone_enabled()]);
    }

    if ($method === 'POST' && $path === '/auth/otp/request') {
        if (!whatsapp_otp_enabled()) json_response(['error' => 'WhatsApp OTP is not enabled.'], 503);
        $body = read_json_body();
        $phone = clean_10_digits((string)($body['phone'] ?? ''));
        $purpose = (string)($body['purpose'] ?? '');
        if (strlen($phone) !== 10 || !in_array($purpose, ['customer_login', 'driver_login', 'driver_register'], true)) json_response(['error' => 'Valid phone and OTP purpose are required.'], 400);
        if ($purpose === 'driver_login') {
            $stmt = $pdo->prepare('SELECT password_hash, approval_status FROM drivers WHERE mobile = ?');
            $stmt->execute([$phone]);
            $driver = $stmt->fetch();
            if (!$driver || !password_verify((string)($body['password'] ?? ''), (string)$driver['password_hash'])) json_response(['error' => 'Invalid mobile number or password.'], 401);
            if ($driver['approval_status'] === 'blocked') json_response(['error' => 'Driver account is blocked.'], 403);
        }
        try { $requestId = whatsapp_otp_request($pdo, $phone, $purpose); }
        catch (DomainException $e) { json_response(['error' => $e->getMessage()], 429); }
        catch (Throwable $e) { error_log('MaariGadi WhatsApp OTP error: ' . $e->getMessage()); json_response(['error' => 'Could not send WhatsApp OTP. Check the configured Meta template and try again.'], 503); }
        json_response(['requestId' => $requestId, 'expiresInSeconds' => 300]);
    }

    if ($method === 'GET' && $path === '/health') {
        json_response(['ok' => true, 'engine' => 'php-pdo', 'timestamp' => gmdate('c')]);
    }
    if ($method === 'GET' && $path === '/payments/config') {
        json_response(['onlineEnabled' => $onlineEnabled]);
    }

    // -----------------------------------------------------------------------
    // PUBLIC ROUTES
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/cities') {
        $rows = $pdo->query('SELECT * FROM cities WHERE is_active = 1 ORDER BY name ASC')->fetchAll();
        json_response(['cities' => array_map('map_city', $rows)]);
    }

    if ($method === 'GET' && $path === '/vehicle-types') {
        $rows = $pdo->query('SELECT * FROM vehicle_types WHERE is_active = 1 ORDER BY rate_per_km ASC')->fetchAll();
        json_response(['vehicleTypes' => array_map('map_vehicle_type', $rows)]);
    }

    if ($method === 'GET' && $path === '/vehicles') {
        $rows = $pdo->query("
            SELECT v.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_category, d.full_name AS driver_name
            FROM vehicles v
            LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id
            LEFT JOIN drivers d ON v.driver_id = d.id
            WHERE v.status = 'active'
            ORDER BY v.created_at DESC
        ")->fetchAll();
        json_response(['vehicles' => array_map('map_fleet_vehicle', $rows)]);
    }

    if ($method === 'GET' && $path === '/fare-rules') {
        $rows = $pdo->query("
            SELECT fr.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_slug
            FROM fare_rules fr
            LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id
            WHERE fr.is_active = 1
            ORDER BY fr.ride_category ASC, vt.rate_per_km ASC
        ")->fetchAll();
        json_response(['fareRules' => array_map('map_fare_rule', $rows)]);
    }

    if ($method === 'POST' && $path === '/coupons/validate') {
        $body = read_json_body(); $fare = (float)($body['fare'] ?? 0); $code = strtoupper(trim((string)($body['code'] ?? '')));
        if ($fare <= 0) json_response(['error' => 'Valid fare required.'], 400);
        $discount = coupon_discount($pdo, $code, $fare);
        if ($discount === null) json_response(['error' => 'Coupon is invalid or expired.'], 404);
        json_response(['code' => $code, 'discount' => $discount]);
    }

    if ($method === 'POST' && $path === '/places/autocomplete') {
        $body = read_json_body();
        $input = mb_substr(trim((string)($body['input'] ?? '')), 0, 160);
        $sessionToken = (string)($body['sessionToken'] ?? '');
        $key = trim((string)(getenv('GOOGLE_MAPS_API_KEY') ?: ''));
        if ($key === '' || !function_exists('curl_init')) json_response(['error' => 'Google address search is not configured. Enter the address manually.'], 503);
        if (mb_strlen($input) < 3 || !preg_match('/^[a-f0-9-]{36}$/iD', $sessionToken)) json_response(['error' => 'Enter at least three address characters.'], 400);
        $ch = curl_init('https://places.googleapis.com/v1/places:autocomplete');
        $placeRequest = ['input' => $input, 'sessionToken' => $sessionToken, 'includedRegionCodes' => ['in'], 'languageCode' => 'en'];
        if (($body['cityOnly'] ?? false) === true) $placeRequest['includedPrimaryTypes'] = ['(cities)'];
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 7, CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Goog-Api-Key: ' . $key, 'X-Goog-FieldMask: suggestions.placePrediction.placeId,suggestions.placePrediction.text.text'], CURLOPT_POSTFIELDS => json_encode($placeRequest)]);
        $raw = curl_exec($ch); $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
        if ($raw === false || $status < 200 || $status >= 300) json_response(['error' => 'Google address search is unavailable. Enter the address manually.', 'quotaExceeded' => $status === 429], $status === 429 ? 429 : 502);
        $data = json_decode((string)$raw, true) ?: [];
        $predictions = [];
        foreach (($data['suggestions'] ?? []) as $item) {
            $place = $item['placePrediction'] ?? [];
            if (!empty($place['placeId']) && !empty($place['text']['text'])) $predictions[] = ['placeId' => $place['placeId'], 'description' => $place['text']['text']];
            if (count($predictions) >= 5) break;
        }
        json_response(['predictions' => $predictions]);
    }

    if ($method === 'POST' && $path === '/places/details') {
        $body = read_json_body();
        $placeId = (string)($body['placeId'] ?? ''); $sessionToken = (string)($body['sessionToken'] ?? '');
        $key = trim((string)(getenv('GOOGLE_MAPS_API_KEY') ?: ''));
        if ($key === '' || !function_exists('curl_init')) json_response(['error' => 'Google address search is not configured.'], 503);
        if (!preg_match('/^[A-Za-z0-9_-]{3,200}$/D', $placeId) || !preg_match('/^[a-f0-9-]{36}$/iD', $sessionToken)) json_response(['error' => 'Invalid address selection.'], 400);
        $ch = curl_init('https://places.googleapis.com/v1/places/' . rawurlencode($placeId) . '?sessionToken=' . rawurlencode($sessionToken));
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 7, CURLOPT_HTTPHEADER => ['X-Goog-Api-Key: ' . $key, 'X-Goog-FieldMask: formattedAddress']]);
        $raw = curl_exec($ch); $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
        $data = $raw !== false ? (json_decode((string)$raw, true) ?: []) : [];
        if ($status < 200 || $status >= 300 || empty($data['formattedAddress'])) json_response(['error' => 'Could not load the selected address.'], 502);
        json_response(['address' => $data['formattedAddress']]);
    }

    if ($method === 'POST' && $path === '/distance') {
        $body = read_json_body();
        $sanitizeLoc = static fn($v): string => mb_substr(trim(preg_replace('/[\r\n\t]+/', ' ', (string)($v ?? ''))), 0, 160);
        $rawCat = strtolower($sanitizeLoc($body['category'] ?? 'outstation'));
        $category = in_array($rawCat, ['outstation', 'local', 'airport'], true) ? $rawCat : 'outstation';
        $tripType = $sanitizeLoc($body['tripType'] ?? '') ?: ($category === 'local' ? 'local-8hr-80km' : ($category === 'airport' ? 'to-airport' : 'one-way'));

        $pickupCity = $sanitizeLoc($body['pickupCity'] ?? '');
        $pickupAddress = $sanitizeLoc($body['pickupAddress'] ?? '');
        $destinationCity = $sanitizeLoc($body['destinationCity'] ?? '');
        $destinationAddress = $sanitizeLoc($body['destinationAddress'] ?? '');
        if ($pickupCity === '' || $pickupAddress === '' || $destinationAddress === '' || ($category !== 'local' && $destinationCity === '')) json_response(['error' => 'Enter complete pickup and drop addresses before calculating the fare.'], 400);

        if ($category === 'local' && $destinationCity === '') {
            $destinationCity = $pickupCity;
        }
        if ($destinationCity === '' && $destinationAddress === '') {
            $destinationCity = $pickupCity;
        }

        $pickupDate = $sanitizeLoc($body['pickupDate'] ?? '');
        $returnDate = $sanitizeLoc($body['returnDate'] ?? '');
        $tripDays = 1;
        if ($tripType === 'round-trip') {
            $tripDays = 2;
            if ($pickupDate !== '' && $returnDate !== '') {
                $s = strtotime($pickupDate . ' 00:00:00 UTC');
                $e = strtotime($returnDate . ' 00:00:00 UTC');
                if ($s !== false && $e !== false && $e >= $s) {
                    $tripDays = max(2, (int)round(($e - $s) / 86400) + 1);
                }
            }
        }

        $routeAddress = static function (string $address, string $city): string {
            $withCity = stripos($address, $city) !== false ? $address : "{$address}, {$city}";
            return preg_match('/\bIndia\s*$/iD', $withCity) ? $withCity : "{$withCity}, India";
        };
        $originQuery = $routeAddress($pickupAddress, $pickupCity);
        $destBase = $destinationCity !== '' ? $destinationCity : $pickupCity;
        $destQuery = $routeAddress($destinationAddress, $destBase);

        $oneWayKm = 0;
        $oneWayMinutes = 0;
        $provider = 'google_routes';
        $providerLabel = 'Google Maps Routes API';
        $quotaExceeded = false;

        $gmpKey = trim((string)(getenv('GOOGLE_MAPS_API_KEY') ?: ''));
        if ($gmpKey === '' || !function_exists('curl_init')) json_response(['error' => 'Google route calculation is not configured. Please contact support.'], 503);
        if ($gmpKey !== '' && function_exists('curl_init')) {
            $ch = curl_init('https://routes.googleapis.com/directions/v2:computeRoutes');
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 6,
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'X-Goog-Api-Key: ' . $gmpKey,
                    'X-Goog-FieldMask: routes.distanceMeters,routes.duration',
                    'X-Goog-Maps-Solution-ID: gmp_mcp_codeassist_v1_aistudio',
                ],
                CURLOPT_POSTFIELDS => json_encode([
                    'origin' => ['address' => $originQuery],
                    'destination' => ['address' => $destQuery],
                    'travelMode' => 'DRIVE',
                    'routingPreference' => 'TRAFFIC_AWARE',
                    'regionCode' => 'in',
                    'languageCode' => 'en-IN',
                    'units' => 'METRIC',
                ]),
            ]);
            $respRaw = curl_exec($ch);
            $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($respRaw !== false) {
                $gData = json_decode((string)$respRaw, true) ?: [];
                if ($httpCode === 429 || (($gData['error']['status'] ?? '') === 'RESOURCE_EXHAUSTED')) {
                    $quotaExceeded = true;
                } elseif ($httpCode >= 200 && $httpCode < 300 && !empty($gData['routes'][0]['distanceMeters']) && preg_match('/^\d+(?:\.\d+)?s$/D', (string)($gData['routes'][0]['duration'] ?? ''))) {
                    $oneWayKm = max(1, (int)ceil((float)$gData['routes'][0]['distanceMeters'] / 1000));
                    $durSec = (float)rtrim((string)$gData['routes'][0]['duration'], 's');
                    $oneWayMinutes = max(1, (int)ceil($durSec / 60));
                }
            }
        }

        if ($oneWayKm <= 0) json_response(['error' => $quotaExceeded ? 'Google Maps quota is exhausted. Please try again later.' : 'Google Maps could not calculate this route. Check both addresses or use a nearby landmark.', 'quotaExceeded' => $quotaExceeded], $quotaExceeded ? 429 : 502);

        $oneWayHours = max(1, (int)ceil($oneWayMinutes / 60));
        $distanceKm = $oneWayKm;
        $hours = $oneWayHours;
        if ($category === 'local') {
            $pkgHours = $tripType === 'local-4hr-40km' ? 4 : ($tripType === 'local-12hr-120km' ? 12 : 8);
            $hours = max($pkgHours, $oneWayHours);
        } elseif ($category === 'airport') {
            if ($tripType === 'round-trip') {
                $distanceKm = $oneWayKm * 2;
                $hours = max(4, $oneWayHours * 2 + 1);
            } else {
                $hours = max(2, $oneWayHours);
            }
        } else {
            if ($tripType === 'round-trip') {
                $distanceKm = $oneWayKm * 2;
                $hours = max($oneWayHours * 2 + 2, ($tripDays - 1) * 12 + $oneWayHours);
            }
        }

        json_response([
            'oneWayKm' => $oneWayKm,
            'oneWayMinutes' => $oneWayMinutes,
            'oneWayHours' => $oneWayHours,
            'distanceKm' => $distanceKm,
            'hours' => $hours,
            'tripDays' => $tripDays,
            'provider' => $provider,
            'providerLabel' => $providerLabel,
            'originResolved' => $originQuery,
            'destinationResolved' => $destQuery,
            'quotaExceeded' => $quotaExceeded,
            'quoteToken' => sign_distance_quote($body, $distanceKm, $hours),
        ]);
    }

    if ($method === 'POST' && $path === '/drivers/register') {
        $body = read_json_body();
        $fullName = trim((string)($body['fullName'] ?? ''));
        $mobile = clean_10_digits((string)($body['mobile'] ?? ''));
        $email = trim((string)($body['email'] ?? ''));
        $password = (string)($body['password'] ?? '');
        $dlNumber = strtoupper(trim((string)($body['dlNumber'] ?? '')));
        $vehicleCategory = strtolower(trim((string)($body['vehicleCategory'] ?? 'sedan')));
        $vehicleRegNumber = strtoupper(trim((string)($body['vehicleRegNumber'] ?? '')));
        $city = trim((string)($body['city'] ?? ''));
        $address = trim((string)($body['address'] ?? ''));
        $exp = max(0, min(60, (int)($body['experienceYears'] ?? 1)));
        $documents = decode_driver_documents($body['documents'] ?? null);
        foreach (REQUIRED_DRIVER_DOCUMENTS as $kind) if (!isset($documents[$kind])) json_response(['error' => 'Driver photo, driving licence, Aadhaar, RC and insurance files are required.'], 400);
        $docs = array_replace(array_fill_keys(DRIVER_DOCUMENT_KINDS, false), array_fill_keys(array_keys($documents), true));

        if (!$fullName || strlen($mobile) !== 10 || strlen($password) < 6 || !$dlNumber || !$vehicleRegNumber || !$city || !$address) {
            json_response(['error' => 'All required driver registration fields and a 6+ character password must be provided.'], 400);
        }

        ensure_driver_documents_table();
        $chk = $pdo->prepare('SELECT id, password_hash, approval_status FROM drivers WHERE mobile = ?');
        $chk->execute([$mobile]);
        $existing = $chk->fetch();
        $retryIncomplete = $existing
            && in_array($existing['approval_status'], ['pending', 'declined'], true)
            && password_verify($password, (string)$existing['password_hash'])
            && !has_required_documents((string)$existing['id']);
        if ($existing && !$retryIncomplete) {
            json_response(['error' => 'A driver application with this mobile number already exists.'], 409);
        }
        if (whatsapp_otp_enabled() && !whatsapp_otp_consume($pdo, (string)($body['otpRequestId'] ?? ''), $mobile, 'driver_register', (string)($body['otpCode'] ?? ''))) {
            json_response(['error' => 'Invalid or expired WhatsApp OTP. Request a new code.'], 401);
        }

        $now = gmdate('c');
        $id = $retryIncomplete ? (string)$existing['id'] : 'DRV-APP-' . gmdate('Y') . '-' . bin2hex(random_bytes(8));
        $hash = password_hash($password, PASSWORD_DEFAULT);

        $pdo->beginTransaction();
        try {
            if ($retryIncomplete) {
                $pdo->prepare("UPDATE drivers SET full_name = ?, email = ?, password_hash = ?, dl_number = ?, vehicle_category = ?, vehicle_reg_number = ?, city = ?, address = ?, experience_years = ?, documents_json = ?, approval_status = 'pending', status_note = ?, is_available = 0, updated_at = ? WHERE id = ?")
                    ->execute([$fullName, $email, $hash, $dlNumber, $vehicleCategory, $vehicleRegNumber, $city, $address, $exp, json_encode($docs), 'Documents resubmitted. Awaiting MaariGadi Admin verification.', $now, $id]);
            } else {
                $stmt = $pdo->prepare("
                    INSERT INTO drivers (
                        id, full_name, mobile, email, password_hash, dl_number, vehicle_category,
                        vehicle_reg_number, city, address, experience_years, rating, badge_number,
                        documents_json, approval_status, status_note, is_available, applied_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, 'pending', ?, 0, ?, ?)
                ");
                $stmt->execute([
                    $id, $fullName, $mobile, $email, $hash, $dlNumber, $vehicleCategory,
                    $vehicleRegNumber, $city, $address, $exp, json_encode($docs),
                    'Submitted online. Awaiting MaariGadi Admin verification.', $now, $now,
                ]);
            }

            $saveDoc = $pdo->prepare('INSERT INTO driver_documents (driver_id, kind, mime, content, uploaded_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE mime = VALUES(mime), content = VALUES(content), uploaded_at = VALUES(uploaded_at)');
            foreach ($documents as $kind => $doc) $saveDoc->execute([$id, $kind, $doc['mime'], $doc['bytes'], $now]);

            $sel = $pdo->prepare('SELECT * FROM drivers WHERE id = ?');
            $sel->execute([$id]);
            $driver = map_driver($sel->fetch());
            if (whatsapp_otp_enabled()) whatsapp_set_consent($pdo, 'driver', $mobile, !empty($body['whatsappOptIn']));
            $pdo->commit();
            json_response(['driver' => $driver], $retryIncomplete ? 200 : 201);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if ($e instanceof PDOException && (string)$e->getCode() === '23000') {
                $chk->execute([$mobile]);
                if ($chk->fetch()) json_response(['error' => 'A driver application with this mobile number already exists.'], 409);
            }
            throw $e;
        }
    }

    if ($method === 'POST' && $path === '/drivers/login') {
        $body = read_json_body();
        $mobile = clean_10_digits((string)($body['mobile'] ?? ''));
        $password = (string)($body['password'] ?? '');
        if (strlen($mobile) !== 10 || !$password) {
            json_response(['error' => 'Valid 10-digit mobile number and password are required.'], 400);
        }
        $stmt = $pdo->prepare('SELECT * FROM drivers WHERE mobile = ?');
        $stmt->execute([$mobile]);
        $row = $stmt->fetch();
        if (!$row) {
            json_response(['error' => 'No driver account found with this mobile number.'], 401);
        }
        if (!password_verify($password, (string)$row['password_hash'])) {
            json_response(['error' => 'Invalid mobile number or password.'], 401);
        }
        if ($row['approval_status'] === 'blocked') json_response(['error' => 'Driver account is blocked. Contact support.'], 403);
        $otpVerified = false;
        if (!empty($body['firebaseIdToken'])) {
            $otpVerified = verify_firebase_phone_token((string)$body['firebaseIdToken'], $mobile);
        } elseif (whatsapp_otp_enabled()) {
            $otpVerified = whatsapp_otp_consume($pdo, (string)($body['otpRequestId'] ?? ''), $mobile, 'driver_login', (string)($body['otpCode'] ?? ''));
        }
        if (driver_login_otp_required() && !$otpVerified) json_response(['error' => 'Invalid or expired phone verification. Request a new code.'], 401);
        if ($otpVerified && whatsapp_configured()) whatsapp_set_consent($pdo, 'driver', $mobile, !empty($body['whatsappOptIn']));
        $drv = map_driver($row);
        $token = sign_driver_token(['sub' => $drv['id'], 'mobile' => $drv['mobile'], 'city' => $drv['city'], 'otpVerified' => $otpVerified]);
        json_response(['driver' => $drv, 'driverToken' => $token]);
    }

    if ($method === 'POST' && $path === '/customers/login') {
        $body = read_json_body();
        $digits = clean_10_digits((string)($body['phone'] ?? ''));
        if (strlen($digits) !== 10) {
            json_response(['error' => 'Valid 10-digit mobile number is required.'], 400);
        }
        $phone = normalize_phone($digits);
        $name = trim((string)($body['name'] ?? ''));
        $email = trim((string)($body['email'] ?? ''));
        $city = trim((string)($body['city'] ?? ''));
        $otpVerified = false;
        if (!empty($body['firebaseIdToken'])) {
            $otpVerified = verify_firebase_phone_token((string)$body['firebaseIdToken'], $digits);
        } elseif (whatsapp_otp_enabled()) {
            $otpVerified = whatsapp_otp_consume($pdo, (string)($body['otpRequestId'] ?? ''), $digits, 'customer_login', (string)($body['otpCode'] ?? ''));
        }
        if ((whatsapp_otp_enabled() || firebase_phone_enabled()) && !$otpVerified) json_response(['error' => 'Invalid or expired phone verification. Request a new code.'], 401);
        $now = gmdate('c');

        $chk = $pdo->prepare('SELECT * FROM customers WHERE phone = ?');
        $chk->execute([$phone]);
        $existing = $chk->fetch();
        if (!$existing && !$otpVerified && $name === '') json_response(['error' => 'Customer name is required.'], 400);
        $needsName = !$existing || trim((string)($existing['name'] ?? '')) === '';
        if ($existing) {
            $upd = $pdo->prepare("UPDATE customers SET name = ?, email = COALESCE(NULLIF(?, ''), email), city = COALESCE(NULLIF(?, ''), city), last_active_at = ? WHERE id = ?");
            $upd->execute([$name !== '' ? $name : (string)$existing['name'], $email, $city, $now, $existing['id']]);
        } else {
            $cid = 'CUST-' . bin2hex(random_bytes(8));
            $ins = $pdo->prepare('INSERT INTO customers (id, name, phone, email, city, created_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
            $ins->execute([$cid, $name, $phone, $email, $city, $now, $now]);
        }
        $chk->execute([$phone]);
        $saved = $chk->fetch();
        if ($otpVerified && whatsapp_configured()) whatsapp_set_consent($pdo, 'customer', $phone, !empty($body['whatsappOptIn']));
        json_response(['customer' => [
            'id' => (string)$saved['id'],
            'name' => (string)$saved['name'],
            'phone' => (string)$saved['phone'],
            'email' => (string)($saved['email'] ?? ''),
            'city' => (string)($saved['city'] ?? ''),
        ], 'customerToken' => sign_customer_token(['sub' => (string)$saved['id'], 'phone' => (string)$saved['phone'], 'otpVerified' => $otpVerified]), 'needsName' => $needsName && $name === '']);
    }

    if ($method === 'GET' && $path === '/customers/profile') {
        $auth = require_customer();
        $stmt = $pdo->prepare('SELECT id, name, phone, email, city FROM customers WHERE id = ? AND phone = ?');
        $stmt->execute([$auth['sub'], $auth['phone']]);
        $saved = $stmt->fetch();
        if (!$saved) json_response(['error' => 'Customer not found.'], 404);
        json_response(['customer' => $saved]);
    }

    if ($method === 'PUT' && $path === '/customers/profile') {
        $auth = require_customer();
        $body = read_json_body();
        $name = trim((string)($body['name'] ?? ''));
        $email = trim((string)($body['email'] ?? ''));
        $city = trim((string)($body['city'] ?? ''));
        if ($name === '' || strlen($name) > 150 || strlen($email) > 191 || strlen($city) > 120) json_response(['error' => 'Enter valid profile details.'], 400);
        $pdo->prepare('UPDATE customers SET name = ?, email = ?, city = ?, last_active_at = ? WHERE id = ? AND phone = ?')
            ->execute([$name, $email, $city, gmdate('c'), $auth['sub'], $auth['phone']]);
        $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = ? AND phone = ?');
        $stmt->execute([$auth['sub'], $auth['phone']]);
        $saved = $stmt->fetch();
        if (!$saved) json_response(['error' => 'Customer not found.'], 404);
        json_response(['customer' => ['id' => (string)$saved['id'], 'name' => (string)$saved['name'], 'phone' => (string)$saved['phone'], 'email' => (string)$saved['email'], 'city' => (string)$saved['city']]]);
    }

    if ($method === 'GET' && $path === '/bookings') {
        $phone = normalize_phone((string)($_GET['phone'] ?? ''));
        if (strlen(clean_10_digits($phone)) !== 10) json_response(['error' => 'Valid customer phone is required.'], 400);
        $stmt = $pdo->prepare('SELECT * FROM bookings WHERE customer_phone = ? ORDER BY created_at DESC');
        $stmt->execute([$phone]);
        $rows = $stmt->fetchAll();
        json_response(['bookings' => array_map('public_customer_booking', $rows)]);
    }

    if ($method === 'GET' && preg_match('#^/bookings/([^/]+)/driver-location$#', $path, $m)) {
        $phone = normalize_phone((string)($_GET['phone'] ?? ''));
        $stmt = $pdo->prepare("SELECT assigned_driver_id FROM bookings WHERE id = ? AND customer_phone = ? AND status IN ('driver_assigned', 'in_progress')");
        $stmt->execute([$m[1], $phone]); $booking = $stmt->fetch();
        if (!$booking || !$booking['assigned_driver_id']) json_response(['error' => 'Active driver location not available.'], 404);
        $stmt = $pdo->prepare('SELECT latitude, longitude, updated_at FROM driver_locations WHERE driver_id = ?');
        $stmt->execute([$booking['assigned_driver_id']]); $location = $stmt->fetch();
        if (!$location || time() - strtotime($location['updated_at']) > 120) json_response(['location' => null]);
        json_response(['location' => ['latitude' => (float)$location['latitude'], 'longitude' => (float)$location['longitude'], 'updatedAt' => $location['updated_at']]]);
    }

    if ($method === 'POST' && preg_match('#^/bookings/([^/]+)/review$#', $path, $m)) {
        $body = read_json_body(); $phone = normalize_phone((string)($body['phone'] ?? ''));
        $rating = (int)($body['rating'] ?? 0); $review = trim((string)($body['review'] ?? ''));
        if ($rating < 1 || $rating > 5 || strlen($review) > 1000) json_response(['error' => 'Choose 1–5 stars and keep the review under 1000 characters.'], 400);
        $stmt = $pdo->prepare("SELECT * FROM bookings WHERE id = ? AND customer_phone = ? AND status = 'completed' AND assigned_driver_id IS NOT NULL");
        $stmt->execute([$m[1], $phone]); $row = $stmt->fetch();
        if (!$row) json_response(['error' => 'Completed booking not found.'], 404);
        $upd = $pdo->prepare('UPDATE bookings SET review_rating = ?, review_text = ?, reviewed_at = ? WHERE id = ? AND review_rating IS NULL');
        $upd->execute([$rating, $review, gmdate('c'), $m[1]]);
        if ($upd->rowCount() !== 1) json_response(['error' => 'This ride already has a review.'], 409);
        $avg = $pdo->prepare('SELECT AVG(review_rating) FROM bookings WHERE assigned_driver_id = ? AND review_rating IS NOT NULL');
        $avg->execute([$row['assigned_driver_id']]);
        $pdo->prepare('UPDATE drivers SET rating = ? WHERE id = ?')->execute([round((float)$avg->fetchColumn(), 1), $row['assigned_driver_id']]);
        $stmt->execute([$m[1], $phone]); json_response(['booking' => map_booking($stmt->fetch())]);
    }

    if ($method === 'POST' && $path === '/bookings') {
        $body = read_json_body();
        $paymentMethod = (string)($body['paymentMethod'] ?? 'cash');
        if (!in_array($paymentMethod, ['cash', 'online'], true)) json_response(['error' => 'Choose Cash or Online payment.'], 400);
        if ($paymentMethod === 'online' && (!$onlineEnabled)) json_response(['error' => 'Online payment is not configured yet.'], 503);
        $distanceQuote = read_distance_quote((string)($body['distanceQuoteToken'] ?? ''), $body);
        if (!$distanceQuote) json_response(['error' => 'Route quote expired. Please review your route and try again.'], 400);
        $vtId = (string)($body['selectedVehicleId'] ?? '');
        $vtStmt = $pdo->prepare('SELECT * FROM vehicle_types WHERE is_active = 1 AND (id = ? OR slug = ?) LIMIT 1');
        $vtStmt->execute([$vtId, $vtId]);
        $vtRow = $vtStmt->fetch();
        if (!$vtRow) {
            json_response(['error' => 'No vehicle category available.'], 400);
        }
        $vehicle = map_vehicle_type($vtRow);
        $rawCat = strtolower(trim((string)($body['category'] ?? 'outstation')));
        $category = in_array($rawCat, ['outstation', 'local', 'airport'], true) ? $rawCat : 'outstation';
        $tripType = (string)($body['tripType'] ?? ($category === 'local' ? 'local-8hr-80km' : ($category === 'airport' ? 'to-airport' : 'one-way')));

        $distanceKm = $distanceQuote['km'];
        $estimatedHours = $distanceQuote['hours'];

        $frStmt = $pdo->prepare('SELECT * FROM fare_rules WHERE vehicle_type_id = ? AND ride_category = ? AND is_active = 1 LIMIT 1');
        $frStmt->execute([$vehicle['id'], $category]);
        $frRow = $frStmt->fetch();

        $mult = $vehicle['baseFareMultiplier'] ?: 1.0;
        $rule = $frRow ? map_fare_rule($frRow) : [
            'billingMode' => $category === 'outstation' ? 'km_and_hours' : 'hours',
            'baseFare' => $category === 'outstation' ? 0 : round(350 * $mult),
            'perKmRate' => $category === 'outstation' ? $vehicle['ratePerKm'] : 0,
            'perHourRate' => $category === 'outstation' ? 0 : ($category === 'airport' ? round(280 * $mult) : round(240 * $mult)),
            'minKm' => $category === 'outstation' ? 250 : 0,
            'minHours' => $category === 'airport' ? 2 : 4,
            'driverAllowance' => $category === 'outstation' ? 300 : 150,
            'nightCharge' => 0,
            'tollTax' => 0,
            'extraKmRate' => $vehicle['ratePerKm'],
            'extraHourRate' => round(($category === 'outstation' ? 130 : ($category === 'airport' ? 300 : 260)) * $mult),
            'gstPercent' => $category === 'outstation' ? 0 : 5,
        ];

        $tripDays = 2;
        if (!empty($body['pickupDate']) && !empty($body['returnDate'])) {
            $startDay = strtotime((string)$body['pickupDate'] . ' 00:00:00 UTC');
            $endDay = strtotime((string)$body['returnDate'] . ' 00:00:00 UTC');
            if ($startDay !== false && $endDay !== false && $endDay >= $startDay) $tripDays = max(2, (int)round(($endDay - $startDay) / 86400) + 1);
        }
        $billableKm = $category === 'outstation'
            ? ($tripType === 'round-trip' ? max($distanceKm, max(250, (int)$rule['minKm']) * $tripDays) : $distanceKm)
            : ($rule['billingMode'] === 'km_and_hours'
            ? max(max(1, $distanceKm), (int)$rule['minKm'])
            : max(0, $distanceKm));

        $pkgMinHours = max(1, (int)$rule['minHours']);
        if ($category === 'local') {
            if ($tripType === 'local-4hr-40km') $pkgMinHours = max($pkgMinHours, 4);
            elseif ($tripType === 'local-12hr-120km') $pkgMinHours = max($pkgMinHours, 12);
            else $pkgMinHours = max($pkgMinHours, 8);
        } elseif ($category === 'airport' && $tripType === 'round-trip') {
            $pkgMinHours = max($pkgMinHours * 2, 4);
        }
        $billableHours = max(max(1, $estimatedHours), $pkgMinHours);

        $baseFare = $category === 'outstation' ? 0 : (int)round((float)$rule['baseFare']);
        $distanceCharge = 0;
        $extraKmCharged = 0;
        if ($category === 'outstation' || $rule['billingMode'] === 'km_and_hours' || (float)$rule['perKmRate'] > 0) {
            $distanceCharge = (int)round($billableKm * (float)$rule['perKmRate']);
        } else {
            $includedKm = $category === 'local'
                ? ($tripType === 'local-4hr-40km' ? 40 : ($tripType === 'local-12hr-120km' ? 120 : 80))
                : ($tripType === 'round-trip' ? 80 : 40);
            if ($billableKm > $includedKm) {
                $extraKmCharged = $billableKm - $includedKm;
                $distanceCharge = (int)round($extraKmCharged * (float)($rule['extraKmRate'] ?: $vehicle['ratePerKm']));
            }
        }
        $hourlyCharge = $category === 'outstation' ? 0 : (int)round($billableHours * (float)$rule['perHourRate']);

        $allowanceMult = 1;
        if ($tripType === 'round-trip') {
            $allowanceMult = 2;
            if (!empty($body['pickupDate']) && !empty($body['returnDate'])) {
                $s = strtotime((string)$body['pickupDate'] . ' 00:00:00 UTC');
                $e = strtotime((string)$body['returnDate'] . ' 00:00:00 UTC');
                if ($s !== false && $e !== false && $e >= $s) {
                    $allowanceMult = max(2, (int)round(($e - $s) / 86400) + 1);
                }
            }
        }
        $driverAllowance = (int)round((float)$rule['driverAllowance'] * $allowanceMult);
        $pickupHour = false;
        if (preg_match('/^\s*(\d{1,2}):\d{2}\s*(AM|PM)?/i', (string)($body['pickupTime'] ?? ''), $timeMatch)) {
            $pickupHour = ((int)$timeMatch[1] % (isset($timeMatch[2]) ? 12 : 24)) + (strtoupper($timeMatch[2] ?? '') === 'PM' ? 12 : 0);
        }
        $nightCharge = $pickupHour !== false && ($pickupHour >= 23 || $pickupHour < 5) ? (int)round((float)$rule['nightCharge']) : 0;
        $tollTax = $category === 'outstation' ? (int)round((float)($rule['tollTax'] ?? 0)) : 0;

        $subtotal = $baseFare + $distanceCharge + $hourlyCharge + $driverAllowance + $nightCharge + $tollTax;
        $gstPercent = $category === 'outstation' ? 0 : (float)$rule['gstPercent'];
        $gst = (int)round($subtotal * ($gstPercent / 100));
        $grossFare = $subtotal + $gst;
        $couponCode = strtoupper(trim((string)($body['couponCode'] ?? '')));
        $discountAmount = $couponCode !== '' ? coupon_discount($pdo, $couponCode, $grossFare) : 0;
        if ($discountAmount === null) json_response(['error' => 'Coupon is invalid or expired.'], 400);
        $totalFare = $grossFare - $discountAmount;

        $verifiedCustomer = $customerAuth ?? null;
        $accountName = null;
        if ($verifiedCustomer) {
            $nameStmt = $pdo->prepare('SELECT name FROM customers WHERE id = ? AND phone = ?');
            $nameStmt->execute([$verifiedCustomer['sub'], $verifiedCustomer['phone']]);
            $accountName = $nameStmt->fetchColumn();
        }
        $customerName = $verifiedCustomer ? trim((string)$accountName) : trim((string)($body['customerName'] ?? ''));
        $digits = clean_10_digits($verifiedCustomer ? (string)$verifiedCustomer['phone'] : (string)($body['customerPhone'] ?? ''));
        $pickupCity = trim((string)($body['pickupCity'] ?? ''));
        $destCity = trim((string)($body['destinationCity'] ?? ''));
        if (!$customerName || strlen($digits) !== 10 || !$pickupCity || ($category !== 'local' && !$destCity)) {
            json_response(['error' => 'Customer name, valid 10-digit phone, pickup city, and destination for non-local rides are required.'], 400);
        }
        $customerPhone = normalize_phone($digits);
        $customerEmail = trim((string)($body['customerEmail'] ?? ''));
        $now = gmdate('c');

        $cStmt = $pdo->prepare('SELECT id FROM customers WHERE phone = ?');
        $cStmt->execute([$customerPhone]);
        $custRow = $cStmt->fetch();
        if ($custRow) {
            $customerId = (string)$custRow['id'];
            $pdo->prepare("UPDATE customers SET name = ?, email = COALESCE(NULLIF(?, ''), email), last_active_at = ? WHERE id = ?")
                ->execute([$customerName, $customerEmail, $now, $customerId]);
        } else {
            $customerId = 'CUST-' . bin2hex(random_bytes(8));
            $pdo->prepare('INSERT INTO customers (id, name, phone, email, city, created_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
                ->execute([$customerId, $customerName, $customerPhone, $customerEmail, $pickupCity, $now, $now]);
        }

        $bookingId = 'MG-' . bin2hex(random_bytes(8));
        $fareBreakdown = [
            'baseFare' => $baseFare,
            'distanceCharge' => $distanceCharge,
            'hourlyCharge' => $hourlyCharge,
            'driverAllowance' => $driverAllowance,
            'nightCharge' => $nightCharge,
            'tollTax' => $tollTax,
            'gstAmount' => $gst,
            'discountAmount' => $discountAmount,
            'couponCode' => $couponCode ?: null,
            'totalFare' => $totalFare,
            'extraKmRate' => $rule['extraKmRate'] ?: $rule['perKmRate'] ?: $vehicle['ratePerKm'],
            'extraHourRate' => $rule['extraHourRate'] ?: $rule['perHourRate'],
            'billableKm' => $billableKm,
            'billableHours' => $billableHours,
            'extraKmCharged' => $extraKmCharged,
            'billingMode' => $rule['billingMode'],
            'perKmRateApplied' => $rule['perKmRate'],
            'perHourRateApplied' => $rule['perHourRate'],
            'gstPercentApplied' => $gstPercent,
        ];

        $ins = $pdo->prepare("
            INSERT INTO bookings (
                id, created_at, category, trip_type, pickup_city, pickup_address,
                destination_city, destination_address, pickup_date, pickup_time, return_date, return_time,
                passengers, luggage, flight_number, vehicle_type_id, vehicle_json, estimated_distance_km, estimated_hours,
                fare_breakdown_json, customer_id, customer_name, customer_phone, customer_email,
                special_instructions, status, status_note, payment_method, payment_status, coupon_code, discount_amount
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $ins->execute([
            $bookingId, $now, $category, $tripType, $pickupCity,
            trim((string)($body['pickupAddress'] ?? '')),
            $destCity, trim((string)($body['destinationAddress'] ?? '')),
            (string)($body['pickupDate'] ?? gmdate('Y-m-d')), (string)($body['pickupTime'] ?? '08:00 AM'),
            $tripType === 'round-trip' ? (string)($body['returnDate'] ?? '') : null,
            $tripType === 'round-trip' ? (string)($body['returnTime'] ?? '') : null,
            max(1, (int)($body['passengers'] ?? 1)), max(0, (int)($body['luggage'] ?? 0)),
            !empty($body['flightNumber']) ? (string)$body['flightNumber'] : null,
            $vehicle['id'], json_encode($vehicle), $distanceKm, $estimatedHours, json_encode($fareBreakdown),
            $customerId, $customerName, $customerPhone, $customerEmail,
            (string)($body['specialInstructions'] ?? ''),
            $paymentMethod === 'online' ? 'pending_payment' : 'pending_driver_assignment',
            $paymentMethod === 'online' ? 'Awaiting online payment.' : 'Booking request registered! Our operations desk will manually verify route details and assign a verified driver shortly.',
            $paymentMethod,
            $paymentMethod === 'online' ? 'pending' : 'unpaid',
            $couponCode ?: null, $discountAmount,
        ]);

        $sel = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
        $sel->execute([$bookingId]);
        json_response(['booking' => map_booking($sel->fetch())], 201);
    }

    if ($method === 'POST' && preg_match('#^/bookings/([^/]+)/payment/order$#', $path, $m)) {
        $id = $m[1];
        $phone = normalize_phone((string)(read_json_body()['phone'] ?? ''));
        $select = $pdo->prepare('SELECT * FROM bookings WHERE id = ? AND customer_phone = ?');
        $select->execute([$id, $phone]);
        $row = $select->fetch();
        if (!$row) json_response(['error' => 'Booking not found.'], 404);
        if ($row['payment_method'] !== 'online' || $row['payment_status'] !== 'pending' || $row['status'] !== 'pending_payment') json_response(['error' => 'This booking is not awaiting online payment.'], 409);
        if (!$onlineEnabled) json_response(['error' => 'Online payment is not configured yet.'], 503);
        $fare = json_decode((string)$row['fare_breakdown_json'], true);
        $amount = (int)round((float)($fare['totalFare'] ?? 0) * 100);
        if ($amount < 100) json_response(['error' => 'Invalid fare for online payment.'], 400);
        $lockName = 'payment_' . substr(hash('sha256', $id), 0, 48);
        $lock = $pdo->prepare('SELECT GET_LOCK(?, 1)');
        $lock->execute([$lockName]);
        if ((int)$lock->fetchColumn() !== 1) json_response(['error' => 'Payment is being prepared. Please try again.'], 409);
        try {
            $select->execute([$id, $phone]);
            $row = $select->fetch();
            $orderId = (string)($row['razorpay_order_id'] ?? '');
            if ($orderId === '') {
                $order = razorpay_request('orders', 'POST', ['amount' => $amount, 'currency' => 'INR', 'receipt' => $id, 'notes' => ['booking_id' => $id]]);
                $orderId = (string)($order['id'] ?? '');
                if (!preg_match('/^order_[A-Za-z0-9]+$/', $orderId) || (int)($order['amount'] ?? 0) !== $amount || ($order['currency'] ?? '') !== 'INR') throw new RuntimeException('Invalid Razorpay order response.');
                $pdo->prepare("UPDATE bookings SET razorpay_order_id = ? WHERE id = ? AND razorpay_order_id IS NULL AND status = 'pending_payment'")->execute([$orderId, $id]);
            }
            $select->execute([$id, $phone]);
            $row = $select->fetch();
        } finally {
            $pdo->prepare('SELECT RELEASE_LOCK(?)')->execute([$lockName]);
        }
        json_response(['keyId' => getenv('RAZORPAY_KEY_ID'), 'orderId' => $orderId, 'amount' => $amount, 'currency' => 'INR', 'booking' => map_booking($row)]);
    }

    if ($method === 'POST' && preg_match('#^/bookings/([^/]+)/payment/verify$#', $path, $m)) {
        $id = $m[1];
        $body = read_json_body();
        $phone = normalize_phone((string)($body['phone'] ?? ''));
        $paymentId = (string)($body['paymentId'] ?? '');
        $signature = (string)($body['signature'] ?? '');
        $select = $pdo->prepare('SELECT * FROM bookings WHERE id = ? AND customer_phone = ?');
        $select->execute([$id, $phone]);
        $row = $select->fetch();
        if (!$row) json_response(['error' => 'Booking not found.'], 404);
        if ($row['payment_status'] === 'paid' && $row['razorpay_payment_id'] === $paymentId) json_response(['booking' => map_booking($row)]);
        if ($row['status'] !== 'pending_payment' || $row['payment_method'] !== 'online' || !$row['razorpay_order_id'] ||
            !preg_match('/^pay_[A-Za-z0-9]+$/', $paymentId) || !preg_match('/^[a-f0-9]{64}$/i', $signature) || !getenv('RAZORPAY_KEY_SECRET')) json_response(['error' => 'Invalid payment confirmation.'], 400);
        $expected = hash_hmac('sha256', $row['razorpay_order_id'] . '|' . $paymentId, trim((string)getenv('RAZORPAY_KEY_SECRET')));
        if (!hash_equals($expected, $signature)) json_response(['error' => 'Payment signature did not match.'], 400);
        $payment = razorpay_request('payments/' . $paymentId);
        $updated = ($payment['status'] ?? '') === 'captured' && ($payment['order_id'] ?? '') === $row['razorpay_order_id']
            ? record_captured_payment($pdo, (string)$row['razorpay_order_id'], $paymentId, (int)($payment['amount'] ?? 0), (string)($payment['currency'] ?? '')) : null;
        if (!$updated) json_response(['error' => 'Payment is not captured yet. Please check again shortly.'], 409);
        json_response(['booking' => map_booking($updated)]);
    }

    if ($method === 'POST' && preg_match('#^/bookings/([^/]+)/payment/status$#', $path, $m)) {
        $id = $m[1];
        $phone = normalize_phone((string)(read_json_body()['phone'] ?? ''));
        $select = $pdo->prepare('SELECT * FROM bookings WHERE id = ? AND customer_phone = ?');
        $select->execute([$id, $phone]);
        $row = $select->fetch();
        if (!$row) json_response(['error' => 'Booking not found.'], 404);
        if ($row['payment_method'] !== 'online' || $row['payment_status'] === 'paid' || !$row['razorpay_order_id']) json_response(['booking' => map_booking($row)]);
        $orderId = (string)$row['razorpay_order_id'];
        $result = razorpay_request('orders/' . rawurlencode($orderId) . '/payments');
        foreach (($result['items'] ?? []) as $payment) {
            if (($payment['status'] ?? '') === 'captured' && ($payment['order_id'] ?? '') === $orderId && preg_match('/^pay_[A-Za-z0-9]+$/', (string)($payment['id'] ?? ''))) {
                $updated = record_captured_payment($pdo, $orderId, (string)$payment['id'], (int)($payment['amount'] ?? 0), (string)($payment['currency'] ?? ''));
                if ($updated) json_response(['booking' => map_booking($updated)]);
            }
        }
        $select->execute([$id, $phone]);
        json_response(['booking' => map_booking($select->fetch())]);
    }

    if ($method === 'POST' && $path === '/payments/razorpay/webhook') {
        $secret = trim((string)(getenv('RAZORPAY_WEBHOOK_SECRET') ?: ''));
        if ($secret === '') json_response(['error' => 'Webhook is not configured.'], 503);
        $raw = file_get_contents('php://input') ?: '';
        $signature = (string)($_SERVER['HTTP_X_RAZORPAY_SIGNATURE'] ?? '');
        if (!preg_match('/^[a-f0-9]{64}$/i', $signature) || !hash_equals(hash_hmac('sha256', $raw, $secret), $signature)) json_response(['error' => 'Invalid webhook signature.'], 401);
        $event = json_decode($raw, true);
        if (($event['event'] ?? '') === 'payment.captured') {
            $payment = $event['payload']['payment']['entity'] ?? [];
            if (!empty($payment['id']) && !empty($payment['order_id'])) record_captured_payment($pdo, (string)$payment['order_id'], (string)$payment['id'], (int)($payment['amount'] ?? 0), (string)($payment['currency'] ?? ''));
        }
        json_response(['ok' => true]);
    }

    if ($method === 'POST' && preg_match('#^/bookings/([^/]+)/cancel$#', $path, $m)) {
        $bookingId = $m[1];
        $body = read_json_body();
        $reason = trim((string)($body['reason'] ?? 'Cancelled by customer'));
        $phone = normalize_phone((string)($body['phone'] ?? ''));
        if (strlen(clean_10_digits($phone)) !== 10) json_response(['error' => 'Booking contact phone is required.'], 400);
        $check = $pdo->prepare('SELECT customer_phone, payment_method, payment_status, razorpay_order_id FROM bookings WHERE id = ?');
        $check->execute([$bookingId]);
        $existing = $check->fetch();
        if (!$existing) json_response(['error' => 'Booking not found.'], 404);
        if ($existing['customer_phone'] !== $phone) json_response(['error' => 'Booking contact does not match.'], 403);
        if ($existing['payment_method'] === 'online') json_response(['error' => 'Please contact support to cancel an online payment booking and arrange a refund.'], 409);
        $upd = $pdo->prepare("UPDATE bookings SET status = 'cancelled', status_note = ?, assigned_driver_id = CASE WHEN status = 'driver_offered' THEN NULL ELSE assigned_driver_id END, assigned_driver_json = CASE WHEN status = 'driver_offered' THEN NULL ELSE assigned_driver_json END WHERE id = ? AND customer_phone = ? AND status IN ('pending_payment', 'pending_driver_assignment', 'driver_offered', 'driver_assigned')");
        $upd->execute(["Cancelled by customer: {$reason}", $bookingId, $phone]);
        if ($upd->rowCount() !== 1) json_response(['error' => 'This booking can no longer be cancelled.'], 409);
        $sel = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
        $sel->execute([$bookingId]);
        json_response(['booking' => map_booking($sel->fetch())]);
    }

    // -----------------------------------------------------------------------
    // ADMIN AUTH
    // -----------------------------------------------------------------------
    if ($method === 'GET' && $path === '/admin/status') {
        $envPass = trim((string)(getenv('ADMIN_PASSCODE') ?: ''));
        $envConfigured = $envPass !== '';
        $cnt = (int)$pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
        json_response([
            'needsBootstrap' => !$envConfigured && $cnt === 0,
            'envPasscodeConfigured' => $envConfigured,
            'hasAdminUser' => $cnt > 0,
        ]);
    }

    if ($method === 'POST' && $path === '/admin/bootstrap') {
        $envPass = trim((string)(getenv('ADMIN_PASSCODE') ?: ''));
        $cnt = (int)$pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
        if ($envPass !== '' || $cnt > 0) {
            json_response(['error' => 'Admin account has already been claimed or configured.'], 403);
        }
        $body = read_json_body();
        $name = trim((string)($body['name'] ?? 'Operations Admin'));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        if (!$email || !str_contains($email, '@') || strlen($password) < 6) {
            json_response(['error' => 'Please provide a valid admin email and a password of at least 6 characters.'], 400);
        }
        $id = 'ADM-' . strtoupper(bin2hex(random_bytes(4)));
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $pdo->prepare('INSERT INTO admin_users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([$id, $email, $name, $hash, gmdate('c')]);
        $token = sign_admin_token(['sub' => $id, 'email' => $email, 'name' => $name, 'role' => 'admin']);
        json_response(['token' => $token, 'admin' => ['id' => $id, 'email' => $email, 'name' => $name]], 201);
    }

    if ($method === 'POST' && $path === '/admin/login') {
        $body = read_json_body();
        $email = strtolower(trim((string)($body['email'] ?? 'admin@maarigadi.in')));
        $password = (string)($body['password'] ?? '');
        if (!$password) {
            json_response(['error' => 'Password / passcode is required.'], 400);
        }
        $envPass = trim((string)(getenv('ADMIN_PASSCODE') ?: ''));
        if ($envPass !== '') {
            if (hash_equals(hash('sha256', $password), hash('sha256', $envPass))) {
                $token = sign_admin_token(['sub' => 'ADM-ENV', 'email' => $email, 'name' => 'Operations Admin', 'role' => 'admin']);
                json_response(['token' => $token, 'admin' => ['id' => 'ADM-ENV', 'email' => $email, 'name' => 'Operations Admin']]);
            }
            json_response(['error' => 'Invalid admin passcode.'], 401);
        }
        $stmt = $pdo->prepare('SELECT * FROM admin_users WHERE email = ?');
        $stmt->execute([$email]);
        $row = $stmt->fetch();
        if (!$row || !password_verify($password, (string)$row['password_hash'])) {
            json_response(['error' => 'Invalid admin email or password.'], 401);
        }
        $admin = ['id' => (string)$row['id'], 'email' => (string)$row['email'], 'name' => (string)$row['name']];
        $token = sign_admin_token(['sub' => $admin['id'], 'email' => $admin['email'], 'name' => $admin['name'], 'role' => 'admin']);
        json_response(['token' => $token, 'admin' => $admin]);
    }

    if ($method === 'GET' && $path === '/admin/me') {
        $admin = require_admin();
        json_response(['admin' => $admin]);
    }

    // -----------------------------------------------------------------------
    // PROTECTED ADMIN ROUTES
    // -----------------------------------------------------------------------
    if (str_starts_with($path, '/admin/')) {
        require_admin();

        if ($method === 'GET' && $path === '/admin/whatsapp/config') {
            json_response(['configured' => whatsapp_configured(), 'otpRequired' => whatsapp_otp_enabled(), 'templates' => [
                'otp' => whatsapp_template_name('otp') !== '',
                'rideConfirmed' => whatsapp_template_name('ride_confirmed') !== '',
                'rideCompleted' => whatsapp_template_name('ride_completed') !== '',
                'adminMessage' => whatsapp_template_name('admin_message') !== '',
            ]]);
        }
        if ($method === 'POST' && $path === '/admin/whatsapp/messages') {
            $body = read_json_body();
            $recipientType = (string)($body['recipientType'] ?? '');
            $id = (string)($body['recipientId'] ?? '');
            $message = trim((string)($body['message'] ?? ''));
            if (!in_array($recipientType, ['driver', 'customer'], true) || $id === '' || $message === '' || strlen($message) > 2000) json_response(['error' => 'Choose one driver or customer and enter a message up to 500 characters.'], 400);
            $stmt = $recipientType === 'driver'
                ? $pdo->prepare('SELECT full_name AS name, mobile AS phone FROM drivers WHERE id = ?')
                : $pdo->prepare('SELECT name, phone FROM customers WHERE id = ?');
            $stmt->execute([$id]);
            $recipient = $stmt->fetch();
            if (!$recipient) json_response(['error' => 'Recipient not found.'], 404);
            if (!whatsapp_has_consent($pdo, $recipientType, (string)$recipient['phone'])) json_response(['error' => 'Recipient has not opted in to WhatsApp updates.'], 409);
            try { $sent = whatsapp_send_template((string)$recipient['phone'], 'admin_message', [(string)$recipient['name'], $message]); }
            catch (Throwable $e) { error_log('MaariGadi admin WhatsApp error: ' . $e->getMessage()); json_response(['error' => 'Meta did not accept the message. Check WhatsApp setup and template approval.'], 503); }
            json_response($sent);
        }

        if ($method === 'GET' && $path === '/admin/stats') {
            json_response(['stats' => [
                'driversTotal' => (int)$pdo->query('SELECT COUNT(*) FROM drivers')->fetchColumn(),
                'driversPending' => (int)$pdo->query("SELECT COUNT(*) FROM drivers WHERE approval_status = 'pending'")->fetchColumn(),
                'driversApproved' => (int)$pdo->query("SELECT COUNT(*) FROM drivers WHERE approval_status = 'approved'")->fetchColumn(),
                'driversDeclined' => (int)$pdo->query("SELECT COUNT(*) FROM drivers WHERE approval_status = 'declined'")->fetchColumn(),
                'citiesTotal' => (int)$pdo->query('SELECT COUNT(*) FROM cities')->fetchColumn(),
                'vehicleTypesTotal' => (int)$pdo->query('SELECT COUNT(*) FROM vehicle_types')->fetchColumn(),
                'vehiclesTotal' => (int)$pdo->query('SELECT COUNT(*) FROM vehicles')->fetchColumn(),
                'customersTotal' => (int)$pdo->query('SELECT COUNT(*) FROM customers')->fetchColumn(),
                'bookingsTotal' => (int)$pdo->query('SELECT COUNT(*) FROM bookings')->fetchColumn(),
                'bookingsPending' => (int)$pdo->query("SELECT COUNT(*) FROM bookings WHERE status = 'pending_driver_assignment'")->fetchColumn(),
            ]]);
        }

        // Drivers CRUD + Approve/Decline
        if ($method === 'GET' && preg_match('#^/admin/drivers/([^/]+)/documents/([^/]+)$#', $path, $m)) send_driver_document($m[1], $m[2]);
        if ($method === 'GET' && $path === '/admin/drivers') {
            ensure_driver_documents_table();
            $status = (string)($_GET['status'] ?? '');
            $q = strtolower(trim((string)($_GET['q'] ?? '')));
            if (in_array($status, ['pending', 'approved', 'declined', 'blocked'], true)) {
                $stmt = $pdo->prepare('SELECT * FROM drivers WHERE approval_status = ? ORDER BY applied_at DESC');
                $stmt->execute([$status]);
                $rows = $stmt->fetchAll();
            } else {
                $rows = $pdo->query('SELECT * FROM drivers ORDER BY applied_at DESC')->fetchAll();
            }
            $drivers = array_map('map_driver', $rows);
            if ($q !== '') {
                $drivers = array_values(array_filter($drivers, fn($d) =>
                    str_contains(strtolower($d['fullName']), $q) ||
                    str_contains($d['mobile'], $q) ||
                    str_contains(strtolower($d['dlNumber']), $q) ||
                    str_contains(strtolower($d['vehicleRegNumber']), $q) ||
                    str_contains(strtolower($d['city']), $q)
                ));
            }
            json_response(['drivers' => $drivers]);
        }

        if ($method === 'POST' && $path === '/admin/drivers') {
            $body = read_json_body();
            $documents = array_key_exists('documents', $body) ? decode_driver_documents($body['documents']) : [];
            if (array_key_exists('documents', $body)) foreach (REQUIRED_DRIVER_DOCUMENTS as $kind) {
                if (!isset($documents[$kind])) json_response(['error' => 'Driver photo, driving licence, Aadhaar, RC and insurance files are required.'], 400);
            }
            $fullName = trim((string)($body['fullName'] ?? ''));
            $mobile = clean_10_digits((string)($body['mobile'] ?? ''));
            $password = (string)($body['password'] ?? '');
            $dlNumber = strtoupper(trim((string)($body['dlNumber'] ?? '')));
            $vehicleRegNumber = strtoupper(trim((string)($body['vehicleRegNumber'] ?? '')));
            if (!$fullName || strlen($mobile) !== 10 || strlen($password) < 6 || !$dlNumber || !$vehicleRegNumber) {
                json_response(['error' => 'Name, 10-digit mobile, 6+ char password, DL number, and vehicle reg number are required.'], 400);
            }
            ensure_driver_documents_table();
            $chk = $pdo->prepare('SELECT id FROM drivers WHERE mobile = ?');
            $chk->execute([$mobile]);
            if ($chk->fetch()) {
                json_response(['error' => 'Driver mobile number already registered.'], 409);
            }
            $id = 'DRV-' . bin2hex(random_bytes(8));
            $city = trim((string)($body['city'] ?? ''));
            $requestedStatus = (string)($body['approvalStatus'] ?? 'pending');
            $approvalStatus = $requestedStatus === 'approved' && count(array_intersect(REQUIRED_DRIVER_DOCUMENTS, array_keys($documents))) === count(REQUIRED_DRIVER_DOCUMENTS)
                ? 'approved' : (in_array($requestedStatus, ['pending', 'declined'], true) ? $requestedStatus : 'pending');
            $now = gmdate('c');
            $pdo->beginTransaction();
            try {
                $pdo->prepare("
                    INSERT INTO drivers (
                        id, full_name, mobile, email, password_hash, dl_number, vehicle_category,
                        vehicle_reg_number, city, address, experience_years, rating, badge_number,
                        documents_json, approval_status, status_note, is_available, applied_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
                ")->execute([
                    $id, $fullName, $mobile, trim((string)($body['email'] ?? '')), password_hash($password, PASSWORD_DEFAULT),
                    $dlNumber, strtolower(trim((string)($body['vehicleCategory'] ?? 'sedan'))), $vehicleRegNumber,
                    $city, trim((string)($body['address'] ?? "{$city} Fleet Hub")),
                    max(0, min(60, (int)($body['experienceYears'] ?? 2))),
                    trim((string)($body['badgeNumber'] ?? 'CH-' . strtoupper(substr($city, 0, 2)) . '-' . random_int(1000, 9999))),
                    json_encode(array_replace(array_fill_keys(DRIVER_DOCUMENT_KINDS, false), array_fill_keys(array_keys($documents), true))),
                    $approvalStatus,
                    (string)($body['statusNote'] ?? 'Created by Admin.'),
                    $approvalStatus === 'approved' ? 1 : 0,
                    $now, $now,
                ]);
                $saveDoc = $pdo->prepare('INSERT INTO driver_documents (driver_id, kind, mime, content, uploaded_at) VALUES (?, ?, ?, ?, ?)');
                foreach ($documents as $kind => $doc) $saveDoc->execute([$id, $kind, $doc['mime'], $doc['bytes'], $now]);
                $sel = $pdo->prepare('SELECT * FROM drivers WHERE id = ?');
                $sel->execute([$id]);
                $driver = map_driver($sel->fetch());
                $pdo->commit();
                json_response(['driver' => $driver], 201);
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
        }

        if ($method === 'PATCH' && preg_match('#^/admin/drivers/([^/]+)/status$#', $path, $m)) {
            $id = $m[1];
            $stmt = $pdo->prepare('SELECT * FROM drivers WHERE id = ?');
            $stmt->execute([$id]);
            $existing = $stmt->fetch();
            if (!$existing) {
                json_response(['error' => 'Driver not found.'], 404);
            }
            $body = read_json_body();
            $status = (string)($body['approvalStatus'] ?? '');
            if (!in_array($status, ['pending', 'approved', 'declined', 'blocked'], true)) {
                json_response(['error' => 'Invalid driver status.'], 400);
            }
            if ($status === 'blocked') {
                $active = $pdo->prepare("SELECT 1 FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_offered', 'driver_assigned', 'in_progress') LIMIT 1");
                $active->execute([$id]);
                if ($active->fetchColumn()) json_response(['error' => 'Reassign or finish the active ride before blocking this driver.'], 409);
            }
            if ($status === 'approved' && !has_required_documents($id)) json_response(['error' => 'Driver must upload photo, licence, Aadhaar, RC and insurance before approval.'], 409);
            $note = trim((string)($body['statusNote'] ?? "Status updated to {$status} by Admin."));
            $badge = (string)($existing['badge_number'] ?? '');
            if ($status === 'approved' && ($badge === '' || $badge === 'PENDING-AUDIT')) {
                $badge = 'CH-' . strtoupper(substr((string)$existing['city'], 0, 2)) . '-' . random_int(1000, 9999);
            }
            $pdo->prepare('UPDATE drivers SET approval_status = ?, status_note = ?, is_available = ?, badge_number = ?, updated_at = ? WHERE id = ?')
                ->execute([$status, $note, $status === 'approved' ? 1 : 0, $badge, gmdate('c'), $id]);
            $stmt->execute([$id]);
            json_response(['driver' => map_driver($stmt->fetch())]);
        }

        if (preg_match('#^/admin/drivers/([^/]+)$#', $path, $m)) {
            $id = $m[1];
            if ($method === 'GET') {
                $stmt = $pdo->prepare('SELECT * FROM drivers WHERE id = ?');
                $stmt->execute([$id]);
                $row = $stmt->fetch();
                if (!$row) json_response(['error' => 'Driver not found.'], 404);
                json_response(['driver' => map_driver($row)]);
            }
            if ($method === 'PUT') {
                $stmt = $pdo->prepare('SELECT * FROM drivers WHERE id = ?');
                $stmt->execute([$id]);
                $ex = $stmt->fetch();
                if (!$ex) json_response(['error' => 'Driver not found.'], 404);
                $body = read_json_body();
                $newStatus = in_array($body['approvalStatus'] ?? '', ['pending', 'approved', 'declined', 'blocked'], true) ? $body['approvalStatus'] : $ex['approval_status'];
                if ($newStatus === 'approved' && !has_required_documents($id)) json_response(['error' => 'Driver must upload photo, licence, Aadhaar, RC and insurance before approval.'], 409);
                if ($newStatus === 'blocked') { $active = $pdo->prepare("SELECT 1 FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_offered', 'driver_assigned', 'in_progress') LIMIT 1"); $active->execute([$id]); if ($active->fetchColumn()) json_response(['error' => 'Reassign or finish the active ride before blocking this driver.'], 409); }
                $newAvailable = $newStatus === 'approved' ? (isset($body['isAvailable']) ? ($body['isAvailable'] ? 1 : 0) : ($ex['approval_status'] === 'approved' ? (int)$ex['is_available'] : 1)) : 0;
                $hash = !empty($body['password']) && strlen((string)$body['password']) >= 6
                    ? password_hash((string)$body['password'], PASSWORD_DEFAULT) : (string)$ex['password_hash'];
                $pdo->prepare("
                    UPDATE drivers SET full_name = ?, mobile = ?, email = ?, password_hash = ?, dl_number = ?,
                    vehicle_category = ?, vehicle_reg_number = ?, city = ?, address = ?, experience_years = ?,
                    rating = ?, badge_number = ?, approval_status = ?, status_note = ?, is_available = ?, updated_at = ?
                    WHERE id = ?
                ")->execute([
                    trim((string)($body['fullName'] ?? $ex['full_name'])),
                    clean_10_digits((string)($body['mobile'] ?? $ex['mobile'])),
                    trim((string)($body['email'] ?? $ex['email'])),
                    $hash,
                    strtoupper(trim((string)($body['dlNumber'] ?? $ex['dl_number']))),
                    strtolower(trim((string)($body['vehicleCategory'] ?? $ex['vehicle_category']))),
                    strtoupper(trim((string)($body['vehicleRegNumber'] ?? $ex['vehicle_reg_number']))),
                    trim((string)($body['city'] ?? $ex['city'])),
                    trim((string)($body['address'] ?? $ex['address'])),
                    (int)($body['experienceYears'] ?? $ex['experience_years']),
                    (float)($body['rating'] ?? $ex['rating']),
                    trim((string)($body['badgeNumber'] ?? $ex['badge_number'])),
                    $newStatus,
                    (string)($body['statusNote'] ?? $ex['status_note']),
                    $newAvailable,
                    gmdate('c'), $id,
                ]);
                $stmt->execute([$id]);
                json_response(['driver' => map_driver($stmt->fetch())]);
            }
            if ($method === 'DELETE') {
                $pdo->prepare('UPDATE vehicles SET driver_id = NULL WHERE driver_id = ?')->execute([$id]);
                $del = $pdo->prepare('DELETE FROM drivers WHERE id = ?');
                $del->execute([$id]);
                if ($del->rowCount() === 0) json_response(['error' => 'Driver not found.'], 404);
                json_response(['ok' => true]);
            }
        }

        // Cities CRUD
        if ($method === 'GET' && $path === '/admin/cities') {
            $rows = $pdo->query('SELECT * FROM cities ORDER BY name ASC')->fetchAll();
            json_response(['cities' => array_map('map_city', $rows)]);
        }
        if ($method === 'POST' && $path === '/admin/cities') {
            $body = read_json_body();
            $name = trim((string)($body['name'] ?? ''));
            $state = trim((string)($body['state'] ?? ''));
            if (!$name || !$state) json_response(['error' => 'City name and state are required.'], 400);
            $id = 'city_' . bin2hex(random_bytes(3));
            $pdo->prepare('INSERT INTO cities (id, name, state, airport, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?)')
                ->execute([$id, $name, $state, trim((string)($body['airport'] ?? '')), !isset($body['isActive']) || $body['isActive'] ? 1 : 0, gmdate('c')]);
            $sel = $pdo->prepare('SELECT * FROM cities WHERE id = ?');
            $sel->execute([$id]);
            json_response(['city' => map_city($sel->fetch())], 201);
        }
        if (preg_match('#^/admin/cities/([^/]+)$#', $path, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $stmt = $pdo->prepare('SELECT * FROM cities WHERE id = ?');
                $stmt->execute([$id]);
                $ex = $stmt->fetch();
                if (!$ex) json_response(['error' => 'City not found.'], 404);
                $body = read_json_body();
                $pdo->prepare('UPDATE cities SET name = ?, state = ?, airport = ?, is_active = ? WHERE id = ?')
                    ->execute([
                        trim((string)($body['name'] ?? $ex['name'])),
                        trim((string)($body['state'] ?? $ex['state'])),
                        trim((string)($body['airport'] ?? $ex['airport'])),
                        isset($body['isActive']) ? ($body['isActive'] ? 1 : 0) : (int)$ex['is_active'],
                        $id,
                    ]);
                $stmt->execute([$id]);
                json_response(['city' => map_city($stmt->fetch())]);
            }
            if ($method === 'DELETE') {
                $del = $pdo->prepare('DELETE FROM cities WHERE id = ?');
                $del->execute([$id]);
                if ($del->rowCount() === 0) json_response(['error' => 'City not found.'], 404);
                json_response(['ok' => true]);
            }
        }

        // Vehicle Types CRUD
        if ($method === 'GET' && $path === '/admin/vehicle-types') {
            $rows = $pdo->query('SELECT * FROM vehicle_types ORDER BY rate_per_km ASC')->fetchAll();
            json_response(['vehicleTypes' => array_map('map_vehicle_type', $rows)]);
        }
        if ($method === 'POST' && $path === '/admin/vehicle-types') {
            $body = read_json_body();
            $name = trim((string)($body['name'] ?? ''));
            $slug = trim((string)($body['slug'] ?? strtolower(preg_replace('/[^a-z0-9]+/i', '-', $name))));
            $models = trim((string)($body['models'] ?? ''));
            if (!$name || !$slug || !$models) json_response(['error' => 'Vehicle type name, slug, and sample models are required.'], 400);
            $id = 'veh_' . $slug . '_' . bin2hex(random_bytes(2));
            $features = is_array($body['features'] ?? null) ? $body['features'] : ['Clean & sanitized cabin', 'Experienced highway chauffeur'];
            $vtRate = (float)($body['ratePerKm'] ?? 12);
            $vtMult = (float)($body['baseFareMultiplier'] ?? 1.0);
            $nowVt = gmdate('c');
            $pdo->prepare('INSERT INTO vehicle_types (id, slug, name, tagline, models, seating_capacity, luggage_capacity, ac, rate_per_km, base_fare_multiplier, image, features_json, recommended_for, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
                ->execute([
                    $id, $slug, $name, trim((string)($body['tagline'] ?? 'Clean commercial taxi')), $models,
                    max(1, (int)($body['seatingCapacity'] ?? 4)), max(0, (int)($body['luggageCapacity'] ?? 2)),
                    !isset($body['ac']) || $body['ac'] ? 1 : 0, $vtRate,
                    $vtMult, trim((string)($body['image'] ?? '/src/assets/images/vehicle_sedan_1793900363262.jpg')),
                    json_encode($features), trim((string)($body['recommendedFor'] ?? 'Intercity & Airport rides')),
                    !isset($body['isActive']) || $body['isActive'] ? 1 : 0, $nowVt,
                ]);
            seed_fare_rules_for_vehicle_type($pdo, $id, $vtRate, $vtMult, $nowVt);
            $sel = $pdo->prepare('SELECT * FROM vehicle_types WHERE id = ?');
            $sel->execute([$id]);
            json_response(['vehicleType' => map_vehicle_type($sel->fetch())], 201);
        }
        if (preg_match('#^/admin/vehicle-types/([^/]+)$#', $path, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $stmt = $pdo->prepare('SELECT * FROM vehicle_types WHERE id = ?');
                $stmt->execute([$id]);
                $ex = $stmt->fetch();
                if (!$ex) json_response(['error' => 'Vehicle type not found.'], 404);
                $body = read_json_body();
                $pdo->prepare('UPDATE vehicle_types SET slug = ?, name = ?, tagline = ?, models = ?, seating_capacity = ?, luggage_capacity = ?, ac = ?, rate_per_km = ?, base_fare_multiplier = ?, image = ?, features_json = ?, recommended_for = ?, is_active = ? WHERE id = ?')
                    ->execute([
                        trim((string)($body['slug'] ?? $ex['slug'])),
                        trim((string)($body['name'] ?? $ex['name'])),
                        trim((string)($body['tagline'] ?? $ex['tagline'])),
                        trim((string)($body['models'] ?? $ex['models'])),
                        (int)($body['seatingCapacity'] ?? $ex['seating_capacity']),
                        (int)($body['luggageCapacity'] ?? $ex['luggage_capacity']),
                        isset($body['ac']) ? ($body['ac'] ? 1 : 0) : (int)$ex['ac'],
                        (float)($body['ratePerKm'] ?? $ex['rate_per_km']),
                        (float)($body['baseFareMultiplier'] ?? $ex['base_fare_multiplier']),
                        trim((string)($body['image'] ?? $ex['image'])),
                        is_array($body['features'] ?? null) ? json_encode($body['features']) : (string)$ex['features_json'],
                        trim((string)($body['recommendedFor'] ?? $ex['recommended_for'])),
                        isset($body['isActive']) ? ($body['isActive'] ? 1 : 0) : (int)$ex['is_active'],
                        $id,
                    ]);
                $stmt->execute([$id]);
                json_response(['vehicleType' => map_vehicle_type($stmt->fetch())]);
            }
            if ($method === 'DELETE') {
                $pdo->prepare('DELETE FROM fare_rules WHERE vehicle_type_id = ?')->execute([$id]);
                $del = $pdo->prepare('DELETE FROM vehicle_types WHERE id = ?');
                $del->execute([$id]);
                if ($del->rowCount() === 0) json_response(['error' => 'Vehicle type not found.'], 404);
                json_response(['ok' => true]);
            }
        }

        if ($method === 'GET' && $path === '/admin/coupons') {
            $rows = $pdo->query('SELECT * FROM coupons ORDER BY created_at DESC')->fetchAll();
            json_response(['coupons' => array_map(static fn($r) => ['code' => (string)$r['code'], 'discountType' => (string)$r['discount_type'], 'discountValue' => (float)$r['discount_value'], 'maxDiscount' => (float)$r['max_discount'], 'expiresAt' => $r['expires_at'] ?? '', 'isActive' => (bool)$r['is_active']], $rows)]);
        }
        if ($method === 'POST' && $path === '/admin/coupons') {
            $body = read_json_body(); $code = strtoupper(trim((string)($body['code'] ?? ''))); $type = (string)($body['discountType'] ?? ''); $value = (float)($body['discountValue'] ?? 0); $cap = (float)($body['maxDiscount'] ?? 0); $expiry = trim((string)($body['expiresAt'] ?? ''));
            if (!preg_match('/^[A-Z0-9_-]{3,24}$/', $code) || !in_array($type, ['fixed', 'percent'], true) || $value <= 0 || ($type === 'percent' && $value > 100) || $cap < 0 || ($expiry && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $expiry))) json_response(['error' => 'Check coupon code, discount and expiry.'], 400);
            try { $pdo->prepare('INSERT INTO coupons (code, discount_type, discount_value, max_discount, expires_at, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)')->execute([$code, $type, $value, $cap, $expiry ?: null, gmdate('c')]); }
            catch (PDOException $e) { json_response(['error' => 'Coupon code already exists.'], 409); }
            json_response(['ok' => true], 201);
        }
        if ($method === 'PATCH' && preg_match('#^/admin/coupons/([^/]+)$#', $path, $m)) {
            $body = read_json_body();
            if (!isset($body['isActive']) || !is_bool($body['isActive'])) json_response(['error' => 'isActive must be boolean.'], 400);
            $stmt = $pdo->prepare('UPDATE coupons SET is_active = ? WHERE code = ?'); $stmt->execute([$body['isActive'] ? 1 : 0, strtoupper($m[1])]);
            if (!$stmt->rowCount()) json_response(['error' => 'Coupon not found or already in this state.'], 404);
            json_response(['ok' => true]);
        }

        // Fare Calculation Configuration CRUD
        if ($method === 'GET' && $path === '/admin/fare-rules') {
            $rows = $pdo->query('SELECT fr.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_slug FROM fare_rules fr LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id ORDER BY fr.ride_category ASC, vt.rate_per_km ASC')->fetchAll();
            json_response(['fareRules' => array_map('map_fare_rule', $rows)]);
        }
        if ($method === 'POST' && $path === '/admin/fare-rules') {
            $body = read_json_body();
            $vtId = trim((string)($body['vehicleTypeId'] ?? ''));
            $rideCat = strtolower(trim((string)($body['rideCategory'] ?? '')));
            $billingMode = strtolower(trim((string)($body['billingMode'] ?? ($rideCat === 'outstation' ? 'km_and_hours' : 'hours'))));
            if (!$vtId || !in_array($rideCat, ['outstation', 'local', 'airport'], true)) {
                json_response(['error' => 'Valid vehicleTypeId and rideCategory are required.'], 400);
            }
            if (!in_array($billingMode, ['km_and_hours', 'hours'], true)) {
                json_response(['error' => 'billingMode must be km_and_hours or hours.'], 400);
            }
            $chkVt = $pdo->prepare('SELECT id FROM vehicle_types WHERE id = ?');
            $chkVt->execute([$vtId]);
            if (!$chkVt->fetch()) json_response(['error' => 'Vehicle type not found.'], 404);

            $baseFare = max(0, (float)($body['baseFare'] ?? 0));
            $perKm = max(0, (float)($body['perKmRate'] ?? 0));
            $perHr = max(0, (float)($body['perHourRate'] ?? 0));
            $minKm = max(0, (int)($body['minKm'] ?? 0));
            $minHrs = max(1, min(720, (int)($body['minHours'] ?? 1)));
            $drvAllow = max(0, (float)($body['driverAllowance'] ?? 0));
            $night = max(0, (float)($body['nightCharge'] ?? 0));
            $toll = max(0, (float)($body['tollTax'] ?? 0));
            $extraKm = max(0, (float)($body['extraKmRate'] ?? $perKm));
            $extraHr = max(0, (float)($body['extraHourRate'] ?? $perHr));
            $gst = max(0, min(50, (float)($body['gstPercent'] ?? 5)));
            $isActive = !isset($body['isActive']) || $body['isActive'] ? 1 : 0;
            $now = gmdate('c');

            $chk = $pdo->prepare('SELECT id FROM fare_rules WHERE vehicle_type_id = ? AND ride_category = ?');
            $chk->execute([$vtId, $rideCat]);
            $ex = $chk->fetch();
            $ruleId = $ex ? (string)$ex['id'] : "rule_{$vtId}_{$rideCat}";

            if ($ex) {
                $pdo->prepare('UPDATE fare_rules SET billing_mode = ?, base_fare = ?, per_km_rate = ?, per_hour_rate = ?, min_km = ?, min_hours = ?, driver_allowance = ?, night_charge = ?, toll_tax = ?, extra_km_rate = ?, extra_hour_rate = ?, gst_percent = ?, is_active = ?, updated_at = ? WHERE id = ?')
                    ->execute([$billingMode, $baseFare, $perKm, $perHr, $minKm, $minHrs, $drvAllow, $night, $toll, $extraKm, $extraHr, $gst, $isActive, $now, $ruleId]);
            } else {
                $pdo->prepare('INSERT INTO fare_rules (id, vehicle_type_id, ride_category, billing_mode, base_fare, per_km_rate, per_hour_rate, min_km, min_hours, driver_allowance, night_charge, toll_tax, extra_km_rate, extra_hour_rate, gst_percent, is_active, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
                    ->execute([$ruleId, $vtId, $rideCat, $billingMode, $baseFare, $perKm, $perHr, $minKm, $minHrs, $drvAllow, $night, $toll, $extraKm, $extraHr, $gst, $isActive, $now]);
            }
            $sel = $pdo->prepare('SELECT fr.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_slug FROM fare_rules fr LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id WHERE fr.id = ?');
            $sel->execute([$ruleId]);
            json_response(['fareRule' => map_fare_rule($sel->fetch())], $ex ? 200 : 201);
        }
        if (preg_match('#^/admin/fare-rules/([^/]+)$#', $path, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $stmt = $pdo->prepare('SELECT * FROM fare_rules WHERE id = ?');
                $stmt->execute([$id]);
                $ex = $stmt->fetch();
                if (!$ex) json_response(['error' => 'Fare rule not found.'], 404);
                $body = read_json_body();
                $billingMode = in_array($body['billingMode'] ?? '', ['km_and_hours', 'hours'], true) ? $body['billingMode'] : $ex['billing_mode'];
                $pdo->prepare('UPDATE fare_rules SET billing_mode = ?, base_fare = ?, per_km_rate = ?, per_hour_rate = ?, min_km = ?, min_hours = ?, driver_allowance = ?, night_charge = ?, toll_tax = ?, extra_km_rate = ?, extra_hour_rate = ?, gst_percent = ?, is_active = ?, updated_at = ? WHERE id = ?')
                    ->execute([
                        $billingMode,
                        max(0, (float)($body['baseFare'] ?? $ex['base_fare'])),
                        max(0, (float)($body['perKmRate'] ?? $ex['per_km_rate'])),
                        max(0, (float)($body['perHourRate'] ?? $ex['per_hour_rate'])),
                        max(0, (int)($body['minKm'] ?? $ex['min_km'])),
                        max(1, min(720, (int)($body['minHours'] ?? $ex['min_hours']))),
                        max(0, (float)($body['driverAllowance'] ?? $ex['driver_allowance'])),
                        max(0, (float)($body['nightCharge'] ?? $ex['night_charge'])),
                        max(0, (float)($body['tollTax'] ?? $ex['toll_tax'])),
                        max(0, (float)($body['extraKmRate'] ?? $ex['extra_km_rate'])),
                        max(0, (float)($body['extraHourRate'] ?? $ex['extra_hour_rate'])),
                        max(0, min(50, (float)($body['gstPercent'] ?? $ex['gst_percent']))),
                        isset($body['isActive']) ? ($body['isActive'] ? 1 : 0) : (int)$ex['is_active'],
                        gmdate('c'),
                        $id,
                    ]);
                $sel = $pdo->prepare('SELECT fr.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_slug FROM fare_rules fr LEFT JOIN vehicle_types vt ON fr.vehicle_type_id = vt.id WHERE fr.id = ?');
                $sel->execute([$id]);
                json_response(['fareRule' => map_fare_rule($sel->fetch())]);
            }
            if ($method === 'DELETE') {
                $del = $pdo->prepare('DELETE FROM fare_rules WHERE id = ?');
                $del->execute([$id]);
                if ($del->rowCount() === 0) json_response(['error' => 'Fare rule not found.'], 404);
                json_response(['ok' => true]);
            }
        }

        // Fleet Vehicles CRUD
        if ($method === 'GET' && $path === '/admin/vehicles') {
            $rows = $pdo->query('SELECT v.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_category, d.full_name AS driver_name FROM vehicles v LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id LEFT JOIN drivers d ON v.driver_id = d.id ORDER BY v.created_at DESC')->fetchAll();
            json_response(['vehicles' => array_map('map_fleet_vehicle', $rows)]);
        }
        if ($method === 'POST' && $path === '/admin/vehicles') {
            $body = read_json_body();
            $vtId = trim((string)($body['vehicleTypeId'] ?? ''));
            $reg = strtoupper(trim((string)($body['regNumber'] ?? '')));
            $model = trim((string)($body['modelName'] ?? ''));
            if (!$vtId || !$reg || !$model) json_response(['error' => 'Vehicle type, registration number, and model name are required.'], 400);
            $id = 'cab_' . bin2hex(random_bytes(3));
            $pdo->prepare('INSERT INTO vehicles (id, vehicle_type_id, reg_number, model_name, color, city_name, driver_id, fuel_type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
                ->execute([
                    $id, $vtId, $reg, $model, trim((string)($body['color'] ?? '')), trim((string)($body['cityName'] ?? '')),
                    !empty($body['driverId']) ? (string)$body['driverId'] : null,
                    trim((string)($body['fuelType'] ?? 'Petrol/CNG')),
                    in_array($body['status'] ?? '', ['active', 'maintenance', 'inactive'], true) ? $body['status'] : 'active',
                    gmdate('c'),
                ]);
            $sel = $pdo->prepare('SELECT v.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_category, d.full_name AS driver_name FROM vehicles v LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id LEFT JOIN drivers d ON v.driver_id = d.id WHERE v.id = ?');
            $sel->execute([$id]);
            json_response(['vehicle' => map_fleet_vehicle($sel->fetch())], 201);
        }
        if (preg_match('#^/admin/vehicles/([^/]+)$#', $path, $m)) {
            $id = $m[1];
            if ($method === 'PUT') {
                $stmt = $pdo->prepare('SELECT * FROM vehicles WHERE id = ?');
                $stmt->execute([$id]);
                $ex = $stmt->fetch();
                if (!$ex) json_response(['error' => 'Vehicle not found.'], 404);
                $body = read_json_body();
                $pdo->prepare('UPDATE vehicles SET vehicle_type_id = ?, reg_number = ?, model_name = ?, color = ?, city_name = ?, driver_id = ?, fuel_type = ?, status = ? WHERE id = ?')
                    ->execute([
                        trim((string)($body['vehicleTypeId'] ?? $ex['vehicle_type_id'])),
                        strtoupper(trim((string)($body['regNumber'] ?? $ex['reg_number']))),
                        trim((string)($body['modelName'] ?? $ex['model_name'])),
                        trim((string)($body['color'] ?? $ex['color'])),
                        trim((string)($body['cityName'] ?? $ex['city_name'])),
                        array_key_exists('driverId', $body) ? ($body['driverId'] ?: null) : $ex['driver_id'],
                        trim((string)($body['fuelType'] ?? $ex['fuel_type'])),
                        in_array($body['status'] ?? '', ['active', 'maintenance', 'inactive'], true) ? $body['status'] : $ex['status'],
                        $id,
                    ]);
                $sel = $pdo->prepare('SELECT v.*, vt.name AS vehicle_type_name, vt.slug AS vehicle_category, d.full_name AS driver_name FROM vehicles v LEFT JOIN vehicle_types vt ON v.vehicle_type_id = vt.id LEFT JOIN drivers d ON v.driver_id = d.id WHERE v.id = ?');
                $sel->execute([$id]);
                json_response(['vehicle' => map_fleet_vehicle($sel->fetch())]);
            }
            if ($method === 'DELETE') {
                $del = $pdo->prepare('DELETE FROM vehicles WHERE id = ?');
                $del->execute([$id]);
                if ($del->rowCount() === 0) json_response(['error' => 'Vehicle not found.'], 404);
                json_response(['ok' => true]);
            }
        }

        // Customers
        if ($method === 'GET' && $path === '/admin/customers') {
            $q = strtolower(trim((string)($_GET['q'] ?? '')));
            $custs = $pdo->query('SELECT * FROM customers ORDER BY last_active_at DESC')->fetchAll();
            $bks = $pdo->query('SELECT customer_id, customer_phone, status, fare_breakdown_json FROM bookings')->fetchAll();
            $result = [];
            foreach ($custs as $c) {
                $matching = array_filter($bks, fn($b) => ($b['customer_id'] ?? '') === $c['id'] || ($b['customer_phone'] ?? '') === $c['phone']);
                $completed = count(array_filter($matching, fn($b) => $b['status'] === 'completed'));
                $spent = 0;
                foreach ($matching as $b) {
                    if ($b['status'] !== 'cancelled') {
                        $fb = json_decode((string)$b['fare_breakdown_json'], true);
                        $spent += (int)($fb['totalFare'] ?? 0);
                    }
                }
                $item = [
                    'id' => (string)$c['id'],
                    'name' => (string)$c['name'],
                    'phone' => (string)$c['phone'],
                    'email' => (string)($c['email'] ?? ''),
                    'city' => (string)($c['city'] ?? ''),
                    'createdAt' => (string)$c['created_at'],
                    'lastActiveAt' => (string)$c['last_active_at'],
                    'totalBookings' => count($matching),
                    'completedBookings' => $completed,
                    'totalSpent' => $spent,
                ];
                if ($q === '' || str_contains(strtolower($item['name']), $q) || str_contains(strtolower($item['phone']), $q) || str_contains(strtolower($item['email']), $q) || str_contains(strtolower($item['city']), $q)) {
                    $result[] = $item;
                }
            }
            json_response(['customers' => $result]);
        }

        if ($method === 'GET' && preg_match('#^/admin/customers/([^/]+)/bookings$#', $path, $m)) {
            $cid = $m[1];
            $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = ?');
            $stmt->execute([$cid]);
            $cust = $stmt->fetch();
            if (!$cust) json_response(['error' => 'Customer not found.'], 404);
            $bStmt = $pdo->prepare('SELECT * FROM bookings WHERE customer_id = ? OR customer_phone = ? ORDER BY created_at DESC');
            $bStmt->execute([$cid, $cust['phone']]);
            json_response(['bookings' => array_map('map_booking', $bStmt->fetchAll())]);
        }

        if ($method === 'GET' && $path === '/admin/payments') {
            $all = $pdo->query('SELECT b.*, d.full_name AS driver_name FROM bookings b LEFT JOIN drivers d ON d.id = b.assigned_driver_id ORDER BY b.created_at DESC')->fetchAll();
            $payments = []; $summary = ['onlineReceived' => 0, 'cashCommissionReceived' => 0, 'cashCommissionDue' => 0, 'driverPayable' => 0, 'driverPaid' => 0];
            foreach ($all as $r) {
                $fare = (float)(json_decode((string)$r['fare_breakdown_json'], true)['totalFare'] ?? 0);
                $completed = $r['status'] === 'completed';
                $commission = $completed ? $fare - (float)($r['driver_net_earning'] ?? ($fare - round($fare * (float)($r['driver_commission_percent'] ?? 15) / 100))) : 0;
                $net = $completed ? $fare - $commission : 0;
                $payments[] = ['bookingId' => (string)$r['id'], 'createdAt' => (string)$r['created_at'], 'customerName' => (string)$r['customer_name'], 'driverName' => (string)($r['driver_name'] ?? ''), 'status' => (string)$r['status'], 'paymentMethod' => (string)$r['payment_method'], 'paymentStatus' => (string)$r['payment_status'], 'fare' => $fare, 'commission' => $commission, 'driverNet' => $net, 'cashCollectedAt' => $r['cash_collected_at'], 'driverPaidAt' => $r['driver_paid_at']];
                if ($r['payment_method'] === 'online' && $r['payment_status'] === 'paid') $summary['onlineReceived'] += $fare;
                if ($completed && $r['payment_method'] === 'cash') $summary[$r['cash_collected_at'] ? 'cashCommissionReceived' : 'cashCommissionDue'] += $commission;
                if ($completed && $r['payment_method'] === 'online' && $r['payment_status'] === 'paid') $summary[$r['driver_paid_at'] ? 'driverPaid' : 'driverPayable'] += $net;
            }
            json_response(['payments' => $payments, 'summary' => $summary]);
        }
        if ($method === 'PATCH' && preg_match('#^/admin/payments/([^/]+)/settlement$#', $path, $m)) {
            $stmt = $pdo->prepare('SELECT status, payment_method, payment_status, driver_paid_at, cash_collected_at FROM bookings WHERE id = ?'); $stmt->execute([$m[1]]); $r = $stmt->fetch();
            if (!$r || $r['status'] !== 'completed') json_response(['error' => 'Only completed rides can be settled.'], 409);
            $kind = (string)(read_json_body()['kind'] ?? '');
            if ($kind === 'driver_paid' && $r['payment_method'] === 'online' && $r['payment_status'] === 'paid' && !$r['driver_paid_at']) $column = 'driver_paid_at';
            elseif ($kind === 'cash_commission_collected' && $r['payment_method'] === 'cash' && !$r['cash_collected_at']) $column = 'cash_collected_at';
            else json_response(['error' => 'This settlement is not applicable or was already recorded.'], 409);
            $pdo->prepare("UPDATE bookings SET {$column} = ? WHERE id = ? AND {$column} IS NULL")->execute([gmdate('c'), $m[1]]);
            json_response(['ok' => true]);
        }
        if ($method === 'GET' && $path === '/admin/bookings') {
            $status = trim((string)($_GET['status'] ?? ''));
            $q = strtolower(trim((string)($_GET['q'] ?? '')));
            if (in_array($status, ['pending_driver_assignment', 'driver_offered', 'driver_assigned', 'in_progress', 'completed', 'cancelled'], true)) {
                $stmt = $pdo->prepare('SELECT * FROM bookings WHERE status = ? ORDER BY created_at DESC');
                $stmt->execute([$status]);
                $rows = $stmt->fetchAll();
            } else {
                $rows = $pdo->query('SELECT * FROM bookings ORDER BY created_at DESC')->fetchAll();
            }
            $bookings = array_map('map_booking', $rows);
            if ($q !== '') {
                $bookings = array_values(array_filter($bookings, fn($b) =>
                    str_contains(strtolower($b['id']), $q) ||
                    str_contains(strtolower($b['customerName']), $q) ||
                    str_contains(strtolower($b['customerPhone']), $q) ||
                    str_contains(strtolower($b['pickupCity']), $q) ||
                    str_contains(strtolower($b['destinationCity']), $q) ||
                    str_contains(strtolower($b['pickupAddress']), $q) ||
                    str_contains(strtolower($b['destinationAddress']), $q)
                ));
            }
            json_response(['bookings' => $bookings]);
        }

        if ($method === 'PATCH' && preg_match('#^/admin/bookings/([^/]+)/status$#', $path, $m)) {
            $bookingId = $m[1];
            $chk = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $chk->execute([$bookingId]);
            $bk = $chk->fetch();
            if (!$bk) json_response(['error' => 'Booking not found.'], 404);
            $body = read_json_body();
            $status = trim((string)($body['status'] ?? ''));
            if ($status === 'cancelled' && $bk['payment_method'] === 'online') json_response(['error' => 'Resolve the online payment and refund before cancelling this booking.'], 409);
            if ($bk['payment_method'] === 'online' && $bk['payment_status'] !== 'paid' && $status !== 'cancelled') json_response(['error' => 'Online payment must be captured before dispatch.'], 409);
            if (!in_array($status, ['pending_driver_assignment', 'driver_offered', 'driver_assigned', 'in_progress', 'completed', 'cancelled'], true)) {
                json_response(['error' => 'Invalid ride status.'], 400);
            }
            if (in_array($status, ['driver_offered', 'driver_assigned', 'in_progress'], true)) json_response(['error' => 'Use driver assignment, acceptance or start actions for this status.'], 409);
            if ($status === 'completed' && (!$bk['assigned_driver_id'] || !in_array($bk['status'], ['driver_assigned', 'in_progress'], true))) json_response(['error' => 'An accepted ride is required before completion.'], 409);
            $defaultNote = match ($status) {
                'pending_driver_assignment' => 'Ride marked Pending by Operations Desk. Awaiting driver dispatch.',
                'completed' => 'Trip marked Completed by Admin Operations Desk.',
                'cancelled' => 'Ride cancelled by Admin Operations Desk.',
                default => 'Ride confirmed with assigned driver.',
            };
            $statusNote = trim((string)($body['statusNote'] ?? $defaultNote));
            if ($status === 'pending_driver_assignment') {
                $pdo->prepare("UPDATE bookings SET status = ?, dispatch_mode = 'direct', status_note = ?, assigned_driver_id = NULL, assigned_driver_json = NULL WHERE id = ?")
                    ->execute([$status, $statusNote, $bookingId]);
            } else {
                $percent = driver_commission_percent();
                $fare = (float)((json_decode((string)$bk['fare_breakdown_json'], true) ?: [])['totalFare'] ?? 0);
                $net = $fare - round($fare * $percent / 100);
                $pdo->prepare("UPDATE bookings SET status = ?, status_note = ?, ride_completed_at = CASE WHEN ? = 'completed' THEN COALESCE(ride_completed_at, ?) ELSE ride_completed_at END, driver_commission_percent = CASE WHEN ? = 'completed' THEN COALESCE(driver_commission_percent, ?) ELSE driver_commission_percent END, driver_net_earning = CASE WHEN ? = 'completed' THEN COALESCE(driver_net_earning, ?) ELSE driver_net_earning END WHERE id = ?")
                    ->execute([$status, $statusNote, $status, gmdate('c'), $status, $percent, $status, $net, $bookingId]);
            }
            $sel = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $sel->execute([$bookingId]);
            $updatedBooking = $sel->fetch();
            if ($status === 'completed' && $bk['status'] !== 'completed') whatsapp_notify_ride($pdo, $updatedBooking, 'ride_completed');
            json_response(['booking' => map_booking($updatedBooking)]);
        }

        if ($method === 'PATCH' && preg_match('#^/admin/bookings/([^/]+)/open-ride$#', $path, $m)) {
            $bookingId = $m[1];
            $chk = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $chk->execute([$bookingId]);
            $bk = $chk->fetch();
            if (!$bk) json_response(['error' => 'Booking not found.'], 404);
            if (in_array((string)$bk['status'], ['in_progress', 'completed', 'cancelled'], true) || ($bk['payment_method'] === 'online' && $bk['payment_status'] !== 'paid')) {
                json_response(['error' => 'Completed or cancelled rides cannot be reopened.'], 400);
            }
            $note = "Open Ride broadcast active for verified drivers near {$bk['pickup_city']}. First driver to accept claims this trip.";
            $pdo->prepare("UPDATE bookings SET status = 'pending_driver_assignment', dispatch_mode = 'open', status_note = ?, assigned_driver_id = NULL, assigned_driver_json = NULL WHERE id = ?")
                ->execute([$note, $bookingId]);

            $drvRows = $pdo->query("SELECT id, city FROM drivers WHERE approval_status = 'approved' AND is_available = 1")->fetchAll();
            $nearbyCount = 0;
            foreach ($drvRows as $dr) {
                if (city_matches_nearby((string)$dr['city'], (string)$bk['pickup_city'])) {
                    $nearbyCount++;
                }
            }

            $sel = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $sel->execute([$bookingId]);
            json_response(['booking' => map_booking($sel->fetch()), 'nearbyDriversCount' => $nearbyCount]);
        }

        if ($method === 'PATCH' && preg_match('#^/admin/bookings/([^/]+)/assign-driver$#', $path, $m)) {
            $bookingId = $m[1];
            $paymentCheck = $pdo->prepare('SELECT payment_method, payment_status FROM bookings WHERE id = ?');
            $paymentCheck->execute([$bookingId]);
            $paymentRow = $paymentCheck->fetch();
            if ($paymentRow && $paymentRow['payment_method'] === 'online' && $paymentRow['payment_status'] !== 'paid') json_response(['error' => 'Online payment must be captured before driver assignment.'], 409);
            $statusCheck = $pdo->prepare('SELECT status FROM bookings WHERE id = ?');
            $statusCheck->execute([$bookingId]);
            if (in_array((string)($statusCheck->fetch()['status'] ?? ''), ['in_progress', 'completed', 'cancelled'], true)) json_response(['error' => 'This ride cannot be reassigned.'], 409);
            $driverId = (string)(read_json_body()['driverId'] ?? '');
            $dStmt = $pdo->prepare("SELECT * FROM drivers WHERE id = ? AND approval_status = 'approved' AND is_available = 1");
            $dStmt->execute([$driverId]);
            $drv = $dStmt->fetch();
            if (!$drv) json_response(['error' => 'Approved driver not found.'], 404);
            $assigned = [
                'id' => (string)$drv['id'],
                'name' => (string)$drv['full_name'],
                'phone' => normalize_phone((string)$drv['mobile']),
                'rating' => (float)$drv['rating'],
                'driverPhotoUrl' => driver_photo((string)$drv['id']),
                'vehicleNumber' => (string)$drv['vehicle_reg_number'],
                'vehicleModel' => strtoupper((string)$drv['vehicle_category']) . ' (' . $drv['vehicle_reg_number'] . ')',
                'badgeNumber' => (string)($drv['badge_number'] ?: ''),
            ];
            $upd = $pdo->prepare("UPDATE bookings SET status = 'driver_offered', dispatch_mode = 'direct', status_note = ?, assigned_driver_id = ?, assigned_driver_json = ? WHERE id = ?");
            $upd->execute(["Ride offered to {$assigned['name']}. Awaiting driver acceptance.", $assigned['id'], json_encode($assigned), $bookingId]);
            if ($upd->rowCount() === 0) json_response(['error' => 'Booking not found.'], 404);
            $sel = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $sel->execute([$bookingId]);
            json_response(['booking' => map_booking($sel->fetch())]);
        }
    }

    // -----------------------------------------------------------------------
    // PROTECTED DRIVER PARTNER ROUTES (OPEN RIDES & ASSIGNED DUTIES)
    // -----------------------------------------------------------------------
    if (str_starts_with($path, '/driver/')) {
        $authDriver = require_driver();
        $dStmt = $pdo->prepare('SELECT * FROM drivers WHERE id = ?');
        $dStmt->execute([$authDriver['sub']]);
        $driverRow = $dStmt->fetch();
        if (!$driverRow) json_response(['error' => 'Driver account not found.'], 404);
        if ($driverRow['approval_status'] === 'blocked') json_response(['error' => 'Driver account is blocked.'], 403);

        if ($method === 'GET' && $path === '/driver/me') {
            json_response(['driver' => map_driver($driverRow)]);
        }

        if ($method === 'PUT' && $path === '/driver/availability') {
            $body = read_json_body();
            if (!is_bool($body['isAvailable'] ?? null)) json_response(['error' => 'Choose online or offline.'], 400);
            if ($driverRow['approval_status'] !== 'approved') json_response(['error' => 'Only approved drivers can change availability.'], 403);
            $pdo->prepare('UPDATE drivers SET is_available = ?, updated_at = ? WHERE id = ?')->execute([$body['isAvailable'] ? 1 : 0, gmdate('c'), $driverRow['id']]);
            $dStmt->execute([$driverRow['id']]); json_response(['driver' => map_driver($dStmt->fetch())]);
        }

        if ($method === 'POST' && $path === '/driver/documents') {
            $documents = decode_driver_documents(read_json_body()['documents'] ?? null);
            if (!$documents) json_response(['error' => 'Choose at least one document.'], 400);
            ensure_driver_documents_table();
            $activeRide = $pdo->prepare("SELECT id FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_offered', 'driver_assigned', 'in_progress') LIMIT 1");
            $activeRide->execute([$driverRow['id']]);
            if ($activeRide->fetch()) json_response(['error' => 'Finish your active ride before replacing documents.'], 409);
            $save = $pdo->prepare('INSERT INTO driver_documents (driver_id, kind, mime, content, uploaded_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE mime = VALUES(mime), content = VALUES(content), uploaded_at = VALUES(uploaded_at)');
            foreach ($documents as $kind => $doc) $save->execute([$driverRow['id'], $kind, $doc['mime'], $doc['bytes'], gmdate('c')]);
            if ($driverRow['approval_status'] === 'approved') $pdo->prepare("UPDATE drivers SET approval_status = 'pending', is_available = 0, status_note = 'Documents changed. Awaiting admin review.' WHERE id = ?")->execute([$driverRow['id']]);
            $dStmt->execute([$driverRow['id']]); json_response(['driver' => map_driver($dStmt->fetch())]);
        }

        if ($method === 'GET' && preg_match('#^/driver/documents/([^/]+)$#', $path, $m)) send_driver_document((string)$driverRow['id'], $m[1]);

        if ($method === 'PUT' && $path === '/driver/location') {
            $body = read_json_body(); $lat = $body['latitude'] ?? null; $lng = $body['longitude'] ?? null;
            if (!is_numeric($lat) || !is_numeric($lng) || abs((float)$lat) > 90 || abs((float)$lng) > 180) json_response(['error' => 'Invalid location.'], 400);
            if ($driverRow['approval_status'] !== 'approved') json_response(['error' => 'Driver account is not approved.'], 403);
            $active = $pdo->prepare("SELECT id FROM bookings WHERE assigned_driver_id = ? AND status IN ('driver_assigned', 'in_progress') LIMIT 1");
            $active->execute([$driverRow['id']]);
            if (!$active->fetch()) json_response(['error' => 'Location sharing requires an active assigned ride.'], 409);
            $pdo->prepare('INSERT INTO driver_locations (driver_id, latitude, longitude, updated_at) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE latitude = VALUES(latitude), longitude = VALUES(longitude), updated_at = VALUES(updated_at)')->execute([$driverRow['id'], (float)$lat, (float)$lng, gmdate('c')]);
            json_response(['ok' => true]);
        }

        if ($method === 'GET' && $path === '/driver/earnings') {
            $stmt = $pdo->prepare("SELECT * FROM bookings WHERE assigned_driver_id = ? AND status = 'completed' ORDER BY COALESCE(ride_completed_at, created_at) DESC");
            $stmt->execute([$driverRow['id']]);
            $percent = driver_commission_percent();
            $rides = []; $netTotal = 0; $onlinePayable = 0; $cashCommissionDue = 0;
            foreach ($stmt->fetchAll() as $row) {
                $fare = (float)((json_decode((string)$row['fare_breakdown_json'], true) ?: [])['totalFare'] ?? 0);
                $ridePercent = isset($row['driver_commission_percent']) ? (float)$row['driver_commission_percent'] : $percent;
                $commission = round($fare * $ridePercent / 100); $net = isset($row['driver_net_earning']) ? (float)$row['driver_net_earning'] : $fare - $commission;
                $settledAt = $row['payment_method'] === 'cash' ? ($row['cash_collected_at'] ?? '') : ($row['driver_paid_at'] ?? '');
                $rides[] = ['bookingId' => (string)$row['id'], 'completedAt' => (string)($row['ride_completed_at'] ?: $row['created_at']), 'fare' => $fare, 'commission' => $commission, 'netEarning' => $net, 'paymentMethod' => (string)$row['payment_method'], 'settledAt' => $settledAt];
                $netTotal += $net;
                if (!$settledAt) { if ($row['payment_method'] === 'online') $onlinePayable += $net; else $cashCommissionDue += $commission; }
            }
            json_response(compact('rides', 'netTotal', 'onlinePayable', 'cashCommissionDue') + ['commissionPercent' => $percent]);
        }

        if ($method === 'GET' && $path === '/driver/reviews') {
            $stmt = $pdo->prepare('SELECT id, review_rating, review_text, reviewed_at FROM bookings WHERE assigned_driver_id = ? AND review_rating IS NOT NULL ORDER BY reviewed_at DESC');
            $stmt->execute([$driverRow['id']]);
            json_response(['reviews' => array_map(fn($row) => ['bookingId' => (string)$row['id'], 'rating' => (int)$row['review_rating'], 'review' => (string)($row['review_text'] ?? ''), 'reviewedAt' => (string)$row['reviewed_at']], $stmt->fetchAll())]);
        }

        if ($method === 'GET' && $path === '/driver/open-rides') {
            if ($driverRow['approval_status'] !== 'approved' || !(bool)$driverRow['is_available']) {
                json_response(['rides' => [], 'driverCity' => (string)$driverRow['city'], 'approvalStatus' => (string)$driverRow['approval_status']]);
            }
            $stmt = $pdo->prepare("
                SELECT * FROM bookings
                WHERE status = 'pending_driver_assignment'
                  AND dispatch_mode = 'open'
                  AND (assigned_driver_id IS NULL OR assigned_driver_id = '')
                  AND id NOT IN (SELECT booking_id FROM driver_ride_rejections WHERE driver_id = ?)
                ORDER BY created_at DESC
            ");
            $stmt->execute([$driverRow['id']]); $rows = $stmt->fetchAll();
            $nearby = [];
            foreach ($rows as $r) {
                if (city_matches_nearby((string)$driverRow['city'], (string)$r['pickup_city'])) {
                    $nearby[] = public_open_ride($r);
                }
            }
            json_response(['rides' => $nearby, 'driverCity' => (string)$driverRow['city'], 'approvalStatus' => (string)$driverRow['approval_status']]);
        }

        if ($method === 'GET' && $path === '/driver/my-rides') {
            if ($driverRow['approval_status'] !== 'approved') json_response(['rides' => []]);
            $stmt = $pdo->prepare('SELECT * FROM bookings WHERE assigned_driver_id = ? ORDER BY created_at DESC');
            $stmt->execute([$driverRow['id']]);
            json_response(['rides' => array_map(fn($row) => $row['status'] === 'driver_offered' ? public_open_ride($row) : map_booking($row), $stmt->fetchAll())]);
        }

        if ($method === 'POST' && preg_match('#^/driver/rides/([^/]+)/accept$#', $path, $m)) {
            $bookingId = $m[1];
            if ($driverRow['approval_status'] !== 'approved' || !(bool)$driverRow['is_available']) {
                json_response(['error' => 'Only admin-approved drivers can accept open rides.'], 403);
            }
            $chk = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $chk->execute([$bookingId]);
            $bk = $chk->fetch();
            if (!$bk) json_response(['error' => 'Ride not found.'], 404);
            if ($bk['status'] === 'driver_offered' && $bk['assigned_driver_id'] === $driverRow['id']) {
                $upd = $pdo->prepare("UPDATE bookings SET status = 'driver_assigned', status_note = 'Direct ride offer accepted by driver.' WHERE id = ? AND status = 'driver_offered' AND assigned_driver_id = ?");
                $upd->execute([$bookingId, $driverRow['id']]);
                if ($upd->rowCount() !== 1) json_response(['error' => 'Ride offer is no longer available.'], 409);
                $chk->execute([$bookingId]);
                $confirmedBooking = $chk->fetch();
                whatsapp_notify_ride($pdo, $confirmedBooking, 'ride_confirmed');
                json_response(['booking' => map_booking($confirmedBooking)]);
            }
            if (!city_matches_nearby((string)$driverRow['city'], (string)$bk['pickup_city'])) {
                json_response(['error' => "This open ride is only available to drivers registered near {$bk['pickup_city']}."], 403);
            }
            $rejected = $pdo->prepare('SELECT 1 FROM driver_ride_rejections WHERE driver_id = ? AND booking_id = ?');
            $rejected->execute([$driverRow['id'], $bookingId]);
            if ($rejected->fetch()) json_response(['error' => 'You rejected this ride.'], 409);

            $assigned = [
                'id' => (string)$driverRow['id'],
                'name' => (string)$driverRow['full_name'],
                'phone' => normalize_phone((string)$driverRow['mobile']),
                'rating' => (float)$driverRow['rating'],
                'driverPhotoUrl' => driver_photo((string)$driverRow['id']),
                'vehicleNumber' => (string)$driverRow['vehicle_reg_number'],
                'vehicleModel' => strtoupper((string)$driverRow['vehicle_category']) . ' (' . $driverRow['vehicle_reg_number'] . ')',
                'badgeNumber' => (string)($driverRow['badge_number'] ?: ''),
            ];

            $pdo->beginTransaction();
            try {
                $claim = $pdo->prepare("
                    UPDATE bookings
                    SET status = 'driver_assigned',
                        status_note = ?,
                        assigned_driver_id = ?,
                        assigned_driver_json = ?
                    WHERE id = ?
                      AND status = 'pending_driver_assignment'
                      AND dispatch_mode = 'open'
                      AND (assigned_driver_id IS NULL OR assigned_driver_id = '')
                ");
                $claim->execute([
                    "Accepted by Chauffeur {$assigned['name']} ({$assigned['vehicleNumber']}) from {$driverRow['city']} hub.",
                    $assigned['id'],
                    json_encode($assigned),
                    $bookingId,
                ]);
                if ($claim->rowCount() !== 1) {
                    $pdo->rollBack();
                    json_response(['error' => 'Sorry! Another nearby driver already accepted this open ride.'], 409);
                }
                $pdo->commit();
            } catch (Throwable $txErr) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $txErr;
            }

            $sel = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $sel->execute([$bookingId]);
            $confirmedBooking = $sel->fetch();
            whatsapp_notify_ride($pdo, $confirmedBooking, 'ride_confirmed');
            json_response(['booking' => map_booking($confirmedBooking)]);
        }

        if ($method === 'POST' && preg_match('#^/driver/rides/([^/]+)/reject$#', $path, $m)) {
            $direct = $pdo->prepare("UPDATE bookings SET status = 'pending_driver_assignment', assigned_driver_id = NULL, assigned_driver_json = NULL, status_note = 'Direct ride offer rejected by driver.' WHERE id = ? AND status = 'driver_offered' AND assigned_driver_id = ?");
            $direct->execute([$m[1], $driverRow['id']]);
            if ($direct->rowCount() === 1) json_response(['ok' => true]);
            $stmt = $pdo->prepare("SELECT id FROM bookings WHERE id = ? AND status = 'pending_driver_assignment' AND dispatch_mode = 'open' AND assigned_driver_id IS NULL");
            $stmt->execute([$m[1]]);
            if (!$stmt->fetch()) json_response(['error' => 'Ride is no longer open.'], 409);
            $pdo->prepare('INSERT IGNORE INTO driver_ride_rejections (driver_id, booking_id, created_at) VALUES (?, ?, ?)')->execute([$driverRow['id'], $m[1], gmdate('c')]);
            json_response(['ok' => true]);
        }

        if ($method === 'PATCH' && preg_match('#^/driver/rides/([^/]+)/status$#', $path, $m)) {
            $bookingId = $m[1];
            $status = trim((string)(read_json_body()['status'] ?? ''));
            if (!in_array($status, ['in_progress', 'completed'], true)) json_response(['error' => 'Drivers can only start or complete assigned rides.'], 400);
            $rideStmt = $pdo->prepare('SELECT fare_breakdown_json FROM bookings WHERE id = ? AND assigned_driver_id = ?');
            $rideStmt->execute([$bookingId, $driverRow['id']]); $ride = $rideStmt->fetch();
            $percent = driver_commission_percent();
            $fare = (float)((json_decode((string)($ride['fare_breakdown_json'] ?? '{}'), true) ?: [])['totalFare'] ?? 0);
            $net = $fare - round($fare * $percent / 100);
            $upd = $status === 'in_progress'
                ? $pdo->prepare("UPDATE bookings SET status = 'in_progress', ride_started_at = ?, status_note = 'Trip started by driver.' WHERE id = ? AND assigned_driver_id = ? AND status = 'driver_assigned'")
                : $pdo->prepare("UPDATE bookings SET status = 'completed', ride_completed_at = ?, driver_commission_percent = ?, driver_net_earning = ?, status_note = 'Trip completed by driver.' WHERE id = ? AND assigned_driver_id = ? AND status = 'in_progress'");
            $upd->execute($status === 'in_progress' ? [gmdate('c'), $bookingId, $driverRow['id']] : [gmdate('c'), $percent, $net, $bookingId, $driverRow['id']]);
            if ($upd->rowCount() !== 1) json_response(['error' => 'Only an active assigned ride can be completed.'], 409);
            $sel = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
            $sel->execute([$bookingId]);
            $completedBooking = $sel->fetch();
            if ($status === 'completed') whatsapp_notify_ride($pdo, $completedBooking, 'ride_completed');
            json_response(['booking' => map_booking($completedBooking)]);
        }
    }

    json_response(['error' => 'API endpoint not found.'], 404);
} catch (Throwable $e) {
    error_log('MaariGadi PHP API error: ' . $e->getMessage());
    if ($e instanceof RuntimeException && str_contains($e->getMessage(), 'Razorpay')) {
        json_response(['error' => 'Online payment service is unavailable. Please try again.'], 502);
    }
    json_response(['error' => 'Internal server error.'], 500);
}

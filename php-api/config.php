<?php
declare(strict_types=1);

/**
 * MaariGadi PHP 8 + PDO API Configuration & Security Helpers
 * Reads DB credentials and secrets exclusively from environment variables.
 */

function send_cors_headers(): void {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '*';
    header("Access-Control-Allow-Origin: {$origin}");
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    header('Content-Type: application/json; charset=utf-8');

    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function get_pdo(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = getenv('DB_HOST') ?: '127.0.0.1';
    $port = getenv('DB_PORT') ?: '3306';
    $name = getenv('DB_NAME') ?: 'maarigadi';
    $user = getenv('DB_USER') ?: 'root';
    $pass = getenv('DB_PASS') ?: '';

    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function json_response(array $data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function read_json_body(): array {
    static $cached = null;
    if ($cached !== null) return $cached;
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return $cached = [];
    }
    $decoded = json_decode($raw, true);
    return $cached = is_array($decoded) ? $decoded : [];
}

function get_session_secret(): string {
    $env = getenv('SESSION_SECRET');
    if ($env && strlen(trim($env)) >= 16) {
        return trim($env);
    }
    // Fallback ephemeral per-host secret persisted outside docroot if writable
    $secretFile = sys_get_temp_dir() . '/maarigadi_php_secret.key';
    if (file_exists($secretFile)) {
        return trim((string)file_get_contents($secretFile));
    }
    $generated = bin2hex(random_bytes(32));
    @file_put_contents($secretFile, $generated);
    return $generated;
}

function base64url_encode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode(string $data): string {
    return base64_decode(strtr($data, '-_', '+/')) ?: '';
}

function sign_admin_token(array $payload): string {
    $payload['exp'] = (time() + 12 * 3600) * 1000;
    $encoded = base64url_encode(json_encode($payload));
    $sig = base64url_encode(hash_hmac('sha256', $encoded, get_session_secret(), true));
    return "{$encoded}.{$sig}";
}

function verify_admin_token(string $token): ?array {
    if (!str_contains($token, '.')) {
        return null;
    }
    [$encoded, $sig] = explode('.', $token, 2);
    $expected = base64url_encode(hash_hmac('sha256', $encoded, get_session_secret(), true));
    if (!hash_equals($expected, $sig)) {
        return null;
    }
    $payload = json_decode(base64url_decode($encoded), true);
    if (!is_array($payload) || ($payload['role'] ?? '') !== 'admin' || ($payload['exp'] ?? 0) < (time() * 1000)) {
        return null;
    }
    return $payload;
}

function require_admin(): array {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (str_starts_with($auth, 'Bearer ')) {
        $token = trim(substr($auth, 7));
        $verified = verify_admin_token($token);
        if ($verified !== null) {
            return $verified;
        }
    }
    json_response(['error' => 'Admin authentication required'], 401);
    return [];
}

function sign_driver_token(array $payload): string {
    $payload['role'] = 'driver';
    $payload['otpVerified'] = !empty($payload['otpVerified']);
    $payload['exp'] = (time() + 24 * 3600) * 1000;
    $encoded = base64url_encode(json_encode($payload));
    $sig = base64url_encode(hash_hmac('sha256', $encoded, get_session_secret(), true));
    return "{$encoded}.{$sig}";
}

function verify_driver_token(string $token): ?array {
    if (!str_contains($token, '.')) {
        return null;
    }
    [$encoded, $sig] = explode('.', $token, 2);
    $expected = base64url_encode(hash_hmac('sha256', $encoded, get_session_secret(), true));
    if (!hash_equals($expected, $sig)) {
        return null;
    }
    $payload = json_decode(base64url_decode($encoded), true);
    if (!is_array($payload) || ($payload['role'] ?? '') !== 'driver' || ($payload['exp'] ?? 0) < (time() * 1000) || (driver_login_otp_required() && empty($payload['otpVerified']))) {
        return null;
    }
    return $payload;
}

function driver_login_otp_required(): bool {
    return getenv('DRIVER_PASSWORD_ONLY_LOGIN') !== '1' && (getenv('WHATSAPP_OTP_ENABLED') === '1'
        || (trim((string)getenv('FIREBASE_WEB_API_KEY')) !== '' && trim((string)getenv('FIREBASE_PROJECT_ID')) !== ''));
}

function require_driver(): array {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (str_starts_with($auth, 'Bearer ')) {
        $token = trim(substr($auth, 7));
        $verified = verify_driver_token($token);
        if ($verified !== null) {
            return $verified;
        }
    }
    json_response(['error' => 'Driver authentication required'], 401);
    return [];
}

function sign_customer_token(array $payload): string {
    $payload['role'] = 'customer';
    $payload['exp'] = (time() + 7 * 24 * 3600) * 1000;
    $encoded = base64url_encode(json_encode($payload));
    return $encoded . '.' . base64url_encode(hash_hmac('sha256', $encoded, get_session_secret(), true));
}

function require_customer(): array {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    $token = str_starts_with($auth, 'Bearer ') ? trim(substr($auth, 7)) : '';
    if (!str_contains($token, '.')) json_response(['error' => 'Customer verification required. Please sign in again.'], 401);
    [$encoded, $sig] = explode('.', $token, 2);
    $expected = base64url_encode(hash_hmac('sha256', $encoded, get_session_secret(), true));
    if (!hash_equals($expected, $sig)) json_response(['error' => 'Customer verification required. Please sign in again.'], 401);
    $payload = json_decode(base64url_decode($encoded), true);
    if (!is_array($payload) || ($payload['role'] ?? '') !== 'customer' || ($payload['exp'] ?? 0) < time() * 1000 || ((getenv('WHATSAPP_OTP_ENABLED') === '1' || (getenv('FIREBASE_WEB_API_KEY') && getenv('FIREBASE_PROJECT_ID'))) && empty($payload['otpVerified']))) json_response(['error' => 'Customer verification required. Please sign in again.'], 401);
    return $payload;
}

function city_matches_nearby(string $driverCity, string $pickupCity): bool {
    $d = strtolower(trim($driverCity));
    $p = strtolower(trim($pickupCity));
    if ($d === '' || $p === '') return false;
    if (str_contains($p, $d) || str_contains($d, $p)) return true;

    $clusters = [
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

    foreach ($clusters as $group) {
        $dHit = false;
        $pHit = false;
        foreach ($group as $kw) {
            if (str_contains($d, $kw)) $dHit = true;
            if (str_contains($p, $kw)) $pHit = true;
        }
        if ($dHit && $pHit) return true;
    }
    return false;
}

function clean_10_digits(string $raw): string {
    $digits = preg_replace('/\D+/', '', $raw) ?? '';
    return strlen($digits) >= 10 ? substr($digits, -10) : $digits;
}

function normalize_phone(string $raw): string {
    $digits = preg_replace('/\D+/', '', $raw) ?? '';
    if (strlen($digits) === 10) {
        return '+91 ' . substr($digits, 0, 5) . ' ' . substr($digits, 5);
    }
    if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
        $local = substr($digits, 2);
        return '+91 ' . substr($local, 0, 5) . ' ' . substr($local, 5);
    }
    return trim($raw);
}

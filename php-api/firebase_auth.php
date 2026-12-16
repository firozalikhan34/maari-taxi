<?php
declare(strict_types=1);

function firebase_phone_enabled(): bool {
    return trim((string)getenv('FIREBASE_WEB_API_KEY')) !== '' && trim((string)getenv('FIREBASE_PROJECT_ID')) !== '';
}

function verify_firebase_phone_token(string $idToken, string $expectedPhone): bool {
    if (!firebase_phone_enabled() || $idToken === '' || strlen($idToken) > 10000) return false;
    $url = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' . rawurlencode(trim((string)getenv('FIREBASE_WEB_API_KEY')));
    $curl = curl_init($url);
    if ($curl === false) return false;
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['idToken' => $idToken]),
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 8,
    ]);
    $raw = curl_exec($curl);
    $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if ($status !== 200 || !is_string($raw)) return false;
    $data = json_decode($raw, true);
    $user = $data['users'][0] ?? null;
    if (!is_array($user) || !empty($user['disabled'])) return false;
    $verified = preg_replace('/\D+/', '', (string)($user['phoneNumber'] ?? '')) ?? '';
    $expected = preg_replace('/\D+/', '', $expectedPhone) ?? '';
    if (strlen($expected) === 10) $expected = '91' . $expected;
    $parts = explode('.', $idToken);
    $payload = isset($parts[1]) ? json_decode(base64_decode(strtr($parts[1], '-_', '+/')), true) : null;
    return is_array($payload) && ($payload['aud'] ?? '') === getenv('FIREBASE_PROJECT_ID') && $verified !== '' && hash_equals($expected, $verified);
}

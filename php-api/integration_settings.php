<?php
declare(strict_types=1);

const INTEGRATION_KEYS = [
    'GOOGLE_MAPS_API_KEY', 'GOOGLE_MAPS_EMBED_API_KEY',
    'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_API_VERSION',
    'WHATSAPP_TEMPLATE_LANGUAGE', 'WHATSAPP_TEMPLATE_OTP',
    'WHATSAPP_TEMPLATE_RIDE_CONFIRMED', 'WHATSAPP_TEMPLATE_RIDE_COMPLETED',
    'WHATSAPP_TEMPLATE_ADMIN_MESSAGE', 'WHATSAPP_OTP_ENABLED',
];

function integration_values(bool $strict = false): array {
    $pdo = get_pdo();
    $pdo->exec('CREATE TABLE IF NOT EXISTS integration_settings (id INT PRIMARY KEY, encrypted_json TEXT NOT NULL)');
    $value = $pdo->query('SELECT encrypted_json FROM integration_settings WHERE id = 1')->fetchColumn();
    if (!$value) return [];
    try {
        $raw = base64_decode((string)$value, true);
        if ($raw === false || strlen($raw) < 29) throw new RuntimeException('Invalid encrypted settings');
        $key = hash('sha256', 'maarigadi-integrations-v1:' . get_session_secret(), true);
        $plain = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
        if ($plain === false) throw new RuntimeException('Could not decrypt integration settings');
        $decoded = json_decode($plain, true);
        return is_array($decoded) ? array_intersect_key($decoded, array_flip(INTEGRATION_KEYS)) : [];
    } catch (Throwable $error) {
        if ($strict) throw new RuntimeException('Saved integration settings could not be decrypted. Check SESSION_SECRET before changing keys.', 0, $error);
        error_log('Integration settings could not be decrypted. Check SESSION_SECRET.');
        return [];
    }
}

function integration_apply(array $values): void {
    foreach (INTEGRATION_KEYS as $key) {
        if (isset($values[$key]) && is_string($values[$key])) putenv($key . '=' . $values[$key]);
    }
}

function integration_save(array $values): void {
    $key = hash('sha256', 'maarigadi-integrations-v1:' . get_session_secret(), true);
    $iv = random_bytes(12);
    $cipher = openssl_encrypt(json_encode($values, JSON_THROW_ON_ERROR), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    if ($cipher === false) throw new RuntimeException('Could not encrypt integration settings');
    get_pdo()->prepare('INSERT INTO integration_settings (id, encrypted_json) VALUES (1, ?) ON DUPLICATE KEY UPDATE encrypted_json = VALUES(encrypted_json)')
        ->execute([base64_encode($iv . $tag . $cipher)]);
    integration_apply($values);
}

<?php
declare(strict_types=1);

/** Meta WhatsApp Cloud API. Keep credentials in the API server environment only. */
function whatsapp_configured(): bool {
    return trim((string)getenv('WHATSAPP_ACCESS_TOKEN')) !== ''
        && preg_match('/^[0-9]+$/', trim((string)getenv('WHATSAPP_PHONE_NUMBER_ID'))) === 1;
}

function whatsapp_otp_enabled(): bool {
    return getenv('WHATSAPP_OTP_ENABLED') === '1';
}

function whatsapp_otp_request(PDO $pdo, string $phone, string $purpose): string {
    if (!whatsapp_otp_enabled() || !whatsapp_configured() || whatsapp_template_name('otp') === '') {
        throw new RuntimeException('WhatsApp OTP is not configured.');
    }
    $now = time();
    $recent = $pdo->prepare('SELECT COUNT(*) FROM otp_requests WHERE phone = ? AND created_at > ?');
    $recent->execute([$phone, $now - 3600]);
    if ((int)$recent->fetchColumn() >= 5) throw new DomainException('Too many OTP requests. Try again in one hour.');
    $last = $pdo->prepare('SELECT created_at FROM otp_requests WHERE phone = ? ORDER BY created_at DESC LIMIT 1');
    $last->execute([$phone]);
    if ($now - (int)$last->fetchColumn() < 60) throw new DomainException('Please wait 60 seconds before requesting another OTP.');
    $id = bin2hex(random_bytes(16));
    $code = (string)random_int(100000, 999999);
    $hash = hash_hmac('sha256', $code, get_session_secret() . ':' . $id);
    $pdo->prepare('INSERT INTO otp_requests (id, phone, purpose, code_hash, created_at, expires_at, attempts, consumed_at) VALUES (?, ?, ?, ?, ?, ?, 0, NULL)')
        ->execute([$id, $phone, $purpose, $hash, $now, $now + 300]);
    try { whatsapp_send_template($phone, 'otp', [$code]); }
    catch (Throwable $e) {
        $pdo->prepare('DELETE FROM otp_requests WHERE id = ?')->execute([$id]);
        throw $e;
    }
    return $id;
}

function whatsapp_otp_consume(PDO $pdo, string $id, string $phone, string $purpose, string $code): bool {
    if (!preg_match('/^[a-f0-9]{32}$/', $id) || !preg_match('/^[0-9]{6}$/', $code)) return false;
    $stmt = $pdo->prepare('SELECT * FROM otp_requests WHERE id = ? AND phone = ? AND purpose = ?');
    $stmt->execute([$id, $phone, $purpose]);
    $row = $stmt->fetch();
    if (!$row || $row['consumed_at'] !== null || (int)$row['expires_at'] < time() || (int)$row['attempts'] >= 5) return false;
    $expected = hash_hmac('sha256', $code, get_session_secret() . ':' . $id);
    if (!hash_equals((string)$row['code_hash'], $expected)) {
        $pdo->prepare('UPDATE otp_requests SET attempts = attempts + 1 WHERE id = ?')->execute([$id]);
        return false;
    }
    $used = $pdo->prepare('UPDATE otp_requests SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND attempts < 5 AND expires_at >= ?');
    $used->execute([time(), $id, time()]);
    return $used->rowCount() === 1;
}

function whatsapp_set_consent(PDO $pdo, string $type, string $phone, bool $optedIn): void {
    if (!whatsapp_configured()) return;
    $digits = preg_replace('/\D+/', '', $phone) ?? '';
    if (strlen($digits) === 10) $digits = '91' . $digits;
    if (!in_array($type, ['driver', 'customer'], true) || !preg_match('/^[1-9][0-9]{9,14}$/', $digits)) return;
    if ($optedIn) {
        $pdo->prepare('INSERT INTO whatsapp_consents (recipient_type, phone, opted_in_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE opted_in_at = VALUES(opted_in_at)')
            ->execute([$type, $digits, gmdate('c')]);
    } else {
        $pdo->prepare('DELETE FROM whatsapp_consents WHERE recipient_type = ? AND phone = ?')->execute([$type, $digits]);
    }
}

function whatsapp_has_consent(PDO $pdo, string $type, string $phone): bool {
    if (!whatsapp_configured()) return false;
    $digits = preg_replace('/\D+/', '', $phone) ?? '';
    if (strlen($digits) === 10) $digits = '91' . $digits;
    $stmt = $pdo->prepare('SELECT 1 FROM whatsapp_consents WHERE recipient_type = ? AND phone = ?');
    $stmt->execute([$type, $digits]);
    return (bool)$stmt->fetchColumn();
}

function whatsapp_template_name(string $event): string {
    $names = [
        'otp' => 'WHATSAPP_TEMPLATE_OTP',
        'ride_confirmed' => 'WHATSAPP_TEMPLATE_RIDE_CONFIRMED',
        'ride_completed' => 'WHATSAPP_TEMPLATE_RIDE_COMPLETED',
        'admin_message' => 'WHATSAPP_TEMPLATE_ADMIN_MESSAGE',
    ];
    return isset($names[$event]) ? trim((string)getenv($names[$event])) : '';
}

function whatsapp_send_template(string $phone, string $event, array $parameters): array {
    if (!whatsapp_configured()) throw new RuntimeException('WhatsApp Cloud API is not configured.');
    $template = whatsapp_template_name($event);
    if ($template === '' || !preg_match('/^[a-z0-9_]+$/', $template)) throw new RuntimeException("WhatsApp {$event} template is not configured.");
    $to = preg_replace('/\D+/', '', $phone) ?? '';
    if (strlen($to) === 10) $to = '91' . $to;
    if (!preg_match('/^[1-9][0-9]{9,14}$/', $to)) throw new RuntimeException('Invalid WhatsApp recipient number.');
    $version = trim((string)(getenv('WHATSAPP_API_VERSION') ?: 'v27.0'));
    if (!preg_match('/^v[0-9]+\.[0-9]+$/', $version)) throw new RuntimeException('Invalid WhatsApp API version.');
    $payload = [
        'messaging_product' => 'whatsapp',
        'to' => $to,
        'type' => 'template',
        'template' => [
            'name' => $template,
            'language' => ['code' => trim((string)(getenv('WHATSAPP_TEMPLATE_LANGUAGE') ?: 'en_US'))],
            'components' => [[
                'type' => 'body',
                'parameters' => array_map(fn($value) => ['type' => 'text', 'text' => (string)$value], $parameters),
            ]],
        ],
    ];
    if ($event === 'otp') {
        $payload['template']['components'][] = [
            'type' => 'button',
            'sub_type' => 'url',
            'index' => '0',
            'parameters' => [['type' => 'text', 'text' => (string)$parameters[0]]],
        ];
    }
    $url = "https://graph.facebook.com/{$version}/" . trim((string)getenv('WHATSAPP_PHONE_NUMBER_ID')) . '/messages';
    $curl = curl_init($url);
    if ($curl === false) throw new RuntimeException('Could not initialize WhatsApp request.');
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . trim((string)getenv('WHATSAPP_ACCESS_TOKEN')), 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 12,
    ]);
    $raw = curl_exec($curl);
    $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $error = curl_error($curl);
    curl_close($curl);
    $data = is_string($raw) ? json_decode($raw, true) : null;
    if ($raw === false || $status < 200 || $status >= 300 || !is_array($data) || empty($data['messages'][0]['id'])) {
        $message = (string)($data['error']['message'] ?? $error ?: 'Meta did not accept the message.');
        throw new RuntimeException("WhatsApp API error ({$status}): {$message}");
    }
    return ['messageId' => (string)$data['messages'][0]['id'], 'status' => 'accepted_by_meta'];
}

function whatsapp_fare_summary(array $fare): string {
    $parts = [];
    foreach ([
        'baseFare' => 'Base', 'distanceCharge' => 'Distance', 'hourlyCharge' => 'Hours',
        'driverAllowance' => 'Driver allowance', 'nightCharge' => 'Night', 'tollTax' => 'Toll',
        'gstAmount' => 'GST', 'discountAmount' => 'Discount',
    ] as $key => $label) {
        $amount = (float)($fare[$key] ?? 0);
        if ($amount > 0) $parts[] = $label . ' Rs ' . number_format($amount, 0, '.', ',');
    }
    return implode(', ', $parts) ?: 'Fare as shown in booking';
}

function whatsapp_notify_ride(PDO $pdo, array $booking, string $event): void {
    if (!whatsapp_configured() || whatsapp_template_name($event) === '') return;
    $fare = json_decode((string)($booking['fare_breakdown_json'] ?? '{}'), true) ?: [];
    $route = trim((string)$booking['pickup_city']) . ' to ' . (trim((string)$booking['destination_city']) ?: 'Local');
    $driver = null;
    if (!empty($booking['assigned_driver_id'])) {
        $stmt = $pdo->prepare('SELECT full_name, mobile FROM drivers WHERE id = ?');
        $stmt->execute([$booking['assigned_driver_id']]);
        $driver = $stmt->fetch() ?: null;
    }
    $recipients = [['customer', $booking['customer_phone'] ?? '', $booking['customer_name'] ?? 'Customer']];
    if ($driver) $recipients[] = ['driver', $driver['mobile'], $driver['full_name']];
    foreach ($recipients as [$type, $phone, $name]) {
        if (!whatsapp_has_consent($pdo, $type, (string)$phone)) continue;
        $params = $event === 'ride_confirmed'
            ? [$name, $booking['id'], $route, trim((string)$booking['pickup_date'] . ' ' . (string)$booking['pickup_time']), 'Rs ' . number_format((float)($fare['totalFare'] ?? 0), 0, '.', ',')]
            : [$name, $booking['id'], 'Rs ' . number_format((float)($fare['totalFare'] ?? 0), 0, '.', ','), whatsapp_fare_summary($fare)];
        try { whatsapp_send_template((string)$phone, $event, $params); }
        catch (Throwable $e) { error_log('MaariGadi WhatsApp ' . $event . ' failed: ' . $e->getMessage()); }
    }
}

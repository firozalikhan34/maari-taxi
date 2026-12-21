<?php
declare(strict_types=1);

function payment_quote_fields(array $body): array {
    $fields = [];
    foreach (['category', 'tripType', 'pickupCity', 'pickupAddress', 'destinationCity', 'destinationAddress', 'pickupDate', 'returnDate'] as $key) {
        $fields[$key] = trim((string)($body[$key] ?? ''));
    }
    return $fields;
}

function sign_distance_quote(array $body, int $km, int $hours): string {
    $payload = base64url_encode(json_encode([...payment_quote_fields($body), 'km' => $km, 'hours' => $hours, 'provider' => 'google_routes', 'exp' => (time() + 900) * 1000]));
    return $payload . '.' . base64url_encode(hash_hmac('sha256', $payload, get_session_secret(), true));
}

function read_distance_quote(string $token, array $body): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 2) return null;
    [$payload, $signature] = $parts;
    $expected = base64url_encode(hash_hmac('sha256', $payload, get_session_secret(), true));
    if (!hash_equals($expected, $signature)) return null;
    $quote = json_decode(base64url_decode($payload), true);
    if (!is_array($quote) || ($quote['exp'] ?? 0) < time() * 1000 || ($quote['exp'] ?? 0) > (time() + 900) * 1000 || ($quote['provider'] ?? '') !== 'google_routes') return null;
    foreach (payment_quote_fields($body) as $key => $value) if (($quote[$key] ?? null) !== $value) return null;
    $km = $quote['km'] ?? null;
    $hours = $quote['hours'] ?? null;
    return is_int($km) && $km > 0 && $km <= 10000 && is_int($hours) && $hours > 0 && $hours <= 720 ? ['km' => $km, 'hours' => $hours] : null;
}

function razorpay_request(string $endpoint, string $method = 'GET', ?array $payload = null): array {
    $key = trim((string)(getenv('RAZORPAY_KEY_ID') ?: ''));
    $secret = trim((string)(getenv('RAZORPAY_KEY_SECRET') ?: ''));
    if ($key === '' || $secret === '' || !function_exists('curl_init')) throw new RuntimeException('Razorpay is not configured.');
    $ch = curl_init('https://api.razorpay.com/v1/' . $endpoint);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPAUTH => CURLAUTH_BASIC,
        CURLOPT_USERPWD => $key . ':' . $secret,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_CUSTOMREQUEST => $method,
    ]);
    if ($payload !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $data = is_string($raw) ? json_decode($raw, true) : null;
    if ($status < 200 || $status >= 300 || !is_array($data)) throw new RuntimeException('Razorpay request failed.');
    return $data;
}

function record_captured_payment(PDO $pdo, string $orderId, string $paymentId, int $amount, string $currency): ?array {
    $select = $pdo->prepare('SELECT * FROM bookings WHERE razorpay_order_id = ?');
    $select->execute([$orderId]);
    $row = $select->fetch();
    if (!$row || $row['payment_method'] !== 'online' || $row['status'] === 'cancelled' || $currency !== 'INR') return null;
    $fare = json_decode((string)$row['fare_breakdown_json'], true);
    if ($amount !== (int)round((float)($fare['totalFare'] ?? 0) * 100)) return null;
    if ($row['payment_status'] === 'paid') return $row['razorpay_payment_id'] === $paymentId ? $row : null;
    $update = $pdo->prepare("UPDATE bookings SET payment_status = 'paid', razorpay_payment_id = ?, status = 'pending_driver_assignment', status_note = 'Online payment captured. Awaiting driver assignment.' WHERE id = ? AND payment_status = 'pending' AND status = 'pending_payment'");
    $update->execute([$paymentId, $row['id']]);
    if ($update->rowCount() !== 1) return null;
    $select->execute([$orderId]);
    return $select->fetch() ?: null;
}

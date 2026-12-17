<?php
/**
 * Góc Ý Tưởng Backdrop & Decor v2.1 — Secure Flat-File Backend API
 * Tương thích PHP 7.4 / 8.x (ByetHost, InfinityFree, cPanel, VPS) không cần MySQL.
 * Cơ chế bảo vệ:
 *  - Lưu trữ trong data/store.php có header chặn thực thi trực tiếp (403 Forbidden) + .htaccess
 *  - Khóa độc quyền flock(LOCK_EX) xuyên suốt chu trình Đọc - Sửa - Ghi (chống Race Condition)
 *  - Mật khẩu băm chuẩn bcrypt (password_hash) + Token phiên ký HMAC-SHA256 qua X-GY-Token
 *  - Tính toán giá, coupon đơn đầu và khóa link tải tài nguyên trả phí ở phía Server
 *  - Hỗ trợ duyệt đơn VietQR, nạp ví B2B, CRUD sản phẩm và Webhook tự động SePay / Casso
 */

date_default_timezone_set('Asia/Ho_Chi_Minh');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

define('GY_DATA_DIR', __DIR__ . '/data');
define('GY_STORE_FILE', GY_DATA_DIR . '/store.php');
define('GY_LEGACY_JSON', GY_DATA_DIR . '/store.json');
define('GY_PHP_GUARD', "<?php http_response_code(403); exit('403 Forbidden'); ?>\n");
define('GY_MAX_BODY', 262144); // 256 KB

function ensure_data_dir() {
    if (!is_dir(GY_DATA_DIR)) {
        @mkdir(GY_DATA_DIR, 0755, true);
    }
    $ht = GY_DATA_DIR . '/.htaccess';
    if (!file_exists($ht)) {
        @file_put_contents($ht, "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\nOptions -Indexes\n");
    }
    $idx = GY_DATA_DIR . '/index.php';
    if (!file_exists($idx)) {
        @file_put_contents($idx, "<?php http_response_code(403); exit('403 Forbidden');\n");
    }
}

function random_hex($bytes = 16) {
    if (function_exists('random_bytes')) {
        return bin2hex(random_bytes($bytes));
    }
    if (function_exists('openssl_random_pseudo_bytes')) {
        return bin2hex(openssl_random_pseudo_bytes($bytes));
    }
    return md5(uniqid((string)mt_rand(), true)) . md5(uniqid((string)mt_rand(), true));
}

function default_store_data() {
    return [
        'meta' => [
            'version' => '2.1',
            'jwt_secret' => random_hex(32),
            'created_at' => date('c')
        ],
        'admin' => [
            'username' => 'admin',
            'pass_hash' => password_hash('Admin@2026', PASSWORD_DEFAULT),
            'updated_at' => date('c')
        ],
        'settings' => [
            'paymentMode' => 'manual_review',
            'webhookSecret' => 'gyt_wh_' . substr(random_hex(8), 0, 12),
            'payos' => [
                'enabled' => false,
                'clientId' => '',
                'apiKey' => '',
                'checksumKey' => ''
            ],
            'bank' => [
                'code' => 'MB',
                'name' => 'MB Bank (Ngân hàng Quân Đội)',
                'accountNo' => '0336676216',
                'accountName' => 'TRAN THI HANH NGUYEN',
                'qrImage' => 'assets/images/qr_mb_0336676216.png'
            ],
            'coupons' => [
                'THANHVIENMOI' => ['percent' => 10, 'minOrder' => 0, 'firstOrderOnly' => true, 'active' => true, 'label' => 'Giảm 10% đơn đầu tiên'],
                'B2B15' => ['percent' => 15, 'minOrder' => 200000, 'firstOrderOnly' => false, 'active' => true, 'label' => 'Giảm 15% đơn B2B/Combo từ 200.000đ']
            ],
            'topupTiers' => [
                ['amount' => 50000, 'bonusPercent' => 0, 'label' => 'Nạp 50.000 đ'],
                ['amount' => 100000, 'bonusPercent' => 0, 'label' => 'Nạp 100.000 đ'],
                ['amount' => 200000, 'bonusPercent' => 0, 'label' => 'Nạp 200.000 đ'],
                ['amount' => 500000, 'bonusPercent' => 0, 'label' => 'Nạp 500.000 đ']
            ]
        ],
        'productOverrides' => [], // id => product patch or custom product
        'deletedProducts' => [],  // array of deleted product IDs
        'orders' => [],
        'topups' => [],
        'users' => [],
        'reviews' => [],
        'contacts' => []
    ];
}

function parse_store_raw($raw) {
    if (!is_string($raw) || $raw === '') {
        return null;
    }
    if (strpos($raw, '<?php') === 0) {
        $nl = strpos($raw, "\n");
        $raw = ($nl !== false) ? substr($raw, $nl + 1) : '';
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function normalize_store($data) {
    $def = default_store_data();
    if (!is_array($data)) {
        return $def;
    }
    foreach ($def as $k => $v) {
        if (!isset($data[$k]) || !is_array($data[$k])) {
            $data[$k] = $v;
        }
    }
    if (empty($data['meta']['jwt_secret'])) {
        $data['meta']['jwt_secret'] = $def['meta']['jwt_secret'];
    }
    if (empty($data['admin']['pass_hash'])) {
        $data['admin'] = $def['admin'];
    }
    foreach ($def['settings'] as $sk => $sv) {
        if (!isset($data['settings'][$sk])) {
            $data['settings'][$sk] = $sv;
        }
    }
    return $data;
}

/**
 * Atomic Read-Modify-Write under exclusive flock()
 */
function with_store($callback, $mutate = false) {
    ensure_data_dir();
    $fp = @fopen(GY_STORE_FILE, 'c+');
    if (!$fp) {
        respond_json(['ok' => false, 'error' => 'Không thể mở kho lưu trữ dữ liệu trên máy chủ.'], 500);
    }
    $lockType = $mutate ? LOCK_EX : LOCK_SH;
    if (!flock($fp, $lockType)) {
        fclose($fp);
        respond_json(['ok' => false, 'error' => 'Hệ thống đang bận xử lý giao dịch, vui lòng thử lại.'], 503);
    }

    rewind($fp);
    $raw = stream_get_contents($fp);
    $store = parse_store_raw($raw);
    $migrated = false;

    if ($store === null && file_exists(GY_LEGACY_JSON)) {
        $legacyRaw = @file_get_contents(GY_LEGACY_JSON);
        $legacy = json_decode($legacyRaw, true);
        if (is_array($legacy)) {
            $store = $legacy;
            $migrated = true;
        }
    }

    $isNew = ($store === null);
    $store = normalize_store($store);

    $result = $callback($store);

    if ($mutate || $isNew || $migrated) {
        if (!$mutate) {
            flock($fp, LOCK_UN);
            flock($fp, LOCK_EX);
        }
        $encoded = GY_PHP_GUARD . json_encode($store, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, $encoded);
        fflush($fp);
        if ($migrated && file_exists(GY_LEGACY_JSON)) {
            @unlink(GY_LEGACY_JSON);
        }
    }

    flock($fp, LOCK_UN);
    fclose($fp);
    return $result;
}

function respond_json($payload, $code = 200) {
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function clean_str($val, $maxLen = 250) {
    if (!is_scalar($val)) return '';
    $s = trim((string)$val);
    return function_exists('mb_substr') ? mb_substr($s, 0, $maxLen, 'UTF-8') : substr($s, 0, $maxLen);
}

function read_json_input() {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') return [];
    if (strlen($raw) > GY_MAX_BODY) {
        respond_json(['ok' => false, 'error' => 'Dữ liệu gửi lên vượt quá giới hạn cho phép.'], 413);
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function b64url_enc($str) {
    return rtrim(strtr(base64_encode($str), '+/', '-_'), '=');
}

function b64url_dec($str) {
    $pad = strlen($str) % 4;
    if ($pad > 0) $str .= str_repeat('=', 4 - $pad);
    return base64_decode(strtr($str, '-_', '+/'));
}

function issue_token($sub, $role, $secret, $ttl = 604800) {
    $payload = json_encode([
        'sub' => $sub,
        'role' => $role,
        'exp' => time() + $ttl
    ]);
    $b64 = b64url_enc($payload);
    $sig = b64url_enc(hash_hmac('sha256', $b64, $secret, true));
    return $b64 . '.' . $sig;
}

function verify_token($token, $secret) {
    if (!is_string($token) || strpos($token, '.') === false) return null;
    $parts = explode('.', $token, 2);
    $expected = b64url_enc(hash_hmac('sha256', $parts[0], $secret, true));
    if (!hash_equals($expected, $parts[1])) return null;
    $payload = json_decode(b64url_dec($parts[0]), true);
    if (!is_array($payload) || empty($payload['exp']) || $payload['exp'] < time()) return null;
    return $payload;
}

function get_request_token() {
    if (!empty($_SERVER['HTTP_X_GY_TOKEN'])) {
        return trim($_SERVER['HTTP_X_GY_TOKEN']);
    }
    $auth = '';
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $auth = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $auth = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (stripos($auth, 'Bearer ') === 0) {
        return trim(substr($auth, 7));
    }
    return '';
}

function strip_paid_delivery($prod) {
    if (!is_array($prod)) return $prod;
    if (empty($prod['isFree'])) {
        unset($prod['deliveryB2C'], $prod['deliveryB2B']);
    }
    return $prod;
}

function build_item_delivery($item, $overrides) {
    $id = isset($item['id']) ? $item['id'] : '';
    $tier = isset($item['tier']) ? $item['tier'] : 'b2c';
    $ov = isset($overrides[$id]) ? $overrides[$id] : [];

    $defaultCanva = 'https://www.canva.com/templates/?query=' . rawurlencode($id . ' backdrop party');
    $defaultDrive = 'https://drive.google.com/drive/u/0/search?q=' . rawurlencode($id . '_CMYK_300DPI');

    $b2c = isset($ov['deliveryB2C']) && is_array($ov['deliveryB2C']) ? $ov['deliveryB2C'] : [];
    $b2b = isset($ov['deliveryB2B']) && is_array($ov['deliveryB2B']) ? $ov['deliveryB2B'] : [];

    if ($tier === 'b2b' || $tier === 'combo') {
        return [
            'canvaUrl' => !empty($b2b['canvaUrl']) ? $b2b['canvaUrl'] : (!empty($b2c['canvaUrl']) ? $b2c['canvaUrl'] : $defaultCanva),
            'psdAiUrl' => !empty($b2b['psdAiUrl']) ? $b2b['psdAiUrl'] : $defaultDrive,
            'fontPackUrl' => !empty($b2b['fontPackUrl']) ? $b2b['fontPackUrl'] : '',
            'note' => !empty($b2b['note']) ? $b2b['note'] : 'Gói Xưởng In B2B: PSD tách layer CMYK 300 DPI + Vector AI/CDR + Bộ Font Việt hóa.'
        ];
    }
    return [
        'canvaUrl' => !empty($b2c['canvaUrl']) ? $b2c['canvaUrl'] : $defaultCanva,
        'jpgHighResUrl' => !empty($b2c['jpgHighResUrl']) ? $b2c['jpgHighResUrl'] : '',
        'note' => !empty($b2c['note']) ? $b2c['note'] : 'Gói Gia Đình B2C: Mở link Canva đổi tên bé trên điện thoại + Xuất PDF Print 300 DPI.'
    ];
}

function format_order_for_client($order, $overrides) {
    $out = $order;
    unset($out['activationPin']);
    if (isset($out['status']) && $out['status'] === 'paid') {
        foreach ($out['items'] as &$it) {
            if (empty($it['delivery'])) {
                $it['delivery'] = build_item_delivery($it, $overrides);
            }
        }
        unset($it);
    } else {
        foreach ($out['items'] as &$it) {
            unset($it['delivery']);
        }
        unset($it);
    }
    return $out;
}

function has_prior_paid_order($store, $username, $contact) {
    $contactNorm = strtolower(trim((string)$contact));
    foreach ($store['orders'] as $o) {
        if (empty($o['status']) || $o['status'] !== 'paid') continue;
        if (isset($o['totalPaid']) && (int)$o['totalPaid'] <= 0) continue; // Free sample does not consume first-order coupon
        if ($username && !empty($o['username']) && strtolower($o['username']) === strtolower($username)) {
            return true;
        }
        if ($contactNorm !== '' && !empty($o['customerContact']) && strtolower(trim($o['customerContact'])) === $contactNorm) {
            return true;
        }
    }
    return false;
}

// =========================================================================
// PAYOS V2 OFFICIAL API & HMAC-SHA256 HELPERS
// =========================================================================
function payos_is_ready($settings) {
    if (empty($settings['payos']) || !is_array($settings['payos'])) return false;
    $p = $settings['payos'];
    $hasKeys = !empty($p['clientId']) && !empty($p['apiKey']) && !empty($p['checksumKey']);
    return $hasKeys && (!isset($p['enabled']) || !empty($p['enabled']));
}

function payos_sync_pending_topups(&$store, $username) {
    if (!payos_is_ready($store['settings'])) return;
    foreach ($store['topups'] as &$tp) {
        if ($tp['status'] === 'pending' && !empty($tp['username']) && strtolower($tp['username']) === strtolower($username) && !empty($tp['payosOrderInt'])) {
            $poCheck = payos_http_call('GET', '/v2/payment-requests/' . (int)$tp['payosOrderInt'], $store['settings']['payos']);
            if (!empty($poCheck['body']['code']) && $poCheck['body']['code'] === '00' && !empty($poCheck['body']['data']['status'])) {
                $remoteSt = strtoupper($poCheck['body']['data']['status']);
                if ($remoteSt === 'PAID') {
                    $tp['status'] = 'approved';
                    $tp['approvedAt'] = date('c');
                    $tp['approvedBy'] = 'payos_api_poll';
                    if (isset($store['users'][$username])) {
                        $store['users'][$username]['balance'] = (int)$store['users'][$username]['balance'] + (int)$tp['credit'];
                    }
                } elseif ($remoteSt === 'CANCELLED' || $remoteSt === 'EXPIRED') {
                    $tp['status'] = 'rejected';
                }
            }
        }
    }
    unset($tp);
}

function payos_detect_base_url($inputBase = '') {
    if ($inputBase !== '' && preg_match('#^https?://#i', $inputBase)) {
        return rtrim($inputBase, '/');
    }
    $proto = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        $proto = explode(',', $_SERVER['HTTP_X_FORWARDED_PROTO'])[0];
    }
    $host = !empty($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost';
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
    return $proto . '://' . $host . ($dir !== '' ? $dir : '');
}

function payos_http_call($method, $path, $payosCfg, $bodyArr = null) {
    $url = 'https://api-merchant.payos.vn' . $path;
    $headers = [
        'Content-Type: application/json',
        'x-client-id: ' . trim($payosCfg['clientId']),
        'x-api-key: ' . trim($payosCfg['apiKey'])
    ];
    $jsonBody = ($bodyArr !== null) ? json_encode($bodyArr, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null;

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        curl_setopt($ch, CURLOPT_TIMEOUT, 12);
        if ($jsonBody !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $jsonBody);
        }
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($resp === false) {
            return ['ok' => false, 'error' => 'Lỗi kết nối PayOS: ' . $err];
        }
        $decoded = json_decode($resp, true);
        return ['ok' => ($httpCode >= 200 && $httpCode < 300), 'httpCode' => $httpCode, 'body' => $decoded];
    }

    $opts = [
        'http' => [
            'method' => $method,
            'header' => implode("\r\n", $headers),
            'timeout' => 12,
            'ignore_errors' => true
        ]
    ];
    if ($jsonBody !== null) {
        $opts['http']['content'] = $jsonBody;
    }
    $ctx = stream_context_create($opts);
    $resp = @file_get_contents($url, false, $ctx);
    if ($resp === false) {
        return ['ok' => false, 'error' => 'Máy chủ không thể gọi ra api-merchant.payos.vn'];
    }
    return ['ok' => true, 'body' => json_decode($resp, true)];
}

function payos_generate_int_code($store) {
    for ($i = 0; $i < 10; $i++) {
        $candidate = (int)(substr((string)time(), -5) . (string)mt_rand(1000, 9999));
        if ($candidate < 100000) $candidate += 100000;
        $clash = false;
        foreach ($store['orders'] as $o) {
            if (!empty($o['payosOrderInt']) && (int)$o['payosOrderInt'] === $candidate) { $clash = true; break; }
        }
        foreach ($store['topups'] as $t) {
            if (!empty($t['payosOrderInt']) && (int)$t['payosOrderInt'] === $candidate) { $clash = true; break; }
        }
        if (!$clash) return $candidate;
    }
    return (int)(mt_rand(100000000, 999999999));
}

function payos_create_payment_link($payosCfg, $orderInt, $amount, $description, $returnUrl, $cancelUrl) {
    $descClean = substr(preg_replace('/[^A-Za-z0-9 ]/', '', $description), 0, 25);
    $amt = (int)$amount;
    $oid = (int)$orderInt;
    $signStr = "amount={$amt}&cancelUrl={$cancelUrl}&description={$descClean}&orderCode={$oid}&returnUrl={$returnUrl}";
    $signature = hash_hmac('sha256', $signStr, trim($payosCfg['checksumKey']));

    $expUnix = time() + 900; // Giới hạn thanh toán 15 phút
    $payload = [
        'orderCode' => $oid,
        'amount' => $amt,
        'description' => $descClean,
        'cancelUrl' => $cancelUrl,
        'returnUrl' => $returnUrl,
        'expiredAt' => $expUnix,
        'signature' => $signature
    ];
    $res = payos_http_call('POST', '/v2/payment-requests', $payosCfg, $payload);
    if (empty($res['body']) || !is_array($res['body'])) {
        return ['ok' => false, 'error' => isset($res['error']) ? $res['error'] : 'Phản hồi PayOS không hợp lệ'];
    }
    $b = $res['body'];
    if (!isset($b['code']) || $b['code'] !== '00' || empty($b['data'])) {
        return ['ok' => false, 'error' => isset($b['desc']) ? $b['desc'] : 'PayOS từ chối tạo link thanh toán'];
    }
    $d = $b['data'];
    $bin = isset($d['bin']) ? $d['bin'] : '970422';
    $accNo = isset($d['accountNumber']) ? $d['accountNumber'] : '';
    $accName = isset($d['accountName']) ? $d['accountName'] : '';
    $memo = isset($d['description']) ? $d['description'] : $descClean;
    $qrRaw = isset($d['qrCode']) ? $d['qrCode'] : '';
    $qrImgUrl = ($qrRaw !== '')
        ? ('https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=' . rawurlencode($qrRaw))
        : (($accNo !== '')
            ? ('https://img.vietqr.io/image/' . rawurlencode($bin) . '-' . rawurlencode($accNo) . '-compact2.png?amount=' . $amt . '&addInfo=' . rawurlencode($memo) . '&accountName=' . rawurlencode($accName))
            : '');

    return [
        'ok' => true,
        'data' => [
            'orderInt' => $oid,
            'paymentLinkId' => isset($d['paymentLinkId']) ? $d['paymentLinkId'] : '',
            'checkoutUrl' => isset($d['checkoutUrl']) ? $d['checkoutUrl'] : '',
            'qrCodeRaw' => $qrRaw,
            'qrImageUrl' => $qrImgUrl,
            'bin' => $bin,
            'accountNumber' => $accNo,
            'accountName' => $accName,
            'description' => $memo,
            'amount' => $amt,
            'expiredAtUnix' => $expUnix,
            'expiresAt' => gmdate('c', $expUnix)
        ]
    ];
}

function payos_cancel_payment_link($payosCfg, $orderInt, $reason = 'Khách hàng hủy thanh toán') {
    if (empty($orderInt) || !payos_is_ready(['payos' => $payosCfg])) return null;
    return payos_http_call('POST', '/v2/payment-requests/' . (int)$orderInt . '/cancel', $payosCfg, ['cancellationReason' => $reason]);
}

function payos_normalize_sign_val($val) {
    if ($val === null || $val === 'null' || $val === 'undefined') return '';
    if (is_bool($val)) return $val ? 'true' : 'false';
    if (is_array($val)) {
        $isAssoc = array_keys($val) !== range(0, count($val) - 1);
        if ($isAssoc) {
            ksort($val);
        } else {
            foreach ($val as &$elem) {
                if (is_array($elem)) ksort($elem);
            }
            unset($elem);
        }
        return json_encode($val, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    return (string)$val;
}

function payos_verify_webhook_signature($payload, $checksumKey) {
    if (empty($payload['data']) || !is_array($payload['data']) || empty($payload['signature'])) {
        return false;
    }
    $data = $payload['data'];
    ksort($data);
    $parts = [];
    foreach ($data as $k => $v) {
        $parts[] = $k . '=' . payos_normalize_sign_val($v);
    }
    $signStr = implode('&', $parts);
    $expected = hash_hmac('sha256', $signStr, trim($checksumKey));
    return hash_equals($expected, (string)$payload['signature']);
}

$action = isset($_GET['action']) ? clean_str($_GET['action'], 60) : 'ping';

if ($action === 'ping') {
    ensure_data_dir();
    respond_json([
        'ok' => true,
        'engine' => 'php-flat-secure',
        'version' => '2.2',
        'timezone' => 'Asia/Ho_Chi_Minh',
        'serverTimeMs' => (int)round(microtime(true) * 1000)
    ]);
}

$input = read_json_input();
$reqToken = get_request_token();

switch ($action) {
    // =========================================================================
    // 1. PUBLIC CONFIG & CATALOG OVERRIDES
    // =========================================================================
    case 'public_config':
        $data = with_store(function (&$store) {
            $safeOverrides = [];
            foreach ($store['productOverrides'] as $pid => $ov) {
                $safeOverrides[$pid] = strip_paid_delivery($ov);
            }
            $publicReviews = [];
            foreach ($store['reviews'] as $rv) {
                if (empty($rv['hidden'])) {
                    $publicReviews[] = $rv;
                }
            }
            $publicSettings = $store['settings'];
            $publicSettings['payosEnabled'] = payos_is_ready($store['settings']);
            unset($publicSettings['webhookSecret'], $publicSettings['payos']);
            return [
                'ok' => true,
                'serverTimeMs' => (int)round(microtime(true) * 1000),
                'settings' => $publicSettings,
                'productOverrides' => $safeOverrides,
                'deletedProducts' => $store['deletedProducts'],
                'reviews' => $publicReviews
            ];
        }, false);
        respond_json($data);
        break;

    // =========================================================================
    // 2. USER AUTHENTICATION & ACCOUNT
    // =========================================================================
    case 'auth_register':
    case 'register':
        $res = with_store(function (&$store) use ($input) {
            $username = strtolower(clean_str(isset($input['username']) ? $input['username'] : '', 40));
            $pass = isset($input['password']) ? (string)$input['password'] : '';
            $pin = clean_str(isset($input['recoveryPin']) ? $input['recoveryPin'] : '', 30);

            if (!preg_match('/^[a-z0-9_@.\-]{3,40}$/', $username)) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Tên tài khoản / SĐT cần từ 3–40 ký tự (chữ, số, dấu gạch dưới).'];
            }
            if (strlen($pass) < 4) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Mật khẩu cần tối thiểu 4 ký tự.'];
            }
            if (strlen($pin) < 4) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Mã PIN khôi phục cần tối thiểu 4 ký tự (dùng khi quên mật khẩu).'];
            }
            if (isset($store['users'][$username])) {
                return ['_code' => 409, 'ok' => false, 'error' => 'Tài khoản này đã tồn tại, vui lòng chuyển sang Đăng nhập.'];
            }

            $store['users'][$username] = [
                'username' => $username,
                'pass_hash' => password_hash($pass, PASSWORD_DEFAULT),
                'recovery_hash' => password_hash($pin, PASSWORD_DEFAULT),
                'balance' => 0,
                'locked' => false,
                'created_at' => date('c')
            ];

            $token = issue_token($username, 'user', $store['meta']['jwt_secret']);
            return [
                'ok' => true,
                'token' => $token,
                'user' => [
                    'username' => $username,
                    'balance' => 0,
                    'orders' => [],
                    'topups' => []
                ]
            ];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'auth_login':
        $res = with_store(function (&$store) use ($input) {
            $username = strtolower(clean_str(isset($input['username']) ? $input['username'] : '', 40));
            $pass = isset($input['password']) ? (string)$input['password'] : '';

            if (empty($store['users'][$username]) || empty($store['users'][$username]['pass_hash'])) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Không tìm thấy tài khoản này. Hãy đăng ký tài khoản mới!'];
            }
            $u = $store['users'][$username];
            if (!empty($u['locked'])) {
                return ['_code' => 403, 'ok' => false, 'error' => 'Tài khoản đang tạm khóa. Vui lòng liên hệ Zalo hỗ trợ.'];
            }
            $passValid = false;
            if (!empty($u['pass_hash'])) {
                $passValid = password_verify($pass, $u['pass_hash']);
            } elseif (!empty($u['passHash']) && strpos($u['passHash'], 'sha256$') === 0) {
                $legacyDigest = 'sha256$' . hash('sha256', 'GYT_V21_SALT::' . $pass);
                if (hash_equals($legacyDigest, $u['passHash'])) {
                    $passValid = true;
                    $store['users'][$username]['pass_hash'] = password_hash($pass, PASSWORD_DEFAULT);
                }
            }
            if (!$passValid) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Mật khẩu chưa chính xác.'];
            }

            payos_sync_pending_topups($store, $username);
            $u = $store['users'][$username];

            $userOrders = [];
            foreach ($store['orders'] as $o) {
                if (!empty($o['username']) && strtolower($o['username']) === $username) {
                    $userOrders[] = format_order_for_client($o, $store['productOverrides']);
                }
            }
            $userTopups = [];
            foreach ($store['topups'] as $tp) {
                if (!empty($tp['username']) && strtolower($tp['username']) === $username) {
                    $userTopups[] = $tp;
                }
            }

            $token = issue_token($username, 'user', $store['meta']['jwt_secret']);
            return [
                'ok' => true,
                'token' => $token,
                'user' => [
                    'username' => $username,
                    'balance' => (int)$u['balance'],
                    'orders' => $userOrders,
                    'topups' => $userTopups
                ]
            ];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'auth_reset_password':
        $res = with_store(function (&$store) use ($input) {
            $username = strtolower(clean_str(isset($input['username']) ? $input['username'] : '', 40));
            $pin = clean_str(isset($input['recoveryPin']) ? $input['recoveryPin'] : '', 30);
            $newPass = isset($input['newPassword']) ? (string)$input['newPassword'] : '';

            if (empty($store['users'][$username])) {
                return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy tài khoản này.'];
            }
            if (strlen($newPass) < 4) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Mật khẩu mới cần tối thiểu 4 ký tự.'];
            }
            $u = $store['users'][$username];
            if (empty($u['recovery_hash']) || !password_verify($pin, $u['recovery_hash'])) {
                return ['_code' => 403, 'ok' => false, 'error' => 'Mã PIN khôi phục không đúng. Nếu quên mã PIN, hãy nhắn Zalo 0336676216 để Admin cấp lại.'];
            }

            $store['users'][$username]['pass_hash'] = password_hash($newPass, PASSWORD_DEFAULT);
            return ['ok' => true];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'user_me':
        $res = with_store(function (&$store) use ($reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'user' || empty($store['users'][$claims['sub']])) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Phiên đăng nhập đã hết hạn.'];
            }
            $username = $claims['sub'];
            payos_sync_pending_topups($store, $username);
            $u = $store['users'][$username];
            $userOrders = [];
            foreach ($store['orders'] as $o) {
                if (!empty($o['username']) && strtolower($o['username']) === $username) {
                    $userOrders[] = format_order_for_client($o, $store['productOverrides']);
                }
            }
            $userTopups = [];
            foreach ($store['topups'] as $tp) {
                if (!empty($tp['username']) && strtolower($tp['username']) === $username) {
                    $userTopups[] = $tp;
                }
            }
            return [
                'ok' => true,
                'user' => [
                    'username' => $username,
                    'balance' => (int)$u['balance'],
                    'orders' => $userOrders,
                    'topups' => $userTopups
                ]
            ];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    // =========================================================================
    // 3. CHECKOUT, ORDERS & WALLET TOP-UPS
    // =========================================================================
    case 'create_order':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            $username = ($claims && $claims['role'] === 'user' && isset($store['users'][$claims['sub']])) ? $claims['sub'] : null;

            $rawItems = isset($input['items']) && is_array($input['items']) ? $input['items'] : [];
            if (!count($rawItems) || count($rawItems) > 50) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Danh sách sản phẩm trong đơn không hợp lệ.'];
            }

            $method = clean_str(isset($input['method']) ? $input['method'] : 'guest_qr', 20);
            $couponCode = strtoupper(clean_str(isset($input['coupon']) ? $input['coupon'] : '', 30));
            $customerContact = clean_str(isset($input['customerContact']) ? $input['customerContact'] : '', 100);
            $customerName = clean_str(isset($input['customerName']) ? $input['customerName'] : '', 80);
            $transferRef = clean_str(isset($input['transferRef']) ? $input['transferRef'] : '', 60);

            $items = [];
            $subtotal = 0;
            foreach ($rawItems as $ri) {
                $pid = clean_str(isset($ri['id']) ? $ri['id'] : '', 30);
                $tier = clean_str(isset($ri['tier']) ? $ri['tier'] : 'b2c', 15);
                $title = clean_str(isset($ri['title']) ? $ri['title'] : $pid, 160);
                $tierLabel = clean_str(isset($ri['tierLabel']) ? $ri['tierLabel'] : $tier, 80);
                $price = isset($ri['price']) ? max(0, (int)$ri['price']) : 0;

                // Authoritative server override check if product exists in productOverrides
                if (isset($store['productOverrides'][$pid])) {
                    $ov = $store['productOverrides'][$pid];
                    if (!empty($ov['isFree'])) {
                        $price = 0;
                    } elseif (!empty($ov['isCombo']) && isset($ov['priceB2B'])) {
                        $price = max(0, (int)$ov['priceB2B']);
                    } elseif ($tier === 'b2b' && isset($ov['priceB2B'])) {
                        $price = max(0, (int)$ov['priceB2B']);
                    } elseif (isset($ov['priceB2C'])) {
                        $price = max(0, (int)$ov['priceB2C']);
                    }
                    if (!empty($ov['title'])) $title = $ov['title'];
                }

                $subtotal += $price;
                $items[] = [
                    'id' => $pid,
                    'title' => $title,
                    'tier' => $tier,
                    'tierLabel' => $tierLabel,
                    'price' => $price
                ];
            }

            // Coupon validation (including first-order check)
            $discount = 0;
            $appliedCoupon = '';
            if ($couponCode !== '' && isset($store['settings']['coupons'][$couponCode])) {
                $cp = $store['settings']['coupons'][$couponCode];
                $isActive = !isset($cp['active']) || !empty($cp['active']);
                if ($isActive && $subtotal >= (int)$cp['minOrder']) {
                    if (!empty($cp['firstOrderOnly']) && has_prior_paid_order($store, $username, $customerContact)) {
                        return ['_code' => 400, 'ok' => false, 'error' => "Mã {$couponCode} chỉ áp dụng cho đơn hàng đầu tiên của bạn."];
                    }
                    $discount = (int)round($subtotal * ((float)$cp['percent']) / 100);
                    $appliedCoupon = $couponCode;
                }
            }

            $finalTotal = max(0, $subtotal - $discount);
            $suffix = strtoupper(substr(random_hex(4), 0, 6));

            if ($finalTotal === 0) {
                $orderCode = 'FREE-' . $suffix;
                $status = 'paid';
                $methodLabel = 'Tải thử miễn phí 0đ';
            } elseif ($method === 'wallet') {
                if (!$username) {
                    return ['_code' => 401, 'ok' => false, 'error' => 'Vui lòng đăng nhập tài khoản để thanh toán bằng Ví.'];
                }
                $u = &$store['users'][$username];
                if (!empty($u['locked'])) {
                    return ['_code' => 403, 'ok' => false, 'error' => 'Tài khoản đang bị tạm khóa.'];
                }
                if ((int)$u['balance'] < $finalTotal) {
                    return ['_code' => 400, 'ok' => false, 'error' => 'Số dư Ví không đủ để thanh toán đơn hàng này.'];
                }
                $u['balance'] = (int)$u['balance'] - $finalTotal;
                $orderCode = 'WL-' . $suffix;
                $status = 'paid';
                $methodLabel = 'Ví tài khoản';
                if ($customerContact === '') $customerContact = $username;
            } else {
                if ($customerContact === '' && !$username) {
                    return ['_code' => 400, 'ok' => false, 'error' => 'Vui lòng nhập SĐT Zalo hoặc Email để bảo hành & tra cứu đơn hàng.'];
                }
                $orderCode = !empty($input['orderCode']) && preg_match('/^QR-[A-Z0-9]{5,10}$/', $input['orderCode'])
                    ? $input['orderCode']
                    : ('QR-' . $suffix);

                // Prevent duplicate orderCode submission
                foreach ($store['orders'] as $existing) {
                    if ($existing['orderCode'] === $orderCode) {
                        return [
                            'ok' => true,
                            'order' => format_order_for_client($existing, $store['productOverrides'])
                        ];
                    }
                }

                $status = 'pending';
                $methodLabel = 'PayOS';
            }

            $activationPin = strtoupper(substr(random_hex(4), 0, 6));
            $payosData = null;
            $payosOrderInt = null;

            if ($status === 'pending' && $method !== 'wallet') {
                if (!payos_is_ready($store['settings'])) {
                    return ['_code' => 400, 'ok' => false, 'error' => 'Cổng PayOS chưa được gắn đủ 3 khóa (Client ID, API Key, Checksum Key) trong trang Admin.'];
                }
                $payosOrderInt = payos_generate_int_code($store);
                $baseUrl = payos_detect_base_url(isset($input['clientOriginUrl']) ? clean_str($input['clientOriginUrl'], 200) : '');
                $retUrl = $baseUrl . '/index.html?payos=return&order=' . rawurlencode($orderCode);
                $canUrl = $baseUrl . '/index.html?payos=cancel&order=' . rawurlencode($orderCode);
                $poRes = payos_create_payment_link($store['settings']['payos'], $payosOrderInt, $finalTotal, 'GYT ' . $payosOrderInt, $retUrl, $canUrl);
                if (empty($poRes['ok']) || empty($poRes['data'])) {
                    return ['_code' => 400, 'ok' => false, 'error' => 'PayOS lỗi: ' . (isset($poRes['error']) ? $poRes['error'] : 'Không tạo được mã thanh toán')];
                }
                $payosData = $poRes['data'];
            }

            $order = [
                'orderCode' => $orderCode,
                'payosOrderInt' => $payosOrderInt,
                'payos' => $payosData,
                'date' => date('d/m/Y • H:i:s'),
                'createdAt' => date('c'),
                'status' => $status, // pending | paid | rejected
                'method' => $methodLabel,
                'paymentChannel' => $method,
                'username' => $username,
                'customerName' => $customerName,
                'customerContact' => $customerContact,
                'transferRef' => $transferRef,
                'memo' => $payosData ? $payosData['description'] : ('GYT ' . $orderCode),
                'coupon' => $appliedCoupon,
                'subtotal' => $subtotal,
                'discount' => $discount,
                'totalPaid' => $finalTotal,
                'activationPin' => $activationPin,
                'items' => $items
            ];

            array_unshift($store['orders'], $order);

            return [
                'ok' => true,
                'order' => format_order_for_client($order, $store['productOverrides']),
                'balance' => $username ? (int)$store['users'][$username]['balance'] : null
            ];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'check_order':
        $pin = strtoupper(clean_str(isset($input['activationPin']) ? $input['activationPin'] : '', 20));
        $res = with_store(function (&$store) use ($input, $pin) {
            $orderCode = strtoupper(clean_str(isset($input['orderCode']) ? $input['orderCode'] : '', 30));
            foreach ($store['orders'] as &$o) {
                if (strtoupper($o['orderCode']) === $orderCode) {
                    if ($pin !== '' && $o['status'] === 'pending' && !empty($o['activationPin']) && hash_equals(strtoupper($o['activationPin']), $pin)) {
                        $o['status'] = 'paid';
                        $o['approvedAt'] = date('c');
                        $o['approvedBy'] = 'activation_pin';
                    } elseif ($o['status'] === 'pending' && !empty($o['payosOrderInt']) && payos_is_ready($store['settings'])) {
                        $poCheck = payos_http_call('GET', '/v2/payment-requests/' . (int)$o['payosOrderInt'], $store['settings']['payos']);
                        if (!empty($poCheck['body']['code']) && $poCheck['body']['code'] === '00' && !empty($poCheck['body']['data']['status'])) {
                            $remoteSt = strtoupper($poCheck['body']['data']['status']);
                            if ($remoteSt === 'PAID') {
                                $o['status'] = 'paid';
                                $o['approvedAt'] = date('c');
                                $o['approvedBy'] = 'payos_api_poll';
                            } elseif ($remoteSt === 'CANCELLED' || $remoteSt === 'EXPIRED' || (!empty($o['payos']['expiredAtUnix']) && time() >= (int)$o['payos']['expiredAtUnix'])) {
                                $o['status'] = 'rejected';
                                $o['rejectReason'] = $remoteSt === 'CANCELLED' ? 'Đã hủy trên PayOS' : 'Hết hạn thanh toán 15 phút';
                            }
                        } elseif (!empty($o['payos']['expiredAtUnix']) && time() >= (int)$o['payos']['expiredAtUnix']) {
                            $o['status'] = 'rejected';
                            $o['rejectReason'] = 'Hết hạn thanh toán 15 phút';
                        }
                    }
                    return [
                        'ok' => true,
                        'order' => format_order_for_client($o, $store['productOverrides'])
                    ];
                }
            }
            unset($o);
            return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy mã đơn hàng này.'];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'lookup_orders':
        $res = with_store(function (&$store) use ($input) {
            $q = strtolower(clean_str(isset($input['query']) ? $input['query'] : '', 100));
            if (strlen($q) < 4) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Vui lòng nhập tối thiểu 4 ký tự (Mã đơn hoặc SĐT / Email).'];
            }
            $matches = [];
            foreach ($store['orders'] as $o) {
                $codeMatch = strtolower($o['orderCode']) === $q;
                $contactMatch = !empty($o['customerContact']) && strtolower(trim($o['customerContact'])) === $q;
                if ($codeMatch || $contactMatch) {
                    $matches[] = format_order_for_client($o, $store['productOverrides']);
                }
            }
            return ['ok' => true, 'orders' => $matches];
        }, false);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'create_topup':
    case 'topup':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'user' || empty($store['users'][$claims['sub']])) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Vui lòng đăng nhập tài khoản trước khi nạp ví.'];
            }
            $username = $claims['sub'];
            $paid = isset($input['amount']) ? (int)$input['amount'] : (isset($input['paid']) ? (int)$input['paid'] : 0);
            $transferRef = clean_str(isset($input['transferRef']) ? $input['transferRef'] : '', 60);
            if ($paid < 10000) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Mức nạp tối thiểu là 10.000 đ.'];
            }

            if (!payos_is_ready($store['settings'])) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Cổng PayOS chưa được gắn đủ 3 khóa trong trang Admin.'];
            }

            // Standard 1:1 wallet top-up (no B2B bonus tiers)
            $bonusPercent = 0;
            $credit = $paid;
            $suffix = strtoupper(substr(random_hex(4), 0, 6));
            $topupCode = !empty($input['topupCode']) && preg_match('/^TP-[A-Z0-9]{5,10}$/', $input['topupCode'])
                ? $input['topupCode']
                : ('TP-' . $suffix);

            $status = 'pending';
            $payosOrderInt = payos_generate_int_code($store);
            $baseUrl = payos_detect_base_url(isset($input['clientOriginUrl']) ? clean_str($input['clientOriginUrl'], 200) : '');
            $retUrl = $baseUrl . '/index.html?payos=topup_return&topup=' . rawurlencode($topupCode);
            $canUrl = $baseUrl . '/index.html?payos=topup_cancel&topup=' . rawurlencode($topupCode);
            $poRes = payos_create_payment_link($store['settings']['payos'], $payosOrderInt, $paid, 'NAPVI ' . $payosOrderInt, $retUrl, $canUrl);
            if (empty($poRes['ok']) || empty($poRes['data'])) {
                return ['_code' => 400, 'ok' => false, 'error' => 'PayOS lỗi: ' . (isset($poRes['error']) ? $poRes['error'] : 'Không tạo được mã nạp ví')];
            }
            $payosData = $poRes['data'];

            $tp = [
                'topupCode' => $topupCode,
                'payosOrderInt' => $payosOrderInt,
                'payos' => $payosData,
                'username' => $username,
                'date' => date('d/m/Y • H:i:s'),
                'createdAt' => date('c'),
                'paid' => $paid,
                'bonusPercent' => $bonusPercent,
                'credit' => $credit,
                'memo' => $payosData['description'],
                'transferRef' => $transferRef,
                'status' => $status
            ];
            array_unshift($store['topups'], $tp);

            return [
                'ok' => true,
                'topup' => $tp,
                'balance' => (int)$store['users'][$username]['balance']
            ];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'check_topup':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'user' || empty($store['users'][$claims['sub']])) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Vui lòng đăng nhập lại.'];
            }
            $username = $claims['sub'];
            payos_sync_pending_topups($store, $username);
            $topupCode = strtoupper(clean_str(isset($input['topupCode']) ? $input['topupCode'] : '', 30));
            foreach ($store['topups'] as $tp) {
                if (strtoupper($tp['topupCode']) === $topupCode && strtolower($tp['username']) === strtolower($username)) {
                    return [
                        'ok' => true,
                        'topup' => $tp,
                        'balance' => (int)$store['users'][$username]['balance']
                    ];
                }
            }
            return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy lệnh nạp ví.'];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'cancel_order':
        $res = with_store(function (&$store) use ($input) {
            $orderCode = strtoupper(clean_str(isset($input['orderCode']) ? $input['orderCode'] : '', 30));
            foreach ($store['orders'] as &$o) {
                if (strtoupper($o['orderCode']) === $orderCode) {
                    if ($o['status'] === 'pending') {
                        if (!empty($o['payosOrderInt']) && payos_is_ready($store['settings'])) {
                            $poCheck = payos_http_call('GET', '/v2/payment-requests/' . (int)$o['payosOrderInt'], $store['settings']['payos']);
                            if (!empty($poCheck['body']['code']) && $poCheck['body']['code'] === '00' && strtoupper((string)($poCheck['body']['data']['status'] ?? '')) === 'PAID') {
                                $o['status'] = 'paid';
                                $o['approvedAt'] = date('c');
                                $o['approvedBy'] = 'payos_api_poll';
                                return ['ok' => true, 'order' => format_order_for_client($o, $store['productOverrides'])];
                            }
                            payos_cancel_payment_link($store['settings']['payos'], (int)$o['payosOrderInt'], 'Khách hàng hủy thanh toán');
                        }
                        $o['status'] = 'rejected';
                        $o['rejectReason'] = 'Khách hàng đã hủy thanh toán';
                    }
                    return ['ok' => true, 'order' => format_order_for_client($o, $store['productOverrides'])];
                }
            }
            unset($o);
            return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy đơn hàng để hủy.'];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'cancel_topup':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'user' || empty($store['users'][$claims['sub']])) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Vui lòng đăng nhập lại.'];
            }
            $username = $claims['sub'];
            $topupCode = strtoupper(clean_str(isset($input['topupCode']) ? $input['topupCode'] : '', 30));
            foreach ($store['topups'] as &$tp) {
                if (strtoupper($tp['topupCode']) === $topupCode && strtolower($tp['username']) === strtolower($username)) {
                    if ($tp['status'] === 'pending') {
                        if (!empty($tp['payosOrderInt']) && payos_is_ready($store['settings'])) {
                            $poCheck = payos_http_call('GET', '/v2/payment-requests/' . (int)$tp['payosOrderInt'], $store['settings']['payos']);
                            if (!empty($poCheck['body']['code']) && $poCheck['body']['code'] === '00' && strtoupper((string)($poCheck['body']['data']['status'] ?? '')) === 'PAID') {
                                $tp['status'] = 'approved';
                                $tp['approvedAt'] = date('c');
                                $tp['approvedBy'] = 'payos_api_poll';
                                $store['users'][$username]['balance'] = (int)$store['users'][$username]['balance'] + (int)$tp['credit'];
                                return ['ok' => true, 'topup' => $tp, 'balance' => (int)$store['users'][$username]['balance']];
                            }
                            payos_cancel_payment_link($store['settings']['payos'], (int)$tp['payosOrderInt'], 'Khách hàng hủy thanh toán nạp ví');
                        }
                        $tp['status'] = 'rejected';
                        $tp['rejectReason'] = 'Khách hàng đã hủy thanh toán';
                    }
                    return ['ok' => true, 'topup' => $tp, 'balance' => (int)$store['users'][$username]['balance']];
                }
            }
            unset($tp);
            return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy lệnh nạp ví.'];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    // =========================================================================
    // 4. VIETQR BANK WEBHOOK (SEPAY / CASSO COMPATIBLE)
    // =========================================================================
    case 'webhook_vietqr':
        $res = with_store(function (&$store) use ($input) {
            $secret = $store['settings']['webhookSecret'];
            $providedKey = isset($_GET['key']) ? trim($_GET['key']) : '';
            if ($providedKey === '' && !empty($_SERVER['HTTP_AUTHORIZATION'])) {
                if ( preg_match('/(?:Apikey|Bearer)\s+(.+)/i', $_SERVER['HTTP_AUTHORIZATION'], $m) ) {
                    $providedKey = trim($m[1]);
                }
            }
            if ($secret === '' || !hash_equals($secret, $providedKey)) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Invalid webhook key'];
            }

            // Normalize single transaction or Casso data[] array
            $txList = [];
            if (isset($input['data']) && is_array($input['data'])) {
                $txList = $input['data'];
            } else {
                $txList = [$input];
            }

            $matchedOrders = [];
            $matchedTopups = [];

            foreach ($txList as $tx) {
                $amount = 0;
                if (isset($tx['transferAmount'])) $amount = (int)$tx['transferAmount'];
                elseif (isset($tx['amount'])) $amount = (int)$tx['amount'];

                $content = '';
                if (isset($tx['content'])) $content = (string)$tx['content'];
                elseif (isset($tx['description'])) $content = (string)$tx['description'];
                $contentUpper = strtoupper($content);
                $contentFlat = preg_replace('/[^A-Z0-9]/', '', $contentUpper);

                if ($amount <= 0 || $contentFlat === '') continue;

                foreach ($store['orders'] as &$o) {
                    if ($o['status'] !== 'pending') continue;
                    $codeFlat = preg_replace('/[^A-Z0-9]/', '', strtoupper($o['orderCode']));
                    if ($codeFlat !== '' && strpos($contentFlat, $codeFlat) !== false && $amount >= (int)$o['totalPaid']) {
                        $o['status'] = 'paid';
                        $o['approvedAt'] = date('c');
                        $o['approvedBy'] = 'webhook_vietqr';
                        $matchedOrders[] = $o['orderCode'];
                    }
                }
                unset($o);

                foreach ($store['topups'] as &$tp) {
                    if ($tp['status'] !== 'pending') continue;
                    $codeFlat = preg_replace('/[^A-Z0-9]/', '', strtoupper($tp['topupCode']));
                    if ($codeFlat !== '' && strpos($contentFlat, $codeFlat) !== false && $amount >= (int)$tp['paid']) {
                        $tp['status'] = 'approved';
                        $tp['approvedAt'] = date('c');
                        $tp['approvedBy'] = 'webhook_vietqr';
                        if (isset($store['users'][$tp['username']])) {
                            $store['users'][$tp['username']]['balance'] = (int)$store['users'][$tp['username']]['balance'] + (int)$tp['credit'];
                        }
                        $matchedTopups[] = $tp['topupCode'];
                    }
                }
                unset($tp);
            }

            return [
                'ok' => true,
                'matchedOrders' => $matchedOrders,
                'matchedTopups' => $matchedTopups
            ];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'webhook_payos':
        $res = with_store(function (&$store) use ($input) {
            $payosCfg = isset($store['settings']['payos']) ? $store['settings']['payos'] : [];
            if (empty($payosCfg['checksumKey'])) {
                return ['_code' => 400, 'ok' => false, 'error' => 'PayOS Checksum Key chưa được cấu hình'];
            }
            if (!payos_verify_webhook_signature($input, $payosCfg['checksumKey'])) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Invalid PayOS webhook signature'];
            }

            $d = $input['data'];
            $orderInt = isset($d['orderCode']) ? (int)$d['orderCode'] : 0;
            $amount = isset($d['amount']) ? (int)$d['amount'] : 0;
            $matchedOrder = null;
            $matchedTopup = null;

            if ($orderInt > 0 && $amount > 0 && (!isset($input['code']) || $input['code'] === '00')) {
                foreach ($store['orders'] as &$o) {
                    if ($o['status'] === 'pending' && !empty($o['payosOrderInt']) && (int)$o['payosOrderInt'] === $orderInt && $amount >= (int)$o['totalPaid']) {
                        $o['status'] = 'paid';
                        $o['approvedAt'] = date('c');
                        $o['approvedBy'] = 'webhook_payos';
                        $matchedOrder = $o['orderCode'];
                    }
                }
                unset($o);

                foreach ($store['topups'] as &$tp) {
                    if ($tp['status'] === 'pending' && !empty($tp['payosOrderInt']) && (int)$tp['payosOrderInt'] === $orderInt && $amount >= (int)$tp['paid']) {
                        $tp['status'] = 'approved';
                        $tp['approvedAt'] = date('c');
                        $tp['approvedBy'] = 'webhook_payos';
                        if (isset($store['users'][$tp['username']])) {
                            $store['users'][$tp['username']]['balance'] = (int)$store['users'][$tp['username']]['balance'] + (int)$tp['credit'];
                        }
                        $matchedTopup = $tp['topupCode'];
                    }
                }
                unset($tp);
            }

            return [
                'ok' => true,
                'error' => 0,
                'message' => 'Ok',
                'matchedOrder' => $matchedOrder,
                'matchedTopup' => $matchedTopup
            ];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    // =========================================================================
    // 5. REVIEWS & CONTACTS
    // =========================================================================
    case 'submit_review':
        $res = with_store(function (&$store) use ($input) {
            $name = clean_str(isset($input['name']) ? $input['name'] : '', 80);
            $role = clean_str(isset($input['role']) ? $input['role'] : 'Khách hàng • TP. Hồ Chí Minh', 80);
            $stars = isset($input['stars']) ? max(1, min(5, (int)$input['stars'])) : 5;
            $content = clean_str(isset($input['content']) ? $input['content'] : '', 800);
            if ($name === '' || $content === '') {
                return ['_code' => 400, 'ok' => false, 'error' => 'Vui lòng điền tên và nội dung đánh giá.'];
            }
            $rv = [
                'id' => 'rv-' . time() . '-' . substr(random_hex(2), 0, 4),
                'name' => $name,
                'role' => $role !== '' ? $role : 'Khách hàng • TP. Hồ Chí Minh',
                'stars' => $stars,
                'date' => date('d/m/Y'),
                'content' => $content,
                'hidden' => false
            ];
            array_unshift($store['reviews'], $rv);
            return ['ok' => true, 'review' => $rv];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'submit_contact':
        $res = with_store(function (&$store) use ($input) {
            $name = clean_str(isset($input['name']) ? $input['name'] : '', 80);
            $phone = clean_str(isset($input['phone']) ? $input['phone'] : '', 25);
            $message = clean_str(isset($input['message']) ? $input['message'] : '', 1000);
            if ($name === '' || $phone === '' || $message === '') {
                return ['_code' => 400, 'ok' => false, 'error' => 'Vui lòng điền đủ họ tên, SĐT và nội dung cần hỗ trợ.'];
            }
            $ct = [
                'id' => 'ct-' . time() . '-' . substr(random_hex(2), 0, 4),
                'name' => $name,
                'phone' => $phone,
                'message' => $message,
                'date' => date('d/m/Y • H:i'),
                'status' => 'new'
            ];
            array_unshift($store['contacts'], $ct);
            return ['ok' => true, 'contact' => $ct];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    // =========================================================================
    // 6. ADMIN AUTHENTICATION & MANAGEMENT ENDPOINTS
    // =========================================================================
    case 'admin_login':
        $res = with_store(function (&$store) use ($input) {
            $u = clean_str(isset($input['username']) ? $input['username'] : '', 40);
            $p = isset($input['password']) ? (string)$input['password'] : '';
            if (strtolower($u) !== strtolower($store['admin']['username']) || !password_verify($p, $store['admin']['pass_hash'])) {
                return ['_code' => 401, 'ok' => false, 'error' => 'Tài khoản hoặc mật khẩu Quản trị viên không chính xác.'];
            }
            $token = issue_token($store['admin']['username'], 'admin', $store['meta']['jwt_secret'], 86400 * 3);
            return [
                'ok' => true,
                'token' => $token,
                'adminUser' => $store['admin']['username']
            ];
        }, false);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_dashboard':
        $res = with_store(function (&$store) use ($reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Phiên quản trị không hợp lệ hoặc đã hết hạn.'];
            }
            $safeUsers = [];
            foreach ($store['users'] as $uname => $u) {
                $orderCount = 0;
                $totalSpent = 0;
                foreach ($store['orders'] as $o) {
                    if (!empty($o['username']) && strtolower($o['username']) === strtolower($uname) && $o['status'] === 'paid') {
                        $orderCount++;
                        $totalSpent += (int)$o['totalPaid'];
                    }
                }
                $safeUsers[] = [
                    'username' => $u['username'],
                    'balance' => (int)$u['balance'],
                    'locked' => !empty($u['locked']),
                    'created_at' => isset($u['created_at']) ? $u['created_at'] : '',
                    'orderCount' => $orderCount,
                    'totalSpent' => $totalSpent
                ];
            }

            return [
                'ok' => true,
                'adminUser' => $store['admin']['username'],
                'settings' => $store['settings'],
                'productOverrides' => $store['productOverrides'],
                'deletedProducts' => $store['deletedProducts'],
                'orders' => $store['orders'],
                'topups' => $store['topups'],
                'users' => $safeUsers,
                'reviews' => $store['reviews'],
                'contacts' => $store['contacts']
            ];
        }, false);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_order_action':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $orderCode = clean_str(isset($input['orderCode']) ? $input['orderCode'] : '', 40);
            $sub = clean_str(isset($input['subAction']) ? $input['subAction'] : '', 20);
            $note = clean_str(isset($input['adminNote']) ? $input['adminNote'] : '', 200);

            if ($sub === 'delete') {
                return ['_code' => 403, 'ok' => false, 'error' => 'Đơn hàng thuộc sổ đối soát, không cho phép xóa'];
            }

            foreach ($store['orders'] as &$o) {
                if ($o['orderCode'] === $orderCode) {
                    $isWallet = (isset($o['paymentChannel']) && $o['paymentChannel'] === 'wallet' && !empty($o['username']) && isset($store['users'][$o['username']]));
                    if ($sub === 'approve') {
                        if ($o['status'] !== 'paid' && $isWallet) {
                            if ((int)$store['users'][$o['username']]['balance'] < (int)$o['totalPaid']) {
                                return ['_code' => 400, 'ok' => false, 'error' => 'Số dư ví khách không đủ để duyệt lại đơn này'];
                            }
                            $store['users'][$o['username']]['balance'] -= (int)$o['totalPaid'];
                        }
                        $o['status'] = 'paid';
                        $o['approvedAt'] = date('c');
                        $o['approvedBy'] = $claims['sub'];
                    } elseif ($sub === 'reject') {
                        if ($o['status'] === 'paid' && $isWallet) {
                            $store['users'][$o['username']]['balance'] += (int)$o['totalPaid'];
                        }
                        $o['status'] = 'rejected';
                    } elseif ($sub === 'pending') {
                        if ($o['status'] === 'paid' && $isWallet) {
                            $store['users'][$o['username']]['balance'] += (int)$o['totalPaid'];
                        }
                        $o['status'] = 'pending';
                        unset($o['approvedAt'], $o['approvedBy']);
                    }
                    if ($note !== '') $o['adminNote'] = $note;
                    return ['ok' => true, 'order' => $o];
                }
            }
            unset($o);
            return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy đơn hàng.'];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_topup_action':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $topupCode = clean_str(isset($input['topupCode']) ? $input['topupCode'] : '', 40);
            $sub = clean_str(isset($input['subAction']) ? $input['subAction'] : '', 20);

            if ($sub === 'delete') {
                return ['_code' => 403, 'ok' => false, 'error' => 'Lệnh nạp ví thuộc sổ đối soát, không cho phép xóa'];
            }

            foreach ($store['topups'] as &$tp) {
                if ($tp['topupCode'] === $topupCode) {
                    if ($sub === 'approve' && $tp['status'] !== 'approved') {
                        $tp['status'] = 'approved';
                        $tp['approvedAt'] = date('c');
                        $tp['approvedBy'] = $claims['sub'];
                        if (isset($store['users'][$tp['username']])) {
                            $store['users'][$tp['username']]['balance'] = (int)$store['users'][$tp['username']]['balance'] + (int)$tp['credit'];
                        }
                    } elseif ($sub === 'reject' && $tp['status'] !== 'rejected') {
                        if ($tp['status'] === 'approved' && isset($store['users'][$tp['username']])) {
                            $store['users'][$tp['username']]['balance'] = max(0, (int)$store['users'][$tp['username']]['balance'] - (int)$tp['credit']);
                        }
                        $tp['status'] = 'rejected';
                    } elseif ($sub === 'pending' && $tp['status'] !== 'pending') {
                        if ($tp['status'] === 'approved' && isset($store['users'][$tp['username']])) {
                            $store['users'][$tp['username']]['balance'] = max(0, (int)$store['users'][$tp['username']]['balance'] - (int)$tp['credit']);
                        }
                        $tp['status'] = 'pending';
                        unset($tp['approvedAt'], $tp['approvedBy']);
                    }
                    return ['ok' => true, 'topup' => $tp];
                }
            }
            unset($tp);
            return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy yêu cầu nạp ví.'];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_user_action':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $uname = strtolower(clean_str(isset($input['username']) ? $input['username'] : '', 40));
            $sub = clean_str(isset($input['subAction']) ? $input['subAction'] : '', 30);
            if (empty($store['users'][$uname])) {
                return ['_code' => 404, 'ok' => false, 'error' => 'Không tìm thấy người dùng.'];
            }
            if ($sub === 'adjust_balance') {
                $delta = isset($input['delta']) ? (int)$input['delta'] : 0;
                $store['users'][$uname]['balance'] = max(0, (int)$store['users'][$uname]['balance'] + $delta);
            } elseif ($sub === 'reset_password') {
                $newPass = isset($input['newPassword']) ? (string)$input['newPassword'] : '';
                if (strlen($newPass) < 4) {
                    return ['_code' => 400, 'ok' => false, 'error' => 'Mật khẩu mới cần từ 4 ký tự.'];
                }
                $store['users'][$uname]['pass_hash'] = password_hash($newPass, PASSWORD_DEFAULT);
                if (!empty($input['newPin'])) {
                    $store['users'][$uname]['recovery_hash'] = password_hash(clean_str($input['newPin'], 30), PASSWORD_DEFAULT);
                }
            } elseif ($sub === 'toggle_lock') {
                $store['users'][$uname]['locked'] = empty($store['users'][$uname]['locked']);
            }
            return ['ok' => true];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_save_product':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $p = isset($input['product']) && is_array($input['product']) ? $input['product'] : null;
            if (!$p || empty($p['id'])) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Thiếu mã sản phẩm (ID).'];
            }
            $pid = clean_str($p['id'], 30);
            $p['id'] = $pid;
            $store['productOverrides'][$pid] = $p;
            $store['deletedProducts'] = array_values(array_diff($store['deletedProducts'], [$pid]));
            return ['ok' => true, 'product' => $p];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_delete_product':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $pid = clean_str(isset($input['id']) ? $input['id'] : '', 30);
            $resetOnly = !empty($input['resetOnly']);
            unset($store['productOverrides'][$pid]);
            if (!$resetOnly && !in_array($pid, $store['deletedProducts'], true)) {
                $store['deletedProducts'][] = $pid;
            } elseif ($resetOnly) {
                $store['deletedProducts'] = array_values(array_diff($store['deletedProducts'], [$pid]));
            }
            return ['ok' => true];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_save_settings':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $store['settings']['paymentMode'] = 'manual_review';
            if (!empty($input['webhookSecret'])) {
                $store['settings']['webhookSecret'] = clean_str($input['webhookSecret'], 64);
            }
            if (isset($input['payos']) && is_array($input['payos'])) {
                $prevPo = isset($store['settings']['payos']) && is_array($store['settings']['payos']) ? $store['settings']['payos'] : [];
                $newCid = isset($input['payos']['clientId']) ? clean_str($input['payos']['clientId'], 120) : (isset($prevPo['clientId']) ? $prevPo['clientId'] : '');
                $newAk = isset($input['payos']['apiKey']) ? clean_str($input['payos']['apiKey'], 160) : (isset($prevPo['apiKey']) ? $prevPo['apiKey'] : '');
                $newCk = isset($input['payos']['checksumKey']) ? clean_str($input['payos']['checksumKey'], 160) : (isset($prevPo['checksumKey']) ? $prevPo['checksumKey'] : '');
                $store['settings']['payos'] = [
                    'enabled' => ($newCid !== '' && $newAk !== '' && $newCk !== ''),
                    'clientId' => $newCid,
                    'apiKey' => $newAk,
                    'checksumKey' => $newCk
                ];
            }
            if (isset($input['bank']) && is_array($input['bank'])) {
                $store['settings']['bank'] = [
                    'code' => clean_str(isset($input['bank']['code']) ? $input['bank']['code'] : 'MB', 15),
                    'name' => clean_str(isset($input['bank']['name']) ? $input['bank']['name'] : '', 80),
                    'accountNo' => clean_str(isset($input['bank']['accountNo']) ? $input['bank']['accountNo'] : '', 35),
                    'accountName' => clean_str(isset($input['bank']['accountName']) ? $input['bank']['accountName'] : '', 80),
                    'qrImage' => clean_str(isset($input['bank']['qrImage']) ? $input['bank']['qrImage'] : 'assets/images/qr_mb_0336676216.png', 200)
                ];
            }
            if (isset($input['coupons']) && is_array($input['coupons'])) {
                $cleanCoupons = [];
                foreach ($input['coupons'] as $codeKey => $cp) {
                    $ck = strtoupper(clean_str($codeKey, 30));
                    if ($ck === '' || !is_array($cp)) continue;
                    $cleanCoupons[$ck] = [
                        'percent' => max(1, min(100, (int)(isset($cp['percent']) ? $cp['percent'] : 10))),
                        'minOrder' => max(0, (int)(isset($cp['minOrder']) ? $cp['minOrder'] : 0)),
                        'firstOrderOnly' => !empty($cp['firstOrderOnly']),
                        'active' => !isset($cp['active']) || !empty($cp['active']),
                        'label' => clean_str(isset($cp['label']) ? $cp['label'] : '', 120)
                    ];
                }
                $store['settings']['coupons'] = $cleanCoupons;
            }
            if (isset($input['topupTiers']) && is_array($input['topupTiers'])) {
                $store['settings']['topupTiers'] = $input['topupTiers'];
            }
            return ['ok' => true, 'settings' => $store['settings']];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_change_password':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $curr = isset($input['currentPassword']) ? (string)$input['currentPassword'] : '';
            $next = isset($input['newPassword']) ? (string)$input['newPassword'] : '';
            $newAdminUser = clean_str(isset($input['newUsername']) ? $input['newUsername'] : $store['admin']['username'], 40);

            if (!password_verify($curr, $store['admin']['pass_hash'])) {
                return ['_code' => 403, 'ok' => false, 'error' => 'Mật khẩu Admin hiện tại không đúng.'];
            }
            if (strlen($next) < 6) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Mật khẩu Admin mới phải từ 6 ký tự trở lên.'];
            }
            $store['admin']['username'] = $newAdminUser !== '' ? $newAdminUser : 'admin';
            $store['admin']['pass_hash'] = password_hash($next, PASSWORD_DEFAULT);
            $store['admin']['updated_at'] = date('c');
            $store['meta']['jwt_secret'] = random_hex(32);

            $newToken = issue_token($store['admin']['username'], 'admin', $store['meta']['jwt_secret'], 86400 * 3);
            return ['ok' => true, 'token' => $newToken, 'adminUser' => $store['admin']['username']];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_review_action':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $id = clean_str(isset($input['id']) ? $input['id'] : '', 60);
            $sub = clean_str(isset($input['subAction']) ? $input['subAction'] : '', 20);
            if ($sub === 'delete') {
                $store['reviews'] = array_values(array_filter($store['reviews'], function ($r) use ($id) {
                    return $r['id'] !== $id;
                }));
            } elseif ($sub === 'toggle_hide') {
                foreach ($store['reviews'] as &$r) {
                    if ($r['id'] === $id) {
                        $r['hidden'] = empty($r['hidden']);
                    }
                }
                unset($r);
            }
            return ['ok' => true];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_contact_action':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $id = clean_str(isset($input['id']) ? $input['id'] : '', 60);
            $sub = clean_str(isset($input['subAction']) ? $input['subAction'] : '', 20);
            if ($sub === 'delete') {
                $store['contacts'] = array_values(array_filter($store['contacts'], function ($c) use ($id) {
                    return $c['id'] !== $id;
                }));
            } else {
                foreach ($store['contacts'] as &$c) {
                    if ($c['id'] === $id) {
                        $c['status'] = ($sub === 'resolve') ? 'resolved' : 'new';
                    }
                }
                unset($c);
            }
            return ['ok' => true];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_export_backup':
        $res = with_store(function (&$store) use ($reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            return [
                'ok' => true,
                'backup' => [
                    'exportedAt' => date('c'),
                    'version' => '2.9',
                    'settings' => $store['settings'],
                    'productOverrides' => $store['productOverrides'],
                    'deletedProducts' => $store['deletedProducts'],
                    'orders' => $store['orders'],
                    'topups' => $store['topups'],
                    'users' => $store['users'],
                    'reviews' => $store['reviews'],
                    'contacts' => $store['contacts']
                ]
            ];
        }, false);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_import_backup':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $bk = isset($input['backup']) && is_array($input['backup']) ? $input['backup'] : null;
            if (!$bk) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Tệp sao lưu JSON không hợp lệ.'];
            }
            foreach (['settings', 'productOverrides', 'deletedProducts', 'orders', 'topups', 'reviews', 'contacts'] as $k) {
                if (isset($bk[$k]) && is_array($bk[$k])) {
                    $store[$k] = $bk[$k];
                }
            }
            if (isset($bk['users']) && is_array($bk['users'])) {
                foreach ($bk['users'] as $uk => $uv) {
                    if (is_array($uv)) $store['users'][$uk] = $uv;
                }
            }
            return ['ok' => true];
        }, true);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    case 'admin_test_payos':
        $res = with_store(function (&$store) use ($input, $reqToken) {
            $claims = verify_token($reqToken, $store['meta']['jwt_secret']);
            if (!$claims || $claims['role'] !== 'admin') {
                return ['_code' => 401, 'ok' => false, 'error' => 'Unauthorized'];
            }
            $po = isset($input['payos']) && is_array($input['payos']) ? $input['payos'] : (isset($store['settings']['payos']) ? $store['settings']['payos'] : []);
            $cid = clean_str(isset($po['clientId']) ? $po['clientId'] : '', 120);
            $ak = clean_str(isset($po['apiKey']) ? $po['apiKey'] : '', 160);
            $ck = clean_str(isset($po['checksumKey']) ? $po['checksumKey'] : '', 160);

            if ($cid === '' || $ak === '' || $ck === '') {
                return ['_code' => 400, 'ok' => false, 'error' => 'Vui lòng nhập đủ cả 3 khóa: Client ID, API Key và Checksum Key'];
            }

            $probe = payos_http_call('GET', '/v2/payment-requests/1', ['clientId' => $cid, 'apiKey' => $ak, 'checksumKey' => $ck]);
            if (empty($probe['body']) || !is_array($probe['body'])) {
                return ['_code' => 502, 'ok' => false, 'error' => isset($probe['error']) ? $probe['error'] : 'Không kết nối được tới máy chủ PayOS'];
            }
            $b = $probe['body'];
            $poCode = isset($b['code']) ? (string)$b['code'] : '';
            if (isset($probe['httpCode']) && ($probe['httpCode'] === 401 || $probe['httpCode'] === 403)) {
                return ['_code' => 400, 'ok' => false, 'error' => 'Client ID hoặc API Key không chính xác trên PayOS'];
            }
            if (!in_array($poCode, ['00', '101'], true)) {
                return ['_code' => 400, 'ok' => false, 'error' => 'PayOS từ chối xác thực (' . $poCode . '): ' . (isset($b['desc']) ? $b['desc'] : 'Khóa không hợp lệ')];
            }
            $sampleSig = substr(hash_hmac('sha256', 'amount=10000&cancelUrl=https://gocytuong.vn&description=GYT&orderCode=1&returnUrl=https://gocytuong.vn', $ck), 0, 16);
            return [
                'ok' => true,
                'message' => 'Đã kết nối api-merchant.payos.vn thành công • Client ID & API Key hợp lệ • HMAC-SHA256 (' . $sampleSig . '...)'
            ];
        }, false);
        $code = isset($res['_code']) ? $res['_code'] : 200;
        unset($res['_code']);
        respond_json($res, $code);
        break;

    default:
        respond_json(['ok' => false, 'error' => 'Action không hợp lệ: ' . $action], 400);
        break;
}

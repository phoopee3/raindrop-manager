<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
$url = $input['url'] ?? '';

if (empty($url)) {
    http_response_code(400);
    echo json_encode(['error' => 'URL is required']);
    exit;
}

// Validate URL
if (!filter_var($url, FILTER_VALIDATE_URL)) {
    echo json_encode([
        'status' => 'error',
        'message' => 'Invalid URL format',
        'httpCode' => null
    ]);
    exit;
}

// Initialize cURL
$ch = curl_init($url);

// Set cURL options
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HEADER => true,
    CURLOPT_NOBODY => true, // HEAD request
    CURLOPT_FOLLOWLOCATION => true, // Follow redirects
    CURLOPT_MAXREDIRS => 5,
    CURLOPT_TIMEOUT => 10, // 10 second timeout
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; RaindropChecker/1.0)',
    CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,
]);

// Execute request
$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$error = curl_error($ch);
$errorNumber = curl_errno($ch);
$finalUrl = curl_getinfo($ch, CURLINFO_EFFECTIVE_URL);
$contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);

curl_close($ch);

// Determine status
$status = 'error';
$message = '';

if ($errorNumber !== 0) {
    // cURL error
    switch ($errorNumber) {
        case CURLE_OPERATION_TIMEDOUT:
            $status = 'timeout';
            $message = 'Request timed out';
            break;
        case CURLE_COULDNT_RESOLVE_HOST:
            $status = 'dns-error';
            $message = 'Domain not found';
            break;
        case CURLE_COULDNT_CONNECT:
            $status = 'connection-error';
            $message = 'Could not connect to server';
            break;
        case CURLE_SSL_CONNECT_ERROR:
        case CURLE_SSL_CERTPROBLEM:
        case CURLE_SSL_CIPHER:
        case CURLE_SSL_PEER_CERTIFICATE:
            $status = 'ssl-error';
            $message = 'SSL certificate error';
            break;
        default:
            $status = 'error';
            $message = $error ?: 'Unknown error';
    }
} elseif ($httpCode >= 200 && $httpCode < 300) {
    // Success
    $status = 'accessible';
    $message = 'OK';
} elseif ($httpCode >= 300 && $httpCode < 400) {
    // Redirect (shouldn't happen with FOLLOWLOCATION, but just in case)
    $status = 'redirect';
    $message = 'Redirect';
} elseif ($httpCode === 404) {
    $status = 'not-found';
    $message = 'Page not found (404)';
} elseif ($httpCode === 403) {
    $status = 'forbidden';
    $message = 'Access forbidden (403)';
} elseif ($httpCode === 401) {
    $status = 'unauthorized';
    $message = 'Authentication required (401)';
} elseif ($httpCode >= 400 && $httpCode < 500) {
    $status = 'client-error';
    $message = "Client error ($httpCode)";
} elseif ($httpCode >= 500) {
    $status = 'server-error';
    $message = "Server error ($httpCode)";
} elseif ($httpCode === 0) {
    $status = 'unreachable';
    $message = 'Could not reach server';
}

// Return response
echo json_encode([
    'status' => $status,
    'message' => $message,
    'httpCode' => $httpCode,
    'url' => $url,
    'finalUrl' => $finalUrl !== $url ? $finalUrl : null,
    'contentType' => $contentType
]);

<?php
/**
 * PHP Built-in Server Router
 * Usage: php -S localhost:8000 router.php
 */
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Route API requests to api.php
if (str_starts_with($uri, '/api')) {
    require __DIR__ . '/api.php';
    return true;
}

// Serve static files from public/ directory
$file = __DIR__ . '/public' . $uri;

if ($uri === '/' || $uri === '') {
    $file = __DIR__ . '/public/index.html';
}

if (file_exists($file) && !is_dir($file)) {
    // Set correct MIME type and serve from public/
    $ext   = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    $mimes = [
        'html' => 'text/html; charset=utf-8',
        'css'  => 'text/css',
        'js'   => 'application/javascript',
        'json' => 'application/json',
        'png'  => 'image/png',
        'jpg'  => 'image/jpeg',
        'svg'  => 'image/svg+xml',
        'ico'  => 'image/x-icon',
        'woff' => 'font/woff',
        'woff2'=> 'font/woff2',
    ];
    if (isset($mimes[$ext])) header('Content-Type: ' . $mimes[$ext]);
    readfile($file);  // explicitly read from public/ path
    return true;
}

// SPA fallback — serve index.html for any unknown path
header('Content-Type: text/html; charset=utf-8');
readfile(__DIR__ . '/public/index.html');
return true;

<?php

return [
    // Read-only source of live meter and gateway data: the production MDMS API.
    // Mowana only ever sends GET requests to it, so the live app is never changed.
    'live_api' => rtrim(env('MOWANA_LIVE_API', 'https://leeroysystems.cloud'), '/'),
    'live_timeout' => (int) env('MOWANA_LIVE_TIMEOUT', 20),
    'live_cache_seconds' => (int) env('MOWANA_LIVE_CACHE_SECONDS', 15),

    // The customer portal's own address. Customers sign in there; staff use the main Mowana address.
    'portal_host' => env('MOWANA_PORTAL_HOST', 'myaccount.leeroysystems.cloud'),

    // First administrator, created by `php artisan db:seed` when no admin exists yet.
    'admin' => [
        'name' => env('MOWANA_ADMIN_NAME', 'Mowana Administrator'),
        'email' => env('MOWANA_ADMIN_EMAIL'),
        'password' => env('MOWANA_ADMIN_PASSWORD'),
    ],
];

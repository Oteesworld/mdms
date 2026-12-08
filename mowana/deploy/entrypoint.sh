#!/bin/sh
# Start-up: check settings, migrate and seed Mowana's own database, then serve.
set -e
cd /app
if [ -z "$APP_KEY" ]; then echo "APP_KEY is not set. Generate one with: openssl rand -base64 32 (prefix it with base64:)" >&2; exit 1; fi
mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
php artisan package:discover --ansi >/dev/null
php artisan config:cache && php artisan route:cache && php artisan view:cache
for i in 1 2 3 4 5 6 7 8 9 10; do php artisan migrate --force && break; echo "database not ready, retrying in 3s" >&2; sleep 3; done
php artisan db:seed --force   # adds only missing rows; edits made in Settings are kept
# portal alerts, lease ends and CRM retries (routes/console.php)
(while true; do php artisan schedule:run --no-interaction >/dev/null 2>&1; sleep 60; done) &
exec frankenphp php-server --listen :8080 --root public/

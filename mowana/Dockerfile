# Mowana: Laravel back end + Leeroy MDMS front end, served by FrankenPHP on port 8080.
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --prefer-dist
COPY . .
RUN composer dump-autoload --no-dev --optimize && rm -f .env

FROM dunglas/frankenphp:1-php8.3-alpine
RUN install-php-extensions pdo_pgsql opcache
WORKDIR /app
COPY --from=vendor /app /app
COPY deploy/entrypoint.sh /usr/local/bin/mowana-start
RUN chmod +x /usr/local/bin/mowana-start && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
ENV APP_ENV=production APP_DEBUG=false LOG_CHANNEL=stderr
EXPOSE 8080
CMD ["mowana-start"]

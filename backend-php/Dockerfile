# Stage 1: install the Composer autoloader and runtime packages
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
COPY src/ src/
RUN composer install --no-dev --no-interaction --classmap-authoritative --ignore-platform-req=php

# Stage 2: Apache with PHP
FROM php:8.4-apache
RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && mkdir -p /var/lib/accidents && chown www-data:www-data /var/lib/accidents
WORKDIR /app
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/app-entrypoint
COPY --from=vendor /app/vendor/ vendor/
COPY bin/ bin/
COPY public/ public/
COPY src/ src/

EXPOSE 80
ENTRYPOINT ["app-entrypoint"]
CMD ["apache2-foreground"]

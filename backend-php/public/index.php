<?php

declare(strict_types=1);

use App\App;
use App\Cors;
use App\Database;
use App\HttpModelClient;
use App\Request;

require __DIR__ . '/../vendor/autoload.php';

$app = new App(
    Database::connect(getenv('DB_PATH') ?: '/var/lib/accidents/app.sqlite'),
    new HttpModelClient(getenv('ML_SERVICE_URL') ?: 'http://ml-service:5000', (int) (getenv('ML_TIMEOUT') ?: 30)),
    Cors::fromList(getenv('CORS_ALLOWED_ORIGINS') ?: ''),
);
$app->handle(Request::fromGlobals())->send();

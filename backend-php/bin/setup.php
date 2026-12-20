<?php

declare(strict_types=1);

// Creates the tables and loads the dataset sample. Runs each time the container starts.

use App\Database;

require __DIR__ . '/../vendor/autoload.php';

$pdo = Database::connect(getenv('DB_PATH') ?: '/var/lib/accidents/app.sqlite');
Database::migrate($pdo);
$added = Database::importRecords($pdo, getenv('DATASET_PATH') ?: '/dataset/us_accidents_sample.csv');
echo "Database ready, $added records added\n";

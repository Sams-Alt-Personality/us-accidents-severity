<?php

declare(strict_types=1);

namespace App;

use PDO;

final class Database
{
    public static function connect(string $path): PDO
    {
        $pdo = new PDO("sqlite:$path", options: [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA busy_timeout = 5000');

        return $pdo;
    }

    public static function migrate(PDO $pdo): void
    {
        $pdo->exec(<<<'SQL'
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS records (
                id TEXT PRIMARY KEY,
                severity INTEGER NOT NULL,
                state TEXT NOT NULL,
                city TEXT NOT NULL,
                start_time TEXT NOT NULL,
                weather TEXT NOT NULL,
                data TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS records_filter ON records (state, severity, start_time);
            CREATE TABLE IF NOT EXISTS predictions (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                input TEXT NOT NULL,
                severity INTEGER NOT NULL,
                probabilities TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            SQL);
    }

    /** Loads the dataset sample into an empty records table. Returns the number of rows added. */
    public static function importRecords(PDO $pdo, string $csvPath): int
    {
        if ((int) $pdo->query('SELECT COUNT(*) FROM records')->fetchColumn() > 0) {
            return 0;
        }
        $file = new \SplFileObject($csvPath);
        $file->setCsvControl(',', '"', '');
        $header = array_map(strval(...), $file->fgetcsv() ?: []);
        $insert = $pdo->prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, ?)');
        $count = 0;
        $pdo->beginTransaction();
        while (!$file->eof()) {
            $row = $file->fgetcsv();
            if (!is_array($row) || count($row) !== count($header)) {
                continue;
            }
            $record = array_combine($header, $row);
            $features = array_diff_key($record, array_flip(['ID', 'Severity', 'Start_Time', 'City']));
            // Numbers in the CSV become JSON numbers, so a record can be sent to the model as it is.
            $features = array_map(static fn ($v) => is_numeric($v) ? $v + 0 : $v, $features);
            $insert->execute([
                $record['ID'], (int) $record['Severity'], $record['State'], $record['City'],
                $record['Start_Time'], $record['Weather_Condition'],
                json_encode($features, JSON_THROW_ON_ERROR),
            ]);
            $count++;
        }
        $pdo->commit();

        return $count;
    }
}

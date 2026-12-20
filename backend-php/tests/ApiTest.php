<?php

declare(strict_types=1);

namespace App\Tests;

use App\App;
use App\Cors;
use App\Database;
use App\Request;
use App\Response;
use PDO;
use PHPUnit\Framework\TestCase;

final class ApiTest extends TestCase
{
    private const ORIGIN = 'http://localhost:4200';

    private PDO $pdo;
    private FakeModelClient $model;
    private App $app;

    protected function setUp(): void
    {
        $this->pdo = Database::connect(':memory:');
        Database::migrate($this->pdo);
        Database::importRecords($this->pdo, __DIR__ . '/records.csv');
        $this->model = new FakeModelClient();
        $this->app = new App($this->pdo, $this->model, Cors::fromList(self::ORIGIN));
    }

    /**
     * @param array<string, mixed>|null $body
     * @param array<string, string> $headers
     */
    private function call(
        string $method,
        string $uri,
        ?array $body = null,
        ?string $token = null,
        array $headers = [],
    ): Response {
        [$path, $queryString] = [...explode('?', $uri, 2), ''];
        parse_str($queryString, $query);
        if ($token !== null) {
            $headers['authorization'] = "Bearer $token";
        }

        return $this->app->handle(new Request(
            $method,
            $path,
            array_filter($query, is_string(...)),
            $headers,
            $body === null ? '' : (string) json_encode($body),
        ));
    }

    private function register(string $email = 'user@example.com'): string
    {
        $response = $this->call('POST', '/api/register', [
            'name' => 'User', 'email' => $email, 'password' => 'test-pass-1',
        ]);
        self::assertSame(201, $response->status);

        return $response->data['token'] ?? '';
    }

    public function testHealthReportsTheModelService(): void
    {
        self::assertSame(200, $this->call('GET', '/api/health')->status);
        $this->model->available = false;
        self::assertSame(503, $this->call('GET', '/api/health')->status);
    }

    public function testRegisterLoginAndLogout(): void
    {
        $this->register();
        $login = $this->call('POST', '/api/login', ['email' => 'USER@example.com', 'password' => 'test-pass-1']);
        self::assertSame(200, $login->status);
        $token = $login->data['token'] ?? '';
        $me = $this->call('GET', '/api/me', token: $token);
        self::assertSame('user@example.com', $me->data['user']['email'] ?? null);

        self::assertSame(204, $this->call('POST', '/api/logout', token: $token)->status);
        self::assertSame(401, $this->call('GET', '/api/me', token: $token)->status);
    }

    public function testRegisterRejectsBadInputAndDuplicates(): void
    {
        $bad = $this->call('POST', '/api/register', ['name' => '', 'email' => 'nope', 'password' => 'short']);
        self::assertSame(422, $bad->status);
        self::assertSame(['name', 'email', 'password'], array_keys($bad->data['fields'] ?? []));

        $this->register();
        $again = $this->call('POST', '/api/register', [
            'name' => 'B', 'email' => 'user@example.com', 'password' => 'test-pass-2',
        ]);
        self::assertSame(409, $again->status);
    }

    public function testLoginRejectsWrongPassword(): void
    {
        $this->register();
        $response = $this->call('POST', '/api/login', ['email' => 'user@example.com', 'password' => 'wrong-pass']);
        self::assertSame(401, $response->status);
    }

    public function testExpiredSessionIsRefused(): void
    {
        $token = $this->register();
        $this->pdo->exec('UPDATE sessions SET expires_at = 0');
        self::assertSame(401, $this->call('GET', '/api/me', token: $token)->status);
    }

    public function testSecretsAreStoredAsHashes(): void
    {
        $token = $this->register();
        self::assertNotSame('test-pass-1', $this->pdo->query('SELECT password_hash FROM users')->fetchColumn());
        self::assertNotSame($token, $this->pdo->query('SELECT token_hash FROM sessions')->fetchColumn());
    }

    public function testRecordsCanBeFilteredAndOpened(): void
    {
        self::assertSame(3, $this->call('GET', '/api/records')->data['total'] ?? null);
        $filtered = $this->call('GET', '/api/records?state=TX&severity=3')->data ?? [];
        self::assertSame(['A-2'], array_column($filtered['items'], 'id'));

        $record = $this->call('GET', '/api/records/A-2')->data ?? [];
        self::assertSame('Houston', $record['city']);
        self::assertSame(58, $record['features']['Temperature(F)']);
        self::assertArrayNotHasKey('Severity', $record['features']);
        self::assertSame(404, $this->call('GET', '/api/records/A-999')->status);
    }

    public function testRecordFiltersAreValidated(): void
    {
        self::assertSame(400, $this->call('GET', '/api/records?severity=9')->status);
        self::assertSame(400, $this->call('GET', "/api/records?state=T'--")->status);
    }

    public function testPredictionNeedsLogin(): void
    {
        self::assertSame(401, $this->call('POST', '/api/predict', ['Month' => 1])->status);
    }

    public function testPredictionIsStoredForItsOwnerOnly(): void
    {
        $token = $this->register();
        $response = $this->call('POST', '/api/predict', ['Month' => 1], $token);
        self::assertSame(201, $response->status);
        $id = $response->data['id'] ?? 0;

        $saved = $this->call('GET', "/api/predictions/$id", token: $token)->data ?? [];
        self::assertSame(2, $saved['severity']);
        self::assertSame(['Month' => 1], $saved['input']);

        $other = $this->register('other@example.com');
        self::assertSame(404, $this->call('GET', "/api/predictions/$id", token: $other)->status);
        self::assertSame([], $this->call('GET', '/api/predictions', token: $other)->data['items'] ?? null);
    }

    public function testModelErrorsArePassedOn(): void
    {
        $token = $this->register();
        $this->model->result = ['status' => 400, 'data' => ['error' => 'Input schema mismatch', 'missing' => ['Hour']]];
        $response = $this->call('POST', '/api/predict', ['Month' => 1], $token);
        self::assertSame(422, $response->status);
        self::assertSame(['Hour'], $response->data['missing'] ?? null);

        $this->model->available = false;
        self::assertSame(502, $this->call('POST', '/api/predict', ['Month' => 1], $token)->status);
    }

    public function testInvalidJsonAndUnknownRoutes(): void
    {
        self::assertSame(400, $this->call('POST', '/api/login')->status);
        self::assertSame(404, $this->call('GET', '/api/unknown')->status);
    }

    public function testCorsAllowsOnlyListedOrigins(): void
    {
        $allowed = $this->call('OPTIONS', '/api/predict', headers: ['origin' => self::ORIGIN]);
        self::assertSame(204, $allowed->status);
        self::assertSame(self::ORIGIN, $allowed->headers['Access-Control-Allow-Origin'] ?? null);

        $refused = $this->call('OPTIONS', '/api/predict', headers: ['origin' => 'https://other.example']);
        self::assertArrayNotHasKey('Access-Control-Allow-Origin', $refused->headers);
    }
}

<?php

declare(strict_types=1);

namespace App;

use PDO;

/** Routes each request to its handler and turns errors into JSON. */
final class App
{
    private const PAGE_SIZE = 20;

    private readonly Auth $auth;

    public function __construct(
        private readonly PDO $pdo,
        private readonly ModelClient $model,
        private readonly Cors $cors,
    ) {
        $this->auth = new Auth($pdo);
    }

    public function handle(Request $request): Response
    {
        try {
            $response = $request->method === 'OPTIONS' ? new Response(204) : $this->route($request);
        } catch (HttpError $error) {
            $response = new Response($error->status, ['error' => $error->getMessage(), ...$error->extra]);
        } catch (\Throwable $error) {
            error_log((string) $error);
            $response = new Response(500, ['error' => 'Something went wrong on the server']);
        }

        return $response->withHeaders($this->cors->headersFor($request));
    }

    private function route(Request $request): Response
    {
        $path = rtrim($request->path, '/');
        switch ("$request->method $path") {
            case 'GET /api/health':
                return $this->health();
            case 'POST /api/register':
                return new Response(201, $this->auth->register($request->json()));
            case 'POST /api/login':
                return new Response(200, $this->auth->login($request->json()));
            case 'POST /api/logout':
                $this->auth->logout($request);

                return new Response(204);
            case 'GET /api/me':
                return new Response(200, ['user' => $this->auth->requireUser($request)]);
            case 'GET /api/records':
                return $this->listRecords($request);
            case 'POST /api/predict':
                return $this->predict($request);
            case 'GET /api/predictions':
                return $this->listPredictions($request);
        }
        if ($request->method === 'GET' && preg_match('#^/api/records/(A-\d+)$#', $path, $match) === 1) {
            return $this->showRecord($match[1]);
        }
        if ($request->method === 'GET' && preg_match('#^/api/predictions/(\d+)$#', $path, $match) === 1) {
            return $this->showPrediction($request, (int) $match[1]);
        }

        throw new HttpError(404, 'Not found');
    }

    private function health(): Response
    {
        $modelOk = $this->model->isHealthy();

        return new Response($modelOk ? 200 : 503, [
            'status' => $modelOk ? 'ok' : 'degraded',
            'records' => (int) $this->pdo->query('SELECT COUNT(*) FROM records')->fetchColumn(),
            'model' => $modelOk ? 'ok' : 'unavailable',
        ]);
    }

    private function listRecords(Request $request): Response
    {
        $where = [];
        $values = [];
        $state = $request->query['state'] ?? '';
        if ($state !== '') {
            if (preg_match('/^[A-Z]{2}$/', $state) !== 1) {
                throw new HttpError(400, 'state must be a two-letter code');
            }
            $where[] = 'state = ?';
            $values[] = $state;
        }
        $severity = $request->query['severity'] ?? '';
        if ($severity !== '') {
            if (preg_match('/^[1-4]$/', $severity) !== 1) {
                throw new HttpError(400, 'severity must be 1 to 4');
            }
            // PDO sends the value as text and the INTEGER column converts it.
            $where[] = 'severity = ?';
            $values[] = $severity;
        }
        $filter = $where === [] ? '' : 'WHERE ' . implode(' AND ', $where);
        $page = min(100000, max(1, (int) ($request->query['page'] ?? 1)));

        $count = $this->pdo->prepare("SELECT COUNT(*) FROM records $filter");
        $count->execute($values);
        $total = (int) $count->fetchColumn();

        $select = $this->pdo->prepare(sprintf(
            'SELECT id, severity, state, city, start_time, weather FROM records %s
             ORDER BY start_time DESC, id LIMIT %d OFFSET %d',
            $filter,
            self::PAGE_SIZE,
            ($page - 1) * self::PAGE_SIZE,
        ));
        $select->execute($values);

        return new Response(200, [
            'items' => $select->fetchAll(),
            'total' => $total,
            'page' => $page,
            'pages' => max(1, (int) ceil($total / self::PAGE_SIZE)),
        ]);
    }

    private function showRecord(string $id): Response
    {
        $select = $this->pdo->prepare('SELECT * FROM records WHERE id = ?');
        $select->execute([$id]);
        $record = $select->fetch();
        if ($record === false) {
            throw new HttpError(404, 'Record not found');
        }
        $record['features'] = json_decode($record['data'], true);
        unset($record['data']);

        return new Response(200, $record);
    }

    private function predict(Request $request): Response
    {
        $user = $this->auth->requireUser($request);
        $features = $request->json();
        $result = $this->model->predict($features);
        if ($result['status'] === 400) {
            throw new HttpError(
                422,
                (string) ($result['data']['error'] ?? 'Invalid input'),
                array_intersect_key($result['data'], ['missing' => 1, 'extra' => 1]),
            );
        }
        if ($result['status'] !== 200 || !isset($result['data']['prediction'])) {
            throw new HttpError(502, 'The prediction service returned an error');
        }

        $this->pdo->prepare(
            'INSERT INTO predictions (user_id, input, severity, probabilities) VALUES (?, ?, ?, ?)'
        )->execute([
            $user['id'],
            json_encode($features, JSON_THROW_ON_ERROR),
            (int) $result['data']['prediction'],
            json_encode($result['data']['probabilities'] ?? [], JSON_THROW_ON_ERROR),
        ]);

        return new Response(201, ['id' => (int) $this->pdo->lastInsertId(), ...$result['data']]);
    }

    private function listPredictions(Request $request): Response
    {
        $user = $this->auth->requireUser($request);
        $select = $this->pdo->prepare('SELECT * FROM predictions WHERE user_id = ? ORDER BY id DESC LIMIT 20');
        $select->execute([$user['id']]);

        return new Response(200, ['items' => array_map($this->predictionData(...), $select->fetchAll())]);
    }

    private function showPrediction(Request $request, int $id): Response
    {
        $user = $this->auth->requireUser($request);
        $select = $this->pdo->prepare('SELECT * FROM predictions WHERE id = ? AND user_id = ?');
        $select->execute([$id, $user['id']]);
        $row = $select->fetch();
        if ($row === false) {
            throw new HttpError(404, 'Prediction not found');
        }

        return new Response(200, $this->predictionData($row));
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function predictionData(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'severity' => (int) $row['severity'],
            'probabilities' => json_decode($row['probabilities'], true),
            'input' => json_decode($row['input'], true),
            'created_at' => $row['created_at'],
        ];
    }
}

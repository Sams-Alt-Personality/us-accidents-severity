<?php

declare(strict_types=1);

namespace App\Tests;

use App\HttpError;
use App\ModelClient;

final class FakeModelClient implements ModelClient
{
    public bool $available = true;

    /** @var array{status: int, data: array<string, mixed>} */
    public array $result = [
        'status' => 200,
        'data' => ['prediction' => 2, 'probabilities' => [0.1, 0.7, 0.1, 0.1], 'task' => 'classification'],
    ];

    public function predict(array $features): array
    {
        return $this->available ? $this->result : throw new HttpError(502, 'The prediction service is not available');
    }

    public function isHealthy(): bool
    {
        return $this->available;
    }
}

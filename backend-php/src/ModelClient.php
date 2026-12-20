<?php

declare(strict_types=1);

namespace App;

interface ModelClient
{
    /**
     * @param array<string, mixed> $features
     * @return array{status: int, data: array<string, mixed>}
     */
    public function predict(array $features): array;

    public function isHealthy(): bool;
}

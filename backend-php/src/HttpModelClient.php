<?php

declare(strict_types=1);

namespace App;

/** Calls the Python model service over the Docker network. */
final class HttpModelClient implements ModelClient
{
    public function __construct(private readonly string $baseUrl, private readonly int $timeout)
    {
    }

    public function predict(array $features): array
    {
        $result = $this->send('/predict', $this->timeout, json_encode($features, JSON_THROW_ON_ERROR));
        if ($result === null) {
            throw new HttpError(502, 'The prediction service is not available');
        }

        return $result;
    }

    public function isHealthy(): bool
    {
        return ($this->send('/health', 3)['status'] ?? 0) === 200;
    }

    /** @return array{status: int, data: array<string, mixed>}|null */
    private function send(string $path, int $timeout, ?string $body = null): ?array
    {
        $curl = curl_init(rtrim($this->baseUrl, '/') . $path);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => $timeout,
        ]);
        if ($body !== null) {
            curl_setopt($curl, CURLOPT_POSTFIELDS, $body);
            curl_setopt($curl, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        }
        $response = curl_exec($curl);
        $data = is_string($response) ? json_decode($response, true) : null;
        if (!is_array($data)) {
            error_log('Model service request failed: ' . curl_error($curl));

            return null;
        }

        return ['status' => curl_getinfo($curl, CURLINFO_RESPONSE_CODE), 'data' => $data];
    }
}

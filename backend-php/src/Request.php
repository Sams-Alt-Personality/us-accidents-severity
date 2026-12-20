<?php

declare(strict_types=1);

namespace App;

final class Request
{
    /**
     * @param array<string, string> $query
     * @param array<string, string> $headers lower-case names
     */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly array $query = [],
        public readonly array $headers = [],
        public readonly string $body = '',
    ) {
    }

    public static function fromGlobals(): self
    {
        $headers = [];
        foreach (getallheaders() as $name => $value) {
            $headers[strtolower((string) $name)] = (string) $value;
        }

        return new self(
            $_SERVER['REQUEST_METHOD'] ?? 'GET',
            parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/',
            array_filter($_GET, is_string(...)),
            $headers,
            (string) file_get_contents('php://input'),
        );
    }

    /** @return array<string, mixed> */
    public function json(): array
    {
        $data = json_decode($this->body, true);
        if (!is_array($data) || ($data !== [] && array_is_list($data))) {
            throw new HttpError(400, 'Expected a JSON object');
        }

        return $data;
    }

    public function bearerToken(): ?string
    {
        $header = $this->headers['authorization'] ?? '';

        return preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $header, $match) === 1 ? $match[1] : null;
    }
}

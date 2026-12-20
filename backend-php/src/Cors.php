<?php

declare(strict_types=1);

namespace App;

/** Adds CORS headers for the origins listed in CORS_ALLOWED_ORIGINS. */
final class Cors
{
    /** @param list<string> $allowedOrigins */
    public function __construct(private readonly array $allowedOrigins)
    {
    }

    public static function fromList(string $origins): self
    {
        return new self(array_values(array_filter(array_map(trim(...), explode(',', $origins)))));
    }

    /** @return array<string, string> */
    public function headersFor(Request $request): array
    {
        $origin = $request->headers['origin'] ?? '';
        if (!in_array($origin, $this->allowedOrigins, true)) {
            return ['Vary' => 'Origin'];
        }

        return [
            'Vary' => 'Origin',
            'Access-Control-Allow-Origin' => $origin,
            'Access-Control-Allow-Methods' => 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers' => 'Authorization, Content-Type',
            'Access-Control-Max-Age' => '600',
        ];
    }
}

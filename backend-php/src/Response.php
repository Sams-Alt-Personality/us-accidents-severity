<?php

declare(strict_types=1);

namespace App;

final class Response
{
    /**
     * @param array<array-key, mixed>|null $data
     * @param array<string, string> $headers
     */
    public function __construct(
        public readonly int $status,
        public readonly ?array $data = null,
        public readonly array $headers = [],
    ) {
    }

    /** @param array<string, string> $headers */
    public function withHeaders(array $headers): self
    {
        return new self($this->status, $this->data, [...$this->headers, ...$headers]);
    }

    public function send(): void
    {
        http_response_code($this->status);
        foreach ($this->headers as $name => $value) {
            header("$name: $value");
        }
        if ($this->data !== null) {
            header('Content-Type: application/json');
            echo json_encode($this->data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
        }
    }
}

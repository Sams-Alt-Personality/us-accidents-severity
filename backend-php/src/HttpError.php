<?php

declare(strict_types=1);

namespace App;

/** An error that is safe to show to the API client. */
final class HttpError extends \RuntimeException
{
    /** @param array<string, mixed> $extra */
    public function __construct(
        public readonly int $status,
        string $message,
        public readonly array $extra = [],
    ) {
        parent::__construct($message);
    }
}

<?php

declare(strict_types=1);

namespace App;

use PDO;

final class Auth
{
    private const SESSION_SECONDS = 8 * 3600;

    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function register(array $input): array
    {
        $name = trim($this->text($input, 'name'));
        $email = strtolower(trim($this->text($input, 'email')));
        $password = $this->text($input, 'password');

        $errors = [];
        if ($name === '' || strlen($name) > 80) {
            $errors['name'] = 'Enter a name of up to 80 characters';
        }
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $errors['email'] = 'Enter a valid email address';
        }
        // bcrypt only uses the first 72 bytes, so longer passwords are refused.
        if (strlen($password) < 8 || strlen($password) > 72) {
            $errors['password'] = 'Use a password of 8 to 72 characters';
        }
        if ($errors !== []) {
            throw new HttpError(422, implode('. ', $errors), ['fields' => $errors]);
        }

        $insert = $this->pdo->prepare(
            'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING'
        );
        $insert->execute([$name, $email, password_hash($password, PASSWORD_BCRYPT)]);
        if ($insert->rowCount() === 0) {
            throw new HttpError(409, 'An account with this email already exists');
        }

        return $this->startSession((int) $this->pdo->lastInsertId(), $name, $email);
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function login(array $input): array
    {
        $select = $this->pdo->prepare('SELECT * FROM users WHERE email = ?');
        $select->execute([strtolower(trim($this->text($input, 'email')))]);
        $user = $select->fetch();
        // Ends the read lock. Otherwise SQLite refuses the session write when logins overlap.
        $select->closeCursor();
        if ($user === false || !password_verify($this->text($input, 'password'), $user['password_hash'])) {
            throw new HttpError(401, 'Wrong email or password');
        }

        return $this->startSession((int) $user['id'], $user['name'], $user['email']);
    }

    /** @return array{id: int, name: string, email: string} */
    public function requireUser(Request $request): array
    {
        $select = $this->pdo->prepare(
            'SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = ? AND s.expires_at > ?'
        );
        $select->execute([hash('sha256', $request->bearerToken() ?? ''), time()]);
        $user = $select->fetch();
        if ($user === false) {
            throw new HttpError(401, 'Log in to continue');
        }

        return ['id' => (int) $user['id'], 'name' => $user['name'], 'email' => $user['email']];
    }

    public function logout(Request $request): void
    {
        $this->pdo->prepare('DELETE FROM sessions WHERE token_hash = ?')
            ->execute([hash('sha256', $request->bearerToken() ?? '')]);
    }

    /** @return array<string, mixed> */
    private function startSession(int $userId, string $name, string $email): array
    {
        $this->pdo->prepare('DELETE FROM sessions WHERE expires_at <= ?')->execute([time()]);
        $token = bin2hex(random_bytes(32));
        // Only the hash is stored, so a copy of the database does not contain usable tokens.
        $this->pdo->prepare('INSERT INTO sessions VALUES (?, ?, ?)')
            ->execute([hash('sha256', $token), $userId, time() + self::SESSION_SECONDS]);

        return ['token' => $token, 'user' => ['id' => $userId, 'name' => $name, 'email' => $email]];
    }

    /** @param array<string, mixed> $input */
    private function text(array $input, string $key): string
    {
        return is_string($input[$key] ?? null) ? $input[$key] : '';
    }
}

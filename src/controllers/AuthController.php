<?php
class AuthController {
    private PDO $pdo;
    private ?array $user;

    public function __construct(PDO $pdo, ?array $user) {
        $this->pdo  = $pdo;
        $this->user = $user;
    }

    public function login(): void {
        $body = json_decode(file_get_contents('php://input'), true) ?? [];
        $username = trim($body['username'] ?? '');
        $password = $body['password'] ?? '';

        if (!$username || !$password) {
            Response::error('Username and password are required', 400);
        }

        $stmt = $this->pdo->prepare(
            'SELECT id, username, email, password_hash, role, is_active FROM users WHERE username = ? LIMIT 1'
        );
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            Response::error('Invalid credentials', 401);
        }

        if (!$user['is_active']) {
            Response::error('Account is disabled', 403);
        }

        // Generate token
        $token = bin2hex(random_bytes(32));
        $this->pdo->prepare('UPDATE users SET auth_token = ?, updated_at = datetime(\'now\') WHERE id = ?')
                  ->execute([$token, $user['id']]);

        // Log
        $log = new ActivityLog($this->pdo);
        $log->log($user['id'], $user['username'], 'login', 'user', $user['id'], $user['username']);

        unset($user['password_hash']);
        $user['token'] = $token;

        Response::success($user, 'Login successful');
    }

    public function logout(): void {
        $this->pdo->prepare('UPDATE users SET auth_token = NULL WHERE id = ?')
                  ->execute([$this->user['id']]);

        $log = new ActivityLog($this->pdo);
        $log->log($this->user['id'], $this->user['username'], 'logout', 'user', $this->user['id'], $this->user['username']);

        Response::success(null, 'Logged out successfully');
    }

    public function me(): void {
        $stmt = $this->pdo->prepare('SELECT id, username, email, role, is_active, created_at FROM users WHERE id = ?');
        $stmt->execute([$this->user['id']]);
        Response::success($stmt->fetch());
    }
}

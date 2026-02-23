<?php
class UserController {
    private PDO $pdo;
    private array $user;
    private ActivityLog $log;

    public function __construct(PDO $pdo, array $user) {
        $this->pdo  = $pdo;
        $this->user = $user;
        $this->log  = new ActivityLog($pdo);
    }

    public function index(): void {
        AuthMiddleware::requireAdmin($this->user);
        $stmt = $this->pdo->query(
            'SELECT id, username, email, role, is_active, created_at, updated_at FROM users ORDER BY created_at DESC'
        );
        Response::success($stmt->fetchAll());
    }

    public function show(int|string $id): void {
        AuthMiddleware::requireAdmin($this->user);
        $stmt = $this->pdo->prepare(
            'SELECT id, username, email, role, is_active, created_at FROM users WHERE id = ?'
        );
        $stmt->execute([$id]);
        $u = $stmt->fetch();
        if (!$u) Response::error('User not found', 404);
        Response::success($u);
    }

    public function store(): void {
        AuthMiddleware::requireAdmin($this->user);
        $body     = json_decode(file_get_contents('php://input'), true) ?? [];
        $username = trim($body['username'] ?? '');
        $email    = trim($body['email'] ?? '');
        $password = $body['password'] ?? '';
        $role     = $body['role'] ?? ROLE_VIEWER;

        $errors = [];
        if (!$username)                             $errors['username'] = 'Username is required';
        if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) $errors['email'] = 'Valid email is required';
        if (strlen($password) < 6)                  $errors['password'] = 'Password must be at least 6 characters';
        if (!in_array($role, [ROLE_ADMIN, ROLE_MANAGER, ROLE_VIEWER])) $errors['role'] = 'Invalid role';
        if ($errors) Response::error('Validation failed', 422, $errors);

        try {
            $this->pdo->prepare(
                'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'
            )->execute([$username, $email, password_hash($password, PASSWORD_DEFAULT), $role]);
        } catch (PDOException $e) {
            if (str_contains($e->getMessage(), 'UNIQUE')) Response::error('Username or email already exists', 409);
            throw $e;
        }

        $id   = (int)$this->pdo->lastInsertId();
        $newU = $this->fetch($id);
        $this->log->log($this->user['id'], $this->user['username'], 'created', 'user', $id, $username);
        Response::success($newU, 'User created', 201);
    }

    public function update(int|string $id): void {
        AuthMiddleware::requireAdmin($this->user);
        $existing = $this->fetch($id);
        if (!$existing) Response::error('User not found', 404);

        $body     = json_decode(file_get_contents('php://input'), true) ?? [];
        $username = trim($body['username'] ?? $existing['username']);
        $email    = trim($body['email']    ?? $existing['email']);
        $role     = $body['role']          ?? $existing['role'];
        $active   = isset($body['is_active']) ? (int)(bool)$body['is_active'] : (int)$existing['is_active'];

        if (!in_array($role, [ROLE_ADMIN, ROLE_MANAGER, ROLE_VIEWER])) Response::error('Invalid role', 422);

        // Prevent demoting self
        if ((int)$id === $this->user['id'] && $role !== ROLE_ADMIN) {
            Response::error('Cannot demote your own account', 403);
        }

        $params = [$username, $email, $role, $active];
        $sql    = 'UPDATE users SET username = ?, email = ?, role = ?, is_active = ?, updated_at = datetime(\'now\')';

        if (!empty($body['password'])) {
            if (strlen($body['password']) < 6) Response::error('Password must be at least 6 characters', 422);
            $sql    .= ', password_hash = ?';
            $params[] = password_hash($body['password'], PASSWORD_DEFAULT);
        }

        $sql .= ' WHERE id = ?';
        $params[] = $id;

        $this->pdo->prepare($sql)->execute($params);

        $updated = $this->fetch($id);
        $this->log->log($this->user['id'], $this->user['username'], 'updated', 'user', (int)$id, $username);
        Response::success($updated, 'User updated');
    }

    public function destroy(int|string $id): void {
        AuthMiddleware::requireAdmin($this->user);
        if ((int)$id === $this->user['id']) Response::error('Cannot delete your own account', 403);

        $existing = $this->fetch($id);
        if (!$existing) Response::error('User not found', 404);

        $this->pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
        $this->log->log($this->user['id'], $this->user['username'], 'deleted', 'user', (int)$id, $existing['username']);
        Response::success(null, 'User deleted');
    }

    private function fetch(int|string $id): ?array {
        $stmt = $this->pdo->prepare(
            'SELECT id, username, email, role, is_active, created_at FROM users WHERE id = ?'
        );
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }
}

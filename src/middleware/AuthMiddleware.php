<?php
class AuthMiddleware {
    private PDO $pdo;

    public function __construct(PDO $pdo) {
        $this->pdo = $pdo;
    }

    public function authenticate(): ?array {
        $headers = getallheaders();
        $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';

        if (!$authHeader || !str_starts_with($authHeader, 'Bearer ')) {
            return null;
        }

        $token = substr($authHeader, 7);
        if (empty($token)) return null;

        $stmt = $this->pdo->prepare(
            'SELECT id, username, email, role, is_active FROM users WHERE auth_token = ? LIMIT 1'
        );
        $stmt->execute([$token]);
        $user = $stmt->fetch();

        if (!$user || !$user['is_active']) return null;

        return $user;
    }

    public static function requirePermission(array $user, string $permission): void {
        $permissions = ROLE_PERMISSIONS[$user['role']] ?? [];
        if (!in_array($permission, $permissions)) {
            Response::error('Forbidden: insufficient permissions', 403);
        }
    }

    public static function requireAdmin(array $user): void {
        if ($user['role'] !== ROLE_ADMIN) {
            Response::error('Forbidden: admin access required', 403);
        }
    }
}

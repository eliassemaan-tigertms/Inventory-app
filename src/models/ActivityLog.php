<?php
class ActivityLog {
    private PDO $pdo;

    public function __construct(PDO $pdo) {
        $this->pdo = $pdo;
    }

    public function log(
        int    $userId,
        string $username,
        string $action,
        string $resourceType,
        ?int   $resourceId   = null,
        ?string $resourceName = null,
        array  $details      = []
    ): void {
        $stmt = $this->pdo->prepare(
            'INSERT INTO activity_log
             (user_id, username, action, resource_type, resource_id, resource_name, details)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $userId,
            $username,
            $action,
            $resourceType,
            $resourceId,
            $resourceName,
            json_encode($details),
        ]);
    }

    public function getRecent(int $limit = 50, int $offset = 0): array {
        $stmt = $this->pdo->prepare(
            'SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ? OFFSET ?'
        );
        $stmt->execute([$limit, $offset]);
        return $stmt->fetchAll();
    }

    public function getTotal(): int {
        return (int)$this->pdo->query('SELECT COUNT(*) FROM activity_log')->fetchColumn();
    }
}

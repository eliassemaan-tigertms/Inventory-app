<?php
class ActivityController {
    private PDO $pdo;
    private array $user;

    public function __construct(PDO $pdo, array $user) {
        $this->pdo  = $pdo;
        $this->user = $user;
    }

    public function index(): void {
        $page    = max(1, (int)($_GET['page'] ?? 1));
        $perPage = min(100, (int)($_GET['per_page'] ?? 20));
        $offset  = ($page - 1) * $perPage;

        $total = (int)$this->pdo->query('SELECT COUNT(*) FROM activity_log')->fetchColumn();

        $stmt = $this->pdo->prepare(
            'SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ? OFFSET ?'
        );
        $stmt->execute([$perPage, $offset]);
        $logs = $stmt->fetchAll();

        foreach ($logs as &$log) {
            $log['details'] = json_decode($log['details'] ?? '{}', true);
        }

        Response::paginated($logs, $total, $page, $perPage);
    }
}

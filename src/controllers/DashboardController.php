<?php
class DashboardController {
    private PDO $pdo;
    private array $user;

    public function __construct(PDO $pdo, array $user) {
        $this->pdo  = $pdo;
        $this->user = $user;
    }

    public function stats(): void {
        $pdo = $this->pdo;

        $totalItems   = (int)$pdo->query('SELECT COUNT(*) FROM items')->fetchColumn();
        $totalValue   = (float)$pdo->query('SELECT COALESCE(SUM(quantity * unit_price), 0) FROM items')->fetchColumn();
        $lowStock     = (int)$pdo->query("SELECT COUNT(*) FROM items WHERE status = 'low_stock'")->fetchColumn();
        $outOfStock   = (int)$pdo->query("SELECT COUNT(*) FROM items WHERE quantity = 0")->fetchColumn();
        $totalCategories = (int)$pdo->query('SELECT COUNT(*) FROM categories')->fetchColumn();
        $orderedItems = (int)$pdo->query("SELECT COUNT(*) FROM items WHERE status = 'ordered'")->fetchColumn();
        $discontinued = (int)$pdo->query("SELECT COUNT(*) FROM items WHERE status = 'discontinued'")->fetchColumn();

        // Status breakdown
        $statusRows = $pdo->query(
            "SELECT status, COUNT(*) AS cnt FROM items GROUP BY status"
        )->fetchAll();
        $statusBreakdown = [];
        foreach ($statusRows as $row) $statusBreakdown[$row['status']] = (int)$row['cnt'];

        // Category breakdown
        $catRows = $pdo->query(
            'SELECT c.name, c.color, COUNT(i.id) AS cnt,
                    COALESCE(SUM(i.quantity * i.unit_price), 0) AS value
             FROM categories c LEFT JOIN items i ON i.category_id = c.id
             GROUP BY c.id ORDER BY value DESC'
        )->fetchAll();

        // Top items by value
        $topItems = $pdo->query(
            'SELECT i.name, i.quantity, i.unit_price, (i.quantity * i.unit_price) AS total_value,
                    c.name AS category
             FROM items i LEFT JOIN categories c ON c.id = i.category_id
             ORDER BY total_value DESC LIMIT 5'
        )->fetchAll();

        // Recent stock activity (last 7 days)
        $recentActivity = $pdo->query(
            "SELECT DATE(created_at) AS date, COUNT(*) AS changes,
                    SUM(CASE WHEN change_amount > 0 THEN change_amount ELSE 0 END) AS added,
                    SUM(CASE WHEN change_amount < 0 THEN ABS(change_amount) ELSE 0 END) AS removed
             FROM stock_history
             WHERE created_at >= datetime('now', '-7 days')
             GROUP BY DATE(created_at) ORDER BY date ASC"
        )->fetchAll();

        Response::success([
            'total_items'       => $totalItems,
            'total_value'       => round($totalValue, 2),
            'low_stock_count'   => $lowStock,
            'out_of_stock'      => $outOfStock,
            'total_categories'  => $totalCategories,
            'ordered_count'     => $orderedItems,
            'discontinued_count'=> $discontinued,
            'status_breakdown'  => $statusBreakdown,
            'category_breakdown'=> $catRows,
            'top_items'         => $topItems,
            'recent_activity'   => $recentActivity,
        ]);
    }

    public function lowStock(): void {
        $stmt = $this->pdo->query(
            "SELECT i.*, c.name AS category_name, c.color AS category_color
             FROM items i LEFT JOIN categories c ON c.id = i.category_id
             WHERE i.quantity <= i.min_quantity AND i.status != 'discontinued'
             ORDER BY (CAST(i.quantity AS FLOAT) / NULLIF(i.min_quantity, 0)) ASC
             LIMIT 20"
        );
        Response::success($stmt->fetchAll());
    }

    public function recentActivity(): void {
        $limit = min(50, (int)($_GET['limit'] ?? 20));
        $stmt  = $this->pdo->prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?');
        $stmt->execute([$limit]);
        Response::success($stmt->fetchAll());
    }

    public function stockValue(): void {
        $rows = $this->pdo->query(
            'SELECT c.name AS category, c.color,
                    SUM(i.quantity * i.unit_price) AS value,
                    COUNT(i.id) AS item_count
             FROM items i
             LEFT JOIN categories c ON c.id = i.category_id
             GROUP BY i.category_id ORDER BY value DESC'
        )->fetchAll();
        Response::success($rows);
    }
}

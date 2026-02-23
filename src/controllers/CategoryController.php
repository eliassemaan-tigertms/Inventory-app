<?php
class CategoryController {
    private PDO $pdo;
    private array $user;
    private ActivityLog $log;

    public function __construct(PDO $pdo, array $user) {
        $this->pdo  = $pdo;
        $this->user = $user;
        $this->log  = new ActivityLog($pdo);
    }

    public function index(): void {
        $stmt = $this->pdo->query(
            'SELECT c.*, COUNT(i.id) AS item_count,
                    COALESCE(SUM(i.quantity * i.unit_price), 0) AS total_value
             FROM categories c
             LEFT JOIN items i ON i.category_id = c.id
             GROUP BY c.id ORDER BY c.name'
        );
        Response::success($stmt->fetchAll());
    }

    public function show(int|string $id): void {
        $stmt = $this->pdo->prepare(
            'SELECT c.*, COUNT(i.id) AS item_count FROM categories c
             LEFT JOIN items i ON i.category_id = c.id WHERE c.id = ? GROUP BY c.id'
        );
        $stmt->execute([$id]);
        $cat = $stmt->fetch();
        if (!$cat) Response::error('Category not found', 404);
        Response::success($cat);
    }

    public function store(): void {
        AuthMiddleware::requirePermission($this->user, 'create');
        $body = json_decode(file_get_contents('php://input'), true) ?? [];

        $name = trim($body['name'] ?? '');
        if (!$name) Response::error('Name is required', 422);

        try {
            $this->pdo->prepare(
                'INSERT INTO categories (name, description, color) VALUES (?, ?, ?)'
            )->execute([$name, trim($body['description'] ?? ''), $body['color'] ?? '#6366f1']);
        } catch (PDOException $e) {
            if (str_contains($e->getMessage(), 'UNIQUE')) Response::error('Category name already exists', 409);
            throw $e;
        }

        $id  = (int)$this->pdo->lastInsertId();
        $cat = $this->fetch($id);
        $this->log->log($this->user['id'], $this->user['username'], 'created', 'category', $id, $cat['name']);
        Response::success($cat, 'Category created', 201);
    }

    public function update(int|string $id): void {
        AuthMiddleware::requirePermission($this->user, 'update');
        $cat  = $this->fetch($id);
        if (!$cat) Response::error('Category not found', 404);

        $body = json_decode(file_get_contents('php://input'), true) ?? [];
        $name = trim($body['name'] ?? $cat['name']);
        if (!$name) Response::error('Name is required', 422);

        $this->pdo->prepare(
            'UPDATE categories SET name = ?, description = ?, color = ? WHERE id = ?'
        )->execute([$name, trim($body['description'] ?? ''), $body['color'] ?? $cat['color'], $id]);

        $updated = $this->fetch($id);
        $this->log->log($this->user['id'], $this->user['username'], 'updated', 'category', (int)$id, $updated['name']);
        Response::success($updated, 'Category updated');
    }

    public function destroy(int|string $id): void {
        AuthMiddleware::requirePermission($this->user, 'delete');
        $cat = $this->fetch($id);
        if (!$cat) Response::error('Category not found', 404);

        // Check if used
        $count = (int)$this->pdo->prepare('SELECT COUNT(*) FROM items WHERE category_id = ?')
                                  ->execute([$id]) ? 0 : 0;
        $stmt = $this->pdo->prepare('SELECT COUNT(*) FROM items WHERE category_id = ?');
        $stmt->execute([$id]);
        $count = (int)$stmt->fetchColumn();
        if ($count > 0) Response::error("Cannot delete: $count item(s) use this category", 409);

        $this->pdo->prepare('DELETE FROM categories WHERE id = ?')->execute([$id]);
        $this->log->log($this->user['id'], $this->user['username'], 'deleted', 'category', (int)$id, $cat['name']);
        Response::success(null, 'Category deleted');
    }

    private function fetch(int|string $id): ?array {
        $stmt = $this->pdo->prepare(
            'SELECT c.*, COUNT(i.id) AS item_count FROM categories c
             LEFT JOIN items i ON i.category_id = c.id WHERE c.id = ? GROUP BY c.id'
        );
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }
}

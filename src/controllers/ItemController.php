<?php
class ItemController {
    private PDO $pdo;
    private array $user;
    private ActivityLog $log;

    public function __construct(PDO $pdo, array $user) {
        $this->pdo  = $pdo;
        $this->user = $user;
        $this->log  = new ActivityLog($pdo);
    }

    // GET /api/items
    public function index(): void {
        $search   = $_GET['search']   ?? '';
        $category = $_GET['category'] ?? '';
        $status   = $_GET['status']   ?? '';
        $sort     = $_GET['sort']     ?? 'name';
        $dir      = strtoupper($_GET['dir'] ?? 'ASC') === 'DESC' ? 'DESC' : 'ASC';
        $page     = max(1, (int)($_GET['page'] ?? 1));
        $perPage  = min(100, max(1, (int)($_GET['per_page'] ?? 20)));

        $allowedSorts = ['name','sku','quantity','status','unit_price','updated_at','created_at'];
        if (!in_array($sort, $allowedSorts)) $sort = 'name';

        $where  = [];
        $params = [];

        if ($search) {
            $where[]  = '(i.name LIKE ? OR i.sku LIKE ? OR i.supplier LIKE ? OR i.description LIKE ? OR i.location LIKE ?)';
            $like     = "%$search%";
            $params   = array_merge($params, [$like, $like, $like, $like, $like]);
        }
        if ($category) { $where[] = 'i.category_id = ?'; $params[] = $category; }
        if ($status)   { $where[] = 'i.status = ?';      $params[] = $status; }

        $whereSQL = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        $total = (int)$this->pdo->prepare(
            "SELECT COUNT(*) FROM items i $whereSQL"
        )->execute($params) ? $this->pdo->prepare("SELECT COUNT(*) FROM items i $whereSQL")->execute($params) : 0;

        // Proper count
        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM items i $whereSQL");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $offset = ($page - 1) * $perPage;
        $stmt = $this->pdo->prepare(
            "SELECT i.*, c.name AS category_name, c.color AS category_color,
                    u.username AS created_by_name
             FROM items i
             LEFT JOIN categories c ON c.id = i.category_id
             LEFT JOIN users u ON u.id = i.created_by
             $whereSQL
             ORDER BY i.$sort $dir
             LIMIT ? OFFSET ?"
        );
        $stmt->execute(array_merge($params, [$perPage, $offset]));
        $items = $stmt->fetchAll();

        foreach ($items as &$item) {
            $item['tags'] = json_decode($item['tags'] ?? '[]', true);
        }

        Response::paginated($items, $total, $page, $perPage);
    }

    // GET /api/items/:id
    public function show(int|string $id): void {
        $stmt = $this->pdo->prepare(
            "SELECT i.*, c.name AS category_name, c.color AS category_color,
                    u.username AS created_by_name
             FROM items i
             LEFT JOIN categories c ON c.id = i.category_id
             LEFT JOIN users u ON u.id = i.created_by
             WHERE i.id = ?"
        );
        $stmt->execute([$id]);
        $item = $stmt->fetch();

        if (!$item) Response::error('Item not found', 404);

        $item['tags'] = json_decode($item['tags'] ?? '[]', true);

        // Stock history
        $histStmt = $this->pdo->prepare(
            'SELECT sh.*, u.username FROM stock_history sh
             LEFT JOIN users u ON u.id = sh.user_id
             WHERE sh.item_id = ? ORDER BY sh.created_at DESC LIMIT 20'
        );
        $histStmt->execute([$id]);
        $item['stock_history'] = $histStmt->fetchAll();

        Response::success($item);
    }

    // POST /api/items
    public function store(): void {
        AuthMiddleware::requirePermission($this->user, 'create');

        $body = json_decode(file_get_contents('php://input'), true) ?? [];
        $errors = $this->validate($body);
        if ($errors) Response::error('Validation failed', 422, $errors);

        // Auto-compute status
        $status = $this->computeStatus($body);

        // Generate SKU if not provided
        $sku = trim($body['sku'] ?? '');
        if (!$sku) {
            $sku = 'SKU-' . strtoupper(substr(md5(uniqid()), 0, 6));
        }

        $stmt = $this->pdo->prepare(
            'INSERT INTO items (sku, name, description, category_id, quantity, min_quantity, max_quantity,
                                unit_price, status, supplier, location, tags, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $sku,
            trim($body['name']),
            trim($body['description'] ?? ''),
            $body['category_id'] ?: null,
            (int)($body['quantity'] ?? 0),
            (int)($body['min_quantity'] ?? 10),
            (int)($body['max_quantity'] ?? 100),
            (float)($body['unit_price'] ?? 0),
            $status,
            trim($body['supplier'] ?? ''),
            trim($body['location'] ?? ''),
            json_encode($body['tags'] ?? []),
            $this->user['id'],
        ]);

        $id   = (int)$this->pdo->lastInsertId();
        $item = $this->fetchItem($id);

        // Initial stock history
        if ((int)($body['quantity'] ?? 0) > 0) {
            $this->addStockHistory($id, 0, (int)$body['quantity'], (int)$body['quantity'], 'Initial stock');
        }

        $this->log->log($this->user['id'], $this->user['username'], 'created', 'item', $id, $item['name']);
        Response::success($item, 'Item created successfully', 201);
    }

    // PUT /api/items/:id
    public function update(int|string $id): void {
        AuthMiddleware::requirePermission($this->user, 'update');

        $item = $this->fetchItem($id);
        if (!$item) Response::error('Item not found', 404);

        $body   = json_decode(file_get_contents('php://input'), true) ?? [];
        $errors = $this->validate($body, true);
        if ($errors) Response::error('Validation failed', 422, $errors);

        $status = $this->computeStatus($body);

        $stmt = $this->pdo->prepare(
            'UPDATE items SET
                sku = ?, name = ?, description = ?, category_id = ?,
                quantity = ?, min_quantity = ?, max_quantity = ?,
                unit_price = ?, status = ?, supplier = ?, location = ?,
                tags = ?, updated_at = datetime(\'now\')
             WHERE id = ?'
        );
        $stmt->execute([
            trim($body['sku'] ?? $item['sku']),
            trim($body['name'] ?? $item['name']),
            trim($body['description'] ?? ''),
            $body['category_id'] ?: null,
            (int)($body['quantity']     ?? $item['quantity']),
            (int)($body['min_quantity'] ?? $item['min_quantity']),
            (int)($body['max_quantity'] ?? $item['max_quantity']),
            (float)($body['unit_price'] ?? $item['unit_price']),
            $status,
            trim($body['supplier'] ?? ''),
            trim($body['location'] ?? ''),
            json_encode($body['tags'] ?? []),
            $id,
        ]);

        // Track quantity change
        $newQty = (int)($body['quantity'] ?? $item['quantity']);
        if ($newQty !== (int)$item['quantity']) {
            $this->addStockHistory($id, (int)$item['quantity'], $newQty, $newQty - (int)$item['quantity'], 'Manual update');
        }

        $updated = $this->fetchItem($id);
        $this->log->log($this->user['id'], $this->user['username'], 'updated', 'item', (int)$id, $updated['name']);
        Response::success($updated, 'Item updated successfully');
    }

    // DELETE /api/items/:id
    public function destroy(int|string $id): void {
        AuthMiddleware::requirePermission($this->user, 'delete');

        $item = $this->fetchItem($id);
        if (!$item) Response::error('Item not found', 404);

        $this->pdo->prepare('DELETE FROM items WHERE id = ?')->execute([$id]);
        $this->log->log($this->user['id'], $this->user['username'], 'deleted', 'item', (int)$id, $item['name']);
        Response::success(null, 'Item deleted successfully');
    }

    // PATCH /api/items/:id/status
    public function updateStatus(int|string $id): void {
        AuthMiddleware::requirePermission($this->user, 'update');

        $item = $this->fetchItem($id);
        if (!$item) Response::error('Item not found', 404);

        $body   = json_decode(file_get_contents('php://input'), true) ?? [];
        $status = $body['status'] ?? '';
        $valid  = [STATUS_IN_STOCK, STATUS_LOW_STOCK, STATUS_ORDERED, STATUS_DISCONTINUED];
        if (!in_array($status, $valid)) Response::error('Invalid status', 422);

        $this->pdo->prepare('UPDATE items SET status = ?, updated_at = datetime(\'now\') WHERE id = ?')
                  ->execute([$status, $id]);

        $this->log->log($this->user['id'], $this->user['username'], 'status_changed', 'item', (int)$id, $item['name'],
                        ['old' => $item['status'], 'new' => $status]);
        Response::success(['status' => $status], 'Status updated');
    }

    // POST /api/items/:id/adjust-stock
    public function adjustStock(int|string $id): void {
        AuthMiddleware::requirePermission($this->user, 'update');

        $item = $this->fetchItem($id);
        if (!$item) Response::error('Item not found', 404);

        $body   = json_decode(file_get_contents('php://input'), true) ?? [];
        $change = (int)($body['change'] ?? 0);
        $reason = trim($body['reason'] ?? 'Manual adjustment');

        if ($change === 0) Response::error('Change amount cannot be zero', 422);

        $newQty = max(0, (int)$item['quantity'] + $change);

        // Auto-update status
        $status = $this->computeStatus([
            'quantity'     => $newQty,
            'min_quantity' => $item['min_quantity'],
            'status'       => $item['status'],
        ]);

        $this->pdo->prepare(
            'UPDATE items SET quantity = ?, status = ?, updated_at = datetime(\'now\') WHERE id = ?'
        )->execute([$newQty, $status, $id]);

        $this->addStockHistory($id, (int)$item['quantity'], $newQty, $change, $reason);

        $this->log->log($this->user['id'], $this->user['username'], 'stock_adjusted', 'item', (int)$id, $item['name'],
                        ['change' => $change, 'before' => $item['quantity'], 'after' => $newQty, 'reason' => $reason]);

        Response::success(['quantity' => $newQty, 'status' => $status], 'Stock adjusted successfully');
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------
    private function fetchItem(int|string $id): ?array {
        $stmt = $this->pdo->prepare(
            'SELECT i.*, c.name AS category_name FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.id = ?'
        );
        $stmt->execute([$id]);
        $item = $stmt->fetch() ?: null;
        if ($item) $item['tags'] = json_decode($item['tags'] ?? '[]', true);
        return $item;
    }

    private function validate(array $body, bool $partial = false): array {
        $errors = [];
        if (!$partial && empty($body['name'])) $errors['name'] = 'Name is required';
        if (isset($body['quantity']) && (int)$body['quantity'] < 0) $errors['quantity'] = 'Quantity cannot be negative';
        if (isset($body['unit_price']) && (float)$body['unit_price'] < 0) $errors['unit_price'] = 'Price cannot be negative';
        return $errors;
    }

    private function computeStatus(array $body): string {
        $qty    = (int)($body['quantity'] ?? 0);
        $minQty = (int)($body['min_quantity'] ?? 10);
        $status = $body['status'] ?? STATUS_IN_STOCK;

        if ($status === STATUS_DISCONTINUED || $status === STATUS_ORDERED) return $status;
        if ($qty === 0) return STATUS_LOW_STOCK;
        if ($qty < $minQty) return STATUS_LOW_STOCK;
        return STATUS_IN_STOCK;
    }

    private function addStockHistory(int $itemId, int $before, int $after, int $change, string $reason): void {
        $this->pdo->prepare(
            'INSERT INTO stock_history (item_id, quantity_before, quantity_after, change_amount, reason, user_id)
             VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$itemId, $before, $after, $change, $reason, $this->user['id']]);
    }
}

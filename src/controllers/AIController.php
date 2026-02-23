<?php
/**
 * AI Controller — server-side intelligent features without external APIs.
 *
 * Features:
 *  1. Smart search (multi-field relevance scoring)
 *  2. Reorder suggestions (consumption-rate based)
 *  3. Demand forecast (linear regression over stock history)
 *  4. Anomaly detection (z-score on stock changes)
 *  5. Category suggestion (keyword matching)
 *  6. Smart insights (natural language inventory summary)
 */
class AIController {
    private PDO $pdo;
    private array $user;

    public function __construct(PDO $pdo, array $user) {
        $this->pdo  = $pdo;
        $this->user = $user;
    }

    // -------------------------------------------------------------------------
    // 1. Smart Search
    // -------------------------------------------------------------------------
    public function smartSearch(): void {
        $q = trim($_GET['q'] ?? '');
        if (strlen($q) < 2) Response::success([], 'Query too short');

        $items = $this->pdo->query(
            "SELECT i.*, c.name AS category_name FROM items i LEFT JOIN categories c ON c.id = i.category_id"
        )->fetchAll();

        $terms   = array_filter(explode(' ', strtolower($q)));
        $scored  = [];

        foreach ($items as $item) {
            $score = 0;
            $text  = strtolower(
                "{$item['name']} {$item['sku']} {$item['description']} {$item['supplier']} {$item['location']} {$item['category_name']}"
            );

            foreach ($terms as $term) {
                // Exact word match: high score
                if (preg_match('/\b' . preg_quote($term, '/') . '\b/', $text)) $score += 10;
                // Partial match
                elseif (str_contains($text, $term)) $score += 5;
                // Fuzzy: Levenshtein
                else {
                    $words = preg_split('/\s+/', $text);
                    foreach ($words as $word) {
                        $dist = levenshtein($term, $word);
                        if ($dist <= 2 && strlen($term) > 3) $score += max(0, 3 - $dist);
                    }
                }
            }

            if ($score > 0) {
                $item['relevance_score'] = $score;
                $item['tags'] = json_decode($item['tags'] ?? '[]', true);
                $scored[] = $item;
            }
        }

        usort($scored, fn($a, $b) => $b['relevance_score'] <=> $a['relevance_score']);

        Response::success(array_slice($scored, 0, 20));
    }

    // -------------------------------------------------------------------------
    // 2. Reorder Suggestions
    // -------------------------------------------------------------------------
    public function reorderSuggestions(): void {
        $items = $this->pdo->query(
            "SELECT i.*, c.name AS category_name
             FROM items i LEFT JOIN categories c ON c.id = i.category_id
             WHERE i.status != 'discontinued'
             ORDER BY (CAST(i.quantity AS FLOAT) / NULLIF(i.min_quantity, 1)) ASC"
        )->fetchAll();

        $suggestions = [];

        foreach ($items as $item) {
            $history = $this->getHistory((int)$item['id']);
            $dailyRate = $this->computeDailyConsumption($history);

            $qty       = (int)$item['quantity'];
            $minQty    = (int)$item['min_quantity'];
            $maxQty    = (int)$item['max_quantity'];
            $needsReorder = $qty <= $minQty;

            if (!$needsReorder && $dailyRate <= 0) continue;

            $daysLeft   = $dailyRate > 0 ? round($qty / $dailyRate) : null;
            $reorderQty = max(0, $maxQty - $qty);

            $urgency = 'low';
            if ($qty === 0) $urgency = 'critical';
            elseif ($qty < $minQty * 0.5) $urgency = 'high';
            elseif ($qty < $minQty) $urgency = 'medium';

            $suggestions[] = [
                'id'              => $item['id'],
                'sku'             => $item['sku'],
                'name'            => $item['name'],
                'category'        => $item['category_name'],
                'current_quantity'=> $qty,
                'min_quantity'    => $minQty,
                'max_quantity'    => $maxQty,
                'supplier'        => $item['supplier'],
                'unit_price'      => $item['unit_price'],
                'daily_rate'      => round($dailyRate, 2),
                'days_until_stockout' => $daysLeft,
                'suggested_order_qty' => $reorderQty,
                'estimated_cost'  => round($reorderQty * $item['unit_price'], 2),
                'urgency'         => $urgency,
                'reason'          => $this->buildReorderReason($qty, $minQty, $daysLeft, $dailyRate),
            ];
        }

        // Sort by urgency
        $urgencyOrder = ['critical' => 0, 'high' => 1, 'medium' => 2, 'low' => 3];
        usort($suggestions, fn($a, $b) =>
            ($urgencyOrder[$a['urgency']] ?? 9) <=> ($urgencyOrder[$b['urgency']] ?? 9)
        );

        Response::success($suggestions);
    }

    // -------------------------------------------------------------------------
    // 3. Demand Forecast
    // -------------------------------------------------------------------------
    public function forecast(int|string $itemId): void {
        $stmt = $this->pdo->prepare('SELECT * FROM items WHERE id = ?');
        $stmt->execute([$itemId]);
        $item = $stmt->fetch();
        if (!$item) Response::error('Item not found', 404);

        $history   = $this->getHistory((int)$itemId);
        $dailyRate = $this->computeDailyConsumption($history);

        $currentQty = (int)$item['quantity'];
        $minQty     = (int)$item['min_quantity'];

        // Project quantities for next 30 days
        $forecast = [];
        for ($day = 1; $day <= 30; $day++) {
            $projected = max(0, $currentQty - ($dailyRate * $day));
            $forecast[] = [
                'day'            => $day,
                'projected_qty'  => round($projected, 1),
                'below_minimum'  => $projected < $minQty,
            ];
        }

        // Linear regression on actual history for trend
        $trend     = $this->linearRegression($history);
        $stockoutDay = $dailyRate > 0 ? (int)ceil($currentQty / $dailyRate) : null;

        Response::success([
            'item'         => ['id' => $item['id'], 'name' => $item['name'], 'sku' => $item['sku']],
            'current_qty'  => $currentQty,
            'daily_rate'   => round($dailyRate, 3),
            'stockout_day' => $stockoutDay,
            'trend'        => $trend,
            'forecast'     => $forecast,
            'history_points' => count($history),
        ]);
    }

    // -------------------------------------------------------------------------
    // 4. Anomaly Detection
    // -------------------------------------------------------------------------
    public function anomalies(): void {
        // Get all stock changes
        $changes = $this->pdo->query(
            'SELECT sh.*, i.name AS item_name, i.sku, u.username
             FROM stock_history sh
             JOIN items i ON i.id = sh.item_id
             LEFT JOIN users u ON u.id = sh.user_id
             ORDER BY sh.created_at DESC'
        )->fetchAll();

        if (count($changes) < 5) {
            Response::success(['anomalies' => [], 'message' => 'Not enough data for anomaly detection']);
        }

        // Compute z-scores on change_amount
        $amounts = array_column($changes, 'change_amount');
        $mean    = array_sum($amounts) / count($amounts);
        $variance = array_sum(array_map(fn($x) => ($x - $mean) ** 2, $amounts)) / count($amounts);
        $stddev  = sqrt($variance);

        $anomalies = [];
        foreach ($changes as $change) {
            $z = $stddev > 0 ? abs($change['change_amount'] - $mean) / $stddev : 0;
            if ($z >= 2.0) {
                $anomalies[] = [
                    'id'           => $change['id'],
                    'item_name'    => $change['item_name'],
                    'sku'          => $change['sku'],
                    'change_amount'=> $change['change_amount'],
                    'reason'       => $change['reason'],
                    'username'     => $change['username'],
                    'created_at'   => $change['created_at'],
                    'z_score'      => round($z, 2),
                    'severity'     => $z >= 3 ? 'high' : 'medium',
                ];
            }
        }

        usort($anomalies, fn($a, $b) => $b['z_score'] <=> $a['z_score']);

        Response::success([
            'anomalies'    => array_slice($anomalies, 0, 20),
            'total_changes'=> count($changes),
            'mean_change'  => round($mean, 2),
            'std_dev'      => round($stddev, 2),
        ]);
    }

    // -------------------------------------------------------------------------
    // 5. Category Suggestion
    // -------------------------------------------------------------------------
    public function categorySuggest(): void {
        $name = strtolower(trim($_GET['name'] ?? ''));
        if (!$name) Response::error('Name is required', 400);

        $keywords = [
            'Electronics'    => ['laptop', 'computer', 'phone', 'tablet', 'monitor', 'keyboard', 'mouse', 'cable',
                                  'usb', 'hub', 'charger', 'adapter', 'battery', 'screen', 'display', 'cpu',
                                  'ssd', 'ram', 'router', 'switch', 'headphone', 'speaker', 'webcam', 'printer'],
            'Office Supplies'=> ['paper', 'pen', 'pencil', 'stapler', 'folder', 'binder', 'tape', 'scissors',
                                  'marker', 'notebook', 'pad', 'envelope', 'stamp', 'clip', 'rubber', 'ink',
                                  'toner', 'cartridge', 'whiteboard', 'calendar', 'planner'],
            'Furniture'      => ['chair', 'desk', 'table', 'shelf', 'cabinet', 'drawer', 'rack', 'stand',
                                  'sofa', 'couch', 'stool', 'bench', 'locker', 'divider', 'partition'],
            'Raw Materials'  => ['steel', 'aluminium', 'aluminum', 'plastic', 'rubber', 'wood', 'glass',
                                  'fabric', 'foam', 'resin', 'metal', 'wire', 'sheet', 'rod', 'bolt', 'screw'],
            'Packaging'      => ['box', 'bubble', 'wrap', 'tape', 'bag', 'envelope', 'pallet', 'shrink',
                                  'foam', 'packing', 'label', 'sticker', 'seal', 'container', 'pouch'],
        ];

        $scores = [];
        foreach ($keywords as $category => $words) {
            $score = 0;
            foreach ($words as $kw) {
                if (str_contains($name, $kw)) $score += 10;
                elseif (levenshtein($name, $kw) <= 2 && strlen($name) > 3) $score += 4;
            }
            if ($score > 0) $scores[$category] = $score;
        }

        arsort($scores);

        // Fetch actual category IDs
        $categories = $this->pdo->query('SELECT id, name FROM categories')->fetchAll();
        $catMap = [];
        foreach ($categories as $cat) $catMap[$cat['name']] = $cat['id'];

        $suggestions = [];
        foreach (array_slice($scores, 0, 3, true) as $catName => $score) {
            $suggestions[] = [
                'category_id'   => $catMap[$catName] ?? null,
                'category_name' => $catName,
                'confidence'    => min(100, (int)($score * 5)),
            ];
        }

        Response::success($suggestions);
    }

    // -------------------------------------------------------------------------
    // 6. Smart Insights
    // -------------------------------------------------------------------------
    public function insights(): void {
        $pdo = $this->pdo;

        $totalItems  = (int)$pdo->query('SELECT COUNT(*) FROM items')->fetchColumn();
        $totalValue  = (float)$pdo->query('SELECT COALESCE(SUM(quantity * unit_price), 0) FROM items')->fetchColumn();
        $lowCount    = (int)$pdo->query("SELECT COUNT(*) FROM items WHERE status = 'low_stock'")->fetchColumn();
        $zeroCount   = (int)$pdo->query('SELECT COUNT(*) FROM items WHERE quantity = 0')->fetchColumn();

        $topCategory = $pdo->query(
            'SELECT c.name, SUM(i.quantity * i.unit_price) AS val FROM categories c
             JOIN items i ON i.category_id = c.id GROUP BY c.id ORDER BY val DESC LIMIT 1'
        )->fetch();

        $fastMover = $pdo->query(
            'SELECT i.name, ABS(SUM(sh.change_amount)) AS total_movement
             FROM stock_history sh JOIN items i ON i.id = sh.item_id
             WHERE sh.change_amount < 0
             GROUP BY sh.item_id ORDER BY total_movement DESC LIMIT 1'
        )->fetch();

        $slowMover = $pdo->query(
            'SELECT i.name FROM items i
             LEFT JOIN stock_history sh ON sh.item_id = i.id
             WHERE sh.id IS NULL OR sh.created_at < datetime(\'now\', \'-30 days\')
             GROUP BY i.id ORDER BY i.quantity DESC LIMIT 1'
        )->fetch();

        $insights = [];

        if ($lowCount > 0) {
            $insights[] = [
                'type'    => 'warning',
                'icon'    => 'warning',
                'title'   => 'Low Stock Alert',
                'message' => "$lowCount item(s) are below minimum stock levels and may need reordering.",
            ];
        }
        if ($zeroCount > 0) {
            $insights[] = [
                'type'    => 'danger',
                'icon'    => 'error',
                'title'   => 'Out of Stock',
                'message' => "$zeroCount item(s) currently have zero quantity.",
            ];
        }
        $insights[] = [
            'type'    => 'info',
            'icon'    => 'inventory',
            'title'   => 'Inventory Overview',
            'message' => "You have $totalItems items with a total value of $" . number_format($totalValue, 2) . ".",
        ];
        if ($topCategory) {
            $insights[] = [
                'type'    => 'success',
                'icon'    => 'category',
                'title'   => 'Top Category by Value',
                'message' => "'{$topCategory['name']}' holds the highest inventory value at $" . number_format($topCategory['val'], 2) . ".",
            ];
        }
        if ($fastMover) {
            $insights[] = [
                'type'    => 'info',
                'icon'    => 'trending_down',
                'title'   => 'Fastest Moving Item',
                'message' => "'{$fastMover['name']}' has the highest outbound movement.",
            ];
        }
        if ($slowMover) {
            $insights[] = [
                'type'    => 'warning',
                'icon'    => 'trending_flat',
                'title'   => 'Slow Moving Item',
                'message' => "'{$slowMover['name']}' shows low movement — consider a promotion or review.",
            ];
        }

        Response::success($insights);
    }

    // -------------------------------------------------------------------------
    // Private helpers
    // -------------------------------------------------------------------------
    private function getHistory(int $itemId): array {
        $stmt = $this->pdo->prepare(
            'SELECT change_amount, created_at FROM stock_history WHERE item_id = ? ORDER BY created_at ASC'
        );
        $stmt->execute([$itemId]);
        return $stmt->fetchAll();
    }

    private function computeDailyConsumption(array $history): float {
        $outflows = array_filter($history, fn($h) => (int)$h['change_amount'] < 0);
        if (count($outflows) < 2) {
            // Fallback: average absolute consumption
            if (empty($outflows)) return 0;
            $total = array_sum(array_map(fn($h) => abs((int)$h['change_amount']), $outflows));
            return $total / max(1, 30); // assume 30-day window
        }

        $outflows = array_values($outflows);
        $first    = strtotime($outflows[0]['created_at']);
        $last     = strtotime($outflows[count($outflows) - 1]['created_at']);
        $days     = max(1, ($last - $first) / 86400);
        $total    = array_sum(array_map(fn($h) => abs((int)$h['change_amount']), $outflows));
        return $total / $days;
    }

    private function linearRegression(array $history): array {
        if (count($history) < 3) return ['slope' => 0, 'trend' => 'stable'];

        $n  = count($history);
        $xs = range(0, $n - 1);
        $ys = array_column($history, 'change_amount');

        $sumX  = array_sum($xs);
        $sumY  = array_sum($ys);
        $sumXY = 0;
        $sumX2 = 0;
        for ($i = 0; $i < $n; $i++) {
            $sumXY += $xs[$i] * $ys[$i];
            $sumX2 += $xs[$i] ** 2;
        }

        $denom = ($n * $sumX2 - $sumX ** 2);
        $slope = $denom != 0 ? ($n * $sumXY - $sumX * $sumY) / $denom : 0;

        return [
            'slope' => round($slope, 3),
            'trend' => $slope > 0.5 ? 'increasing' : ($slope < -0.5 ? 'decreasing' : 'stable'),
        ];
    }

    private function buildReorderReason(int $qty, int $minQty, ?int $daysLeft, float $dailyRate): string {
        if ($qty === 0) return 'Out of stock — immediate reorder required';
        if ($daysLeft !== null && $daysLeft <= 7) return "Will run out in ~$daysLeft day(s) at current consumption rate";
        if ($qty < $minQty) return "Quantity ($qty) is below minimum threshold ($minQty)";
        if ($dailyRate > 0) return "High consumption rate (" . round($dailyRate, 1) . " units/day) — proactive reorder suggested";
        return 'Stock level approaching minimum';
    }
}

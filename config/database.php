<?php
class Database {
    private static ?Database $instance = null;
    private PDO $pdo;

    private function __construct() {
        $dbDir = dirname(DB_PATH);
        if (!is_dir($dbDir)) {
            mkdir($dbDir, 0755, true);
        }

        $this->pdo = new PDO('sqlite:' . DB_PATH);
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE,            PDO::ERRMODE_EXCEPTION);
        $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $this->pdo->exec('PRAGMA foreign_keys = ON');
        $this->pdo->exec('PRAGMA journal_mode  = WAL');

        $this->createSchema();
        $this->seedIfEmpty();
    }

    public static function getInstance(): Database {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    public function getPdo(): PDO {
        return $this->pdo;
    }

    // -------------------------------------------------------------------------
    // Schema
    // -------------------------------------------------------------------------
    private function createSchema(): void {
        $this->pdo->exec("
            CREATE TABLE IF NOT EXISTS users (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                username     TEXT    UNIQUE NOT NULL,
                email        TEXT    UNIQUE NOT NULL,
                password_hash TEXT   NOT NULL,
                role         TEXT    NOT NULL DEFAULT 'viewer',
                auth_token   TEXT    UNIQUE,
                is_active    INTEGER DEFAULT 1,
                created_at   TEXT    DEFAULT (datetime('now')),
                updated_at   TEXT    DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS categories (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                name        TEXT    UNIQUE NOT NULL,
                description TEXT,
                color       TEXT    DEFAULT '#6366f1',
                created_at  TEXT    DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS items (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                sku          TEXT    UNIQUE,
                name         TEXT    NOT NULL,
                description  TEXT,
                category_id  INTEGER REFERENCES categories(id) ON DELETE SET NULL,
                quantity     INTEGER NOT NULL DEFAULT 0,
                min_quantity INTEGER DEFAULT 10,
                max_quantity INTEGER DEFAULT 100,
                unit_price   REAL    DEFAULT 0,
                status       TEXT    DEFAULT 'in_stock',
                supplier     TEXT,
                location     TEXT,
                tags         TEXT    DEFAULT '[]',
                created_by   INTEGER REFERENCES users(id),
                created_at   TEXT    DEFAULT (datetime('now')),
                updated_at   TEXT    DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS stock_history (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                item_id         INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
                quantity_before INTEGER NOT NULL,
                quantity_after  INTEGER NOT NULL,
                change_amount   INTEGER NOT NULL,
                reason          TEXT,
                user_id         INTEGER REFERENCES users(id),
                created_at      TEXT DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS activity_log (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id       INTEGER REFERENCES users(id),
                username      TEXT,
                action        TEXT NOT NULL,
                resource_type TEXT NOT NULL,
                resource_id   INTEGER,
                resource_name TEXT,
                details       TEXT DEFAULT '{}',
                created_at    TEXT DEFAULT (datetime('now'))
            );
        ");
    }

    // -------------------------------------------------------------------------
    // Seed
    // -------------------------------------------------------------------------
    private function seedIfEmpty(): void {
        $count = (int)$this->pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        if ($count > 0) return;

        // Users
        $users = [
            ['admin',   'admin@inventory.com',   password_hash('admin123',   PASSWORD_DEFAULT), 'admin'],
            ['manager', 'manager@inventory.com', password_hash('manager123', PASSWORD_DEFAULT), 'manager'],
            ['viewer',  'viewer@inventory.com',  password_hash('viewer123',  PASSWORD_DEFAULT), 'viewer'],
        ];
        $s = $this->pdo->prepare('INSERT INTO users (username,email,password_hash,role) VALUES(?,?,?,?)');
        foreach ($users as $u) $s->execute($u);

        // Categories
        $cats = [
            ['Electronics',    'Electronic devices and components',   '#6366f1'],
            ['Office Supplies','Office stationery and supplies',      '#22c55e'],
            ['Furniture',      'Office and warehouse furniture',      '#f59e0b'],
            ['Raw Materials',  'Manufacturing raw materials',         '#ef4444'],
            ['Packaging',      'Packaging and shipping materials',    '#06b6d4'],
        ];
        $s = $this->pdo->prepare('INSERT INTO categories (name,description,color) VALUES(?,?,?)');
        foreach ($cats as $c) $s->execute($c);

        // Items
        $items = [
            ['SKU-001','Laptop Dell XPS 15',       'High-performance laptop',               1,  25,  5, 50,  1299.99,'in_stock',    'Dell Inc.',   'Shelf A1'],
            ['SKU-002','Wireless Mouse',            'Ergonomic wireless mouse',              1,   8, 10, 50,    29.99,'low_stock',   'Logitech',    'Shelf A2'],
            ['SKU-003','USB-C Hub',                 '7-port USB-C hub',                      1,   0,  5, 30,    49.99,'ordered',     'Anker',       'Shelf A3'],
            ['SKU-004','A4 Paper Ream',             '500 sheets A4 white paper',             2, 150, 20,200,     8.99,'in_stock',    'HP',          'Shelf B1'],
            ['SKU-005','Ballpoint Pen Box',         'Box of 50 blue pens',                   2,   3,  5, 50,    12.99,'low_stock',   'BIC',         'Shelf B2'],
            ['SKU-006','Stapler',                   'Heavy-duty office stapler',             2,  12,  5, 25,    18.99,'in_stock',    'Swingline',   'Shelf B3'],
            ['SKU-007','Office Chair',              'Ergonomic executive chair',             3,   5,  2, 20,   299.99,'in_stock',    'Herman Miller','Warehouse 1'],
            ['SKU-008','Standing Desk',             'Height-adjustable standing desk',       3,   0,  2, 10,   599.99,'discontinued','FlexiSpot',   'Warehouse 2'],
            ['SKU-009','Bubble Wrap Roll',          'Standard bubble wrap 100m',             5,  45, 10,100,    24.99,'in_stock',    'Sealed Air',  'Shelf C1'],
            ['SKU-010','Cardboard Boxes Pack',      'Pack of 20 medium boxes',               5,   2, 15,100,    34.99,'low_stock',   'ULine',       'Shelf C2'],
            ['SKU-011','Monitor 27"',               '4K IPS display',                        1,  10,  3, 30,   449.99,'in_stock',    'LG',          'Shelf A4'],
            ['SKU-012','Mechanical Keyboard',       'TKL mechanical keyboard',               1,  15,  5, 40,    89.99,'in_stock',    'Keychron',    'Shelf A5'],
            ['SKU-013','Notebook Pack',             'Pack of 5 spiral notebooks',            2,   7,  8, 60,    14.99,'low_stock',   'Moleskine',   'Shelf B4'],
            ['SKU-014','Whiteboard Markers',        'Set of 12 colored markers',             2,  20,  5, 80,     9.99,'in_stock',    'Expo',        'Shelf B5'],
            ['SKU-015','Conference Table',          '8-seat conference table',               3,   1,  1,  5,  1499.99,'in_stock',    'IKEA',        'Warehouse 3'],
        ];
        $s = $this->pdo->prepare('INSERT INTO items (sku,name,description,category_id,quantity,min_quantity,max_quantity,unit_price,status,supplier,location,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)');
        foreach ($items as $i) $s->execute($i);

        // Stock history
        $hist = [
            [1,  30,  25,  -5, 'Sales order #1001'],
            [2,  15,   8,  -7, 'Sales order #1002'],
            [4, 100, 150,  50, 'Restocking PO-201'],
            [9,  30,  45,  15, 'Restocking PO-202'],
            [10, 20,   2, -18, 'Sales order #1003'],
            [11, 15,  10,  -5, 'Sales order #1004'],
            [12, 20,  15,  -5, 'Sales order #1005'],
            [13, 15,   7,  -8, 'Sales order #1006'],
            [5,  10,   3,  -7, 'Sales order #1007'],
        ];
        $s = $this->pdo->prepare('INSERT INTO stock_history (item_id,quantity_before,quantity_after,change_amount,reason,user_id) VALUES(?,?,?,?,?,1)');
        foreach ($hist as $h) $s->execute($h);
    }
}

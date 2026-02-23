<?php
// Application Configuration
define('DB_PATH', __DIR__ . '/../database/inventory.db');
define('APP_NAME', 'InventoryPro');
define('APP_VERSION', '1.0.0');

// Status constants
define('STATUS_IN_STOCK',     'in_stock');
define('STATUS_LOW_STOCK',    'low_stock');
define('STATUS_ORDERED',      'ordered');
define('STATUS_DISCONTINUED', 'discontinued');

// Role constants
define('ROLE_ADMIN',   'admin');
define('ROLE_MANAGER', 'manager');
define('ROLE_VIEWER',  'viewer');

// Role permissions map
define('ROLE_PERMISSIONS', [
    ROLE_ADMIN   => ['read', 'create', 'update', 'delete', 'manage_users'],
    ROLE_MANAGER => ['read', 'create', 'update'],
    ROLE_VIEWER  => ['read'],
]);

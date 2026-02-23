<?php
// ─── CORS Headers ────────────────────────────────────────────────────────────
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

// ─── Bootstrap ───────────────────────────────────────────────────────────────
require_once __DIR__ . '/config/config.php';
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/src/helpers/Response.php';
require_once __DIR__ . '/src/middleware/AuthMiddleware.php';
require_once __DIR__ . '/src/models/ActivityLog.php';
require_once __DIR__ . '/src/controllers/AuthController.php';
require_once __DIR__ . '/src/controllers/ItemController.php';
require_once __DIR__ . '/src/controllers/CategoryController.php';
require_once __DIR__ . '/src/controllers/DashboardController.php';
require_once __DIR__ . '/src/controllers/AIController.php';
require_once __DIR__ . '/src/controllers/UserController.php';
require_once __DIR__ . '/src/controllers/ActivityController.php';

// ─── Routing ─────────────────────────────────────────────────────────────────
$uri    = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uri    = preg_replace('#^.*/api#', '', $uri);  // strip any subdirectory prefix + /api
$uri    = trim($uri, '/');
$method = $_SERVER['REQUEST_METHOD'];

$segments = explode('/', $uri);
$resource = $segments[0] ?? '';
$id       = isset($segments[1]) && $segments[1] !== '' ? $segments[1] : null;
$action   = isset($segments[2]) && $segments[2] !== '' ? $segments[2] : null;

// ─── Database ────────────────────────────────────────────────────────────────
try {
    $db  = Database::getInstance();
    $pdo = $db->getPdo();
} catch (Exception $e) {
    Response::error('Database error: ' . $e->getMessage(), 500);
}

// ─── Auth (skip for login) ───────────────────────────────────────────────────
$publicPaths = ['auth/login'];
$user = null;

if (!in_array($uri, $publicPaths)) {
    $middleware = new AuthMiddleware($pdo);
    $user       = $middleware->authenticate();
    if (!$user) Response::error('Unauthorized — please login', 401);
}

// ─── Dispatch ────────────────────────────────────────────────────────────────
try {
    switch ($resource) {

        // ── Auth ─────────────────────────────────────────────────────────────
        case 'auth':
            $ctrl = new AuthController($pdo, $user);
            match($id) {
                'login'  => $ctrl->login(),
                'logout' => $ctrl->logout(),
                'me'     => $ctrl->me(),
                default  => Response::error('Not found', 404),
            };
            break;

        // ── Items ─────────────────────────────────────────────────────────────
        case 'items':
            $ctrl = new ItemController($pdo, $user);
            if ($id && $action === 'adjust-stock') { $ctrl->adjustStock($id); break; }
            if ($id && $action === 'status')        { $ctrl->updateStatus($id);  break; }
            match($method) {
                'GET'    => $id ? $ctrl->show($id) : $ctrl->index(),
                'POST'   => $ctrl->store(),
                'PUT'    => $ctrl->update($id),
                'DELETE' => $ctrl->destroy($id),
                default  => Response::error('Method not allowed', 405),
            };
            break;

        // ── Categories ────────────────────────────────────────────────────────
        case 'categories':
            $ctrl = new CategoryController($pdo, $user);
            match($method) {
                'GET'    => $id ? $ctrl->show($id) : $ctrl->index(),
                'POST'   => $ctrl->store(),
                'PUT'    => $ctrl->update($id),
                'DELETE' => $ctrl->destroy($id),
                default  => Response::error('Method not allowed', 405),
            };
            break;

        // ── Dashboard ─────────────────────────────────────────────────────────
        case 'dashboard':
            $ctrl = new DashboardController($pdo, $user);
            match($id) {
                'stats'           => $ctrl->stats(),
                'low-stock'       => $ctrl->lowStock(),
                'recent-activity' => $ctrl->recentActivity(),
                'stock-value'     => $ctrl->stockValue(),
                default           => Response::error('Not found', 404),
            };
            break;

        // ── Users ─────────────────────────────────────────────────────────────
        case 'users':
            $ctrl = new UserController($pdo, $user);
            match($method) {
                'GET'    => $id ? $ctrl->show($id) : $ctrl->index(),
                'POST'   => $ctrl->store(),
                'PUT'    => $ctrl->update($id),
                'DELETE' => $ctrl->destroy($id),
                default  => Response::error('Method not allowed', 405),
            };
            break;

        // ── AI ────────────────────────────────────────────────────────────────
        case 'ai':
            $ctrl = new AIController($pdo, $user);
            match($id) {
                'search'           => $ctrl->smartSearch(),
                'suggestions'      => $ctrl->reorderSuggestions(),
                'forecast'         => $ctrl->forecast($action),
                'anomalies'        => $ctrl->anomalies(),
                'category-suggest' => $ctrl->categorySuggest(),
                'insights'         => $ctrl->insights(),
                default            => Response::error('Not found', 404),
            };
            break;

        // ── Activity ──────────────────────────────────────────────────────────
        case 'activity':
            (new ActivityController($pdo, $user))->index();
            break;

        default:
            Response::error('Endpoint not found', 404);
    }

} catch (PDOException $e) {
    Response::error('Database error: ' . $e->getMessage(), 500);
} catch (Exception $e) {
    Response::error('Server error: ' . $e->getMessage(), 500);
}

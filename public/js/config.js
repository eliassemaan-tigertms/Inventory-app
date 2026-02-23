/* global config — works in any subdirectory */

// Detect the app base path by finding /public in the current URL.
// e.g. http://domain.com/admin/inventory-app/public/index.html
//   -> base = /admin/inventory-app
//   -> API_BASE = /admin/inventory-app/api
const _detectBase = () => {
  const p = window.location.pathname;
  const idx = p.indexOf('/public');
  return idx >= 0 ? p.substring(0, idx) : '';
};
const _APP_BASE = _detectBase();
const API_BASE  = _APP_BASE + '/api';

// Used by login.html and app.js for page redirects
const LOGIN_URL = _APP_BASE + '/public/login.html';
const HOME_URL  = _APP_BASE + '/public/index.html';

const STATUS_LABELS = {
  in_stock:     'In Stock',
  low_stock:    'Low Stock',
  ordered:      'Ordered',
  discontinued: 'Discontinued',
};

const STATUS_ICONS = {
  in_stock:     'check_circle',
  low_stock:    'warning',
  ordered:      'local_shipping',
  discontinued: 'cancel',
};

const ACTION_ICONS = {
  created:       'add_circle',
  updated:       'edit',
  deleted:       'delete',
  stock_adjusted:'swap_vert',
  status_changed:'flag',
  login:         'login',
  logout:        'logout',
};

const ROLE_PERMISSIONS = {
  admin:   ['read', 'create', 'update', 'delete', 'manage_users'],
  manager: ['read', 'create', 'update'],
  viewer:  ['read'],
};

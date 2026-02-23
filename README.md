# InventoryPro

A full-featured inventory management system built with **PHP**, **Vanilla JS**, and **SQLite**.

---

## Features

### Core
- **Inventory CRUD** — Add, edit, delete items with SKU, category, quantity, price, supplier, location
- **Status Tracking** — `In Stock`, `Low Stock`, `Ordered`, `Discontinued` with auto-detection
- **Stock Adjustments** — Log-tracked quantity changes with reasons
- **Search & Filter** — Filter by name, category, status with real-time results
- **Export CSV** — Download full inventory as CSV
- **Pagination & Sorting** — Sort by any column, paginate large datasets

### Role-Based Access Control
| Permission | Admin | Manager | Viewer |
|---|:---:|:---:|:---:|
| View inventory | ✅ | ✅ | ✅ |
| Add items | ✅ | ✅ | ❌ |
| Edit items | ✅ | ✅ | ❌ |
| Delete items | ✅ | ❌ | ❌ |
| Manage users | ✅ | ❌ | ❌ |

### AI Features (no external API — all server-side algorithms)
1. **Smart Search** — Multi-field fuzzy search with relevance scoring (Levenshtein distance)
2. **Reorder Suggestions** — Urgency-ranked recommendations based on stock levels + daily consumption rate
3. **Demand Forecast** — 30-day stock projection using linear regression on stock history
4. **Anomaly Detection** — Z-score statistical analysis flags unusual stock changes
5. **Category Suggestion** — Keyword-matching AI suggests category when typing item name
6. **Smart Insights** — Natural language inventory health summary on dashboard

### Dashboard
- Total items, value, low stock, out-of-stock counts
- Category breakdown chart (value bars)
- Status distribution donut chart
- Low stock alerts list
- Recent activity feed

### Activity Log
- Full audit trail of all create, update, delete, stock adjustment, login events

---

## Quick Start

### Requirements
- PHP 8.1+ (with PDO SQLite extension)

### Run

```bash
cd inventory-app
php -S localhost:8000 router.php
```

Then open **http://localhost:8000** in your browser.

The database is auto-created at `database/inventory.db` on first run with sample data.

---

## Demo Accounts

| Username | Password | Role |
|---|---|---|
| `admin` | `admin123` | Admin (full access) |
| `manager` | `manager123` | Manager (read + write) |
| `viewer` | `viewer123` | Viewer (read only) |

---

## Project Structure

```
inventory-app/
├── api.php                     ← API entry point
├── router.php                  ← PHP built-in server router
├── config/
│   ├── config.php              ← App constants & roles
│   └── database.php            ← SQLite setup, schema, seed data
├── src/
│   ├── helpers/
│   │   └── Response.php        ← JSON response helper
│   ├── middleware/
│   │   └── AuthMiddleware.php  ← Token-based authentication
│   └── controllers/
│       ├── AuthController.php
│       ├── ItemController.php
│       ├── CategoryController.php
│       ├── DashboardController.php
│       ├── AIController.php        ← All AI features
│       ├── UserController.php
│       └── ActivityController.php
├── database/                   ← SQLite DB (auto-created)
└── public/
    ├── index.html              ← Main SPA shell
    ├── login.html              ← Login page
    ├── css/
    │   └── style.css           ← All styles (light + dark theme)
    └── js/
        ├── config.js           ← Constants
        ├── api.js              ← API client
        ├── app.js              ← Main controller + routing
        ├── components/
        │   ├── modal.js
        │   └── toast.js
        └── pages/
            ├── dashboard.js
            ├── inventory.js
            ├── categories.js
            ├── ai-insights.js
            ├── activity.js
            └── users.js
```

---

## API Endpoints

```
POST   /api/auth/login
POST   /api/auth/logout
GET    /api/auth/me

GET    /api/items              ?search=&category=&status=&sort=&dir=&page=&per_page=
POST   /api/items
GET    /api/items/:id
PUT    /api/items/:id
DELETE /api/items/:id
PATCH  /api/items/:id/status
POST   /api/items/:id/adjust-stock

GET    /api/categories
POST   /api/categories
GET    /api/categories/:id
PUT    /api/categories/:id
DELETE /api/categories/:id

GET    /api/dashboard/stats
GET    /api/dashboard/low-stock
GET    /api/dashboard/recent-activity
GET    /api/dashboard/stock-value

GET    /api/users
POST   /api/users
GET    /api/users/:id
PUT    /api/users/:id
DELETE /api/users/:id

GET    /api/ai/search?q=
GET    /api/ai/suggestions
GET    /api/ai/forecast/:itemId
GET    /api/ai/anomalies
GET    /api/ai/category-suggest?name=
GET    /api/ai/insights

GET    /api/activity
```

---

## Tech Stack

- **Backend**: PHP 8.1, PDO SQLite (no external dependencies)
- **Frontend**: Vanilla JS ES6+ (no frameworks), CSS custom properties
- **Database**: SQLite (auto-initialized)
- **Auth**: Token-based (random 64-char hex token stored in DB)
- **AI**: Custom PHP algorithms (fuzzy search, linear regression, z-score anomaly detection, keyword categorisation)

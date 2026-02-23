/* Main Application Controller */
const App = (() => {
  let currentUser = null;
  let currentPage = null;

  // ── Bootstrap ──────────────────────────────────────────────────────────────

  async function init() {
    const token = localStorage.getItem('auth_token');
    if (!token) { window.location.href = LOGIN_URL; return; }

    // Validate session
    const res = await api.get('/auth/me');
    if (!res?.success) { window.location.href = LOGIN_URL; return; }

    currentUser = res.data;
    setupUI();
    setupEvents();
    handleRoute();
  }

  function setupUI() {
    // Sidebar user
    document.getElementById('sidebarUsername').textContent = currentUser.username;
    document.getElementById('sidebarRole').textContent     = currentUser.role;
    document.getElementById('topbarUsername').textContent  = currentUser.username;

    // Role badge
    const roleBadge = document.getElementById('topbarRole');
    roleBadge.textContent  = currentUser.role;
    roleBadge.className    = `role-badge ${currentUser.role}`;

    // Show admin-only nav items
    if (currentUser.role === 'admin') {
      document.querySelectorAll('.admin-only').forEach(el => el.style.display = '');
    }

    // Theme
    const saved = localStorage.getItem('theme');
    if (saved === 'dark') { document.body.classList.add('dark'); document.getElementById('themeIcon').textContent = 'light_mode'; }
  }

  function setupEvents() {
    // Logout
    document.getElementById('logoutBtn').onclick = async () => {
      await api.post('/auth/logout', {});
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      window.location.href = LOGIN_URL;
    };

    // Mobile sidebar
    document.getElementById('menuToggle').onclick = () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('show');
    };
    document.getElementById('sidebarClose').onclick = closeSidebar;
    document.getElementById('sidebarOverlay').onclick = closeSidebar;

    // Theme toggle
    document.getElementById('themeToggle').onclick = () => {
      document.body.classList.toggle('dark');
      const icon = document.getElementById('themeIcon');
      const isDark = document.body.classList.contains('dark');
      icon.textContent = isDark ? 'light_mode' : 'dark_mode';
      localStorage.setItem('theme', isDark ? 'dark' : 'light');
    };

    // Global search
    let searchTimer;
    const searchInput = document.getElementById('globalSearch');
    const searchResults = document.getElementById('searchResults');

    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      const q = searchInput.value.trim();
      if (q.length < 2) { searchResults.classList.remove('show'); return; }
      searchTimer = setTimeout(() => runGlobalSearch(q), 400);
    });

    searchInput.addEventListener('focus', () => {
      if (searchInput.value.trim().length >= 2) searchResults.classList.add('show');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.topbar-search')) searchResults.classList.remove('show');
    });

    // Hash routing
    window.addEventListener('hashchange', handleRoute);
  }

  async function runGlobalSearch(q) {
    const searchResults = document.getElementById('searchResults');
    searchResults.innerHTML = `<div style="padding:12px;text-align:center"><span class="material-icons spin">sync</span></div>`;
    searchResults.classList.add('show');

    const res = await api.get('/ai/search', { q });
    if (!res?.success || !res.data.length) {
      searchResults.innerHTML = `<div style="padding:12px;color:var(--text-muted);text-align:center">No results for "${escHtml(q)}"</div>`;
      return;
    }

    searchResults.innerHTML = res.data.slice(0, 8).map(item => `
      <div class="search-result-item" onclick="App.navigate('inventory');document.getElementById('globalSearch').value='';document.getElementById('searchResults').classList.remove('show')">
        <span class="material-icons" style="color:var(--accent);font-size:18px">inventory_2</span>
        <div>
          <div class="search-result-name">${escHtml(item.name)}</div>
          <div class="search-result-meta">${escHtml(item.sku||'')} · ${escHtml(item.category_name||'No category')} · Qty: ${item.quantity}</div>
        </div>
        <span class="status-badge ${item.status}" style="font-size:.7rem">${STATUS_LABELS[item.status]||item.status}</span>
      </div>`).join('');
  }

  function closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('show');
  }

  // ── Routing ────────────────────────────────────────────────────────────────

  function handleRoute() {
    const hash   = window.location.hash || '#/dashboard';
    const parts  = hash.replace('#/', '').split('?');
    const page   = parts[0] || 'dashboard';
    const params = Object.fromEntries(new URLSearchParams(parts[1] || ''));

    // Update nav active state
    document.querySelectorAll('.nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.page === page);
    });

    closeSidebar();
    loadPage(page, params);
  }

  function navigate(page) {
    window.location.hash = '#/' + page;
  }

  function loadPage(page, params = {}) {
    currentPage = page;
    switch (page) {
      case 'dashboard':  DashboardPage.render(params);  break;
      case 'inventory':  InventoryPage.render(params);  break;
      case 'categories': CategoriesPage.render(params); break;
      case 'ai':         AIInsightsPage.render(params); break;
      case 'activity':   ActivityPage.render(params);   break;
      case 'users':
        if (currentUser?.role === 'admin') { UsersPage.render(params); }
        else { navigate('dashboard'); Toast.error('Access denied'); }
        break;
      default: navigate('dashboard');
    }
  }

  // ── Permissions ────────────────────────────────────────────────────────────

  function hasPermission(permission) {
    if (!currentUser) return false;
    const perms = ROLE_PERMISSIONS[currentUser.role] || [];
    return perms.includes(permission);
  }

  function getUser() { return currentUser; }

  // ── Helpers ────────────────────────────────────────────────────────────────

  function escHtml(s) {
    const d = document.createElement('div');
    d.textContent = String(s ?? '');
    return d.innerHTML;
  }

  // Start
  document.addEventListener('DOMContentLoaded', init);

  return { navigate, hasPermission, getUser };
})();

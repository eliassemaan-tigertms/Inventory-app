/* Dashboard Page */
const DashboardPage = (() => {

  async function render() {
    document.getElementById('pageContent').innerHTML = `
      <div class="page-header">
        <div class="page-title">
          <span class="material-icons">dashboard</span>
          <div>
            <h1>Dashboard</h1>
            <div class="page-subtitle">Inventory overview and insights</div>
          </div>
        </div>
        <button class="btn btn-outline" onclick="DashboardPage.load()">
          <span class="material-icons">refresh</span> Refresh
        </button>
      </div>
      <div id="statsGrid" class="stats-grid">
        ${[...Array(6)].map(() => `<div class="stat-card skeleton" style="height:100px"></div>`).join('')}
      </div>
      <div class="dashboard-grid">
        <div class="card" id="categoryChart">
          <div class="card-header"><h3 class="card-title"><span class="material-icons">pie_chart</span>Stock by Category</h3></div>
          <div class="card-body" style="min-height:200px"><div class="skeleton" style="height:180px;border-radius:8px"></div></div>
        </div>
        <div class="card" id="statusChart">
          <div class="card-header"><h3 class="card-title"><span class="material-icons">donut_large</span>Status Distribution</h3></div>
          <div class="card-body" style="min-height:200px"><div class="skeleton" style="height:180px;border-radius:8px"></div></div>
        </div>
        <div class="card" id="lowStockCard">
          <div class="card-header">
            <h3 class="card-title"><span class="material-icons">warning</span>Low Stock Alerts</h3>
            <a href="#/inventory?status=low_stock" class="btn btn-sm btn-outline">View all</a>
          </div>
          <div class="card-body"><div class="skeleton" style="height:160px;border-radius:8px"></div></div>
        </div>
        <div class="card" id="activityCard">
          <div class="card-header">
            <h3 class="card-title"><span class="material-icons">history</span>Recent Activity</h3>
            <a href="#/activity" class="btn btn-sm btn-outline">View all</a>
          </div>
          <div class="card-body"><div class="skeleton" style="height:160px;border-radius:8px"></div></div>
        </div>
      </div>`;

    await load();
  }

  async function load() {
    try {
      const [statsRes, lowRes, actRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/low-stock'),
        api.get('/dashboard/recent-activity', { limit: 8 }),
      ]);

      if (statsRes?.success) renderStats(statsRes.data);
      if (lowRes?.success)   renderLowStock(lowRes.data);
      if (actRes?.success)   renderActivity(actRes.data);
    } catch (e) {
      Toast.error('Failed to load dashboard data');
    }
  }

  function renderStats(d) {
    document.getElementById('statsGrid').innerHTML = `
      <div class="stat-card">
        <div class="stat-icon accent"><span class="material-icons">inventory_2</span></div>
        <div class="stat-info">
          <div class="stat-value">${d.total_items}</div>
          <div class="stat-label">Total Items</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon success"><span class="material-icons">payments</span></div>
        <div class="stat-info">
          <div class="stat-value">$${Number(d.total_value).toLocaleString('en', {minimumFractionDigits:2,maximumFractionDigits:2})}</div>
          <div class="stat-label">Total Inventory Value</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon warning"><span class="material-icons">warning</span></div>
        <div class="stat-info">
          <div class="stat-value">${d.low_stock_count}</div>
          <div class="stat-label">Low Stock Items</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon danger"><span class="material-icons">remove_shopping_cart</span></div>
        <div class="stat-info">
          <div class="stat-value">${d.out_of_stock}</div>
          <div class="stat-label">Out of Stock</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon info"><span class="material-icons">category</span></div>
        <div class="stat-info">
          <div class="stat-value">${d.total_categories}</div>
          <div class="stat-label">Categories</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon accent"><span class="material-icons">local_shipping</span></div>
        <div class="stat-info">
          <div class="stat-value">${d.ordered_count}</div>
          <div class="stat-label">On Order</div>
        </div>
      </div>`;

    // Category chart
    renderCategoryChart(d.category_breakdown);

    // Status donut
    renderStatusDonut(d.status_breakdown);
  }

  function renderCategoryChart(cats) {
    const el = document.getElementById('categoryChart');
    if (!cats?.length) return;
    const max = Math.max(...cats.map(c => Number(c.value)));
    el.querySelector('.card-body').innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        ${cats.slice(0,6).map(c => {
          const pct = max > 0 ? Math.round(Number(c.value) / max * 100) : 0;
          return `<div>
            <div class="flex justify-between mb-1 text-sm">
              <span class="flex items-center gap-2">
                <span class="dot" style="background:${c.color}"></span>
                ${c.name}
              </span>
              <span class="text-muted">$${Number(c.value).toLocaleString('en',{maximumFractionDigits:0})} (${c.cnt} items)</span>
            </div>
            <div class="progress">
              <div class="progress-bar" style="width:${pct}%;background:${c.color}"></div>
            </div>
          </div>`;
        }).join('')}
      </div>`;
  }

  function renderStatusDonut(sb) {
    const el = document.getElementById('statusChart').querySelector('.card-body');
    const statuses = [
      { key:'in_stock',     label:'In Stock',     color:'#22c55e' },
      { key:'low_stock',    label:'Low Stock',     color:'#f59e0b' },
      { key:'ordered',      label:'Ordered',       color:'#06b6d4' },
      { key:'discontinued', label:'Discontinued',  color:'#ef4444' },
    ];
    const total = Object.values(sb).reduce((a,b) => a + b, 0);

    // SVG donut
    const r = 60, cx = 70, cy = 70, sw = 24;
    let offset = 0;
    const arcs = statuses.map(s => {
      const v     = sb[s.key] || 0;
      const pct   = total > 0 ? v / total : 0;
      const len   = pct * (2 * Math.PI * r);
      const dash  = `${len} ${2 * Math.PI * r - len}`;
      const arc   = { ...s, v, pct, dash, offset };
      offset     += len;
      return arc;
    });

    const paths = arcs.map(a =>
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${a.color}" stroke-width="${sw}"
               stroke-dasharray="${a.dash}" stroke-dashoffset="${-a.offset}"
               style="transform-origin:${cx}px ${cy}px;transform:rotate(-90deg)"></circle>`
    ).join('');

    el.innerHTML = `
      <div class="donut-wrap">
        <svg width="140" height="140" viewBox="0 0 140 140">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${sw}"></circle>
          ${paths}
          <text x="${cx}" y="${cy-4}" text-anchor="middle" font-size="18" font-weight="700" fill="var(--text)">${total}</text>
          <text x="${cx}" y="${cy+14}" text-anchor="middle" font-size="10" fill="var(--text-muted)">items</text>
        </svg>
        <div class="donut-legend">
          ${arcs.map(a => `
            <div class="legend-item">
              <span class="legend-dot" style="background:${a.color}"></span>
              <span>${a.label}</span>
              <span class="text-muted text-sm">(${a.v})</span>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function renderLowStock(items) {
    const el = document.getElementById('lowStockCard').querySelector('.card-body');
    if (!items?.length) {
      el.innerHTML = `<div class="empty-state"><span class="material-icons">check_circle</span><p>All items are well-stocked!</p></div>`;
      return;
    }
    el.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Item</th><th>Qty</th><th>Min</th><th>Status</th></tr></thead>
      <tbody>
        ${items.slice(0,6).map(i => `
          <tr style="cursor:pointer" onclick="App.navigate('inventory')">
            <td>
              <div class="font-medium truncate" style="max-width:160px">${esc(i.name)}</div>
              <div class="text-xs text-muted">${esc(i.sku || '')}</div>
            </td>
            <td><strong class="text-danger">${i.quantity}</strong></td>
            <td>${i.min_quantity}</td>
            <td><span class="status-badge ${i.status}">${STATUS_LABELS[i.status] || i.status}</span></td>
          </tr>`).join('')}
      </tbody>
    </table></div>`;
  }

  function renderActivity(logs) {
    const el = document.getElementById('activityCard').querySelector('.card-body');
    if (!logs?.length) {
      el.innerHTML = `<div class="empty-state"><span class="material-icons">history</span><p>No recent activity</p></div>`;
      return;
    }
    el.innerHTML = `<div class="activity-feed">
      ${logs.slice(0,6).map(log => activityRow(log)).join('')}
    </div>`;
  }

  function activityRow(log) {
    const icon = ACTION_ICONS[log.action] || 'info';
    return `
      <div class="activity-item">
        <div class="activity-icon ${log.action}">
          <span class="material-icons">${icon}</span>
        </div>
        <div class="activity-body">
          <div class="activity-text">
            <strong>${esc(log.username || 'System')}</strong>
            ${log.action.replace(/_/g,' ')}
            ${log.resource_name ? `<em>${esc(log.resource_name)}</em>` : ''}
          </div>
          <div class="activity-meta">${timeAgo(log.created_at)}</div>
        </div>
      </div>`;
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function timeAgo(dateStr) {
    const d    = new Date(dateStr + 'Z');
    const diff = (Date.now() - d) / 1000;
    if (diff < 60)   return 'just now';
    if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
    if (diff < 86400)return `${Math.floor(diff/3600)}h ago`;
    return `${Math.floor(diff/86400)}d ago`;
  }

  return { render, load };
})();

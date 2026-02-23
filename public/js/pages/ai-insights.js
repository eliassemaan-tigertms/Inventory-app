/* AI Insights Page */
const AIInsightsPage = (() => {
  function esc(s) { const d=document.createElement('div'); d.textContent=String(s??''); return d.innerHTML; }

  async function render() {
    document.getElementById('pageContent').innerHTML = `
      <div class="page-header">
        <div class="page-title">
          <span class="material-icons">psychology</span>
          <div><h1>AI Insights</h1><div class="page-subtitle">Intelligent inventory analytics — no external AI needed</div></div>
        </div>
        <button class="btn btn-outline" onclick="AIInsightsPage.load()">
          <span class="material-icons">refresh</span> Refresh
        </button>
      </div>

      <!-- Smart Insights Summary -->
      <div class="card mb-4" style="margin-bottom:20px">
        <div class="card-header">
          <h3 class="card-title"><span class="material-icons">auto_awesome</span>Smart Insights Summary</h3>
        </div>
        <div class="card-body">
          <div id="insightsList" class="insights-grid">
            ${[1,2,3].map(()=>`<div class="skeleton" style="height:60px;border-radius:10px"></div>`).join('')}
          </div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="card">
        <div class="card-header" style="gap:0;padding:0 8px">
          <div style="display:flex;gap:4px;border-bottom:0">
            ${['Reorder Suggestions','Demand Forecast','Anomaly Detection','Smart Search'].map((t,i) => `
              <button class="ai-tab ${i===0?'active':''}" data-tab="${i}" onclick="AIInsightsPage.switchTab(${i})"
                style="padding:14px 16px;border-radius:0;background:transparent;font-weight:${i===0?'600':'400'};
                       border-bottom:${i===0?'2px solid var(--accent)':'2px solid transparent'};
                       color:${i===0?'var(--accent)':'var(--text-muted)'};font-size:.9rem">
                ${t}
              </button>`).join('')}
          </div>
        </div>
        <div class="card-body" id="aiTabContent">
          <div class="loading-screen"><span class="material-icons spin">sync</span></div>
        </div>
      </div>`;

    await load();
  }

  async function load() {
    const [insightsRes, suggestRes] = await Promise.all([
      api.get('/ai/insights'),
      api.get('/ai/suggestions'),
    ]);

    if (insightsRes?.success) renderInsights(insightsRes.data);
    if (suggestRes?.success)  renderReorderTab(suggestRes.data);
  }

  function renderInsights(insights) {
    const icons = { info:'info', warning:'warning', danger:'error', success:'check_circle' };
    document.getElementById('insightsList').innerHTML = insights.length
      ? insights.map(i => `
          <div class="insight-card">
            <div class="insight-icon ${i.type}">
              <span class="material-icons">${i.icon}</span>
            </div>
            <div>
              <div class="insight-title">${esc(i.title)}</div>
              <div class="insight-message">${esc(i.message)}</div>
            </div>
          </div>`).join('')
      : `<p class="text-muted">No insights available.</p>`;
  }

  // ── Tabs ──────────────────────────────────────────────────────────────────

  function switchTab(idx) {
    document.querySelectorAll('.ai-tab').forEach((t, i) => {
      t.style.fontWeight  = i===idx ? '600' : '400';
      t.style.borderBottom= i===idx ? '2px solid var(--accent)' : '2px solid transparent';
      t.style.color       = i===idx ? 'var(--accent)' : 'var(--text-muted)';
    });

    const content = document.getElementById('aiTabContent');
    content.innerHTML = `<div class="loading-screen"><span class="material-icons spin">sync</span></div>`;

    switch(idx) {
      case 0: loadReorderTab(); break;
      case 1: loadForecastTab(); break;
      case 2: loadAnomalyTab(); break;
      case 3: loadSearchTab(); break;
    }
  }

  // ── Reorder Suggestions ───────────────────────────────────────────────────

  async function loadReorderTab() {
    const res = await api.get('/ai/suggestions');
    if (res?.success) renderReorderTab(res.data);
  }

  function renderReorderTab(items) {
    const content = document.getElementById('aiTabContent');
    if (!items?.length) {
      content.innerHTML = `<div class="empty-state">
        <span class="material-icons">check_circle</span>
        <h3>No reorder recommendations</h3>
        <p>All items are sufficiently stocked.</p>
      </div>`;
      return;
    }
    content.innerHTML = `
      <p class="text-muted text-sm mb-3" style="margin-bottom:14px">
        <span class="material-icons" style="font-size:14px;vertical-align:middle">psychology</span>
        AI analysis: ${items.length} item(s) recommended for reorder based on stock levels and consumption rates.
      </p>
      <div class="table-wrap"><table>
        <thead><tr>
          <th>Item</th><th>Current / Min</th><th>Daily Rate</th>
          <th>Days Left</th><th>Suggested Order</th><th>Est. Cost</th><th>Urgency</th>
        </tr></thead>
        <tbody>
          ${items.map(item => `
            <tr>
              <td>
                <div class="font-medium">${esc(item.name)}</div>
                <div class="text-xs text-muted">${esc(item.sku||'')} · ${esc(item.supplier||'')}</div>
                <div class="text-xs text-muted" style="margin-top:2px">${esc(item.reason)}</div>
              </td>
              <td>
                <span class="text-danger font-bold">${item.current_quantity}</span>
                <span class="text-muted"> / ${item.min_quantity}</span>
              </td>
              <td>${item.daily_rate > 0 ? item.daily_rate + '/day' : '—'}</td>
              <td>
                ${item.days_until_stockout !== null
                  ? `<span class="${item.days_until_stockout <= 7 ? 'text-danger' : 'text-warning'} font-medium">${item.days_until_stockout}d</span>`
                  : '—'}
              </td>
              <td class="font-medium">${item.suggested_order_qty} units</td>
              <td>$${Number(item.estimated_cost).toLocaleString('en',{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
              <td><span class="urgency-badge ${item.urgency}">${item.urgency.toUpperCase()}</span></td>
            </tr>`).join('')}
        </tbody>
      </table></div>`;
  }

  // ── Demand Forecast ───────────────────────────────────────────────────────

  async function loadForecastTab() {
    const content = document.getElementById('aiTabContent');
    // Load items list for selection
    const res = await api.get('/items', { per_page: 100 });
    if (!res?.success) { content.innerHTML = '<p class="text-muted">Failed to load items</p>'; return; }

    content.innerHTML = `
      <div style="max-width:400px;margin-bottom:20px">
        <label style="margin-bottom:8px;display:block"><strong>Select item to forecast:</strong></label>
        <select id="forecastItemSel" onchange="AIInsightsPage.loadForecast(this.value)">
          <option value="">— Select an item —</option>
          ${res.data.map(i => `<option value="${i.id}">${esc(i.name)} (${i.sku||'no SKU'})</option>`).join('')}
        </select>
      </div>
      <div id="forecastResult"></div>`;
  }

  async function loadForecast(id) {
    if (!id) return;
    const el = document.getElementById('forecastResult');
    el.innerHTML = `<div class="loading-screen" style="height:150px"><span class="material-icons spin">sync</span></div>`;

    const res = await api.get(`/ai/forecast/${id}`);
    if (!res?.success) { el.innerHTML = `<p class="text-muted">Could not generate forecast.</p>`; return; }

    const d = res.data;
    const forecast = d.forecast || [];

    // Build SVG line chart
    const w = 600, h = 140, pad = 40;
    const days = forecast.map(f => f.day);
    const qtys = forecast.map(f => f.projected_qty);
    const maxQ = Math.max(d.current_qty, ...qtys, 1);

    const x = (day)  => pad + ((day-1) / 29) * (w - pad*2);
    const y = (qty)  => h - pad - (qty / maxQ) * (h - pad*2);

    const linePath = forecast.map((f,i) => `${i===0?'M':'L'} ${x(f.day)} ${y(f.projected_qty)}`).join(' ');
    const areaPath = `M ${x(1)} ${y(forecast[0]?.projected_qty||0)} ${forecast.map(f => `L ${x(f.day)} ${y(f.projected_qty)}`).join(' ')} L ${x(30)} ${h-pad} L ${x(1)} ${h-pad} Z`;

    // Stockout line
    const stockoutX = d.stockout_day && d.stockout_day <= 30 ? x(Math.min(d.stockout_day, 30)) : null;

    el.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-body">
          <div class="stats-grid" style="grid-template-columns:repeat(4,1fr);gap:12px">
            <div class="text-center">
              <div style="font-size:1.4rem;font-weight:700">${d.current_qty}</div>
              <div class="text-muted text-sm">Current Stock</div>
            </div>
            <div class="text-center">
              <div style="font-size:1.4rem;font-weight:700;color:var(--warning)">${d.daily_rate}/day</div>
              <div class="text-muted text-sm">Avg Consumption</div>
            </div>
            <div class="text-center">
              <div style="font-size:1.4rem;font-weight:700;color:${d.stockout_day && d.stockout_day<=30?'var(--danger)':'var(--success)'}">${d.stockout_day ? d.stockout_day+'d' : '30d+'}</div>
              <div class="text-muted text-sm">Days Until Stockout</div>
            </div>
            <div class="text-center">
              <div style="font-size:1.4rem;font-weight:700;color:var(--accent)">${d.trend?.trend||'stable'}</div>
              <div class="text-muted text-sm">Consumption Trend</div>
            </div>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title"><span class="material-icons">show_chart</span>30-Day Forecast: ${esc(d.item?.name)}</h3></div>
        <div class="card-body">
          <svg width="100%" viewBox="0 0 ${w} ${h}" style="overflow:visible">
            <!-- Grid lines -->
            ${[0,25,50,75,100].map(pct => {
              const yv = pad + (1-pct/100)*(h-pad*2);
              return `<line x1="${pad}" y1="${yv}" x2="${w-pad}" y2="${yv}" stroke="var(--border)" stroke-dasharray="4,4"/>
                      <text x="${pad-6}" y="${yv+4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${Math.round(maxQ*pct/100)}</text>`;
            }).join('')}
            <!-- Axis -->
            <line x1="${pad}" y1="${h-pad}" x2="${w-pad}" y2="${h-pad}" stroke="var(--border)"/>
            <!-- Day labels -->
            ${[1,7,14,21,30].map(d => `<text x="${x(d)}" y="${h-pad+14}" text-anchor="middle" font-size="10" fill="var(--text-muted)">Day ${d}</text>`).join('')}
            <!-- Area -->
            <path d="${areaPath}" fill="var(--accent)" opacity=".1"/>
            <!-- Line -->
            <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
            <!-- Min quantity line -->
            <!-- Stockout line -->
            ${stockoutX ? `<line x1="${stockoutX}" y1="${pad}" x2="${stockoutX}" y2="${h-pad}" stroke="var(--danger)" stroke-dasharray="6,3" stroke-width="1.5"/>
              <text x="${stockoutX+4}" y="${pad+12}" font-size="10" fill="var(--danger)">Stockout ~Day ${d.stockout_day}</text>` : ''}
            <!-- Current point -->
            <circle cx="${x(1)}" cy="${y(d.current_qty)}" r="4" fill="var(--accent)"/>
          </svg>
          ${d.history_points < 3 ? `<div class="alert alert-warning mt-2">
            <span class="material-icons">info</span>
            Limited history data (${d.history_points} data points) — forecast accuracy may be low.
          </div>` : ''}
        </div>
      </div>`;
  }

  // ── Anomaly Detection ─────────────────────────────────────────────────────

  async function loadAnomalyTab() {
    const content = document.getElementById('aiTabContent');
    const res = await api.get('/ai/anomalies');

    if (!res?.success) { content.innerHTML = '<p>Failed to load anomaly data</p>'; return; }

    const { anomalies, total_changes, mean_change, std_dev } = res.data;

    content.innerHTML = `
      <div class="stats-grid" style="grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px">
        <div class="card"><div class="card-body text-center">
          <div style="font-size:1.5rem;font-weight:700">${total_changes||0}</div>
          <div class="text-muted text-sm">Total Stock Changes</div>
        </div></div>
        <div class="card"><div class="card-body text-center">
          <div style="font-size:1.5rem;font-weight:700">${mean_change||0}</div>
          <div class="text-muted text-sm">Mean Change</div>
        </div></div>
        <div class="card"><div class="card-body text-center">
          <div style="font-size:1.5rem;font-weight:700">${std_dev||0}</div>
          <div class="text-muted text-sm">Std Deviation</div>
        </div></div>
      </div>
      ${!anomalies?.length ? `<div class="empty-state">
        <span class="material-icons">verified</span>
        <h3>No anomalies detected</h3>
        <p>All stock changes appear within normal statistical range.</p>
      </div>` : `
      <div class="alert alert-warning mb-3" style="margin-bottom:14px">
        <span class="material-icons">warning</span>
        Detected ${anomalies.length} anomalous stock change(s) using z-score statistical analysis (threshold: z ≥ 2.0)
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Item</th><th>Change</th><th>Reason</th><th>By</th><th>Date</th><th>Z-Score</th><th>Severity</th></tr></thead>
        <tbody>
          ${anomalies.map(a => `
            <tr>
              <td>
                <div class="font-medium">${esc(a.item_name)}</div>
                <div class="text-xs text-muted">${esc(a.sku||'')}</div>
              </td>
              <td class="${a.change_amount < 0 ? 'text-danger' : 'text-success'} font-bold">
                ${a.change_amount > 0 ? '+' : ''}${a.change_amount}
              </td>
              <td class="text-sm">${esc(a.reason||'—')}</td>
              <td class="text-sm">${esc(a.username||'System')}</td>
              <td class="text-sm text-muted">${new Date(a.created_at).toLocaleDateString()}</td>
              <td><strong>${a.z_score}</strong></td>
              <td><span class="urgency-badge ${a.severity}">${a.severity.toUpperCase()}</span></td>
            </tr>`).join('')}
        </tbody>
      </table></div>`}`;
  }

  // ── Smart Search ──────────────────────────────────────────────────────────

  function loadSearchTab() {
    const content = document.getElementById('aiTabContent');
    content.innerHTML = `
      <div style="max-width:600px;margin-bottom:20px">
        <div class="input-icon-wrap">
          <span class="material-icons input-icon">psychology</span>
          <input type="text" id="aiSearchInput" placeholder="Smart search: try 'laptop', 'low stock', 'Dell'..."
                 style="padding-left:40px;font-size:1rem;padding-top:12px;padding-bottom:12px" />
        </div>
        <div class="form-hint">AI-powered search with fuzzy matching and relevance scoring</div>
      </div>
      <div id="aiSearchResults"></div>`;

    let timer;
    document.getElementById('aiSearchInput').addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => runSearch(e.target.value), 400);
    });
  }

  async function runSearch(q) {
    const el = document.getElementById('aiSearchResults');
    if (q.length < 2) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="loading-screen" style="height:80px"><span class="material-icons spin">sync</span></div>`;

    const res = await api.get('/ai/search', { q });
    if (!res?.success) { el.innerHTML = '<p class="text-muted">Search failed</p>'; return; }

    if (!res.data.length) {
      el.innerHTML = `<div class="empty-state" style="padding:30px">
        <span class="material-icons">search_off</span><p>No results found for "${esc(q)}"</p>
      </div>`;
      return;
    }

    el.innerHTML = `
      <p class="text-muted text-sm mb-3" style="margin-bottom:12px">
        Found ${res.data.length} result(s) — sorted by AI relevance score
      </p>
      <div class="table-wrap"><table>
        <thead><tr><th>Item</th><th>Category</th><th>Stock</th><th>Price</th><th>Status</th><th>Relevance</th></tr></thead>
        <tbody>
          ${res.data.map(i => `
            <tr style="cursor:pointer" onclick="App.navigate('inventory')">
              <td>
                <div class="font-medium">${esc(i.name)}</div>
                <div class="text-xs text-muted">${esc(i.sku||'')} · ${esc(i.supplier||'')}</div>
              </td>
              <td>${i.category_name ? `<span class="tag" style="background:${i.category_color}22;color:${i.category_color}">${esc(i.category_name)}</span>` : '—'}</td>
              <td class="${i.quantity < i.min_quantity ? 'text-danger' : ''} font-medium">${i.quantity}</td>
              <td>$${Number(i.unit_price).toFixed(2)}</td>
              <td><span class="status-badge ${i.status}">${STATUS_LABELS[i.status]||i.status}</span></td>
              <td>
                <div class="flex items-center gap-2">
                  <div class="progress" style="width:60px">
                    <div class="progress-bar" style="width:${Math.min(100,i.relevance_score*5)}%"></div>
                  </div>
                  <span class="text-sm text-muted">${i.relevance_score}</span>
                </div>
              </td>
            </tr>`).join('')}
        </tbody>
      </table></div>`;
  }

  return { render, load, switchTab, loadForecast };
})();

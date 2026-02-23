/* Activity Log Page */
const ActivityPage = (() => {
  let page = 1;
  function esc(s) { const d=document.createElement('div'); d.textContent=String(s??''); return d.innerHTML; }

  async function render() {
    document.getElementById('pageContent').innerHTML = `
      <div class="page-header">
        <div class="page-title">
          <span class="material-icons">history</span>
          <div><h1>Activity Log</h1><div class="page-subtitle">Full audit trail of all actions</div></div>
        </div>
      </div>
      <div class="card">
        <div class="card-body" id="activityBody">
          <div class="loading-screen"><span class="material-icons spin">sync</span></div>
        </div>
        <div class="card-body" id="actPagination" style="padding-top:0"></div>
      </div>`;
    await load();
  }

  async function load() {
    const res = await api.get('/activity', { page, per_page: 30 });
    if (!res?.success) { Toast.error('Failed to load activity'); return; }

    const body = document.getElementById('activityBody');
    if (!res.data.length) {
      body.innerHTML = `<div class="empty-state"><span class="material-icons">history</span><h3>No activity yet</h3></div>`;
      return;
    }

    body.innerHTML = `<div class="activity-feed">
      ${res.data.map(log => {
        const icon = ACTION_ICONS[log.action] || 'info';
        return `
          <div class="activity-item">
            <div class="activity-icon ${log.action}">
              <span class="material-icons">${icon}</span>
            </div>
            <div class="activity-body">
              <div class="activity-text">
                <strong>${esc(log.username||'System')}</strong>
                ${log.action.replace(/_/g,' ')}
                ${log.resource_name ? `<em>"${esc(log.resource_name)}"</em>` : ''}
                <span class="text-muted text-sm">(${log.resource_type})</span>
              </div>
              ${log.details && Object.keys(log.details||{}).length ? `<div class="text-xs text-muted" style="margin-top:2px">
                ${Object.entries(log.details).map(([k,v]) => `${k}: ${esc(String(v))}`).join(' · ')}
              </div>` : ''}
              <div class="activity-meta">${new Date(log.created_at+'Z').toLocaleString()}</div>
            </div>
            <span class="badge ${log.resource_type}">${log.resource_type}</span>
          </div>`;
      }).join('')}
    </div>`;

    // Pagination
    const p = res.pagination;
    document.getElementById('actPagination').innerHTML = `
      <div class="pagination">
        <div class="pagination-info">Page ${p.current_page} of ${p.last_page} · ${p.total} entries</div>
        <div class="pagination-btns">
          <button class="page-btn" ${p.current_page===1?'disabled':''} onclick="ActivityPage.goPage(${page-1})">
            <span class="material-icons" style="font-size:16px">chevron_left</span>
          </button>
          <button class="page-btn" ${p.current_page===p.last_page?'disabled':''} onclick="ActivityPage.goPage(${page+1})">
            <span class="material-icons" style="font-size:16px">chevron_right</span>
          </button>
        </div>
      </div>`;
  }

  function goPage(p) { page = p; load(); }

  return { render, load, goPage };
})();

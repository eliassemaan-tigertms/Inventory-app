/* Inventory Page */
const InventoryPage = (() => {
  let state = { page: 1, search: '', category: '', status: '', sort: 'name', dir: 'ASC', perPage: 20 };
  let categories = [];
  let debounceTimer;
  const canCreate = () => App.hasPermission('create');
  const canUpdate = () => App.hasPermission('update');
  const canDelete = () => App.hasPermission('delete');

  function esc(s) {
    const d = document.createElement('div'); d.textContent = String(s ?? ''); return d.innerHTML;
  }

  async function render(queryParams) {
    if (queryParams?.status) state.status = queryParams.status;

    document.getElementById('pageContent').innerHTML = `
      <div class="page-header">
        <div class="page-title">
          <span class="material-icons">inventory</span>
          <div><h1>Inventory</h1><div class="page-subtitle">Manage all inventory items</div></div>
        </div>
        <div class="btn-group">
          <button class="btn btn-outline" onclick="InventoryPage.exportCSV()">
            <span class="material-icons">download</span> Export CSV
          </button>
          ${canCreate() ? `<button class="btn btn-primary" onclick="InventoryPage.openAddModal()">
            <span class="material-icons">add</span> Add Item
          </button>` : ''}
        </div>
      </div>
      <div class="card">
        <div class="card-body" style="padding-bottom:10px">
          <div class="filter-bar">
            <div class="search-wrap">
              <span class="material-icons">search</span>
              <input type="text" id="itemSearch" placeholder="Search items..." value="${esc(state.search)}" />
            </div>
            <select id="catFilter"><option value="">All Categories</option></select>
            <select id="statusFilter">
              <option value="">All Statuses</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock</option>
              <option value="ordered">Ordered</option>
              <option value="discontinued">Discontinued</option>
            </select>
            <select id="perPageSel">
              <option value="10">10 / page</option>
              <option value="20" selected>20 / page</option>
              <option value="50">50 / page</option>
            </select>
          </div>
        </div>
        <div id="itemsTableWrap" class="table-wrap">
          <div class="loading-screen"><span class="material-icons spin">sync</span></div>
        </div>
        <div class="card-body" style="padding-top:0" id="paginationWrap"></div>
      </div>`;

    // Load categories for filter
    const catRes = await api.get('/categories');
    if (catRes?.success) {
      categories = catRes.data;
      const sel = document.getElementById('catFilter');
      categories.forEach(c => sel.insertAdjacentHTML('beforeend',
        `<option value="${c.id}">${esc(c.name)}</option>`));
    }

    // Restore filters
    document.getElementById('statusFilter').value = state.status;
    document.getElementById('catFilter').value    = state.category;

    // Events
    document.getElementById('itemSearch').addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => { state.search = e.target.value; state.page = 1; loadItems(); }, 350);
    });
    document.getElementById('catFilter').addEventListener('change', (e) => { state.category = e.target.value; state.page = 1; loadItems(); });
    document.getElementById('statusFilter').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; loadItems(); });
    document.getElementById('perPageSel').addEventListener('change', (e) => { state.perPage = +e.target.value; state.page = 1; loadItems(); });

    await loadItems();
  }

  async function loadItems() {
    document.getElementById('itemsTableWrap').innerHTML =
      `<div class="loading-screen"><span class="material-icons spin">sync</span></div>`;

    const res = await api.get('/items', {
      search: state.search, category: state.category, status: state.status,
      sort: state.sort, dir: state.dir, page: state.page, per_page: state.perPage,
    });

    if (!res?.success) { Toast.error('Failed to load items'); return; }
    renderTable(res.data);
    renderPagination(res.pagination);
  }

  function renderTable(items) {
    const wrap = document.getElementById('itemsTableWrap');
    if (!items.length) {
      wrap.innerHTML = `<div class="table-empty">
        <span class="material-icons">search_off</span>
        <p>No items found. ${canCreate() ? '<a href="javascript:void(0)" onclick="InventoryPage.openAddModal()" class="text-accent">Add the first item</a>' : ''}</p>
      </div>`;
      return;
    }

    wrap.innerHTML = `<table>
      <thead><tr>
        <th class="sortable" data-sort="sku" onclick="InventoryPage.sort('sku')">SKU ${sortIcon('sku')}</th>
        <th class="sortable" data-sort="name" onclick="InventoryPage.sort('name')">Name ${sortIcon('name')}</th>
        <th>Category</th>
        <th class="sortable" data-sort="quantity" onclick="InventoryPage.sort('quantity')">Stock ${sortIcon('quantity')}</th>
        <th class="sortable" data-sort="unit_price" onclick="InventoryPage.sort('unit_price')">Price ${sortIcon('unit_price')}</th>
        <th class="sortable" data-sort="status" onclick="InventoryPage.sort('status')">Status ${sortIcon('status')}</th>
        <th>Supplier</th>
        <th>Actions</th>
      </tr></thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td><span class="text-muted text-sm">${esc(item.sku || '—')}</span></td>
            <td>
              <div class="font-medium">${esc(item.name)}</div>
              ${item.location ? `<div class="text-xs text-muted">${esc(item.location)}</div>` : ''}
            </td>
            <td>
              ${item.category_name ? `<span class="tag" style="background:${item.category_color}22;color:${item.category_color}">
                ${esc(item.category_name)}
              </span>` : '<span class="text-muted">—</span>'}
            </td>
            <td>
              <div class="stock-level">
                <span class="stock-qty ${item.quantity < item.min_quantity ? 'text-danger' : ''}">${item.quantity}</span>
                <div class="stock-bar-wrap">
                  <div class="progress"><div class="progress-bar ${stockClass(item)}" style="width:${stockPct(item)}%"></div></div>
                  <div class="text-xs text-muted">min: ${item.min_quantity}</div>
                </div>
              </div>
            </td>
            <td>$${Number(item.unit_price).toFixed(2)}</td>
            <td><span class="status-badge ${item.status}">${STATUS_LABELS[item.status] || item.status}</span></td>
            <td><span class="text-sm text-muted">${esc(item.supplier || '—')}</span></td>
            <td>
              <div class="btn-group">
                <button class="btn-icon" title="View / Edit" onclick="InventoryPage.openEditModal(${item.id})">
                  <span class="material-icons">edit</span>
                </button>
                ${canUpdate() ? `<button class="btn-icon" title="Adjust stock" onclick="InventoryPage.openAdjustModal(${item.id},'${esc(item.name)}',${item.quantity})">
                  <span class="material-icons">swap_vert</span>
                </button>` : ''}
                ${canDelete() ? `<button class="btn-icon text-danger" title="Delete" onclick="InventoryPage.confirmDelete(${item.id},'${esc(item.name)}')">
                  <span class="material-icons">delete</span>
                </button>` : ''}
              </div>
            </td>
          </tr>`).join('')}
      </tbody>
    </table>`;
  }

  function renderPagination(p) {
    if (!p) return;
    const wrap = document.getElementById('paginationWrap');
    const pages = [];
    for (let i = 1; i <= p.last_page; i++) {
      if (i === 1 || i === p.last_page || Math.abs(i - p.current_page) <= 2) {
        pages.push(i);
      }
    }
    wrap.innerHTML = `<div class="pagination">
      <div class="pagination-info">Showing ${Math.min((p.current_page-1)*p.per_page+1, p.total)}–${Math.min(p.current_page*p.per_page, p.total)} of ${p.total} items</div>
      <div class="pagination-btns">
        <button class="page-btn" ${p.current_page===1?'disabled':''} onclick="InventoryPage.goPage(${p.current_page-1})">
          <span class="material-icons" style="font-size:16px">chevron_left</span>
        </button>
        ${pages.map(pg => `<button class="page-btn ${pg===p.current_page?'active':''}" onclick="InventoryPage.goPage(${pg})">${pg}</button>`).join('')}
        <button class="page-btn" ${p.current_page===p.last_page?'disabled':''} onclick="InventoryPage.goPage(${p.current_page+1})">
          <span class="material-icons" style="font-size:16px">chevron_right</span>
        </button>
      </div>
    </div>`;
  }

  function sortIcon(col) {
    if (state.sort !== col) return `<span class="material-icons sort-icon">unfold_more</span>`;
    return `<span class="material-icons sort-icon" style="opacity:1;color:var(--accent)">${state.dir==='ASC'?'arrow_upward':'arrow_downward'}</span>`;
  }

  function stockPct(item) {
    return item.max_quantity > 0 ? Math.min(100, Math.round(item.quantity / item.max_quantity * 100)) : 0;
  }

  function stockClass(item) {
    if (item.quantity === 0) return 'danger';
    if (item.quantity < item.min_quantity) return 'warning';
    return 'success';
  }

  // ── Item Form ──────────────────────────────────────────────────────────────

  async function openAddModal() {
    const catRes = await api.get('/categories');
    const cats   = catRes?.data || [];
    Modal.open({
      title: '<span class="material-icons" style="vertical-align:middle;margin-right:6px">add_circle</span>Add New Item',
      body:  itemForm(null, cats),
      footer: `<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
               <button class="btn btn-primary" onclick="InventoryPage.saveItem(null)">
                 <span class="material-icons">save</span> Create Item
               </button>`,
      size: 'lg',
    });
    bindAISuggest();
  }

  async function openEditModal(id) {
    const [itemRes, catRes] = await Promise.all([api.get(`/items/${id}`), api.get('/categories')]);
    if (!itemRes?.success) { Toast.error('Item not found'); return; }
    const item = itemRes.data;
    const cats = catRes?.data || [];
    Modal.open({
      title: `<span class="material-icons" style="vertical-align:middle;margin-right:6px">edit</span>Edit: ${esc(item.name)}`,
      body:  itemForm(item, cats),
      footer: `<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
               ${canUpdate() ? `<button class="btn btn-primary" onclick="InventoryPage.saveItem(${id})">
                 <span class="material-icons">save</span> Save Changes
               </button>` : ''}`,
      size: 'lg',
    });
    bindAISuggest();
  }

  function itemForm(item, cats) {
    const statusOpts = Object.entries(STATUS_LABELS).map(([v,l]) =>
      `<option value="${v}" ${item?.status===v?'selected':''}>${l}</option>`).join('');
    const catOpts = cats.map(c =>
      `<option value="${c.id}" ${item?.category_id==c.id?'selected':''}>${esc(c.name)}</option>`).join('');
    return `
      <form id="itemForm" onsubmit="return false">
        <div class="form-row">
          <div class="form-group">
            <label>Item Name <span class="required">*</span></label>
            <input type="text" name="name" id="itemName" value="${esc(item?.name||'')}" required placeholder="e.g. Laptop Dell XPS" />
            <div id="aiCatSuggest" class="form-hint" style="color:var(--accent)"></div>
          </div>
          <div class="form-group">
            <label>SKU</label>
            <input type="text" name="sku" value="${esc(item?.sku||'')}" placeholder="Auto-generated if empty" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Category</label>
            <select name="category_id" id="catSelect">
              <option value="">— Select Category —</option>
              ${catOpts}
            </select>
          </div>
          <div class="form-group">
            <label>Status</label>
            <select name="status">${statusOpts}</select>
          </div>
        </div>
        <div class="form-group">
          <label>Description</label>
          <textarea name="description" rows="2" placeholder="Optional description">${esc(item?.description||'')}</textarea>
        </div>
        <div class="form-row" style="grid-template-columns:1fr 1fr 1fr">
          <div class="form-group">
            <label>Quantity <span class="required">*</span></label>
            <input type="number" name="quantity" value="${item?.quantity??0}" min="0" required />
          </div>
          <div class="form-group">
            <label>Min Quantity</label>
            <input type="number" name="min_quantity" value="${item?.min_quantity??10}" min="0" />
          </div>
          <div class="form-group">
            <label>Max Quantity</label>
            <input type="number" name="max_quantity" value="${item?.max_quantity??100}" min="0" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Unit Price ($)</label>
            <input type="number" name="unit_price" value="${item?.unit_price??0}" min="0" step="0.01" />
          </div>
          <div class="form-group">
            <label>Supplier</label>
            <input type="text" name="supplier" value="${esc(item?.supplier||'')}" placeholder="Supplier name" />
          </div>
        </div>
        <div class="form-group">
          <label>Location</label>
          <input type="text" name="location" value="${esc(item?.location||'')}" placeholder="e.g. Shelf A1, Warehouse 2" />
        </div>
        <div id="formError" class="alert alert-danger" style="display:none"></div>
      </form>`;
  }

  function bindAISuggest() {
    const nameInput = document.getElementById('itemName');
    if (!nameInput) return;
    let suggestTimer;
    nameInput.addEventListener('input', () => {
      clearTimeout(suggestTimer);
      suggestTimer = setTimeout(async () => {
        const name = nameInput.value.trim();
        if (name.length < 3) return;
        const res = await api.get('/ai/category-suggest', { name });
        if (res?.success && res.data.length) {
          const top = res.data[0];
          const hint = document.getElementById('aiCatSuggest');
          hint.innerHTML = `<span class="material-icons" style="font-size:14px;vertical-align:middle">psychology</span>
            AI suggests: <a href="javascript:void(0)" onclick="document.getElementById('catSelect').value='${top.category_id}';document.getElementById('aiCatSuggest').textContent=''">
            ${esc(top.category_name)}</a> (${top.confidence}% confidence)`;
        }
      }, 600);
    });
  }

  async function saveItem(id) {
    const form = document.getElementById('itemForm');
    const err  = document.getElementById('formError');
    err.style.display = 'none';
    const data = {};
    new FormData(form).forEach((v, k) => data[k] = v);
    data.quantity     = +data.quantity;
    data.min_quantity = +data.min_quantity;
    data.max_quantity = +data.max_quantity;
    data.unit_price   = +data.unit_price;
    if (data.category_id === '') data.category_id = null;

    const res = id
      ? await api.put(`/items/${id}`, data)
      : await api.post('/items', data);

    if (res?.success) {
      Modal.close();
      Toast.success(id ? 'Item updated!' : 'Item created!');
      loadItems();
    } else {
      err.textContent  = res?.message || 'Save failed';
      err.style.display = 'flex';
    }
  }

  function openAdjustModal(id, name, currentQty) {
    Modal.open({
      title: `<span class="material-icons" style="vertical-align:middle;margin-right:6px">swap_vert</span>Adjust Stock: ${esc(name)}`,
      size:  'sm',
      body:  `
        <p class="text-muted mb-4">Current quantity: <strong>${currentQty}</strong></p>
        <div class="form-group">
          <label>Change Amount <span class="required">*</span></label>
          <input type="number" id="adjustChange" placeholder="e.g. +10 or -5" />
          <div class="form-hint">Positive to add stock, negative to remove</div>
        </div>
        <div class="form-group">
          <label>Reason</label>
          <input type="text" id="adjustReason" value="Manual adjustment" />
        </div>
        <div id="adjustError" class="alert alert-danger" style="display:none"></div>`,
      footer: `<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
               <button class="btn btn-primary" onclick="InventoryPage.doAdjust(${id})">
                 <span class="material-icons">check</span> Apply
               </button>`,
    });
  }

  async function doAdjust(id) {
    const change = +document.getElementById('adjustChange').value;
    const reason = document.getElementById('adjustReason').value;
    const err    = document.getElementById('adjustError');
    if (!change) { err.textContent = 'Enter a change amount'; err.style.display='flex'; return; }

    const res = await api.post(`/items/${id}/adjust-stock`, { change, reason });
    if (res?.success) { Modal.close(); Toast.success('Stock adjusted!'); loadItems(); }
    else { err.textContent = res?.message || 'Failed'; err.style.display='flex'; }
  }

  function confirmDelete(id, name) {
    Modal.confirm({
      title: 'Delete Item',
      message: `Are you sure you want to delete <strong>${esc(name)}</strong>? This action cannot be undone.`,
      confirmText: 'Delete',
      type: 'danger',
      onConfirm: async () => {
        const res = await api.delete(`/items/${id}`);
        if (res?.success) { Toast.success('Item deleted'); loadItems(); }
        else Toast.error(res?.message || 'Delete failed');
      },
    });
  }

  async function exportCSV() {
    const res = await api.get('/items', { search: state.search, category: state.category, status: state.status, per_page: 9999 });
    if (!res?.success) { Toast.error('Export failed'); return; }
    const rows = [['SKU','Name','Category','Quantity','Min Qty','Max Qty','Price','Status','Supplier','Location','Updated']];
    res.data.forEach(i => rows.push([i.sku,i.name,i.category_name||'',i.quantity,i.min_quantity,i.max_quantity,i.unit_price,i.status,i.supplier||'',i.location||'',i.updated_at]));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const a   = document.createElement('a');
    a.href    = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download= `inventory-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    Toast.success('CSV exported!');
  }

  function goPage(p)    { state.page = p; loadItems(); }
  function sort(col)    { state.dir = state.sort===col && state.dir==='ASC' ? 'DESC' : 'ASC'; state.sort=col; loadItems(); }

  return { render, loadItems, sort, goPage, openAddModal, openEditModal, openAdjustModal, doAdjust, confirmDelete, saveItem, exportCSV };
})();

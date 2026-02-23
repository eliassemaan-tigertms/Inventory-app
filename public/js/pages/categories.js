/* Categories Page */
const CategoriesPage = (() => {
  const COLORS = ['#6366f1','#22c55e','#f59e0b','#ef4444','#06b6d4','#8b5cf6','#ec4899','#14b8a6','#f97316','#64748b'];

  function esc(s) { const d = document.createElement('div'); d.textContent = String(s??''); return d.innerHTML; }

  async function render() {
    document.getElementById('pageContent').innerHTML = `
      <div class="page-header">
        <div class="page-title">
          <span class="material-icons">category</span>
          <div><h1>Categories</h1><div class="page-subtitle">Organise your inventory</div></div>
        </div>
        ${App.hasPermission('create') ? `<button class="btn btn-primary" onclick="CategoriesPage.openAdd()">
          <span class="material-icons">add</span> Add Category
        </button>` : ''}
      </div>
      <div id="catsWrap" class="stats-grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
        <div class="skeleton" style="height:140px;border-radius:10px"></div>
        <div class="skeleton" style="height:140px;border-radius:10px"></div>
        <div class="skeleton" style="height:140px;border-radius:10px"></div>
      </div>`;
    await load();
  }

  async function load() {
    const res = await api.get('/categories');
    if (!res?.success) { Toast.error('Failed to load categories'); return; }
    const wrap = document.getElementById('catsWrap');
    if (!res.data.length) {
      wrap.innerHTML = `<div class="empty-state">
        <span class="material-icons">category</span>
        <h3>No categories yet</h3>
        <p>Create a category to organise items.</p>
      </div>`;
      return;
    }
    wrap.innerHTML = res.data.map(c => `
      <div class="card" style="border-top:4px solid ${c.color}">
        <div class="card-body">
          <div class="flex justify-between items-center mb-2">
            <span class="font-bold" style="font-size:1.05rem">${esc(c.name)}</span>
            <div class="btn-group">
              ${App.hasPermission('update') ? `<button class="btn-icon" title="Edit" onclick="CategoriesPage.openEdit(${c.id})">
                <span class="material-icons">edit</span>
              </button>` : ''}
              ${App.hasPermission('delete') ? `<button class="btn-icon" title="Delete" onclick="CategoriesPage.confirmDelete(${c.id},'${esc(c.name)}')">
                <span class="material-icons" style="color:var(--danger)">delete</span>
              </button>` : ''}
            </div>
          </div>
          <p class="text-muted text-sm mb-3" style="min-height:20px">${esc(c.description||'No description')}</p>
          <div class="flex items-center gap-2">
            <span class="material-icons text-sm" style="color:${c.color}">inventory_2</span>
            <span class="text-sm font-medium">${c.item_count} items</span>
            <span class="text-muted text-sm">· $${Number(c.total_value||0).toLocaleString('en',{maximumFractionDigits:0})} value</span>
          </div>
        </div>
      </div>`).join('');
  }

  function colorPicker(selected) {
    return `<div class="color-swatch">
      ${COLORS.map(c => `<div class="swatch ${c===selected?'selected':''}" style="background:${c}" title="${c}"
        onclick="document.querySelector('.swatch.selected')?.classList.remove('selected');this.classList.add('selected');document.getElementById('catColor').value='${c}'">
      </div>`).join('')}
    </div>`;
  }

  function catForm(cat) {
    return `
      <div class="form-group">
        <label>Name <span class="required">*</span></label>
        <input type="text" id="catName" value="${esc(cat?.name||'')}" placeholder="Category name" required />
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea id="catDesc" rows="2" placeholder="Optional description">${esc(cat?.description||'')}</textarea>
      </div>
      <div class="form-group">
        <label>Color</label>
        ${colorPicker(cat?.color||COLORS[0])}
        <input type="hidden" id="catColor" value="${cat?.color||COLORS[0]}" />
      </div>
      <div id="catError" class="alert alert-danger" style="display:none"></div>`;
  }

  function openAdd() {
    Modal.open({
      title: '<span class="material-icons" style="vertical-align:middle;margin-right:6px">add</span>Add Category',
      size:  'sm',
      body:  catForm(null),
      footer:`<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
              <button class="btn btn-primary" onclick="CategoriesPage.save(null)">
                <span class="material-icons">save</span> Create
              </button>`,
    });
  }

  async function openEdit(id) {
    const res = await api.get(`/categories/${id}`);
    if (!res?.success) { Toast.error('Not found'); return; }
    Modal.open({
      title: `<span class="material-icons" style="vertical-align:middle;margin-right:6px">edit</span>Edit: ${esc(res.data.name)}`,
      size:  'sm',
      body:  catForm(res.data),
      footer:`<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
              <button class="btn btn-primary" onclick="CategoriesPage.save(${id})">
                <span class="material-icons">save</span> Save
              </button>`,
    });
  }

  async function save(id) {
    const name  = document.getElementById('catName').value.trim();
    const desc  = document.getElementById('catDesc').value.trim();
    const color = document.getElementById('catColor').value;
    const err   = document.getElementById('catError');
    if (!name) { err.textContent='Name required'; err.style.display='flex'; return; }
    const res = id ? await api.put(`/categories/${id}`, {name,description:desc,color})
                   : await api.post('/categories', {name,description:desc,color});
    if (res?.success) { Modal.close(); Toast.success(id?'Category updated!':'Category created!'); load(); }
    else { err.textContent = res?.message||'Save failed'; err.style.display='flex'; }
  }

  function confirmDelete(id, name) {
    Modal.confirm({
      title: 'Delete Category',
      message: `Delete category <strong>${esc(name)}</strong>? Items in this category will become uncategorised.`,
      confirmText: 'Delete',
      type: 'danger',
      onConfirm: async () => {
        const res = await api.delete(`/categories/${id}`);
        if (res?.success) { Toast.success('Category deleted'); load(); }
        else Toast.error(res?.message || 'Cannot delete — items may be using it');
      },
    });
  }

  return { render, load, openAdd, openEdit, save, confirmDelete };
})();

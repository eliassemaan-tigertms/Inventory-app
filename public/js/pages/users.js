/* Users Management Page (Admin Only) */
const UsersPage = (() => {
  function esc(s) { const d=document.createElement('div'); d.textContent=String(s??''); return d.innerHTML; }

  async function render() {
    document.getElementById('pageContent').innerHTML = `
      <div class="page-header">
        <div class="page-title">
          <span class="material-icons">manage_accounts</span>
          <div><h1>User Management</h1><div class="page-subtitle">Manage team members and permissions</div></div>
        </div>
        <button class="btn btn-primary" onclick="UsersPage.openAdd()">
          <span class="material-icons">person_add</span> Add User
        </button>
      </div>
      <div class="card">
        <div id="usersTableWrap" class="table-wrap">
          <div class="loading-screen"><span class="material-icons spin">sync</span></div>
        </div>
      </div>

      <!-- Role permissions card -->
      <div class="card mt-4" style="margin-top:20px">
        <div class="card-header"><h3 class="card-title"><span class="material-icons">security</span>Role Permissions</h3></div>
        <div class="card-body">
          <div class="form-row">
            ${[
              {role:'admin',   label:'Admin',   color:'danger',
               perms:['View all items','Add items','Edit items','Delete items','Manage users']},
              {role:'manager', label:'Manager', color:'warning',
               perms:['View all items','Add items','Edit items']},
              {role:'viewer',  label:'Viewer',  color:'info',
               perms:['View all items']},
            ].map(r => `
              <div class="card" style="border-top:3px solid var(--${r.color})">
                <div class="card-body">
                  <span class="badge ${r.role}" style="display:inline-block;margin-bottom:10px">${r.label}</span>
                  <ul style="list-style:none;display:flex;flex-direction:column;gap:6px">
                    ${r.perms.map(p => `<li class="text-sm flex items-center gap-2">
                      <span class="material-icons text-success" style="font-size:16px">check</span>${p}
                    </li>`).join('')}
                  </ul>
                </div>
              </div>`).join('')}
          </div>
        </div>
      </div>`;

    await load();
  }

  async function load() {
    const res = await api.get('/users');
    const wrap = document.getElementById('usersTableWrap');
    if (!res?.success) { wrap.innerHTML = '<p class="text-muted" style="padding:20px">Failed to load users</p>'; return; }

    const currentUser = App.getUser();
    wrap.innerHTML = `<table>
      <thead><tr>
        <th>User</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th>
      </tr></thead>
      <tbody>
        ${res.data.map(u => `
          <tr>
            <td>
              <div class="flex items-center gap-2">
                <div style="width:36px;height:36px;border-radius:50%;background:var(--accent-light);
                            display:flex;align-items:center;justify-content:center;color:var(--accent);font-weight:700">
                  ${esc(u.username.charAt(0).toUpperCase())}
                </div>
                <div>
                  <div class="font-medium">${esc(u.username)}</div>
                  ${u.id === currentUser?.id ? '<span class="text-xs text-accent">(you)</span>' : ''}
                </div>
              </div>
            </td>
            <td class="text-sm">${esc(u.email)}</td>
            <td><span class="badge ${u.role}">${u.role}</span></td>
            <td>
              <span class="status-badge ${u.is_active ? 'in_stock' : 'discontinued'}">
                ${u.is_active ? 'Active' : 'Disabled'}
              </span>
            </td>
            <td class="text-sm text-muted">${new Date(u.created_at+'Z').toLocaleDateString()}</td>
            <td>
              <div class="btn-group">
                <button class="btn-icon" title="Edit" onclick="UsersPage.openEdit(${u.id})">
                  <span class="material-icons">edit</span>
                </button>
                ${u.id !== currentUser?.id ? `<button class="btn-icon" title="Delete" onclick="UsersPage.confirmDelete(${u.id},'${esc(u.username)}')">
                  <span class="material-icons" style="color:var(--danger)">delete</span>
                </button>` : ''}
              </div>
            </td>
          </tr>`).join('')}
      </tbody>
    </table>`;
  }

  function userForm(user) {
    return `
      <div class="form-row">
        <div class="form-group">
          <label>Username <span class="required">*</span></label>
          <input type="text" id="uUsername" value="${esc(user?.username||'')}" required />
        </div>
        <div class="form-group">
          <label>Email <span class="required">*</span></label>
          <input type="email" id="uEmail" value="${esc(user?.email||'')}" required />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>${user ? 'New Password' : 'Password <span class="required">*</span>'}</label>
          <input type="password" id="uPassword" placeholder="${user?'Leave blank to keep current':'Min 6 characters'}" ${!user?'required':''} />
        </div>
        <div class="form-group">
          <label>Role <span class="required">*</span></label>
          <select id="uRole">
            <option value="viewer"  ${user?.role==='viewer'?'selected':''}>Viewer</option>
            <option value="manager" ${user?.role==='manager'?'selected':''}>Manager</option>
            <option value="admin"   ${user?.role==='admin'?'selected':''}>Admin</option>
          </select>
        </div>
      </div>
      ${user ? `<div class="form-group">
        <label>Account Status</label>
        <select id="uActive">
          <option value="1" ${user.is_active?'selected':''}>Active</option>
          <option value="0" ${!user.is_active?'selected':''}>Disabled</option>
        </select>
      </div>` : ''}
      <div id="uError" class="alert alert-danger" style="display:none"></div>`;
  }

  function openAdd() {
    Modal.open({
      title: '<span class="material-icons" style="vertical-align:middle;margin-right:6px">person_add</span>Add User',
      body:  userForm(null),
      footer:`<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
              <button class="btn btn-primary" onclick="UsersPage.save(null)">
                <span class="material-icons">save</span> Create User
              </button>`,
    });
  }

  async function openEdit(id) {
    const res = await api.get(`/users/${id}`);
    if (!res?.success) { Toast.error('User not found'); return; }
    Modal.open({
      title: `<span class="material-icons" style="vertical-align:middle;margin-right:6px">edit</span>Edit: ${esc(res.data.username)}`,
      body:  userForm(res.data),
      footer:`<button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
              <button class="btn btn-primary" onclick="UsersPage.save(${id})">
                <span class="material-icons">save</span> Save Changes
              </button>`,
    });
  }

  async function save(id) {
    const username = document.getElementById('uUsername').value.trim();
    const email    = document.getElementById('uEmail').value.trim();
    const password = document.getElementById('uPassword').value;
    const role     = document.getElementById('uRole').value;
    const active   = document.getElementById('uActive')?.value;
    const err      = document.getElementById('uError');
    err.style.display = 'none';

    const body = { username, email, role };
    if (password) body.password = password;
    if (active !== undefined) body.is_active = +active;

    const res = id ? await api.put(`/users/${id}`, body) : await api.post('/users', body);
    if (res?.success) { Modal.close(); Toast.success(id?'User updated!':'User created!'); load(); }
    else { err.textContent = res?.message||'Save failed'; err.style.display='flex'; }
  }

  function confirmDelete(id, name) {
    Modal.confirm({
      title: 'Delete User',
      message: `Delete user <strong>${esc(name)}</strong>? This action cannot be undone.`,
      confirmText: 'Delete',
      type: 'danger',
      onConfirm: async () => {
        const res = await api.delete(`/users/${id}`);
        if (res?.success) { Toast.success('User deleted'); load(); }
        else Toast.error(res?.message || 'Delete failed');
      },
    });
  }

  return { render, load, openAdd, openEdit, save, confirmDelete };
})();

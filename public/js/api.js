/* Centralised API client */
const api = (() => {
  function getToken() {
    return localStorage.getItem('auth_token');
  }

  async function request(path, options = {}) {
    const token = getToken();
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

    if (res.status === 401) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      window.location.href = LOGIN_URL;
      return;
    }

    const data = await res.json();
    if (!res.ok && !data) throw new Error(`HTTP ${res.status}`);
    return data;
  }

  return {
    get:    (path, params) => {
      const qs = params ? '?' + new URLSearchParams(params).toString() : '';
      return request(path + qs);
    },
    post:   (path, body) => request(path, { method: 'POST',   body: JSON.stringify(body) }),
    put:    (path, body) => request(path, { method: 'PUT',    body: JSON.stringify(body) }),
    patch:  (path, body) => request(path, { method: 'PATCH',  body: JSON.stringify(body) }),
    delete: (path)       => request(path, { method: 'DELETE' }),
  };
})();

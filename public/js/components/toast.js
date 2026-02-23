/* Toast notification system */
const Toast = (() => {
  const icons = { success: 'check_circle', error: 'error', warning: 'warning', info: 'info' };

  function show(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span class="material-icons">${icons[type] || 'info'}</span>
      <span class="toast-msg">${message}</span>
      <button class="toast-close btn-icon" onclick="this.parentElement.remove()">
        <span class="material-icons" style="font-size:16px">close</span>
      </button>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'fadeOut .3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  return {
    success: (m) => show(m, 'success'),
    error:   (m) => show(m, 'error', 5000),
    warning: (m) => show(m, 'warning'),
    info:    (m) => show(m, 'info'),
  };
})();

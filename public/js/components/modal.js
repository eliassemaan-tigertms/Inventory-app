/* Global Modal Manager */
const Modal = (() => {
  const backdrop = () => document.getElementById('modalBackdrop');
  const modal    = () => document.getElementById('modal');

  function open({ title, body, footer, size = 'md' }) {
    const m = modal();
    document.getElementById('modalTitle').innerHTML = title;
    document.getElementById('modalBody').innerHTML  = body;
    document.getElementById('modalFooter').innerHTML = footer || '';
    m.style.maxWidth = size === 'lg' ? '800px' : size === 'sm' ? '400px' : '620px';
    backdrop().classList.add('show');
    document.body.style.overflow = 'hidden';
    // Focus first input
    setTimeout(() => {
      const first = m.querySelector('input, select, textarea');
      if (first) first.focus();
    }, 100);
  }

  function close() {
    backdrop().classList.remove('show');
    document.body.style.overflow = '';
  }

  function confirm({ title, message, confirmText = 'Confirm', type = 'danger', onConfirm }) {
    open({
      title,
      size: 'sm',
      body: `<p>${message}</p>`,
      footer: `
        <button class="btn btn-outline" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-${type}" id="confirmBtn">${confirmText}</button>`,
    });
    document.getElementById('confirmBtn').onclick = () => { close(); onConfirm(); };
  }

  // Wire close button and backdrop click
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('modalClose').onclick = close;
    backdrop().addEventListener('click', (e) => {
      if (e.target === backdrop()) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
  });

  return { open, close, confirm };
})();

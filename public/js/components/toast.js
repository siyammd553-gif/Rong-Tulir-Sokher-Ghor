import { escapeHtml } from '../utils.js';

const ICONS = {
  success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.2 12.4l2.5 2.5 5-5.2"/></svg>',
  error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/></svg>'
};

export function showToast(message, type = 'success') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;

  const toast = document.createElement('div');
  toast.className = `toast${type === 'error' ? ' error' : ''}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.innerHTML = `<span class="toast-icon">${ICONS[type === 'error' ? 'error' : 'success']}</span><span class="toast-text">${escapeHtml(message)}</span>`;

  while (stack.children.length >= 3) stack.firstElementChild?.remove();
  stack.appendChild(toast);

  let removed = false;
  const dismiss = () => {
    if (removed) return;
    removed = true;
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 280);
  };

  toast.addEventListener('click', dismiss);
  setTimeout(dismiss, 3800);
}

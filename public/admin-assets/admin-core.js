import { api } from '/js/api.js';
import { escapeHtml } from '/js/utils.js';

export async function adminApi(path, options) {
  try {
    return await api(path, options);
  } catch (error) {
    if (error?.status === 401) {
      window.location.replace('/admin/login');
      return new Promise(() => {});
    }
    throw error;
  }
}

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0 0-3L17 5a2.1 2.1 0 0 0-3 0L3.5 15.5V20Z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.7"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-3.8L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 3.8L20 15M20 20v-5h-5"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  package: '<path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  cart: '<path d="M3 4h2l2.2 11h10.6L20 7H6.3"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5h.01M17.5 14.5h.01"/>',
  star: '<path d="M12 3.2l2.6 5.7 6.2.7-4.6 4.2 1.3 6.1L12 16.8 6.5 19.9l1.3-6.1L3.2 9.6l6.2-.7L12 3.2Z"/>',
  sparkle: '<path d="M12 3.5 14 9l5.5 2-5.5 2-2 5.5L10 13 4.5 11 10 9l2-5.5Z"/><path d="M18.5 16.5 19.5 19l2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1 1-2.5Z"/>',
  message: '<path d="M4 5h16v12H8l-4 3V5Z"/><path d="M8 9.5h8M8 13h5"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2.2"/><path d="m3.5 16 5-5 4 4 3-3 5 5"/><circle cx="9" cy="9.5" r="1.4"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/>',
  phone: '<path d="M6.5 3.5h3l1.2 4-2 1.5a12 12 0 0 0 5.3 5.3l1.5-2 4 1.2v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  folder: '<path d="M3.5 5.5h7l2 2h8v11h-17v-13Z"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14.2a5 5 0 0 1 3.5 4.8"/>',
  alert: '<path d="M12 4 3 19h18L12 4Z"/><path d="M12 10v4M12 16.5h.01"/>',
  inbox: '<path d="M4 13h4l1.5 3h5L16 13h4M5 5h14l1 8v6H4v-6l1-8Z"/>'
};

export function icon(name, className = '') {
  return `<svg${className ? ` class="${className}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export function loadingHtml(text = 'লোড হচ্ছে…') {
  return `<div class="admin-loading"><span class="admin-spinner"></span><p>${escapeHtml(text)}</p></div>`;
}

export function emptyState(title, text, iconName = 'inbox') {
  return `<div class="admin-empty"><span class="admin-empty-icon">${icon(iconName)}</span><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></div>`;
}

export function renderError(root, message, retry) {
  root.innerHTML = `<div class="admin-error">${icon('alert')}<h3>লোড করা যায়নি</h3><p>${escapeHtml(message || 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।')}</p><button type="button" class="abtn abtn-outline">${icon('refresh')}আবার চেষ্টা করুন</button></div>`;
  root.querySelector('button')?.addEventListener('click', retry);
}

export function showFormMessage(form, message, type = 'error') {
  const el = form?.querySelector('[data-form-notice]');
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.className = type === 'success' ? 'aform-success' : 'aform-error';
  el.setAttribute('role', type === 'success' ? 'status' : 'alert');
  el.textContent = message;
  el.hidden = false;
}

export function withButtonLoading(button, text, action) {
  if (!button) return action();
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span>${escapeHtml(text)}`;
  return Promise.resolve()
    .then(action)
    .finally(() => {
      button.disabled = false;
      button.innerHTML = original;
    });
}

let lastFocused = null;
let modalCleanup = null;

export function setModalCleanup(fn) {
  modalCleanup = typeof fn === 'function' ? fn : null;
}

function runModalCleanup() {
  if (!modalCleanup) return;
  const fn = modalCleanup;
  modalCleanup = null;
  try {
    fn();
  } catch {
    return;
  }
}

export function bindImagePreview(form, { inputName = 'image', existing = '', existingLabel = 'বর্তমান ছবি' } = {}) {
  const input = form?.elements?.[inputName];
  const preview = form?.querySelector('[data-image-preview]');
  if (!input || !preview) return () => {};
  const img = preview.querySelector('img');
  const label = preview.querySelector('[data-preview-label]');
  let objectUrl = '';

  function showExisting() {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = '';
    }
    if (existing && img) {
      preview.hidden = false;
      img.hidden = false;
      img.src = existing;
      img.alt = existingLabel;
      if (label) label.textContent = existingLabel;
    } else if (img) {
      preview.hidden = true;
      img.hidden = true;
      img.removeAttribute('src');
      if (label) label.textContent = '';
    }
  }

  function onFileChange() {
    const file = input.files?.[0];
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = '';
    }
    if (!file) {
      showExisting();
      return;
    }
    objectUrl = URL.createObjectURL(file);
    if (!img) return;
    preview.hidden = false;
    img.hidden = false;
    img.src = objectUrl;
    img.alt = 'নির্বাচিত ছবির প্রিভিউ';
    if (label) label.textContent = `নির্বাচিত: ${file.name}`;
  }

  input.addEventListener('change', onFileChange);
  return () => {
    input.removeEventListener('change', onFileChange);
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}

const modalBackdrop = document.getElementById('admin-modal');
const modalBox = modalBackdrop?.querySelector('.admin-modal');
const modalTitle = document.getElementById('admin-modal-title');
const modalBody = document.getElementById('admin-modal-body');
const modalClose = document.getElementById('admin-modal-close');

function getFocusable(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
    .filter((el) => el.getClientRects().length > 0 && el.getAttribute('aria-hidden') !== 'true');
}

export function openModal({ title, html, wide = false, autoFocus = true }) {
  if (!modalBackdrop || !modalBody || !modalTitle) return null;
  if (modalBackdrop.hidden) lastFocused = document.activeElement;
  else runModalCleanup();
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalBackdrop.hidden = false;
  modalBox?.classList.toggle('is-wide', Boolean(wide));
  document.body.classList.add('admin-modal-open');
  if (autoFocus) {
    requestAnimationFrame(() => {
      const target = getFocusable(modalBody)[0] || modalBox || modalClose;
      target?.focus();
    });
  }
  return modalBody;
}

export function closeModal() {
  if (!modalBackdrop || modalBackdrop.hidden) return;
  runModalCleanup();
  modalBackdrop.hidden = true;
  document.body.classList.remove('admin-modal-open');
  modalBox?.classList.remove('is-wide');
  if (modalBody) modalBody.innerHTML = '';
  if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
    lastFocused.focus();
  }
  lastFocused = null;
}

export function isModalOpen() {
  return Boolean(modalBackdrop && !modalBackdrop.hidden);
}

export function confirmAction({ title, message, confirmText = 'মুছে ফেলুন', cancelText = 'বাতিল', danger = true, onConfirm }) {
  const body = openModal({
    title,
    html: `
      <form id="admin-confirm-form" novalidate>
        <p class="admin-confirm-text">${escapeHtml(message)}</p>
        <p class="aform-error" data-form-notice role="alert" hidden></p>
        <div class="aform-actions">
          <button type="button" class="abtn abtn-outline" data-confirm-cancel>${escapeHtml(cancelText)}</button>
          <button type="submit" class="abtn ${danger ? 'abtn-danger' : 'abtn-primary'}">${escapeHtml(confirmText)}</button>
        </div>
      </form>`
  });
  if (!body) return;
  const form = body.querySelector('#admin-confirm-form');
  const cancelBtn = form.querySelector('[data-confirm-cancel]');
  const submitBtn = form.querySelector('button[type="submit"]');

  cancelBtn.addEventListener('click', closeModal);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormMessage(form, '');
    await withButtonLoading(submitBtn, 'একটু অপেক্ষা করুন…', async () => {
      try {
        const result = await onConfirm();
        if (result !== false) closeModal();
      } catch (error) {
        showFormMessage(form, error?.message || 'কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।');
      }
    });
  });
}

modalClose?.addEventListener('click', closeModal);
modalBackdrop?.addEventListener('click', (event) => {
  if (event.target === modalBackdrop) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (!modalBackdrop || modalBackdrop.hidden) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeModal();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = getFocusable(modalBox);
  if (!focusable.length) {
    event.preventDefault();
    modalBox?.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

export function toast(message, type = 'success') {
  const stack = document.getElementById('admin-toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `admin-toast${type === 'error' ? ' is-error' : ''}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(type === 'error' ? 'alert' : 'check')}<span>${escapeHtml(message)}</span>`;
  stack.appendChild(el);
  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 280);
  };
  const timer = setTimeout(remove, type === 'error' ? 5200 : 3400);
  el.addEventListener('click', () => {
    clearTimeout(timer);
    remove();
  });
}

export const ORDER_STATUS = {
  pending: { label: 'অপেক্ষমাণ', tone: 'warning' },
  confirmed: { label: 'নিশ্চিত', tone: 'info' },
  processing: { label: 'প্রস্তুত হচ্ছে', tone: 'info' },
  shipped: { label: 'পাঠানো হয়েছে', tone: 'info' },
  delivered: { label: 'ডেলিভারি সম্পন্ন', tone: 'success' },
  cancelled: { label: 'বাতিল', tone: 'danger' }
};

export const PAYMENT_STATUS = {
  pending: { label: 'পেমেন্ট বাকি', tone: 'warning' },
  awaiting_verification: { label: 'যাচাই চলছে', tone: 'info' },
  paid: { label: 'পরিশোধিত', tone: 'success' },
  refunded: { label: 'ফেরত দেওয়া হয়েছে', tone: 'muted' }
};

export const CUSTOM_STATUS = {
  new: { label: 'নতুন', tone: 'warning' },
  contacted: { label: 'যোগাযোগ করা হয়েছে', tone: 'info' },
  completed: { label: 'সম্পন্ন', tone: 'success' },
  cancelled: { label: 'বাতিল', tone: 'danger' }
};

export function statusBadge(kind, value) {
  const map = kind === 'payment' ? PAYMENT_STATUS : kind === 'custom' ? CUSTOM_STATUS : ORDER_STATUS;
  const info = map[value] || { label: value || 'অজানা', tone: 'muted' };
  return `<span class="abadge is-${info.tone}">${escapeHtml(info.label)}</span>`;
}

export function statusOptions(kind, selected) {
  const map = kind === 'payment' ? PAYMENT_STATUS : kind === 'custom' ? CUSTOM_STATUS : ORDER_STATUS;
  return Object.entries(map)
    .map(([value, info]) => `<option value="${value}"${value === selected ? ' selected' : ''}>${escapeHtml(info.label)}</option>`)
    .join('');
}

export function formatDateTime(value) {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export async function refreshNavBadges() {
  try {
    const { stats } = await adminApi('/api/admin/stats');
    const badges = [
      ['badge-orders', stats.pendingOrders],
      ['badge-custom', stats.newCustomOrders],
      ['badge-reviews', stats.pendingReviews],
      ['badge-messages', stats.unreadMessages]
    ];
    for (const [id, count] of badges) {
      const el = document.getElementById(id);
      if (!el) continue;
      const number = Number(count) || 0;
      el.hidden = number <= 0;
      el.textContent = number > 99 ? '99+' : String(number).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    }
  } catch {
    return;
  }
}

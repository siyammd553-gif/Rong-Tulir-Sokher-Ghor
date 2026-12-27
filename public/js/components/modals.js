const openModals = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function cartDrawerIsOpen() {
  return document.getElementById('cart-drawer')?.classList.contains('is-open');
}

function updateScrollLock() {
  const shouldLock = openModals.length > 0 || cartDrawerIsOpen();
  document.body.classList.toggle('no-scroll', shouldLock);
}

function focusFirst(modal) {
  const panel = modal.querySelector('.modal-panel');
  if (!panel) return;
  const target = panel.querySelector(FOCUSABLE);
  if (target) {
    target.focus({ preventScroll: true });
  } else {
    panel.setAttribute('tabindex', '-1');
    panel.focus({ preventScroll: true });
  }
}

export function isModalOpen(id) {
  if (id) return Boolean(openModals.find((entry) => entry.element.id === id));
  return openModals.length > 0;
}

export function openModal(id) {
  const element = document.getElementById(id);
  if (!element) return;
  if (openModals.some((entry) => entry.element === element)) return;
  const lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  element.hidden = false;
  openModals.push({ element, lastFocus });
  updateScrollLock();
  requestAnimationFrame(() => focusFirst(element));
}

export function closeModal(id) {
  const index = id
    ? openModals.findIndex((entry) => entry.element.id === id)
    : openModals.length - 1;
  if (index < 0) return;
  const [entry] = openModals.splice(index, 1);
  entry.element.hidden = true;
  updateScrollLock();
  if (entry.lastFocus && document.contains(entry.lastFocus)) {
    entry.lastFocus.focus({ preventScroll: true });
  }
}

export function setupModals() {
  document.addEventListener('click', (event) => {
    const closeTrigger = event.target.closest('[data-close-modal]');
    if (closeTrigger) {
      const backdrop = closeTrigger.closest('.modal-backdrop');
      if (backdrop) closeModal(backdrop.id);
      return;
    }
    if (event.target.classList.contains('modal-backdrop')) {
      closeModal(event.target.id);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (!openModals.length) return;
    const top = openModals[openModals.length - 1].element;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal(top.id);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = [...top.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!focusables.length) {
      event.preventDefault();
      top.querySelector('.modal-panel')?.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

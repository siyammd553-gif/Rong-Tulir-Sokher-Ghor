import { cart } from '../store.js';
import { escapeHtml, formatTaka, toBn } from '../utils.js';
import { isModalOpen } from './modals.js';
import { showToast } from './toast.js';

const ICONS = {
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1.2 12.2a1.8 1.8 0 0 1-1.8 2H6.6a1.8 1.8 0 0 1-1.8-2L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M6.5 7l.8 12.2A1.8 1.8 0 0 0 9.1 21h5.8a1.8 1.8 0 0 0 1.8-1.8L17.5 7M10 11v6M14 11v6"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7z"/><circle cx="7" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/></svg>'
};

export function createCartDrawer({ getProduct, getSite, isCartLoading, onCheckout, onBrowse }) {
  const drawer = document.getElementById('cart-drawer');
  const overlay = document.getElementById('overlay');
  const body = document.getElementById('cart-body');
  const foot = document.getElementById('cart-foot');
  const closeBtn = document.getElementById('cart-close-btn');
  const openBtn = document.getElementById('cart-open-btn');
  const badge = document.getElementById('cart-count');
  const drawerCount = document.getElementById('cart-drawer-count');
  if (!drawer || !body || !foot) return { render() {}, open() {}, close() {}, isOpen() { return false; } };

  let lastCount = cart.count();
  let lastFocus = null;

  function isOpen() {
    return drawer.classList.contains('is-open');
  }

  function open() {
    if (isOpen()) return;
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    if (overlay) overlay.hidden = false;
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => closeBtn?.focus({ preventScroll: true }));
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen()) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    if (overlay) overlay.hidden = true;
    if (!isModalOpen()) document.body.classList.remove('no-scroll');
    if (restoreFocus) {
      const target = lastFocus && document.contains(lastFocus) ? lastFocus : openBtn;
      target?.focus({ preventScroll: true });
    }
  }

  function syncBadge() {
    const count = cart.count();
    if (badge) {
      badge.textContent = toBn(count);
      if (count > lastCount) {
        badge.classList.remove('bump');
        void badge.offsetWidth;
        badge.classList.add('bump');
      }
    }
    if (drawerCount) drawerCount.textContent = `(${toBn(count)})`;
    lastCount = count;
  }

  function render() {
    syncBadge();
    const items = cart.getItems();
    if (!items.length) {
      body.innerHTML = `
        <div class="cart-empty">
          <span class="cart-empty-icon">${ICONS.bag}</span>
          <h3>আপনার কার্ট এখন খালি</h3>
          <p>আমাদের হাতে তৈরি সুন্দর পণ্যগুলো দেখে পছন্দেরটি কার্টে যোগ করুন।</p>
          <button type="button" class="btn btn-primary" data-cart-action="browse">পণ্য দেখুন ${ICONS.arrow}</button>
        </div>`;
      foot.innerHTML = '';
      return;
    }

    if (typeof isCartLoading === 'function' && isCartLoading()) {
      body.innerHTML = `
        <div class="cart-empty">
          <span class="spinner" aria-hidden="true"></span>
          <p>কার্টের পণ্যগুলো লোড হচ্ছে…</p>
        </div>`;
      foot.innerHTML = '';
      return;
    }

    const lines = items.map((item) => ({ ...item, product: getProduct(item.id) })).filter((line) => line.product);
    if (!lines.length) {
      body.innerHTML = `
        <div class="cart-empty">
          <span class="cart-empty-icon">${ICONS.bag}</span>
          <h3>আপনার কার্ট এখন খালি</h3>
          <p>আমাদের হাতে তৈরি সুন্দর পণ্যগুলো দেখে পছন্দেরটি কার্টে যোগ করুন।</p>
          <button type="button" class="btn btn-primary" data-cart-action="browse">পণ্য দেখুন ${ICONS.arrow}</button>
        </div>`;
      foot.innerHTML = '';
      return;
    }

    let hasProblem = false;
    body.innerHTML = lines.map(({ product: p, qty }) => {
      const limit = Math.max(1, Math.min(20, p.stock));
      const outOfStock = p.stock <= 0;
      const overStock = !outOfStock && qty > p.stock;
      if (outOfStock || overStock) hasProblem = true;
      let note = '';
      if (outOfStock) note = '<span class="cart-item-note">স্টক শেষ — এটি সরিয়ে দিন</span>';
      else if (overStock) note = `<span class="cart-item-note">মাত্র ${toBn(p.stock)}টি স্টকে আছে</span>`;
      else if (qty >= limit) note = `<span class="cart-item-note">সর্বোচ্চ ${toBn(limit)}টি যোগ করা যাবে</span>`;
      return `
        <div class="cart-item" data-id="${p.id}">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" width="74" height="74" loading="lazy" decoding="async">
          <div class="cart-item-info">
            <span class="cart-item-name">${escapeHtml(p.name)}</span>
            <span class="cart-item-price">${formatTaka(p.price)}</span>
            ${note}
            <div class="qty-control" aria-label="${escapeHtml(p.name)}-এর পরিমাণ">
              <button type="button" data-cart-action="dec" data-id="${p.id}" aria-label="পরিমাণ কমান"${qty <= 1 ? ' disabled' : ''}>&minus;</button>
              <span aria-live="polite">${toBn(qty)}</span>
              <button type="button" data-cart-action="inc" data-id="${p.id}" aria-label="পরিমাণ বাড়ান"${outOfStock || qty >= limit ? ' disabled' : ''}>+</button>
            </div>
          </div>
          <div class="cart-item-side">
            <span class="cart-item-total">${formatTaka(p.price * qty)}</span>
            <button type="button" class="remove-item" data-cart-action="remove" data-id="${p.id}" aria-label="${escapeHtml(p.name)} কার্ট থেকে সরান">${ICONS.trash}</button>
          </div>
        </div>`;
    }).join('');

    const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.qty, 0);
    const site = getSite() || {};
    const threshold = Number(site.freeDeliveryThreshold) || 0;
    const baseFee = Number(site.deliveryFee) || 0;
    const delivery = threshold > 0 && subtotal >= threshold ? 0 : baseFee;
    const total = subtotal + delivery;
    const remaining = Math.max(0, threshold - subtotal);
    let deliveryNote = '';
    if (threshold > 0) {
      if (subtotal >= threshold) {
        deliveryNote = `<p class="cart-note free">${ICONS.truck}<span>${formatTaka(threshold)}+ কেনাকাটায় ফ্রি ডেলিভারি পাচ্ছেন।</span></p>`;
      } else {
        deliveryNote = `<p class="cart-note">${ICONS.truck}<span>আর ${formatTaka(remaining)}-এর কেনাকাটায় ফ্রি ডেলিভারি।</span></p>`;
      }
    }
    foot.innerHTML = `
      <div class="cart-summary-row"><span>সাবটোটাল</span><span>${formatTaka(subtotal)}</span></div>
      <div class="cart-summary-row"><span>ডেলিভারি চার্জ</span><span>${delivery > 0 ? formatTaka(delivery) : 'ফ্রি'}</span></div>
      <div class="cart-summary-row total"><span>সর্বমোট</span><strong>${formatTaka(total)}</strong></div>
      ${deliveryNote}
      ${hasProblem ? '<p class="cart-note" style="color:#b1402d;">স্টক শেষ বা অপর্যাপ্ত স্টকের পণ্য কার্ট থেকে সরিয়ে তারপর চেকআউট করুন।</p>' : ''}
      <button type="button" class="btn btn-primary full-btn" data-cart-action="checkout"${hasProblem ? ' disabled' : ''}>Checkout করুন ${ICONS.arrow}</button>
      <button type="button" class="cart-continue" data-cart-action="browse">আরও কেনাকাটা করুন</button>`;
  }

  function handleAction(event) {
    const control = event.target.closest('[data-cart-action]');
    if (!control) return;
    const action = control.dataset.cartAction;
    if (action === 'browse') {
      close({ restoreFocus: false });
      if (typeof onBrowse === 'function') onBrowse();
      return;
    }
    if (action === 'checkout') {
      if (control.disabled) return;
      if (typeof onCheckout === 'function') onCheckout();
      return;
    }
    const id = Number(control.dataset.id);
    const product = getProduct(id);
    if (!product) return;
    const currentQty = cart.getQty(id);
    if (action === 'inc') {
      const limit = Math.max(1, Math.min(20, product.stock));
      if (product.stock <= 0) {
        showToast('এই পণ্যটি এখন স্টকে নেই।', 'error');
        return;
      }
      if (currentQty >= limit) {
        showToast(`সর্বোচ্চ ${toBn(limit)}টি এই পণ্য যোগ করা যাবে।`, 'error');
        return;
      }
      cart.setQty(id, currentQty + 1, product.stock);
    } else if (action === 'dec') {
      cart.setQty(id, currentQty - 1, product.stock);
    } else if (action === 'remove') {
      cart.remove(id);
      showToast('পণ্যটি কার্ট থেকে সরানো হয়েছে।');
    }
  }

  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', () => close());
  overlay?.addEventListener('click', () => close());
  body.addEventListener('click', handleAction);
  foot.addEventListener('click', handleAction);

  document.addEventListener('keydown', (event) => {
    if (!isOpen()) return;
    if (event.key === 'Escape' && !isModalOpen()) {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab' || isModalOpen()) return;
    const focusables = [...drawer.querySelectorAll('button:not([disabled]), a[href], input:not([disabled])')].filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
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

  badge?.addEventListener('animationend', () => badge.classList.remove('bump'));
  cart.subscribe(render);
  render();

  return { render, open, close, isOpen };
}

import { cart } from '../store.js';
import { compileDescription, escapeHtml, formatTaka, toBn } from '../utils.js';
import { openModal, closeModal } from './modals.js';
import { stockInfo } from './productCard.js';
import { showToast } from './toast.js';

const NOTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5.5c0 4.4-2.9 7.8-7 9.5-4.1-1.7-7-5.1-7-9.5V6l7-3Z"/><path d="m8.8 12.1 2.1 2.1 4.2-4.3"/></svg>';

export function createProductModal() {
  const body = document.getElementById('product-modal-body');
  let current = null;
  let qty = 1;

  function maxQty() {
    return Math.max(1, Math.min(20, current?.stock || 1));
  }

  function render() {
    if (!body || !current) return;
    const stock = stockInfo(current);
    const inStock = current.stock > 0 && current.inStock;
    const discount = Number(current.discountPercent) || 0;
    const oldPrice = current.originalPrice && current.originalPrice > current.price
      ? `<span class="price-old">${formatTaka(current.originalPrice)}</span>`
      : '';
    const categoryName = current.category?.nameEn || current.category?.name || '';
    qty = Math.max(1, Math.min(maxQty(), qty));

    body.innerHTML = `
      <div class="product-detail">
        <div class="product-detail-media">
          <img src="${escapeHtml(current.image)}" alt="${escapeHtml(current.name)}" width="900" height="900" decoding="async">
          ${discount > 0 ? `<span class="product-badge">${toBn(discount)}% OFF</span>` : ''}
          ${!inStock ? '<span class="product-soldout">স্টক শেষ</span>' : ''}
        </div>
        <div class="product-detail-info">
          ${categoryName ? `<span class="detail-category">${escapeHtml(categoryName)}</span>` : ''}
          <h2 id="product-modal-title">${escapeHtml(current.name)}</h2>
          <div class="detail-price">
            <span class="price-now">${formatTaka(current.price)}</span>
            ${oldPrice}
            ${discount > 0 ? `<span class="discount-chip">${toBn(discount)}% ছাড়</span>` : ''}
          </div>
          <div class="detail-desc">${compileDescription(current.description)}</div>
          <div class="detail-stock"><span class="stock-pill ${stock.className}">${stock.label}</span></div>
          ${inStock ? `
            <div class="detail-qty-row">
              <span>পরিমাণ</span>
              <div class="qty-control">
                <button type="button" data-pmodal-action="dec" aria-label="পরিমাণ কমান"${qty <= 1 ? ' disabled' : ''}>&minus;</button>
                <span id="pmodal-qty" aria-live="polite">${toBn(qty)}</span>
                <button type="button" data-pmodal-action="inc" aria-label="পরিমাণ বাড়ান"${qty >= maxQty() ? ' disabled' : ''}>+</button>
              </div>
            </div>
            <button type="button" class="btn btn-primary full-btn" data-pmodal-action="add">
              Add to Cart &mdash; ${formatTaka(current.price * qty)}
            </button>` : '<button type="button" class="btn btn-primary full-btn" disabled>স্টক শেষ</button>'}
          <p class="detail-note">${NOTE_ICON}<span>প্রতিটি পণ্য হাতে তৈরি। অর্ডার কনফার্ম করার জন্য আমাদের টিম আপনার সাথে যোগাযোগ করবে।</span></p>
        </div>
      </div>`;
  }

  body?.addEventListener('click', (event) => {
    const control = event.target.closest('[data-pmodal-action]');
    if (!control || !current) return;
    const action = control.dataset.pmodalAction;
    if (action === 'dec') {
      qty = Math.max(1, qty - 1);
      render();
    } else if (action === 'inc') {
      const limit = maxQty();
      if (qty >= limit) {
        showToast(`এই পণ্য সর্বোচ্চ ${toBn(limit)}টি যোগ করা যাবে।`, 'error');
        return;
      }
      qty = Math.min(limit, qty + 1);
      render();
    } else if (action === 'add') {
      if (!current.inStock || current.stock <= 0) {
        showToast('এই পণ্যটি এখন স্টকে নেই।', 'error');
        return;
      }
      const result = cart.add(current.id, qty, current.stock);
      if (!result.added) {
        const limit = Math.max(1, Math.min(20, current.stock));
        showToast(`কার্টে সর্বোচ্চ ${toBn(limit)}টি এই পণ্য রাখা যাবে।`, 'error');
        return;
      }
      closeModal('product-modal');
      showToast(`${current.name} কার্টে যোগ হয়েছে।`);
    }
  });

  return {
    open(product) {
      if (!product) return;
      current = product;
      qty = 1;
      render();
      openModal('product-modal');
    }
  };
}

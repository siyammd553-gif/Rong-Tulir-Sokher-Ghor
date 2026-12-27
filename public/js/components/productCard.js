import { escapeHtml, formatTaka, toBn } from '../utils.js';

const CART_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1.2 12.2a1.8 1.8 0 0 1-1.8 2H6.6a1.8 1.8 0 0 1-1.8-2L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>';

export function stockInfo(product) {
  if (!product || product.stock <= 0) {
    return { className: 'out', label: 'স্টক শেষ', short: 'স্টক শেষ' };
  }
  if (product.stock <= 3) {
    return { className: 'low', label: `স্টকে আছে (মাত্র ${toBn(product.stock)}টি)`, short: 'স্টক কম' };
  }
  return { className: '', label: 'স্টকে আছে', short: 'স্টকে আছে' };
}

export function productCardMarkup(product) {
  const discount = Number(product.discountPercent) || 0;
  const stock = stockInfo(product);
  const inStock = product.inStock && product.stock > 0;
  const categoryName = product.category?.nameEn || product.category?.name || '';
  const oldPrice = product.originalPrice && product.originalPrice > product.price
    ? `<span class="price-old">${formatTaka(product.originalPrice)}</span>`
    : '';
  return `
    <article class="product-card" data-id="${product.id}">
      <div class="product-media">
        <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" width="600" height="600" loading="lazy" decoding="async">
        ${discount > 0 ? `<span class="product-badge">${toBn(discount)}% OFF</span>` : ''}
        ${!inStock ? '<span class="product-soldout">স্টক শেষ</span>' : ''}
        <span class="product-cat">${escapeHtml(categoryName)}</span>
      </div>
      <div class="product-body">
        <h3 class="product-title">${escapeHtml(product.name)}</h3>
        <p class="product-desc">${escapeHtml(product.shortDesc)}</p>
        <div class="product-meta">
          <div class="product-price">
            <span class="price-now">${formatTaka(product.price)}</span>
            ${oldPrice}
          </div>
          <span class="stock-pill ${stock.className}">${stock.label}</span>
        </div>
        <div class="product-actions">
          <button type="button" class="btn btn-outline" data-action="view" data-id="${product.id}">View Details</button>
          <button type="button" class="btn btn-primary" data-action="add" data-id="${product.id}"${inStock ? '' : ' disabled'}>
            ${inStock ? `${CART_ICON}Add to Cart` : 'স্টক শেষ'}
          </button>
        </div>
      </div>
    </article>`;
}

export function productSkeletons(count = 8) {
  return Array.from({ length: count }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-media"></div>
      <div class="skeleton-line medium"></div>
      <div class="skeleton-line short"></div>
      <div class="skeleton-line tall"></div>
    </div>`).join('');
}

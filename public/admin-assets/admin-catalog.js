import {
  adminApi,
  bindImagePreview,
  closeModal,
  confirmAction,
  emptyState,
  icon,
  loadingHtml,
  openMediaPicker,
  openModal,
  paginate,
  paginationHtml,
  refreshNavBadges,
  renderError,
  setModalCleanup,
  showFormMessage,
  toast,
  toBn,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { compressImage } from '/js/image.js';
import { escapeHtml, formatTaka } from '/js/utils.js';

function sortProducts(list) {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || b.id - a.id);
}

function sortCategories(list) {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

function sortBanners(list) {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

function statusFilterOptions(selected) {
  return `
    <option value="all"${selected === 'all' ? ' selected' : ''}>সব অবস্থা</option>
    <option value="active"${selected === 'active' ? ' selected' : ''}>সক্রিয়</option>
    <option value="inactive"${selected === 'inactive' ? ' selected' : ''}>নিষ্ক্রিয়</option>`;
}

function activeBadge(active) {
  return active
    ? '<span class="abadge is-success">সক্রিয়</span>'
    : '<span class="abadge is-muted">নিষ্ক্রিয়</span>';
}

function productImageHtml(product) {
  if (product.image) {
    return `<img class="thumb" src="${escapeHtml(product.image)}" alt="" loading="lazy">`;
  }
  const letter = Array.from(product.name || '?')[0];
  return `<span class="thumb-placeholder">${escapeHtml(letter)}</span>`;
}

function stockBadge(stock) {
  if (stock <= 0) return '<span class="abadge is-danger">স্টক নেই</span>';
  if (stock <= 3) return `<span class="abadge is-warning">${toBn(stock)} টি বাকি</span>`;
  return `<span class="abadge is-success">${toBn(stock)} টি</span>`;
}

function imagePreviewHtml(existing) {
  return `
    <div class="image-preview" data-image-preview${existing ? '' : ' hidden'}>
      <img src="${existing ? escapeHtml(existing) : ''}" alt="${existing ? 'বর্তমান ছবি' : 'ছবির প্রিভিউ'}"${existing ? '' : ' hidden'}>
      <span data-preview-label>${existing ? 'বর্তমান ছবি' : ''}</span>
    </div>`;
}

export async function initProducts(root) {
  let products = [];
  let categories = [];
  const filters = { query: '', category: 'all', status: 'all', availability: 'all', sort: 'default', page: 1 };
  const PAGE_SIZE = 10;

  root.innerHTML = loadingHtml('পণ্য লোড হচ্ছে…');

  function filteredProducts() {
    const query = filters.query.trim().toLowerCase();
    const list = products.filter((product) => {
      if (filters.category !== 'all' && String(product.categoryId) !== filters.category) return false;
      if (filters.status === 'active' && !product.active) return false;
      if (filters.status === 'inactive' && product.active) return false;
      if (filters.availability === 'in_stock' && !product.inStock) return false;
      if (filters.availability === 'out_of_stock' && product.inStock) return false;
      if (!query) return true;
      return [product.name, product.shortDesc, product.category?.name, product.category?.nameEn]
        .join(' ').toLowerCase().includes(query);
    });
    const sorters = {
      default: (a, b) => a.sortOrder - b.sortOrder || b.id - a.id,
      name: (a, b) => a.name.localeCompare(b.name, 'bn'),
      price_asc: (a, b) => a.price - b.price,
      price_desc: (a, b) => b.price - a.price,
      stock_asc: (a, b) => a.stock - b.stock
    };
    return list.sort(sorters[filters.sort] || sorters.default);
  }

  function categoryFilterOptions() {
    const options = categories.map((category) => {
      const label = category.active ? category.name : `${category.name} (নিষ্ক্রিয়)`;
      return `<option value="${category.id}"${String(category.id) === filters.category ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');
    return `<option value="all"${filters.category === 'all' ? ' selected' : ''}>সব ক্যাটাগরি</option>${options}`;
  }

  function rowHtml(product) {
    const original = product.originalPrice && product.originalPrice > product.price
      ? `<span class="cell-sub">আগে ${formatTaka(product.originalPrice)}</span>`
      : '';
    const discount = product.discountPercent > 0
      ? `<span class="abadge is-success no-dot">${toBn(product.discountPercent)}% ছাড়</span>`
      : '';
    const imageCount = Array.isArray(product.images) ? product.images.length : 1;
    return `
      <tr>
        <td>
          <div class="cell-product">
            ${productImageHtml(product)}
            <div>
              <strong>${escapeHtml(product.name)}</strong>
              <small>${escapeHtml(product.shortDesc)}</small>
              ${imageCount > 1 ? `<span class="cell-sub">${toBn(imageCount)}টি ছবি</span>` : ''}
            </div>
          </div>
        </td>
        <td>
          <strong>${escapeHtml(product.category?.name || '—')}</strong>
          <span class="cell-sub">${escapeHtml(product.category?.nameEn || product.category?.slug || '')}</span>
        </td>
        <td>
          <span class="cell-price">${formatTaka(product.price)}</span>
          ${original}
          ${discount}
        </td>
        <td>${stockBadge(product.stock)}</td>
        <td>
          <div class="row-actions">
            ${activeBadge(product.active)}
            ${product.featured ? '<span class="abadge is-warning no-dot">ফিচার্ড</span>' : ''}
          </div>
        </td>
        <td class="cell-nowrap">${toBn(product.sortOrder)}</td>
        <td>
          <div class="row-actions">
            <button type="button" class="abtn abtn-outline abtn-icon" data-action="edit-product" data-id="${product.id}" aria-label="${escapeHtml(product.name)} সম্পাদনা করুন" title="সম্পাদনা">${icon('edit')}</button>
            <button type="button" class="abtn abtn-danger abtn-icon" data-action="delete-product" data-id="${product.id}" aria-label="${escapeHtml(product.name)} মুছুন" title="মুছুন">${icon('trash')}</button>
          </div>
        </td>
      </tr>`;
  }

  function renderTable() {
    const wrap = root.querySelector('#products-table');
    const countEl = root.querySelector('#products-count');
    const pager = root.querySelector('#products-pagination');
    if (!wrap) return;
    const list = filteredProducts();
    const pageData = paginate(list, filters.page, PAGE_SIZE);
    filters.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি পণ্য`;
    if (!list.length) {
      wrap.innerHTML = emptyState(
        products.length ? 'মিলে যাওয়া পণ্য নেই' : 'এখনো কোনো পণ্য নেই',
        products.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'নতুন পণ্য যোগ করে ওয়েবসাইটের ক্যাটালগ সাজান।',
        'package'
      );
      if (pager) pager.innerHTML = '';
      return;
    }
    wrap.innerHTML = `
      <table class="admin-table">
        <thead>
          <tr>
            <th>পণ্য</th>
            <th>ক্যাটাগরি</th>
            <th>মূল্য</th>
            <th>স্টক</th>
            <th>অবস্থা</th>
            <th>ক্রম</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${pageData.items.map(rowHtml).join('')}</tbody>
      </table>`;
    if (pager) pager.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'পণ্য', PAGE_SIZE);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>পণ্য ব্যবস্থাপনা</h2>
          <p>নতুন পণ্য যোগ করুন, একাধিক ছবি, দাম ও স্টক নিয়ন্ত্রণ করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
          <button type="button" class="abtn abtn-primary" data-action="add-product">${icon('plus')}নতুন পণ্য</button>
        </div>
      </div>
      <div class="admin-toolbar admin-toolbar-multi">
        <input type="search" class="admin-input" id="products-search" placeholder="পণ্যের নাম বা ক্যাটাগরি খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="পণ্য খুঁজুন">
        <select class="admin-select" id="products-category-filter" aria-label="ক্যাটাগরি">${categoryFilterOptions()}</select>
        <select class="admin-select" id="products-availability-filter" aria-label="স্টক অবস্থা">
          <option value="all"${filters.availability === 'all' ? ' selected' : ''}>সব স্টক</option>
          <option value="in_stock"${filters.availability === 'in_stock' ? ' selected' : ''}>স্টকে আছে</option>
          <option value="out_of_stock"${filters.availability === 'out_of_stock' ? ' selected' : ''}>স্টক শেষ</option>
        </select>
        <select class="admin-select" id="products-status-filter" aria-label="অবস্থা">${statusFilterOptions(filters.status)}</select>
        <select class="admin-select" id="products-sort" aria-label="সাজানোর ক্রম">
          <option value="default"${filters.sort === 'default' ? ' selected' : ''}>ডিফল্ট ক্রম</option>
          <option value="name"${filters.sort === 'name' ? ' selected' : ''}>নাম অনুযায়ী</option>
          <option value="price_asc"${filters.sort === 'price_asc' ? ' selected' : ''}>কম দাম আগে</option>
          <option value="price_desc"${filters.sort === 'price_desc' ? ' selected' : ''}>বেশি দাম আগে</option>
          <option value="stock_asc"${filters.sort === 'stock_asc' ? ' selected' : ''}>কম স্টক আগে</option>
        </select>
        <span class="admin-toolbar-count" id="products-count"></span>
      </div>
      <div class="admin-card">
        <div class="admin-table-wrap" id="products-table"></div>
        <div id="products-pagination" class="admin-pagination-wrap"></div>
      </div>`;
    renderTable();
  }

  function applyProduct(saved) {
    const index = products.findIndex((item) => item.id === saved.id);
    if (index === -1) products.push(saved);
    else products[index] = saved;
    products = sortProducts(products);
    renderTable();
  }

  function imageManagerHtml(state) {
    if (!state.images.length) {
      return `<p class="admin-muted product-no-images">এখনো কোনো ছবি নেই। নিচ থেকে নতুন ছবি আপলোড করুন বা মিডিয়া লাইব্রেরি থেকে নির্বাচন করুন।</p>`;
    }
    return `<div class="product-images-grid">${state.images.map((path, index) => `
      <div class="product-image-card${path === state.primary ? ' is-primary' : ''}">
        <img src="${escapeHtml(path)}" alt="পণ্যের ছবি ${toBn(index + 1)}" loading="lazy">
        <label class="product-primary-choice"><input type="radio" name="primary_choice" value="${escapeHtml(path)}"${path === state.primary ? ' checked' : ''}> প্রধান ছবি</label>
        <button type="button" class="product-image-remove" data-remove-image="${escapeHtml(path)}" aria-label="ছবি সরান">${icon('trash')}</button>
      </div>`).join('')}</div>`;
  }

  function openProductForm(product) {
    if (!categories.length) {
      toast('পণ্য যোগ করার আগে অন্তত একটি ক্যাটাগরি তৈরি করুন।', 'error');
      return;
    }
    const isEdit = Boolean(product);
    const state = {
      images: product?.images?.length ? [...product.images] : (product?.image ? [product.image] : []),
      primary: product?.image || product?.images?.[0] || ''
    };
    if (state.primary && !state.images.includes(state.primary)) state.images.unshift(state.primary);
    if (!state.primary && state.images.length) state.primary = state.images[0];
    const categoryOptions = categories.map((category) => {
      const label = category.active ? category.name : `${category.name} (নিষ্ক্রিয়)`;
      return `<option value="${category.id}"${category.id === product?.categoryId ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');

    const container = openModal({
      title: isEdit ? 'পণ্য সম্পাদনা' : 'নতুন পণ্য',
      wide: true,
      html: `
        <form id="product-form" novalidate>
          <p class="aform-error" data-form-notice role="alert" hidden></p>
          <div class="aform-grid">
            <label class="afield span-2">
              <span>পণ্যের নাম <em>*</em></span>
              <input type="text" name="name" required minlength="2" maxlength="120" value="${escapeHtml(product?.name || '')}">
            </label>
            <label class="afield">
              <span>ক্যাটাগরি <em>*</em></span>
              <select name="category_id" required>${categoryOptions}</select>
            </label>
            <label class="afield">
              <span>ক্রমিক নম্বর</span>
              <input type="number" name="sort_order" min="0" step="1" value="${product?.sortOrder ?? 0}">
            </label>
            <label class="afield span-2">
              <span>সংক্ষিপ্ত বিবরণ <em>*</em> <small>৫–২০০ অক্ষর</small></span>
              <textarea name="short_desc" required minlength="5" maxlength="200" rows="2">${escapeHtml(product?.shortDesc || '')}</textarea>
            </label>
            <label class="afield span-2">
              <span>বিস্তারিত বিবরণ <em>*</em> <small>১০–৩০০০ অক্ষর</small></span>
              <textarea name="description" required minlength="10" maxlength="3000" rows="6">${escapeHtml(product?.description || '')}</textarea>
            </label>
            <label class="afield">
              <span>বিক্রয় মূল্য (৳) <em>*</em></span>
              <input type="number" name="price" required min="0" step="1" value="${product?.price ?? ''}">
            </label>
            <label class="afield">
              <span>আগের মূল্য (৳) <small>ঐচ্ছিক</small></span>
              <input type="number" name="original_price" min="0" step="1" value="${product?.originalPrice ?? ''}">
            </label>
            <label class="afield">
              <span>স্টক <em>*</em></span>
              <input type="number" name="stock" required min="0" step="1" value="${product?.stock ?? 0}">
            </label>
            <div class="span-2 product-media-section">
              <div class="product-media-head">
                <div>
                  <h3>পণ্যের ছবি</h3>
                  <p class="admin-muted">একাধিক ছবি যোগ করুন, যেকোনো ছবিকে প্রধান ছবি নির্বাচন করুন ও অপ্রয়োজনীয় ছবি সরান।</p>
                </div>
                <div class="product-media-actions">
                  <button type="button" class="abtn abtn-outline abtn-sm" data-action="pick-primary-image">${icon('image')}মিডিয়া থেকে প্রধান ছবি</button>
                  <button type="button" class="abtn abtn-outline abtn-sm" data-action="pick-gallery-image">${icon('plus')}মিডিয়া থেকে আরও ছবি</button>
                </div>
              </div>
              <div id="product-images-manager" class="product-images-manager">${imageManagerHtml(state)}</div>
              <div class="product-upload-row">
                <label class="afield">
                  <span>নতুন প্রধান ছবি আপলোড ${isEdit ? '' : ''}</span>
                  <input type="file" id="product-main-file" name="image" accept="image/jpeg,image/png,image/webp,image/gif">
                </label>
                <label class="afield">
                  <span>গ্যালারি ছবি আপলোড <small>একসাথে সর্বোচ্চ ৮টি</small></span>
                  <input type="file" id="product-gallery-files" name="images" accept="image/jpeg,image/png,image/webp,image/gif" multiple>
                </label>
              </div>
              <div id="product-main-preview" class="product-main-preview" hidden></div>
              <div id="product-gallery-preview" class="product-gallery-preview"></div>
            </div>
            <div class="span-2 acheck-row">
              <label class="acheck"><input type="checkbox" name="featured"${product?.featured ? ' checked' : ''}> ফিচার্ড পণ্য হিসেবে দেখান</label>
              <label class="acheck"><input type="checkbox" name="active"${product ? (product.active ? ' checked' : '') : ' checked'}> ওয়েবসাইটে সক্রিয় রাখুন</label>
            </div>
          </div>
          <div class="aform-actions">
            <button type="button" class="abtn abtn-outline" data-close-modal>বাতিল</button>
            <button type="submit" class="abtn abtn-primary">${icon('check')}${isEdit ? 'আপডেট করুন' : 'পণ্য যোগ করুন'}</button>
          </div>
        </form>`
    });
    if (!container) return;
    const form = container.querySelector('#product-form');
    const submitBtn = form.querySelector('button[type="submit"]');
    const manager = form.querySelector('#product-images-manager');
    const mainInput = form.querySelector('#product-main-file');
    const galleryInput = form.querySelector('#product-gallery-files');
    const mainPreview = form.querySelector('#product-main-preview');
    const galleryPreview = form.querySelector('#product-gallery-preview');
    const objectUrls = [];
    let mainObjectUrl = '';

    function revokeMainPreview() {
      if (mainObjectUrl) {
        URL.revokeObjectURL(mainObjectUrl);
        mainObjectUrl = '';
      }
    }

    function renderManager() {
      if (!state.primary && state.images.length) state.primary = state.images[0];
      manager.innerHTML = imageManagerHtml(state);
    }

    function renderMainPreview() {
      revokeMainPreview();
      const file = mainInput.files?.[0];
      if (!file) {
        mainPreview.hidden = true;
        mainPreview.innerHTML = '';
        return;
      }
      mainObjectUrl = URL.createObjectURL(file);
      mainPreview.hidden = false;
      mainPreview.innerHTML = `
        <div class="product-preview-tag">নতুন প্রধান ছবি: ${escapeHtml(file.name)} <button type="button" class="abtn abtn-ghost abtn-sm" data-clear-main-file>${icon('x')}সরান</button></div>
        <img src="${mainObjectUrl}" alt="নতুন প্রধান ছবির প্রিভিউ">`;
    }

    function renderGalleryPreview() {
      for (const url of objectUrls.splice(0)) URL.revokeObjectURL(url);
      const files = Array.from(galleryInput.files || []);
      if (!files.length) {
        galleryPreview.innerHTML = '';
        return;
      }
      galleryPreview.innerHTML = `
        <div class="product-preview-tag">নতুন গ্যালারি ছবি (${toBn(files.length)}টি) <button type="button" class="abtn abtn-ghost abtn-sm" data-clear-gallery-files>${icon('x')}সব সরান</button></div>
        <div class="product-gallery-preview-grid">${files.map((file) => {
          const url = URL.createObjectURL(file);
          objectUrls.push(url);
          return `<figure><img src="${url}" alt="${escapeHtml(file.name)}"><figcaption>${escapeHtml(file.name)}</figcaption></figure>`;
        }).join('')}</div>`;
    }

    setModalCleanup(() => {
      revokeMainPreview();
      for (const url of objectUrls) URL.revokeObjectURL(url);
    });

    form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    mainInput.addEventListener('change', renderMainPreview);
    galleryInput.addEventListener('change', renderGalleryPreview);

    manager.addEventListener('change', (event) => {
      if (event.target.name !== 'primary_choice') return;
      state.primary = event.target.value;
      renderManager();
    });

    form.addEventListener('click', (event) => {
      const removeBtn = event.target.closest('[data-remove-image]');
      if (removeBtn) {
        const path = removeBtn.dataset.removeImage;
        state.images = state.images.filter((item) => item !== path);
        if (state.primary === path) state.primary = state.images[0] || '';
        renderManager();
        return;
      }
      if (event.target.closest('[data-action="pick-primary-image"]')) {
        openMediaPicker({
          onSelect: (path) => {
            if (!state.images.includes(path)) state.images.push(path);
            state.primary = path;
            renderManager();
          }
        });
        return;
      }
      if (event.target.closest('[data-action="pick-gallery-image"]')) {
        openMediaPicker({
          onSelect: (path) => {
            if (!state.images.includes(path)) state.images.push(path);
            if (!state.primary) state.primary = path;
            renderManager();
          }
        });
        return;
      }
      if (event.target.closest('[data-clear-main-file]')) {
        mainInput.value = '';
        renderMainPreview();
        return;
      }
      if (event.target.closest('[data-clear-gallery-files]')) {
        galleryInput.value = '';
        renderGalleryPreview();
      }
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const mainFile = mainInput.files?.[0] || null;
          const galleryFiles = Array.from(galleryInput.files || []);
          if (!state.images.length && !mainFile && !galleryFiles.length) {
            showFormMessage(form, 'পণ্যের অন্তত একটি ছবি আপলোড বা মিডিয়া লাইব্রেরি থেকে নির্বাচন করুন।');
            return;
          }
          const formData = new FormData();
          for (const field of ['name', 'category_id', 'short_desc', 'description', 'price', 'original_price', 'stock', 'sort_order']) {
            formData.append(field, form.elements[field]?.value ?? '');
          }
          if (!form.elements.original_price.value.trim()) formData.delete('original_price');
          formData.append('featured', form.elements.featured.checked ? '1' : '0');
          formData.append('active', form.elements.active.checked ? '1' : '0');
          formData.append('keep_images', JSON.stringify(state.images));
          formData.append('primary_image', state.primary || state.images[0] || '');
          if (mainFile) {
            const compressed = await compressImage(mainFile, { maxWidth: 1600, maxHeight: 1600, quality: 0.82 });
            formData.append('image', compressed, compressed.name || mainFile.name);
          }
          for (const file of galleryFiles) {
            const compressed = await compressImage(file, { maxWidth: 1600, maxHeight: 1600, quality: 0.82 });
            formData.append('images', compressed, compressed.name || file.name);
          }
          const result = await adminApi(
            isEdit ? `/api/admin/products/${product.id}` : '/api/admin/products',
            { method: isEdit ? 'PUT' : 'POST', body: formData }
          );
          applyProduct(result.product);
          closeModal();
          toast(result.message || (isEdit ? 'পণ্য আপডেট করা হয়েছে।' : 'পণ্য যোগ করা হয়েছে।'));
          await refreshNavBadges();
          document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'products' } }));
        } catch (error) {
          showFormMessage(form, error?.message || 'পণ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        }
      });
    });
  }

  async function load() {
    root.innerHTML = loadingHtml('পণ্য লোড হচ্ছে…');
    try {
      const [productResult, categoryResult] = await Promise.all([
        adminApi('/api/admin/products'),
        adminApi('/api/admin/categories')
      ]);
      products = sortProducts(productResult.products);
      categories = sortCategories(categoryResult.categories);
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'products-search') return;
    filters.query = event.target.value;
    filters.page = 1;
    renderTable();
  };

  root.onchange = (event) => {
    const id = event.target.id;
    if (id === 'products-category-filter') filters.category = event.target.value;
    else if (id === 'products-status-filter') filters.status = event.target.value;
    else if (id === 'products-availability-filter') filters.availability = event.target.value;
    else if (id === 'products-sort') filters.sort = event.target.value;
    else return;
    filters.page = 1;
    renderTable();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
      return;
    }
    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      filters.page = Number(pageBtn.dataset.page) || 1;
      renderTable();
      return;
    }
    if (event.target.closest('[data-action="add-product"]')) {
      openProductForm(null);
      return;
    }
    const editBtn = event.target.closest('[data-action="edit-product"]');
    if (editBtn) {
      const product = products.find((item) => item.id === Number(editBtn.dataset.id));
      if (product) openProductForm(product);
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete-product"]');
    if (!deleteBtn) return;
    const product = products.find((item) => item.id === Number(deleteBtn.dataset.id));
    if (!product) return;
    confirmAction({
      title: 'পণ্য মুছবেন?',
      message: `"${product.name}" স্থায়ীভাবে মুছে ফেলা হবে। এটি আর ফিরে পাওয়া যাবে না।`,
      onConfirm: async () => {
        const result = await adminApi(`/api/admin/products/${product.id}`, { method: 'DELETE' });
        products = products.filter((item) => item.id !== product.id);
        renderTable();
        toast(result.message || 'পণ্য মুছে ফেলা হয়েছে।');
        await refreshNavBadges();
      }
    });
  };

  await load();
}

export async function initCategories(root) {
  let categories = [];
  const state = { query: '', page: 1 };
  const PAGE_SIZE = 8;

  root.innerHTML = loadingHtml('ক্যাটাগরি লোড হচ্ছে…');

  function filteredCategories() {
    const term = state.query.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter((category) => [category.name, category.nameEn, category.slug].join(' ').toLowerCase().includes(term));
  }

  function renderTable() {
    const wrap = root.querySelector('#categories-table');
    const countEl = root.querySelector('#categories-count');
    const pager = root.querySelector('#categories-pagination');
    if (!wrap) return;
    const list = filteredCategories();
    const pageData = paginate(list, state.page, PAGE_SIZE);
    state.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি ক্যাটাগরি`;
    if (!list.length) {
      wrap.innerHTML = emptyState(
        categories.length ? 'মিলে যাওয়া ক্যাটাগরি নেই' : 'এখনো কোনো ক্যাটাগরি নেই',
        categories.length ? 'অন্য কিছু লিখে খুঁজে দেখুন।' : 'নতুন ক্যাটাগরি যোগ করে পণ্যগুলো সাজান।',
        'folder'
      );
      if (pager) pager.innerHTML = '';
      return;
    }
    wrap.innerHTML = `
      <table class="admin-table">
        <thead>
          <tr><th>নাম</th><th>স্লাগ</th><th>ক্রম</th><th>অবস্থা</th><th></th></tr>
        </thead>
        <tbody>
          ${pageData.items.map((category) => `
            <tr>
              <td>
                <strong>${escapeHtml(category.name)}</strong>
                <span class="cell-sub">${escapeHtml(category.nameEn || '—')}</span>
              </td>
              <td><span class="cell-strong">${escapeHtml(category.slug)}</span></td>
              <td>${toBn(category.sortOrder)}</td>
              <td>${activeBadge(category.active)}</td>
              <td>
                <div class="row-actions">
                  <button type="button" class="abtn abtn-outline abtn-icon" data-action="edit-category" data-id="${category.id}" aria-label="${escapeHtml(category.name)} সম্পাদনা করুন" title="সম্পাদনা">${icon('edit')}</button>
                  <button type="button" class="abtn abtn-danger abtn-icon" data-action="delete-category" data-id="${category.id}" aria-label="${escapeHtml(category.name)} মুছুন" title="মুছুন">${icon('trash')}</button>
                </div>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>`;
    if (pager) pager.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'ক্যাটাগরি', PAGE_SIZE);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>ক্যাটাগরি ব্যবস্থাপনা</h2>
          <p>পণ্যের ক্যাটাগরি, স্লাগ ও প্রদর্শনের ক্রম নিয়ন্ত্রণ করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
          <button type="button" class="abtn abtn-primary" data-action="add-category">${icon('plus')}নতুন ক্যাটাগরি</button>
        </div>
      </div>
      <div class="admin-toolbar">
        <input type="search" class="admin-input" id="categories-search" placeholder="ক্যাটাগরির নাম বা স্লাগ খুঁজুন…" value="${escapeHtml(state.query)}" aria-label="ক্যাটাগরি খুঁজুন">
        <span class="admin-toolbar-count" id="categories-count"></span>
      </div>
      <div class="admin-card">
        <div class="admin-table-wrap" id="categories-table"></div>
        <div id="categories-pagination" class="admin-pagination-wrap"></div>
      </div>`;
    renderTable();
  }

  function applyCategory(saved) {
    const index = categories.findIndex((item) => item.id === saved.id);
    if (index === -1) categories.push(saved);
    else categories[index] = saved;
    categories = sortCategories(categories);
    renderTable();
  }

  function openCategoryForm(category) {
    const isEdit = Boolean(category);
    const container = openModal({
      title: isEdit ? 'ক্যাটাগরি সম্পাদনা' : 'নতুন ক্যাটাগরি',
      html: `
        <form id="category-form" novalidate>
          <p class="aform-error" data-form-notice role="alert" hidden></p>
          <label class="afield">
            <span>ক্যাটাগরির নাম (বাংলা) <em>*</em></span>
            <input type="text" name="name" required minlength="2" maxlength="60" value="${escapeHtml(category?.name || '')}">
          </label>
          <label class="afield">
            <span>ইংরেজি নাম <small>ঐচ্ছিক</small></span>
            <input type="text" name="name_en" maxlength="60" value="${escapeHtml(category?.nameEn || '')}">
          </label>
          <label class="afield">
            <span>স্লাগ <em>*</em> <small>ছোট হাতের ইংরেজি, সংখ্যা ও হাইফেন</small></span>
            <input type="text" name="slug" required maxlength="60" pattern="[a-z0-9]+(-[a-z0-9]+)*" title="শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন ব্যবহার করুন" value="${escapeHtml(category?.slug || '')}">
          </label>
          <label class="afield">
            <span>ক্রমিক নম্বর</span>
            <input type="number" name="sort_order" min="0" step="1" value="${category?.sortOrder ?? 0}">
          </label>
          <label class="acheck">
            <input type="checkbox" name="active"${category ? (category.active ? ' checked' : '') : ' checked'}>
            ওয়েবসাইটে সক্রিয় রাখুন
          </label>
          <div class="aform-actions">
            <button type="button" class="abtn abtn-outline" data-close-modal>বাতিল</button>
            <button type="submit" class="abtn abtn-primary">${icon('check')}${isEdit ? 'আপডেট করুন' : 'ক্যাটাগরি যোগ করুন'}</button>
          </div>
        </form>`
    });
    if (!container) return;
    const form = container.querySelector('#category-form');
    const submitBtn = form.querySelector('button[type="submit"]');
    form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const result = await adminApi(
            isEdit ? `/api/admin/categories/${category.id}` : '/api/admin/categories',
            {
              method: isEdit ? 'PUT' : 'POST',
              body: {
                name: form.elements.name.value.trim(),
                name_en: form.elements.name_en.value.trim(),
                slug: form.elements.slug.value.trim().toLowerCase(),
                sort_order: form.elements.sort_order.value,
                active: form.elements.active.checked ? '1' : '0'
              }
            }
          );
          applyCategory(result.category);
          closeModal();
          toast(result.message || (isEdit ? 'ক্যাটাগরি আপডেট করা হয়েছে।' : 'ক্যাটাগরি যোগ করা হয়েছে।'));
          document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'categories' } }));
        } catch (error) {
          showFormMessage(form, error?.message || 'ক্যাটাগরি সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        }
      });
    });
  }

  async function load() {
    root.innerHTML = loadingHtml('ক্যাটাগরি লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/categories');
      categories = sortCategories(result.categories);
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'categories-search') return;
    state.query = event.target.value;
    state.page = 1;
    renderTable();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
      return;
    }
    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      state.page = Number(pageBtn.dataset.page) || 1;
      renderTable();
      return;
    }
    if (event.target.closest('[data-action="add-category"]')) {
      openCategoryForm(null);
      return;
    }
    const editBtn = event.target.closest('[data-action="edit-category"]');
    if (editBtn) {
      const category = categories.find((item) => item.id === Number(editBtn.dataset.id));
      if (category) openCategoryForm(category);
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete-category"]');
    if (!deleteBtn) return;
    const category = categories.find((item) => item.id === Number(deleteBtn.dataset.id));
    if (!category) return;
    confirmAction({
      title: 'ক্যাটাগরি মুছবেন?',
      message: `"${category.name}" ক্যাটাগরিটি স্থায়ীভাবে মুছে ফেলা হবে। এই ক্যাটাগরিতে পণ্য থাকলে আগে সেগুলোর ক্যাটাগরি পরিবর্তন করতে হবে।`,
      onConfirm: async () => {
        const result = await adminApi(`/api/admin/categories/${category.id}`, { method: 'DELETE' });
        categories = categories.filter((item) => item.id !== category.id);
        renderTable();
        toast(result.message || 'ক্যাটাগরি মুছে ফেলা হয়েছে।');
      }
    });
  };

  await load();
}

function bannerPreviewHtml(state) {
  return `
    <div class="banner-live-preview">
      <div class="banner-live-media">
        ${state.image ? `<img src="${escapeHtml(state.image)}" alt="ব্যানার প্রিভিউ">` : `<span class="admin-muted">ছবি নির্বাচন করুন</span>`}
        <div class="banner-live-overlay">
          ${state.badge ? `<span class="banner-live-badge">${escapeHtml(state.badge)}</span>` : ''}
          <h3>${escapeHtml(state.title || 'ব্যানারের শিরোনাম')}</h3>
          <p>${escapeHtml(state.subtitle || 'সাবটাইটেল এখানে দেখা যাবে')}</p>
          ${state.ctaText ? `<span class="banner-live-cta">${escapeHtml(state.ctaText)}</span>` : ''}
        </div>
      </div>
      <small class="admin-muted">লাইভ প্রিভিউ — হোমপেজের ব্যানার স্লাইডারে যেভাবে দেখাবে</small>
    </div>`;
}

export async function initBanners(root) {
  let banners = [];
  const filters = { query: '', status: 'all' };
  let dragId = null;
  let reorderBusy = false;

  root.innerHTML = loadingHtml('ব্যানার লোড হচ্ছে…');

  function filteredBanners() {
    const query = filters.query.trim().toLowerCase();
    return banners.filter((banner) => {
      if (filters.status === 'active' && !banner.active) return false;
      if (filters.status === 'inactive' && banner.active) return false;
      if (!query) return true;
      return [banner.title, banner.subtitle, banner.badge, banner.ctaText, banner.ctaLink]
        .join(' ').toLowerCase().includes(query);
    });
  }

  function canReorder() {
    return !reorderBusy && !filters.query.trim() && filters.status === 'all';
  }

  function cardHtml(banner, index, total) {
    const reorder = canReorder();
    return `
      <article class="banner-admin-card" data-banner-id="${banner.id}" draggable="${reorder ? 'true' : 'false'}">
        <div class="banner-admin-media">
          <img src="${escapeHtml(banner.image)}" alt="${escapeHtml(banner.title)}" loading="lazy">
          <span class="banner-drag-handle" title="${reorder ? 'টেনে ক্রম পরিবর্তন করুন' : 'ফিল্টার সরিয়ে ক্রম পরিবর্তন করুন'}">${icon('grip')}</span>
          <div class="banner-card-badges">${activeBadge(banner.active)}</div>
        </div>
        <div class="banner-admin-body">
          <h3>${escapeHtml(banner.title)}</h3>
          <p>${escapeHtml(banner.subtitle || 'কোনো সাবটাইটেল নেই')}</p>
          <div class="banner-admin-meta">
            ${banner.badge ? `<span class="abadge is-warning no-dot">${escapeHtml(banner.badge)}</span>` : ''}
            <span class="abadge is-muted no-dot">ক্রম ${toBn(banner.sortOrder)}</span>
            ${banner.ctaText ? `<span class="abadge is-info no-dot">${escapeHtml(banner.ctaText)}</span>` : ''}
            ${banner.ctaLink ? `<span class="abadge is-muted no-dot">${escapeHtml(banner.ctaLink)}</span>` : ''}
          </div>
          <div class="banner-admin-actions">
            <button type="button" class="abtn abtn-outline abtn-sm" data-action="edit-banner" data-id="${banner.id}">${icon('edit')}সম্পাদনা</button>
            <button type="button" class="abtn abtn-outline abtn-sm" data-action="toggle-banner" data-id="${banner.id}">${icon(banner.active ? 'x' : 'check')}${banner.active ? 'নিষ্ক্রিয়' : 'সক্রিয়'} করুন</button>
            <button type="button" class="abtn abtn-danger abtn-sm" data-action="delete-banner" data-id="${banner.id}">${icon('trash')}মুছুন</button>
          </div>
          <div class="banner-order-buttons">
            <button type="button" class="abtn abtn-ghost abtn-sm" data-action="move-banner" data-direction="up" data-id="${banner.id}" ${!reorder || index === 0 ? 'disabled' : ''}>${icon('arrowUp')}উপরে</button>
            <button type="button" class="abtn abtn-ghost abtn-sm" data-action="move-banner" data-direction="down" data-id="${banner.id}" ${!reorder || index === total - 1 ? 'disabled' : ''}>${icon('arrowDown')}নিচে</button>
          </div>
        </div>
      </article>`;
  }

  function renderList() {
    const listEl = root.querySelector('#banners-list');
    const countEl = root.querySelector('#banners-count');
    const hintEl = root.querySelector('#banners-reorder-hint');
    if (!listEl) return;
    const list = filteredBanners();
    const ordered = sortBanners(banners);
    const displayList = filters.query.trim() || filters.status !== 'all' ? list : ordered;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি ব্যানার`;
    if (hintEl) hintEl.hidden = !displayList.length || canReorder();
    if (!displayList.length) {
      listEl.className = '';
      listEl.innerHTML = emptyState(
        banners.length ? 'মিলে যাওয়া ব্যানার নেই' : 'এখনো কোনো ব্যানার নেই',
        banners.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'নতুন ব্যানার যোগ করে হোমপেজের স্লাইডার সাজান।',
        'image'
      );
      return;
    }
    listEl.className = 'banner-admin-grid';
    listEl.innerHTML = displayList.map((banner, index) => cardHtml(banner, index, displayList.length)).join('');
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>ব্যানার ব্যবস্থাপনা</h2>
          <p>হোমপেজের স্লাইডারের ছবি, লেখা ও বাটন নিয়ন্ত্রণ করুন। ড্র্যাগ করে ক্রম পরিবর্তন করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
          <button type="button" class="abtn abtn-primary" data-action="add-banner">${icon('plus')}নতুন ব্যানার</button>
        </div>
      </div>
      <div class="admin-toolbar">
        <input type="search" class="admin-input" id="banners-search" placeholder="শিরোনাম, সাবটাইটেল বা ব্যাজ খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="ব্যানার খুঁজুন">
        <select class="admin-select" id="banners-status-filter" aria-label="অবস্থা">${statusFilterOptions(filters.status)}</select>
        <span class="admin-toolbar-count" id="banners-count"></span>
      </div>
      <p class="admin-reorder-hint" id="banners-reorder-hint" hidden>${icon('alert')}সার্চ বা ফিল্টার সক্রিয় থাকায় ড্র্যাগ করে ক্রম পরিবর্তন নিষ্ক্রিয়। সব ব্যানার দেখাতে ফিল্টার মুছুন।</p>
      <div id="banners-list"></div>`;
    renderList();
  }

  function applyBanner(saved) {
    const index = banners.findIndex((item) => item.id === saved.id);
    if (index === -1) banners.push(saved);
    else banners[index] = saved;
    banners = sortBanners(banners);
    renderList();
  }

  async function persistOrder(ids) {
    reorderBusy = true;
    try {
      const result = await adminApi('/api/admin/banners/reorder', { method: 'PATCH', body: { ids } });
      banners = sortBanners(result.banners || banners);
      toast(result.message || 'ব্যানারের ক্রম সংরক্ষণ করা হয়েছে।');
    } catch (error) {
      toast(error?.message || 'ক্রম সংরক্ষণ করা যায়নি।', 'error');
      await load();
      return;
    } finally {
      reorderBusy = false;
    }
    renderList();
  }

  function openBannerForm(banner) {
    const isEdit = Boolean(banner);
    const formState = {
      image: banner?.image || '',
      badge: banner?.badge || '',
      title: banner?.title || '',
      subtitle: banner?.subtitle || '',
      ctaText: banner?.ctaText || ''
    };
    let previewObjectUrl = '';

    const container = openModal({
      title: isEdit ? 'ব্যানার সম্পাদনা' : 'নতুন ব্যানার',
      wide: true,
      html: `
        <form id="banner-form" novalidate>
          <p class="aform-error" data-form-notice role="alert" hidden></p>
          <div class="banner-form-grid">
            <div class="aform-grid">
              <label class="afield span-2">
                <span>শিরোনাম <em>*</em> <small>৩–১৫০ অক্ষর</small></span>
                <input type="text" name="title" required minlength="3" maxlength="150" value="${escapeHtml(banner?.title || '')}">
              </label>
              <label class="afield">
                <span>ব্যাজ <small>ঐচ্ছিক</small></span>
                <input type="text" name="badge" maxlength="60" value="${escapeHtml(banner?.badge || '')}">
              </label>
              <label class="afield">
                <span>ক্রমিক নম্বর</span>
                <input type="number" name="sort_order" min="0" step="1" value="${banner?.sortOrder ?? 0}">
              </label>
              <label class="afield span-2">
                <span>সাবটাইটেল <small>ঐচ্ছিক, সর্বোচ্চ ৩০০ অক্ষর</small></span>
                <textarea name="subtitle" maxlength="300" rows="2">${escapeHtml(banner?.subtitle || '')}</textarea>
              </label>
              <label class="afield">
                <span>বাটনের লেখা <small>ঐচ্ছিক</small></span>
                <input type="text" name="cta_text" maxlength="60" value="${escapeHtml(banner?.ctaText || '')}">
              </label>
              <label class="afield">
                <span>বাটনের লিংক <small>#সেকশন, /পথ বা https://</small></span>
                <input type="text" name="cta_link" maxlength="200" list="banner-destinations" placeholder="#products" value="${escapeHtml(banner?.ctaLink || '')}">
                <datalist id="banner-destinations">
                  <option value="#products"></option>
                  <option value="#custom-order"></option>
                  <option value="#reviews"></option>
                  <option value="#about"></option>
                  <option value="#contact"></option>
                </datalist>
              </label>
              <label class="afield span-2">
                <span>ব্যানারের ছবি ${isEdit ? '<small>নতুন ছবি না দিলে আগেরটি থাকবে</small>' : '<em>*</em>'}</span>
                <input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif"${isEdit ? '' : ' required'}>
              </label>
              <div class="span-2 banner-image-actions">
                <button type="button" class="abtn abtn-outline abtn-sm" data-action="pick-banner-image">${icon('image')}মিডিয়া লাইব্রেরি থেকে নির্বাচন</button>
                <span class="admin-muted">${isEdit ? 'বর্তমান ছবি রাখতে নতুন ফাইল নির্বাচন না করুন।' : 'ছবি আপলোড করুন অথবা মিডিয়া লাইব্রেরি থেকে বেছে নিন।'}</span>
              </div>
              <div class="span-2">
                <label class="acheck"><input type="checkbox" name="active"${banner ? (banner.active ? ' checked' : '') : ' checked'}> ওয়েবসাইটে সক্রিয় রাখুন</label>
              </div>
            </div>
            <div id="banner-preview-wrap">${bannerPreviewHtml(formState)}</div>
          </div>
          <div class="aform-actions">
            <button type="button" class="abtn abtn-outline" data-close-modal>বাতিল</button>
            <button type="submit" class="abtn abtn-primary">${icon('check')}${isEdit ? 'আপডেট করুন' : 'ব্যানার যোগ করুন'}</button>
          </div>
        </form>`
    });
    if (!container) return;
    const form = container.querySelector('#banner-form');
    const submitBtn = form.querySelector('button[type="submit"]');
    const fileInput = form.elements.image;
    const previewWrap = container.querySelector('#banner-preview-wrap');

    function updatePreview() {
      previewWrap.innerHTML = bannerPreviewHtml(formState);
    }

    setModalCleanup(() => {
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    });

    form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);

    for (const [name, key] of [['title', 'title'], ['badge', 'badge'], ['subtitle', 'subtitle'], ['cta_text', 'ctaText']]) {
      form.elements[name]?.addEventListener('input', (event) => {
        formState[key] = event.target.value;
        updatePreview();
      });
    }

    fileInput?.addEventListener('change', () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = '';
      }
      const file = fileInput.files?.[0];
      if (file) {
        previewObjectUrl = URL.createObjectURL(file);
        formState.image = previewObjectUrl;
      } else if (banner?.image) {
        formState.image = banner.image;
      } else {
        formState.image = '';
      }
      updatePreview();
    });

    form.addEventListener('click', (event) => {
      if (!event.target.closest('[data-action="pick-banner-image"]')) return;
      openMediaPicker({
        onSelect: (path) => {
          if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = '';
          }
          if (fileInput) fileInput.value = '';
          formState.image = path;
          updatePreview();
        }
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const formData = new FormData();
          for (const field of ['title', 'badge', 'subtitle', 'cta_text', 'cta_link', 'sort_order']) {
            formData.append(field, form.elements[field]?.value ?? '');
          }
          formData.append('active', form.elements.active.checked ? '1' : '0');
          const file = fileInput?.files?.[0];
          if (file) {
            const compressed = await compressImage(file, { maxWidth: 2000, maxHeight: 1400, quality: 0.84 });
            formData.append('image', compressed, compressed.name || file.name);
          } else if (isValidBannerPath(formState.image)) {
            formData.append('image', formState.image);
          }
          const result = await adminApi(
            isEdit ? `/api/admin/banners/${banner.id}` : '/api/admin/banners',
            { method: isEdit ? 'PUT' : 'POST', body: formData }
          );
          applyBanner(result.banner);
          closeModal();
          toast(result.message || (isEdit ? 'ব্যানার আপডেট করা হয়েছে।' : 'ব্যানার যোগ করা হয়েছে।'));
          document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'banners' } }));
        } catch (error) {
          showFormMessage(form, error?.message || 'ব্যানার সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        }
      });
    });
  }

  function isValidBannerPath(path) {
    return typeof path === 'string' && /^\/(?:images|uploads)\/[A-Za-z0-9._-]+$/.test(path);
  }

  async function load() {
    root.innerHTML = loadingHtml('ব্যানার লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/banners');
      banners = sortBanners(result.banners);
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'banners-search') return;
    filters.query = event.target.value;
    renderList();
  };

  root.onchange = (event) => {
    if (event.target.id !== 'banners-status-filter') return;
    filters.status = event.target.value;
    renderList();
  };

  root.onclick = async (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
      return;
    }
    if (event.target.closest('[data-action="add-banner"]')) {
      openBannerForm(null);
      return;
    }
    const editBtn = event.target.closest('[data-action="edit-banner"]');
    if (editBtn) {
      const banner = banners.find((item) => item.id === Number(editBtn.dataset.id));
      if (banner) openBannerForm(banner);
      return;
    }
    const toggleBtn = event.target.closest('[data-action="toggle-banner"]');
    if (toggleBtn) {
      const banner = banners.find((item) => item.id === Number(toggleBtn.dataset.id));
      if (!banner) return;
      toggleBtn.disabled = true;
      try {
        const result = await adminApi(`/api/admin/banners/${banner.id}`, {
          method: 'PATCH',
          body: { active: banner.active ? 0 : 1 }
        });
        applyBanner(result.banner);
        toast(result.message || 'ব্যানার আপডেট করা হয়েছে।');
      } catch (error) {
        toggleBtn.disabled = false;
        toast(error?.message || 'ব্যানার আপডেট করা যায়নি।', 'error');
      }
      return;
    }
    const moveBtn = event.target.closest('[data-action="move-banner"]');
    if (moveBtn) {
      if (!canReorder()) return;
      const id = Number(moveBtn.dataset.id);
      const index = banners.findIndex((item) => item.id === id);
      const target = moveBtn.dataset.direction === 'up' ? index - 1 : index + 1;
      if (index === -1 || target < 0 || target >= banners.length) return;
      const [item] = banners.splice(index, 1);
      banners.splice(target, 0, item);
      banners.forEach((banner, i) => { banner.sortOrder = i + 1; });
      renderList();
      await persistOrder(banners.map((banner) => banner.id));
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete-banner"]');
    if (!deleteBtn) return;
    const banner = banners.find((item) => item.id === Number(deleteBtn.dataset.id));
    if (!banner) return;
    confirmAction({
      title: 'ব্যানার মুছবেন?',
      message: `"${banner.title}" ব্যানারটি স্থায়ীভাবে মুছে ফেলা হবে। এটি আর ফিরে পাওয়া যাবে না।`,
      onConfirm: async () => {
        const result = await adminApi(`/api/admin/banners/${banner.id}`, { method: 'DELETE' });
        banners = banners.filter((item) => item.id !== banner.id);
        renderList();
        toast(result.message || 'ব্যানার মুছে ফেলা হয়েছে।');
      }
    });
  };

  root.ondragstart = (event) => {
    const card = event.target.closest('.banner-admin-card');
    if (!card || !canReorder()) {
      event.preventDefault();
      return;
    }
    dragId = Number(card.dataset.bannerId);
    card.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(dragId));
  };

  root.ondragover = (event) => {
    if (!dragId || !canReorder()) return;
    const card = event.target.closest('.banner-admin-card');
    if (!card) return;
    event.preventDefault();
    for (const item of root.querySelectorAll('.banner-admin-card')) item.classList.toggle('is-drop-target', item === card && Number(item.dataset.bannerId) !== dragId);
  };

  root.ondragleave = (event) => {
    const card = event.target.closest('.banner-admin-card');
    if (card) card.classList.remove('is-drop-target');
  };

  root.ondrop = async (event) => {
    event.preventDefault();
    const card = event.target.closest('.banner-admin-card');
    if (!dragId || !card) return;
    const targetId = Number(card.dataset.bannerId);
    const fromIndex = banners.findIndex((banner) => banner.id === dragId);
    const toIndex = banners.findIndex((banner) => banner.id === targetId);
    dragId = null;
    for (const item of root.querySelectorAll('.banner-admin-card')) item.classList.remove('is-dragging', 'is-drop-target');
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;
    const [moved] = banners.splice(fromIndex, 1);
    banners.splice(toIndex, 0, moved);
    banners.forEach((banner, index) => { banner.sortOrder = index + 1; });
    renderList();
    await persistOrder(banners.map((banner) => banner.id));
  };

  root.ondragend = () => {
    dragId = null;
    for (const item of root.querySelectorAll('.banner-admin-card')) item.classList.remove('is-dragging', 'is-drop-target');
  };

  await load();
}

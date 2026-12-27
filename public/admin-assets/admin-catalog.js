import {
  adminApi,
  bindImagePreview,
  closeModal,
  confirmAction,
  emptyState,
  icon,
  loadingHtml,
  openModal,
  refreshNavBadges,
  renderError,
  setModalCleanup,
  showFormMessage,
  toast,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { compressImage } from '/js/image.js';
import { escapeHtml, formatTaka, toBn } from '/js/utils.js';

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
  const filters = { query: '', category: 'all', status: 'all' };

  root.innerHTML = loadingHtml('পণ্য লোড হচ্ছে…');

  function filteredProducts() {
    const query = filters.query.trim().toLowerCase();
    return products.filter((product) => {
      if (filters.category !== 'all' && String(product.categoryId) !== filters.category) return false;
      if (filters.status === 'active' && !product.active) return false;
      if (filters.status === 'inactive' && product.active) return false;
      if (!query) return true;
      return [product.name, product.shortDesc, product.category?.name, product.category?.nameEn]
        .join(' ').toLowerCase().includes(query);
    });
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
    return `
      <tr>
        <td>
          <div class="cell-product">
            ${productImageHtml(product)}
            <div>
              <strong>${escapeHtml(product.name)}</strong>
              <small>${escapeHtml(product.shortDesc)}</small>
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
    if (!wrap) return;
    const list = filteredProducts();
    if (countEl) countEl.textContent = `${toBn(list.length)} টি পণ্য`;
    if (!list.length) {
      wrap.innerHTML = emptyState(
        products.length ? 'মিলে যাওয়া পণ্য নেই' : 'এখনো কোনো পণ্য নেই',
        products.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'নতুন পণ্য যোগ করে ওয়েবসাইটের ক্যাটালগ সাজান।',
        'package'
      );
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
        <tbody>${list.map(rowHtml).join('')}</tbody>
      </table>`;
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>পণ্য ব্যবস্থাপনা</h2>
          <p>নতুন পণ্য যোগ করুন, ছবি ও দাম হালনাগাদ করুন এবং স্টক নিয়ন্ত্রণ করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
          <button type="button" class="abtn abtn-primary" data-action="add-product">${icon('plus')}নতুন পণ্য</button>
        </div>
      </div>
      <div class="admin-toolbar">
        <input type="search" class="admin-input" id="products-search" placeholder="পণ্যের নাম বা ক্যাটাগরি খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="পণ্য খুঁজুন">
        <select class="admin-select" id="products-category-filter" aria-label="ক্যাটাগরি">${categoryFilterOptions()}</select>
        <select class="admin-select" id="products-status-filter" aria-label="অবস্থা">${statusFilterOptions(filters.status)}</select>
        <span class="admin-toolbar-count" id="products-count"></span>
      </div>
      <div class="admin-card">
        <div class="admin-table-wrap" id="products-table"></div>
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

  function openProductForm(product) {
    if (!categories.length) {
      toast('পণ্য যোগ করার আগে অন্তত একটি ক্যাটাগরি তৈরি করুন।', 'error');
      return;
    }
    const isEdit = Boolean(product);
    const existingImage = product?.image || '';
    const categoryOptions = categories.map((category) => {
      const label = category.active ? category.name : `${category.name} (নিষ্ক্রিয়)`;
      return `<option value="${category.id}"${category.id === product?.categoryId ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');

    const container = openModal({
      title: isEdit ? 'পণ্য সম্পাদনা' : 'নতুন পণ্য',
      wide: true,
      html: `
        <form id="product-form">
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
            <label class="afield">
              <span>ছবি ${isEdit ? '<small>নতুন ছবি না দিলে আগেরটি থাকবে</small>' : '<em>*</em>'}</span>
              <input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif"${isEdit ? '' : ' required'}>
            </label>
            <div class="span-2">${imagePreviewHtml(existingImage)}</div>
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
    form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    setModalCleanup(bindImagePreview(form, { inputName: 'image', existing: existingImage }));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const formData = new FormData(form);
          const file = form.elements.image.files?.[0];
          if (file) {
            const compressed = await compressImage(file, { maxWidth: 1600, maxHeight: 1600, quality: 0.82 });
            formData.set('image', compressed, compressed.name);
          } else {
            formData.delete('image');
          }
          if (!form.elements.original_price.value.trim()) formData.delete('original_price');
          formData.set('featured', form.elements.featured.checked ? '1' : '0');
          formData.set('active', form.elements.active.checked ? '1' : '0');

          const result = await adminApi(
            isEdit ? `/api/admin/products/${product.id}` : '/api/admin/products',
            { method: isEdit ? 'PUT' : 'POST', body: formData }
          );
          applyProduct(result.product);
          closeModal();
          toast(result.message || (isEdit ? 'পণ্য আপডেট করা হয়েছে।' : 'পণ্য যোগ করা হয়েছে।'));
          await refreshNavBadges();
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
    renderTable();
  };

  root.onchange = (event) => {
    if (event.target.id === 'products-category-filter') {
      filters.category = event.target.value;
      renderTable();
    } else if (event.target.id === 'products-status-filter') {
      filters.status = event.target.value;
      renderTable();
    }
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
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
  let query = '';

  root.innerHTML = loadingHtml('ক্যাটাগরি লোড হচ্ছে…');

  function filteredCategories() {
    const term = query.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter((category) => [category.name, category.nameEn, category.slug].join(' ').toLowerCase().includes(term));
  }

  function renderTable() {
    const wrap = root.querySelector('#categories-table');
    const countEl = root.querySelector('#categories-count');
    if (!wrap) return;
    const list = filteredCategories();
    if (countEl) countEl.textContent = `${toBn(list.length)} টি ক্যাটাগরি`;
    if (!list.length) {
      wrap.innerHTML = emptyState(
        categories.length ? 'মিলে যাওয়া ক্যাটাগরি নেই' : 'এখনো কোনো ক্যাটাগরি নেই',
        categories.length ? 'অন্য কিছু লিখে খুঁজে দেখুন।' : 'নতুন ক্যাটাগরি যোগ করে পণ্যগুলো সাজান।',
        'folder'
      );
      return;
    }
    wrap.innerHTML = `
      <table class="admin-table">
        <thead>
          <tr>
            <th>নাম</th>
            <th>স্লাগ</th>
            <th>ক্রম</th>
            <th>অবস্থা</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${list.map((category) => `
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
        <input type="search" class="admin-input" id="categories-search" placeholder="ক্যাটাগরির নাম বা স্লাগ খুঁজুন…" value="${escapeHtml(query)}" aria-label="ক্যাটাগরি খুঁজুন">
        <span class="admin-toolbar-count" id="categories-count"></span>
      </div>
      <div class="admin-card">
        <div class="admin-table-wrap" id="categories-table"></div>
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
        <form id="category-form">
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
    query = event.target.value;
    renderTable();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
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

export async function initBanners(root) {
  let banners = [];
  const filters = { query: '', status: 'all' };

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

  function cardHtml(banner) {
    return `
      <article class="banner-admin-card">
        <div class="banner-admin-media">
          <img src="${escapeHtml(banner.image)}" alt="${escapeHtml(banner.title)}" loading="lazy">
          ${activeBadge(banner.active)}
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
            <button type="button" class="abtn abtn-danger abtn-sm" data-action="delete-banner" data-id="${banner.id}">${icon('trash')}মুছুন</button>
          </div>
        </div>
      </article>`;
  }

  function renderList() {
    const listEl = root.querySelector('#banners-list');
    const countEl = root.querySelector('#banners-count');
    if (!listEl) return;
    const list = filteredBanners();
    if (countEl) countEl.textContent = `${toBn(list.length)} টি ব্যানার`;
    if (!list.length) {
      listEl.className = '';
      listEl.innerHTML = emptyState(
        banners.length ? 'মিলে যাওয়া ব্যানার নেই' : 'এখনো কোনো ব্যানার নেই',
        banners.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'নতুন ব্যানার যোগ করে হোমপেজের স্লাইডার সাজান।',
        'image'
      );
      return;
    }
    listEl.className = 'banner-admin-grid';
    listEl.innerHTML = list.map(cardHtml).join('');
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>ব্যানার ব্যবস্থাপনা</h2>
          <p>হোমপেজের স্লাইডারের ছবি, লেখা ও বাটন নিয়ন্ত্রণ করুন।</p>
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

  function openBannerForm(banner) {
    const isEdit = Boolean(banner);
    const existingImage = banner?.image || '';
    const container = openModal({
      title: isEdit ? 'ব্যানার সম্পাদনা' : 'নতুন ব্যানার',
      wide: true,
      html: `
        <form id="banner-form">
          <p class="aform-error" data-form-notice role="alert" hidden></p>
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
              <input type="text" name="cta_link" maxlength="200" placeholder="#products" value="${escapeHtml(banner?.ctaLink || '')}">
            </label>
            <label class="afield span-2">
              <span>ব্যানারের ছবি ${isEdit ? '<small>নতুন ছবি না দিলে আগেরটি থাকবে</small>' : '<em>*</em>'}</span>
              <input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif"${isEdit ? '' : ' required'}>
            </label>
            <div class="span-2">${imagePreviewHtml(existingImage)}</div>
            <div class="span-2">
              <label class="acheck"><input type="checkbox" name="active"${banner ? (banner.active ? ' checked' : '') : ' checked'}> ওয়েবসাইটে সক্রিয় রাখুন</label>
            </div>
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
    form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    setModalCleanup(bindImagePreview(form, { inputName: 'image', existing: existingImage }));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const formData = new FormData(form);
          const file = form.elements.image.files?.[0];
          if (file) {
            const compressed = await compressImage(file, { maxWidth: 2000, maxHeight: 1400, quality: 0.84 });
            formData.set('image', compressed, compressed.name);
          } else {
            formData.delete('image');
          }
          formData.set('active', form.elements.active.checked ? '1' : '0');

          const result = await adminApi(
            isEdit ? `/api/admin/banners/${banner.id}` : '/api/admin/banners',
            { method: isEdit ? 'PUT' : 'POST', body: formData }
          );
          applyBanner(result.banner);
          closeModal();
          toast(result.message || (isEdit ? 'ব্যানার আপডেট করা হয়েছে।' : 'ব্যানার যোগ করা হয়েছে।'));
        } catch (error) {
          showFormMessage(form, error?.message || 'ব্যানার সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        }
      });
    });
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

  root.onclick = (event) => {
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

  await load();
}

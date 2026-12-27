import {
  adminApi,
  closeModal,
  confirmAction,
  emptyState,
  formatDateTime,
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
import { escapeHtml, formatDate, initials, starsHtml, whatsappLink } from '/js/utils.js';

function sortReviews(list) {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || b.id - a.id);
}

function isValidImagePath(path) {
  return typeof path === 'string' && /^\/(?:images|uploads)\/[A-Za-z0-9._-]+$/.test(path);
}

function reviewStatusOptions(selected) {
  return `
    <option value="all"${selected === 'all' ? ' selected' : ''}>সব রিভিউ</option>
    <option value="active"${selected === 'active' ? ' selected' : ''}>প্রকাশিত</option>
    <option value="inactive"${selected === 'inactive' ? ' selected' : ''}>প্রকাশের অপেক্ষায়</option>
    <option value="featured"${selected === 'featured' ? ' selected' : ''}>ফিচার্ড রিভিউ</option>`;
}

function messageStatusOptions(selected) {
  return `
    <option value="all"${selected === 'all' ? ' selected' : ''}>সব মেসেজ</option>
    <option value="unread"${selected === 'unread' ? ' selected' : ''}>অপাঠা</option>
    <option value="read"${selected === 'read' ? ' selected' : ''}>পঠিত</option>`;
}

function reviewAvatarHtml(review) {
  if (review.photo) {
    return `<img src="${escapeHtml(review.photo)}" alt="" loading="lazy">`;
  }
  return escapeHtml(initials(review.name));
}

function reviewPhotoPreviewHtml(path) {
  if (path) {
    return `
      <div class="image-preview review-photo-preview">
        <img src="${escapeHtml(path)}" alt="রিভিউ ছবির প্রিভিউ">
        <span>${path.startsWith('blob:') ? 'নির্বাচিত নতুন ছবি' : 'বর্তমান ছবি'}</span>
      </div>`;
  }
  return `<div class="review-photo-empty">${icon('image')}<span>কোনো ছবি নেই</span></div>`;
}

export async function initReviews(root) {
  let reviews = [];
  const filters = { query: '', status: 'all', sort: 'order', page: 1 };
  const PAGE_SIZE = 6;

  root.innerHTML = loadingHtml('রিভিউ লোড হচ্ছে…');

  function filteredReviews() {
    const query = filters.query.trim().toLowerCase();
    const list = reviews.filter((review) => {
      if (filters.status === 'active' && !review.active) return false;
      if (filters.status === 'inactive' && review.active) return false;
      if (filters.status === 'featured' && !review.featured) return false;
      if (!query) return true;
      return [review.name, review.text, review.productName].join(' ').toLowerCase().includes(query);
    });
    const sorters = {
      order: (a, b) => a.sortOrder - b.sortOrder || b.id - a.id,
      newest: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id - a.id,
      oldest: (a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id - b.id,
      rating: (a, b) => b.rating - a.rating || a.sortOrder - b.sortOrder
    };
    return list.sort(sorters[filters.sort] || sorters.order);
  }

  function cardHtml(review) {
    return `
      <article class="review-admin-card${review.active ? '' : ' is-inactive'}${review.featured ? ' is-featured' : ''}">
        <div class="review-admin-head">
          <span class="review-admin-avatar">${reviewAvatarHtml(review)}</span>
          <div class="review-admin-meta">
            <strong>${escapeHtml(review.name)}</strong>
            <small>${review.productName ? `${escapeHtml(review.productName)} · ` : ''}${escapeHtml(formatDate(review.createdAt))}</small>
          </div>
        </div>
        <div class="admin-stars" aria-label="${toBn(review.rating)} / ৫ রেটিং">${starsHtml(review.rating)}</div>
        <p class="review-admin-text">${escapeHtml(review.text)}</p>
        <div class="review-admin-tags">
          ${review.active ? '<span class="abadge is-success">প্রকাশিত</span>' : '<span class="abadge is-warning">প্রকাশের অপেক্ষায়</span>'}
          ${review.featured ? `<span class="abadge is-warning no-dot">${icon('starFilled')}ফিচার্ড</span>` : ''}
          <span class="abadge is-muted no-dot">ক্রম ${toBn(review.sortOrder)}</span>
        </div>
        <div class="review-admin-actions">
          <button type="button" class="abtn abtn-outline abtn-sm" data-action="edit-review" data-id="${review.id}">${icon('edit')}সম্পাদনা</button>
          <button type="button" class="abtn ${review.active ? 'abtn-outline' : 'abtn-sage'} abtn-sm" data-action="toggle-review" data-id="${review.id}">${icon(review.active ? 'eye' : 'check')}${review.active ? 'প্রত্যাখ্যান / অপ্রকাশ' : 'অনুমোদন করুন'}</button>
          <button type="button" class="abtn ${review.featured ? 'abtn-sage' : 'abtn-outline'} abtn-sm" data-action="feature-review" data-id="${review.id}">${icon('star')}${review.featured ? 'ফিচার্ড থেকে সরান' : 'ফিচার্ড করুন'}</button>
          <button type="button" class="abtn abtn-danger abtn-sm" data-action="delete-review" data-id="${review.id}">${icon('trash')}মুছুন</button>
        </div>
      </article>`;
  }

  function renderList() {
    const listEl = root.querySelector('#reviews-list');
    const countEl = root.querySelector('#reviews-count');
    const pager = root.querySelector('#reviews-pagination');
    if (!listEl) return;
    const list = filteredReviews();
    const pageData = paginate(list, filters.page, PAGE_SIZE);
    filters.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি রিভিউ`;
    if (!list.length) {
      listEl.className = '';
      listEl.innerHTML = emptyState(
        reviews.length ? 'মিলে যাওয়া রিভিউ নেই' : 'এখনো কোনো রিভিউ নেই',
        reviews.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'নতুন রিভিউ যোগ করলে এখানে দেখা যাবে।',
        'star'
      );
      if (pager) pager.innerHTML = '';
      return;
    }
    listEl.className = 'review-admin-grid';
    listEl.innerHTML = pageData.items.map(cardHtml).join('');
    if (pager) pager.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'রিভিউ', PAGE_SIZE);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>কাস্টমার রিভিউ ব্যবস্থাপনা</h2>
          <p>গ্রাহকের রিভিউ যাচাই করুন, অনুমোদন বা প্রত্যাখ্যান করুন, ফিচার্ড রিভিউ নির্বাচন করুন ও নতুন রিভিউ যোগ করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
          <button type="button" class="abtn abtn-primary" data-action="add-review">${icon('plus')}নতুন রিভিউ</button>
        </div>
      </div>
      <div class="admin-toolbar admin-toolbar-multi">
        <input type="search" class="admin-input" id="reviews-search" placeholder="নাম, রিভিউ বা পণ্য খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="রিভিউ খুঁজুন">
        <select class="admin-select" id="reviews-status-filter" aria-label="প্রকাশনার অবস্থা">${reviewStatusOptions(filters.status)}</select>
        <select class="admin-select" id="reviews-sort" aria-label="সাজানোর ক্রম">
          <option value="order"${filters.sort === 'order' ? ' selected' : ''}>ডিফল্ট ক্রম</option>
          <option value="newest"${filters.sort === 'newest' ? ' selected' : ''}>নতুন আগে</option>
          <option value="oldest"${filters.sort === 'oldest' ? ' selected' : ''}>পুরনো আগে</option>
          <option value="rating"${filters.sort === 'rating' ? ' selected' : ''}>বেশি রেটিং আগে</option>
        </select>
        <span class="admin-toolbar-count" id="reviews-count"></span>
      </div>
      <div id="reviews-list"></div>
      <div id="reviews-pagination" class="admin-pagination-wrap"></div>`;
    renderList();
  }

  function applyReview(saved) {
    const index = reviews.findIndex((item) => item.id === saved.id);
    if (index === -1) reviews.push(saved);
    else reviews[index] = saved;
    reviews = sortReviews(reviews);
    renderList();
  }

  function openReviewForm(review) {
    const isEdit = Boolean(review);
    let photoState = review?.photo || '';
    let previewUrl = '';
    let selectedFile = null;
    let removePhoto = false;
    const ratingOptions = [5, 4, 3, 2, 1].map((value) => {
      const label = `${toBn(value)} স্টার${value === 5 ? ' (দুর্দান্ত)' : value === 4 ? ' (খুব ভালো)' : value === 3 ? ' (ভালো)' : value === 2 ? ' (মোটামুটি)' : ' (খারাপ)'}`;
      return `<option value="${value}"${(review?.rating ?? 5) === value ? ' selected' : ''}>${label}</option>`;
    }).join('');

    const container = openModal({
      title: isEdit ? 'রিভিউ সম্পাদনা' : 'নতুন রিভিউ',
      wide: true,
      html: `
        <form id="review-form" novalidate>
          <p class="aform-error" data-form-notice role="alert" hidden></p>
          <div class="aform-grid">
            <label class="afield">
              <span>কাস্টমারের নাম <em>*</em></span>
              <input type="text" name="name" required minlength="2" maxlength="60" value="${escapeHtml(review?.name || '')}">
            </label>
            <label class="afield">
              <span>রেটিং <em>*</em></span>
              <select name="rating" required>${ratingOptions}</select>
            </label>
            <label class="afield span-2">
              <span>পণ্যের নাম <small>ঐচ্ছিক</small></span>
              <input type="text" name="product_name" maxlength="120" value="${escapeHtml(review?.productName || '')}">
            </label>
            <label class="afield span-2">
              <span>রিভিউ <em>*</em> <small>১০–৮০০ অক্ষর</small></span>
              <textarea name="text" required minlength="10" maxlength="800" rows="4">${escapeHtml(review?.text || '')}</textarea>
            </label>
            <label class="afield">
              <span>ক্রমিক নম্বর</span>
              <input type="number" name="sort_order" min="0" step="1" value="${review?.sortOrder ?? 0}">
            </label>
            <label class="afield">
              <span>রিভিউ ছবি <small>ঐচ্ছিক, সর্বোচ্চ ৪ মেগাবাইট</small></span>
              <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/gif">
            </label>
            <div class="span-2 review-photo-manager">
              <div id="review-photo-preview">${reviewPhotoPreviewHtml(photoState)}</div>
              <div class="review-photo-actions">
                <button type="button" class="abtn abtn-outline abtn-sm" data-action="pick-review-photo">${icon('image')}মিডিয়া লাইব্রেরি থেকে নির্বাচন</button>
                <button type="button" class="abtn abtn-ghost abtn-sm" data-action="remove-review-photo"${photoState ? '' : ' disabled'}>${icon('trash')}ছবি সরান</button>
              </div>
            </div>
            <div class="span-2 acheck-row">
              <label class="acheck"><input type="checkbox" name="active"${review ? (review.active ? ' checked' : '') : ' checked'}> ওয়েবসাইটে রিভিউটি প্রকাশ করুন</label>
              <label class="acheck"><input type="checkbox" name="featured"${review?.featured ? ' checked' : ''}> ফিচার্ড রিভিউ হিসেবে দেখান</label>
            </div>
          </div>
          <div class="aform-actions">
            <button type="button" class="abtn abtn-outline" data-close-modal>বাতিল</button>
            <button type="submit" class="abtn abtn-primary">${icon('check')}${isEdit ? 'আপডেট করুন' : 'রিভিউ যোগ করুন'}</button>
          </div>
        </form>`
    });
    if (!container) return;
    const form = container.querySelector('#review-form');
    const submitBtn = form.querySelector('button[type="submit"]');
    const photoInput = form.elements.photo;
    const previewEl = container.querySelector('#review-photo-preview');
    const removeBtn = container.querySelector('[data-action="remove-review-photo"]');

    function renderPhotoPreview() {
      previewEl.innerHTML = reviewPhotoPreviewHtml(previewUrl || photoState);
      if (removeBtn) removeBtn.disabled = !(previewUrl || photoState);
    }

    setModalCleanup(() => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    });

    form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);

    photoInput.addEventListener('change', () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = '';
      }
      selectedFile = photoInput.files?.[0] || null;
      if (selectedFile) {
        previewUrl = URL.createObjectURL(selectedFile);
        removePhoto = false;
        photoState = '';
        if (removeBtn) removeBtn.disabled = false;
      } else {
        renderPhotoPreview();
        return;
      }
      previewEl.innerHTML = reviewPhotoPreviewHtml(previewUrl);
    });

    form.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="pick-review-photo"]')) {
        openMediaPicker({
          onSelect: (path) => {
            if (previewUrl) {
              URL.revokeObjectURL(previewUrl);
              previewUrl = '';
            }
            selectedFile = null;
            photoInput.value = '';
            photoState = path;
            removePhoto = false;
            renderPhotoPreview();
          }
        });
        return;
      }
      if (event.target.closest('[data-action="remove-review-photo"]')) {
        if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
          previewUrl = '';
        }
        selectedFile = null;
        photoInput.value = '';
        if (photoState) removePhoto = true;
        photoState = '';
        renderPhotoPreview();
      }
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const formData = new FormData();
          for (const field of ['name', 'rating', 'text', 'product_name', 'sort_order']) {
            formData.append(field, form.elements[field]?.value ?? '');
          }
          formData.append('active', form.elements.active.checked ? '1' : '0');
          formData.append('featured', form.elements.featured.checked ? '1' : '0');
          if (selectedFile) {
            const compressed = await compressImage(selectedFile, { maxWidth: 700, maxHeight: 700, quality: 0.82, maxBytes: 2 * 1024 * 1024 });
            formData.append('photo', compressed, compressed.name || selectedFile.name);
          } else if (photoState && isValidImagePath(photoState)) {
            formData.append('photo', photoState);
          } else if (removePhoto) {
            formData.append('remove_photo', '1');
          }
          const result = await adminApi(
            isEdit ? `/api/admin/reviews/${review.id}` : '/api/admin/reviews',
            { method: isEdit ? 'PUT' : 'POST', body: formData }
          );
          applyReview(result.review);
          closeModal();
          toast(result.message || (isEdit ? 'রিভিউ আপডেট করা হয়েছে।' : 'রিভিউ যোগ করা হয়েছে।'));
          await refreshNavBadges();
          document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'reviews' } }));
        } catch (error) {
          showFormMessage(form, error?.message || 'রিভিউ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        }
      });
    });
  }

  async function quickUpdate(review, body, button, fallbackMessage) {
    await withButtonLoading(button, 'আপডেট হচ্ছে…', async () => {
      try {
        const result = await adminApi(`/api/admin/reviews/${review.id}`, { method: 'PATCH', body });
        applyReview(result.review);
        toast(result.message || fallbackMessage);
        await refreshNavBadges();
        document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'reviews' } }));
      } catch (error) {
        toast(error?.message || 'রিভিউ আপডেট করা যায়নি।', 'error');
      }
    });
  }

  async function load() {
    root.innerHTML = loadingHtml('রিভিউ লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/reviews');
      reviews = sortReviews(result.reviews);
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'reviews-search') return;
    filters.query = event.target.value;
    filters.page = 1;
    renderList();
  };

  root.onchange = (event) => {
    if (event.target.id === 'reviews-status-filter') filters.status = event.target.value;
    else if (event.target.id === 'reviews-sort') filters.sort = event.target.value;
    else return;
    filters.page = 1;
    renderList();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
      return;
    }
    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      filters.page = Number(pageBtn.dataset.page) || 1;
      renderList();
      return;
    }
    if (event.target.closest('[data-action="add-review"]')) {
      openReviewForm(null);
      return;
    }
    const editBtn = event.target.closest('[data-action="edit-review"]');
    if (editBtn) {
      const review = reviews.find((item) => item.id === Number(editBtn.dataset.id));
      if (review) openReviewForm(review);
      return;
    }
    const toggleBtn = event.target.closest('[data-action="toggle-review"]');
    if (toggleBtn) {
      const review = reviews.find((item) => item.id === Number(toggleBtn.dataset.id));
      if (review) quickUpdate(review, { active: review.active ? 0 : 1 }, toggleBtn, review.active ? 'রিভিউ প্রত্যাখ্যান করা হয়েছে।' : 'রিভিউ অনুমোদন করা হয়েছে।');
      return;
    }
    const featureBtn = event.target.closest('[data-action="feature-review"]');
    if (featureBtn) {
      const review = reviews.find((item) => item.id === Number(featureBtn.dataset.id));
      if (review) quickUpdate(review, { featured: review.featured ? 0 : 1 }, featureBtn, review.featured ? 'ফিচার্ড থেকে সরানো হয়েছে।' : 'ফিচার্ড রিভিউ হিসেবে নির্বাচন করা হয়েছে।');
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete-review"]');
    if (!deleteBtn) return;
    const review = reviews.find((item) => item.id === Number(deleteBtn.dataset.id));
    if (!review) return;
    confirmAction({
      title: 'রিভিউ মুছবেন?',
      message: `${review.name} এর রিভিউটি স্থায়ীভাবে মুছে ফেলা হবে। এটি আর ফিরে পাওয়া যাবে না।`,
      onConfirm: async () => {
        const result = await adminApi(`/api/admin/reviews/${review.id}`, { method: 'DELETE' });
        reviews = reviews.filter((item) => item.id !== review.id);
        renderList();
        toast(result.message || 'রিভিউ মুছে ফেলা হয়েছে।');
        await refreshNavBadges();
      }
    });
  };

  await load();
}

export async function initMessages(root) {
  let messages = [];
  const filters = { query: '', status: 'all', page: 1 };
  const PAGE_SIZE = 8;

  root.innerHTML = loadingHtml('মেসেজ লোড হচ্ছে…');

  function filteredMessages() {
    const query = filters.query.trim().toLowerCase();
    return messages.filter((message) => {
      if (filters.status === 'unread' && message.isRead) return false;
      if (filters.status === 'read' && !message.isRead) return false;
      if (!query) return true;
      return [message.name, message.phone, message.message].join(' ').toLowerCase().includes(query);
    });
  }

  function cardHtml(message) {
    const phoneDigits = String(message.phone || '').replace(/[^\d+]/g, '');
    const waLink = whatsappLink(message.phone, `আসসালামু আলাইকুম ${message.name}, আপনার মেসেজটি আমরা পেয়েছি।`);
    return `
      <article class="message-card${message.isRead ? '' : ' is-unread'}">
        <div class="message-head">
          <div class="message-person">
            <strong>${escapeHtml(message.name)}</strong>
            <a href="tel:${escapeHtml(phoneDigits)}">${escapeHtml(message.phone)}</a>
            ${waLink ? ` · <a href="${escapeHtml(waLink)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : ''}
            <span class="message-date">${escapeHtml(formatDateTime(message.createdAt))}</span>
          </div>
          ${message.isRead ? '<span class="abadge is-muted no-dot">পঠিত</span>' : '<span class="abadge is-warning no-dot">অপাঠা</span>'}
        </div>
        <p class="message-text">${escapeHtml(message.message)}</p>
        <div class="message-actions">
          <button type="button" class="abtn ${message.isRead ? 'abtn-outline' : 'abtn-sage'} abtn-sm" data-action="toggle-message" data-id="${message.id}">${icon(message.isRead ? 'message' : 'check')}${message.isRead ? 'না পড়া করুন' : 'পড়া হয়েছে'}</button>
          <button type="button" class="abtn abtn-danger abtn-sm" data-action="delete-message" data-id="${message.id}">${icon('trash')}মুছুন</button>
        </div>
      </article>`;
  }

  function renderList() {
    const listEl = root.querySelector('#messages-list');
    const countEl = root.querySelector('#messages-count');
    const pager = root.querySelector('#messages-pagination');
    if (!listEl) return;
    const list = filteredMessages();
    const pageData = paginate(list, filters.page, PAGE_SIZE);
    filters.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি মেসেজ`;
    if (!list.length) {
      listEl.innerHTML = emptyState(
        messages.length ? 'মিলে যাওয়া মেসেজ নেই' : 'এখনো কোনো মেসেজ নেই',
        messages.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'গ্রাহক যোগাযোগ ফর্ম পাঠালে এখানে দেখা যাবে।',
        'message'
      );
      if (pager) pager.innerHTML = '';
      return;
    }
    listEl.innerHTML = pageData.items.map(cardHtml).join('');
    if (pager) pager.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'মেসেজ', PAGE_SIZE);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>মেসেজ</h2>
          <p>গ্রাহকদের যোগাযোগের মেসেজগুলো পড়ুন ও ব্যবস্থা নিন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
        </div>
      </div>
      <div class="admin-toolbar">
        <input type="search" class="admin-input" id="messages-search" placeholder="নাম, ফোন বা মেসেজ খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="মেসেজ খুঁজুন">
        <select class="admin-select" id="messages-status-filter" aria-label="পড়ার অবস্থা">${messageStatusOptions(filters.status)}</select>
        <span class="admin-toolbar-count" id="messages-count"></span>
      </div>
      <div class="message-list" id="messages-list"></div>
      <div id="messages-pagination" class="admin-pagination-wrap"></div>`;
    renderList();
  }

  async function toggleMessage(message, button) {
    await withButtonLoading(button, 'আপডেট হচ্ছে…', async () => {
      try {
        const result = await adminApi(`/api/admin/messages/${message.id}`, {
          method: 'PATCH',
          body: { is_read: message.isRead ? '0' : '1' }
        });
        Object.assign(message, result.message);
        toast(result.notice || 'মেসেজ আপডেট করা হয়েছে।');
        await refreshNavBadges();
        renderList();
      } catch (error) {
        toast(error?.message || 'মেসেজ আপডেট করা যায়নি।', 'error');
      }
    });
  }

  async function load() {
    root.innerHTML = loadingHtml('মেসেজ লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/messages');
      messages = result.messages;
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'messages-search') return;
    filters.query = event.target.value;
    filters.page = 1;
    renderList();
  };

  root.onchange = (event) => {
    if (event.target.id !== 'messages-status-filter') return;
    filters.status = event.target.value;
    filters.page = 1;
    renderList();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
      return;
    }
    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      filters.page = Number(pageBtn.dataset.page) || 1;
      renderList();
      return;
    }
    const toggleBtn = event.target.closest('[data-action="toggle-message"]');
    if (toggleBtn) {
      const message = messages.find((item) => item.id === Number(toggleBtn.dataset.id));
      if (message) toggleMessage(message, toggleBtn);
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete-message"]');
    if (!deleteBtn) return;
    const message = messages.find((item) => item.id === Number(deleteBtn.dataset.id));
    if (!message) return;
    confirmAction({
      title: 'মেসেজ মুছবেন?',
      message: `${message.name} এর মেসেজটি স্থায়ীভাবে মুছে ফেলা হবে। এটি আর ফিরে পাওয়া যাবে না।`,
      onConfirm: async () => {
        const result = await adminApi(`/api/admin/messages/${message.id}`, { method: 'DELETE' });
        messages = messages.filter((item) => item.id !== message.id);
        renderList();
        toast(result.message || 'মেসেজ মুছে ফেলা হয়েছে।');
        await refreshNavBadges();
      }
    });
  };

  await load();
}

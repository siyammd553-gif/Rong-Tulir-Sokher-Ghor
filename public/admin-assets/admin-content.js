import {
  adminApi,
  bindImagePreview,
  closeModal,
  confirmAction,
  emptyState,
  formatDateTime,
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
import { escapeHtml, formatDate, initials, starsHtml, toBn, whatsappLink } from '/js/utils.js';

function sortReviews(list) {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || b.id - a.id);
}

function reviewStatusOptions(selected) {
  return `
    <option value="all"${selected === 'all' ? ' selected' : ''}>সব রিভিউ</option>
    <option value="active"${selected === 'active' ? ' selected' : ''}>প্রকাশিত</option>
    <option value="inactive"${selected === 'inactive' ? ' selected' : ''}>প্রকাশের অপেক্ষায়</option>`;
}

function messageStatusOptions(selected) {
  return `
    <option value="all"${selected === 'all' ? ' selected' : ''}>সব মেসেজ</option>
    <option value="unread"${selected === 'unread' ? ' selected' : ''}>অপাঠা</option>
    <option value="read"${selected === 'read' ? ' selected' : ''}>পঠিত</option>`;
}

function imagePreviewHtml(existing) {
  return `
    <div class="image-preview" data-image-preview${existing ? '' : ' hidden'}>
      <img src="${existing ? escapeHtml(existing) : ''}" alt="${existing ? 'বর্তমান ছবি' : 'ছবির প্রিভিউ'}"${existing ? '' : ' hidden'}>
      <span data-preview-label>${existing ? 'বর্তমান ছবি' : ''}</span>
    </div>`;
}

function reviewAvatarHtml(review) {
  if (review.photo) {
    return `<img src="${escapeHtml(review.photo)}" alt="" loading="lazy">`;
  }
  return escapeHtml(initials(review.name));
}

export async function initReviews(root) {
  let reviews = [];
  const filters = { query: '', status: 'all' };

  root.innerHTML = loadingHtml('রিভিউ লোড হচ্ছে…');

  function filteredReviews() {
    const query = filters.query.trim().toLowerCase();
    return reviews.filter((review) => {
      if (filters.status === 'active' && !review.active) return false;
      if (filters.status === 'inactive' && review.active) return false;
      if (!query) return true;
      return [review.name, review.text, review.productName].join(' ').toLowerCase().includes(query);
    });
  }

  function cardHtml(review) {
    return `
      <article class="review-admin-card${review.active ? '' : ' is-inactive'}">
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
          <span class="abadge is-muted no-dot">ক্রম ${toBn(review.sortOrder)}</span>
        </div>
        <div class="review-admin-actions">
          <button type="button" class="abtn abtn-outline abtn-sm" data-action="edit-review" data-id="${review.id}">${icon('edit')}সম্পাদনা</button>
          <button type="button" class="abtn ${review.active ? 'abtn-sage' : 'abtn-outline'} abtn-sm" data-action="toggle-review" data-id="${review.id}">${icon(review.active ? 'x' : 'check')}${review.active ? 'অপ্রকাশ করুন' : 'প্রকাশ করুন'}</button>
          <button type="button" class="abtn abtn-danger abtn-sm" data-action="delete-review" data-id="${review.id}">${icon('trash')}মুছুন</button>
        </div>
      </article>`;
  }

  function renderList() {
    const listEl = root.querySelector('#reviews-list');
    const countEl = root.querySelector('#reviews-count');
    if (!listEl) return;
    const list = filteredReviews();
    if (countEl) countEl.textContent = `${toBn(list.length)} টি রিভিউ`;
    if (!list.length) {
      listEl.className = '';
      listEl.innerHTML = emptyState(
        reviews.length ? 'মিলে যাওয়া রিভিউ নেই' : 'এখনো কোনো রিভিউ নেই',
        reviews.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'নতুন রিভিউ যোগ করলে এখানে দেখা যাবে।',
        'star'
      );
      return;
    }
    listEl.className = 'review-admin-grid';
    listEl.innerHTML = list.map(cardHtml).join('');
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>রিভিউ ব্যবস্থাপনা</h2>
          <p>গ্রাহকের রিভিউ যাচাই করুন, প্রকাশ করুন বা নতুন রিভিউ যোগ করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
          <button type="button" class="abtn abtn-primary" data-action="add-review">${icon('plus')}নতুন রিভিউ</button>
        </div>
      </div>
      <div class="admin-toolbar">
        <input type="search" class="admin-input" id="reviews-search" placeholder="নাম, রিভিউ বা পণ্য খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="রিভিউ খুঁজুন">
        <select class="admin-select" id="reviews-status-filter" aria-label="প্রকাশনার অবস্থা">${reviewStatusOptions(filters.status)}</select>
        <span class="admin-toolbar-count" id="reviews-count"></span>
      </div>
      <div id="reviews-list"></div>`;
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
    const existingPhoto = review?.photo || '';
    const ratingOptions = [5, 4, 3, 2, 1].map((value) => {
      const label = `${toBn(value)} স্টার${value === 5 ? ' (দুর্দান্ত)' : value === 4 ? ' (খুব ভালো)' : value === 3 ? ' (ভালো)' : value === 2 ? ' (মোটামুটি)' : ' (খারাপ)'}`;
      return `<option value="${value}"${(review?.rating ?? 5) === value ? ' selected' : ''}>${label}</option>`;
    }).join('');

    const container = openModal({
      title: isEdit ? 'রিভিউ সম্পাদনা' : 'নতুন রিভিউ',
      html: `
        <form id="review-form">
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
              <span>ছবি <small>ঐচ্ছিক, সর্বোচ্চ ৪ মেগাবাইট</small></span>
              <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/gif">
            </label>
            <div class="span-2">${imagePreviewHtml(existingPhoto)}</div>
            ${existingPhoto ? `
              <div class="span-2">
                <label class="acheck"><input type="checkbox" name="remove_photo" value="1"> বর্তমান ছবি সরিয়ে ফেলুন</label>
              </div>` : ''}
            <div class="span-2">
              <label class="acheck"><input type="checkbox" name="active"${review ? (review.active ? ' checked' : '') : ' checked'}> ওয়েবসাইটে রিভিউটি প্রকাশ করুন</label>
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
    form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    setModalCleanup(bindImagePreview(form, { inputName: 'photo', existing: existingPhoto }));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const formData = new FormData(form);
          const file = form.elements.photo.files?.[0];
          if (file) {
            const compressed = await compressImage(file, { maxWidth: 700, maxHeight: 700, quality: 0.82, maxBytes: 2 * 1024 * 1024 });
            formData.set('photo', compressed, compressed.name);
          } else {
            formData.delete('photo');
          }
          if (form.elements.remove_photo?.checked) formData.set('remove_photo', '1');
          else formData.delete('remove_photo');
          formData.set('active', form.elements.active.checked ? '1' : '0');

          const result = await adminApi(
            isEdit ? `/api/admin/reviews/${review.id}` : '/api/admin/reviews',
            { method: isEdit ? 'PUT' : 'POST', body: formData }
          );
          applyReview(result.review);
          closeModal();
          toast(result.message || (isEdit ? 'রিভিউ আপডেট করা হয়েছে।' : 'রিভিউ যোগ করা হয়েছে।'));
          await refreshNavBadges();
        } catch (error) {
          showFormMessage(form, error?.message || 'রিভিউ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        }
      });
    });
  }

  async function toggleReview(review, button) {
    await withButtonLoading(button, 'আপডেট হচ্ছে…', async () => {
      try {
        const formData = new FormData();
        formData.append('name', review.name);
        formData.append('rating', String(review.rating));
        formData.append('text', review.text);
        formData.append('product_name', review.productName || '');
        formData.append('sort_order', String(review.sortOrder));
        formData.append('active', review.active ? '0' : '1');
        const result = await adminApi(`/api/admin/reviews/${review.id}`, { method: 'PUT', body: formData });
        applyReview(result.review);
        toast(result.message || (result.review.active ? 'রিভিউ প্রকাশ করা হয়েছে।' : 'রিভিউ অপ্রকাশ করা হয়েছে।'));
        await refreshNavBadges();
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
    renderList();
  };

  root.onchange = (event) => {
    if (event.target.id !== 'reviews-status-filter') return;
    filters.status = event.target.value;
    renderList();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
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
      if (review) toggleReview(review, toggleBtn);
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
  const filters = { query: '', status: 'all' };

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
    if (!listEl) return;
    const list = filteredMessages();
    if (countEl) countEl.textContent = `${toBn(list.length)} টি মেসেজ`;
    if (!list.length) {
      listEl.innerHTML = emptyState(
        messages.length ? 'মিলে যাওয়া মেসেজ নেই' : 'এখনো কোনো মেসেজ নেই',
        messages.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'গ্রাহক যোগাযোগ ফর্ম পাঠালে এখানে দেখা যাবে।',
        'message'
      );
      return;
    }
    listEl.innerHTML = list.map(cardHtml).join('');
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
      <div class="message-list" id="messages-list"></div>`;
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
    renderList();
  };

  root.onchange = (event) => {
    if (event.target.id !== 'messages-status-filter') return;
    filters.status = event.target.value;
    renderList();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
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

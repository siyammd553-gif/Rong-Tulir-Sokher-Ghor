import {
  adminApi,
  closeModal,
  confirmAction,
  copyText,
  debounce,
  emptyState,
  formatDateTime,
  icon,
  loadingHtml,
  openModal,
  paginationHtml,
  refreshNavBadges,
  toast,
  toBn,
  uploadMediaFiles,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { compressImage } from '/js/image.js';
import { escapeHtml } from '/js/utils.js';

const PAGE_SIZE = 24;

function formatBytes(bytes) {
  const size = Number(bytes) || 0;
  if (!size) return '—';
  if (size < 1024) return `${toBn(size)} B`;
  if (size < 1024 * 1024) return `${toBn((size / 1024).toFixed(1))} KB`;
  return `${toBn((size / (1024 * 1024)).toFixed(2))} MB`;
}

function formatDimensions(item) {
  if (!item.width || !item.height) return 'অজানা মাপ';
  return `${toBn(item.width)}×${toBn(item.height)} px`;
}

function absoluteUrl(path) {
  try {
    return new URL(path, window.location.origin).href;
  } catch {
    return path;
  }
}

export async function initMedia(root) {
  let items = [];
  let total = 0;
  let pages = 1;
  const filters = {
    query: '',
    sort: 'newest',
    page: 1
  };
  let requestId = 0;

  root.innerHTML = loadingHtml('মিডিয়া লাইব্রেরি লোড হচ্ছে…');

  function sortOptions() {
    return `
      <option value="newest"${filters.sort === 'newest' ? ' selected' : ''}>নতুন আগে</option>
      <option value="oldest"${filters.sort === 'oldest' ? ' selected' : ''}>পুরনো আগে</option>
      <option value="name"${filters.sort === 'name' ? ' selected' : ''}>নাম অনুযায়ী</option>
      <option value="size"${filters.sort === 'size' ? ' selected' : ''}>বড় ফাইল আগে</option>`;
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>মিডিয়া লাইব্রেরি</h2>
          <p>সব ছবি এক জায়গায় দেখুন, নতুন ছবি আপলোড করুন, লিংক কপি করুন ও অব্যবহৃত ছবি মুছে ফেলুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
          <button type="button" class="abtn abtn-primary" data-action="upload-media" id="media-upload-btn">${icon('upload')}ছবি আপলোড</button>
          <input type="file" id="media-upload-input" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden>
        </div>
      </div>
      <div class="admin-toolbar admin-toolbar-multi">
        <input type="search" class="admin-input" id="media-search" placeholder="ছবির নাম বা পাথ খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="মিডিয়া খুঁজুন">
        <select class="admin-select" id="media-sort" aria-label="সাজানোর ক্রম">${sortOptions()}</select>
        <span class="admin-toolbar-count" id="media-count"></span>
      </div>
      <div class="media-grid-wrap" id="media-grid"></div>
      <div id="media-pagination" class="admin-pagination-wrap"></div>`;
  }

  function renderGrid() {
    const grid = root.querySelector('#media-grid');
    const countEl = root.querySelector('#media-count');
    const pager = root.querySelector('#media-pagination');
    if (!grid) return;
    if (countEl) countEl.textContent = `${toBn(total)} টি ছবি`;
    if (!items.length) {
      grid.innerHTML = emptyState(
        filters.query ? 'মিলে যাওয়া ছবি নেই' : 'মিডিয়া লাইব্রেরি খালি',
        filters.query ? 'অন্য নাম বা পাথ দিয়ে খুঁজে দেখুন।' : 'উপরের “ছবি আপলোড” বাটন দিয়ে নতুন ছবি যোগ করুন।',
        'image'
      );
      if (pager) pager.innerHTML = '';
      return;
    }
    grid.innerHTML = `<div class="media-grid">${items.map((item) => `
      <article class="media-card">
        <button type="button" class="media-thumb" data-action="view-media" data-id="${item.id}" aria-label="${escapeHtml(item.originalName)} বড় করে দেখুন">
          <img src="${escapeHtml(item.path)}" alt="${escapeHtml(item.originalName)}" loading="lazy">
        </button>
        <div class="media-card-body">
          <strong class="media-name" title="${escapeHtml(item.originalName)}">${escapeHtml(item.originalName)}</strong>
          <span class="media-meta">${formatDimensions(item)} • ${formatBytes(item.size)}</span>
          <div class="media-tags">
            ${item.isBuiltin ? '<span class="abadge is-muted no-dot">বিল্ট-ইন</span>' : '<span class="abadge is-info no-dot">আপলোড</span>'}
            ${item.inUse ? '<span class="abadge is-success no-dot">ব্যবহৃত</span>' : '<span class="abadge is-warning no-dot">অব্যবহৃত</span>'}
          </div>
          <div class="media-actions">
            <button type="button" class="abtn abtn-ghost abtn-sm" data-action="view-media" data-id="${item.id}" title="দেখুন" aria-label="ছবি দেখুন">${icon('eye')}</button>
            <button type="button" class="abtn abtn-outline abtn-sm" data-action="copy-media" data-path="${escapeHtml(item.path)}" title="লিংক কপি করুন" aria-label="ছবির লিংক কপি করুন">${icon('copy')}কপি</button>
            <button type="button" class="abtn abtn-danger abtn-sm" data-action="delete-media" data-id="${item.id}"${item.isBuiltin || item.inUse ? ' disabled' : ''} title="${item.isBuiltin ? 'সাইটের বিল্ট-ইন ছবি মোছা যায় না' : item.inUse ? 'ব্যবহৃত ছবি মোছা যায় না' : 'ছবি মুছুন'}" aria-label="ছবি মুছুন">${icon('trash')}</button>
          </div>
        </div>
      </article>`).join('')}</div>`;
    if (pager) pager.innerHTML = paginationHtml(filters.page, pages, total, 'ছবি', PAGE_SIZE);
  }

  async function loadItems() {
    const grid = root.querySelector('#media-grid');
    if (!grid) return;
    const currentRequest = ++requestId;
    grid.innerHTML = loadingHtml('মিডিয়া লোড হচ্ছে…');
    const pager = root.querySelector('#media-pagination');
    if (pager) pager.innerHTML = '';
    try {
      const params = new URLSearchParams({ page: String(filters.page), limit: String(PAGE_SIZE), sort: filters.sort });
      if (filters.query.trim()) params.set('search', filters.query.trim());
      const result = await adminApi(`/api/admin/media?${params.toString()}`);
      if (currentRequest !== requestId) return;
      items = result.items || [];
      total = Number(result.total) || 0;
      pages = Number(result.pages) || 1;
      filters.page = Number(result.page) || 1;
      renderGrid();
    } catch (error) {
      if (currentRequest !== requestId) return;
      grid.innerHTML = `<div class="admin-error">${icon('alert')}<h3>মিডিয়া লোড করা যায়নি</h3><p>${escapeHtml(error?.message || 'আবার চেষ্টা করুন।')}</p><button type="button" class="abtn abtn-outline" data-action="retry-media">${icon('refresh')}আবার চেষ্টা করুন</button></div>`;
    }
  }

  const debouncedSearch = debounce(() => {
    filters.page = 1;
    loadItems();
  }, 280);

  async function uploadSelectedFiles(fileList, button) {
    let files = Array.from(fileList || []);
    if (!files.length) return;
    if (files.length > 8) {
      toast('একবারে সর্বোচ্চ ৮টি ছবি আপলোড করা যাবে। প্রথম ৮টি আপলোড করা হচ্ছে।', 'error');
      files = files.slice(0, 8);
    }
    await withButtonLoading(button, 'আপলোড হচ্ছে…', async () => {
      try {
        const prepared = [];
        for (const file of files) {
          try {
            prepared.push(await compressImage(file, { maxWidth: 1800, maxHeight: 1800, quality: 0.86, maxBytes: 4 * 1024 * 1024 }));
          } catch (error) {
            throw new Error(`${file.name}: ${error?.message || 'ছবিটি প্রস্তুত করা যায়নি।'}`);
          }
        }
        const result = await uploadMediaFiles(prepared);
        toast(result.message || `${toBn(prepared.length)}টি ছবি আপলোড হয়েছে।`);
        filters.page = 1;
        await loadItems();
        await refreshNavBadges();
        document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'media' } }));
      } catch (error) {
        toast(error?.message || 'ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।', 'error');
      }
    });
  }

  function openMediaDetail(item) {
    const container = openModal({
      title: 'ছবির বিস্তারিত',
      wide: true,
      html: `
        <div class="media-detail">
          <div class="media-detail-preview">
            <img src="${escapeHtml(item.path)}" alt="${escapeHtml(item.originalName)}">
          </div>
          <dl class="media-detail-list">
            <div><dt>ফাইলের নাম</dt><dd>${escapeHtml(item.originalName)}</dd></div>
            <div><dt>পাথ</dt><dd><code>${escapeHtml(item.path)}</code></dd></div>
            <div><dt>মাপ</dt><dd>${formatDimensions(item)}</dd></div>
            <div><dt>ফাইলের আকার</dt><dd>${formatBytes(item.size)}</dd></div>
            <div><dt>ফরম্যাট</dt><dd>${escapeHtml(item.mime || '—')}</dd></div>
            <div><dt>উৎস</dt><dd>${item.isBuiltin ? 'সাইটের বিল্ট-ইন ছবি' : 'অ্যাডমিন আপলোড'}</dd></div>
            <div><dt>অবস্থা</dt><dd>${item.inUse ? 'কোনো পণ্য, ব্যানার, রিভিউ বা সেটিংসে ব্যবহৃত হচ্ছে' : 'বর্তমানে অব্যবহৃত'}</dd></div>
            <div><dt>যোগ হয়েছে</dt><dd>${escapeHtml(formatDateTime(item.createdAt))}</dd></div>
          </dl>
          <div class="aform-actions">
            <button type="button" class="abtn abtn-outline" data-modal-close>বন্ধ করুন</button>
            <button type="button" class="abtn abtn-primary" data-modal-copy>${icon('copy')}লিংক কপি করুন</button>
          </div>
        </div>`
    });
    if (!container) return;
    container.querySelector('[data-modal-close]')?.addEventListener('click', closeModal);
    container.querySelector('[data-modal-copy]')?.addEventListener('click', async () => {
      const url = absoluteUrl(item.path);
      const ok = await copyText(url);
      toast(ok ? 'ছবির লিংক কপি করা হয়েছে।' : 'লিংক কপি করা যায়নি। ম্যানুয়ালি কপি করুন।', ok ? 'success' : 'error');
    });
  }

  renderShell();
  await loadItems();

  root.oninput = (event) => {
    if (event.target.id !== 'media-search') return;
    filters.query = event.target.value;
    debouncedSearch();
  };

  root.onchange = async (event) => {
    if (event.target.id === 'media-sort') {
      filters.sort = event.target.value;
      filters.page = 1;
      await loadItems();
      return;
    }
    if (event.target.id === 'media-upload-input') {
      const input = event.target;
      const files = input.files;
      const button = root.querySelector('#media-upload-btn');
      const copied = Array.from(files || []);
      input.value = '';
      if (copied.length) await uploadSelectedFiles(copied, button);
    }
  };

  root.onclick = async (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      await loadItems();
      return;
    }
    if (event.target.closest('[data-action="retry-media"]')) {
      await loadItems();
      return;
    }
    if (event.target.closest('[data-action="upload-media"]')) {
      root.querySelector('#media-upload-input')?.click();
      return;
    }
    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      filters.page = Number(pageBtn.dataset.page) || 1;
      await loadItems();
      return;
    }
    const viewBtn = event.target.closest('[data-action="view-media"]');
    if (viewBtn) {
      const item = items.find((entry) => entry.id === Number(viewBtn.dataset.id));
      if (item) openMediaDetail(item);
      return;
    }
    const copyBtn = event.target.closest('[data-action="copy-media"]');
    if (copyBtn) {
      const path = copyBtn.dataset.path;
      const ok = await copyText(absoluteUrl(path));
      toast(ok ? 'ছবির লিংক কপি করা হয়েছে।' : 'লিংক কপি করা যায়নি। ম্যানুয়ালি কপি করুন।', ok ? 'success' : 'error');
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete-media"]');
    if (!deleteBtn || deleteBtn.disabled) return;
    const item = items.find((entry) => entry.id === Number(deleteBtn.dataset.id));
    if (!item) return;
    confirmAction({
      title: 'ছবি মুছে ফেলবেন?',
      message: `${item.originalName || item.path} স্থায়ীভাবে মুছে ফেলা হবে। এটি কোনো পণ্য, ব্যানার, রিভিউ বা সেটিংসে ব্যবহৃত না থাকলেই কেবল মুছে ফেলা যাবে।`,
      onConfirm: async () => {
        const result = await adminApi(`/api/admin/media/${item.id}`, { method: 'DELETE' });
        toast(result.message || 'ছবিটি মুছে ফেলা হয়েছে।');
        if (items.length === 1 && filters.page > 1) filters.page -= 1;
        await loadItems();
        await refreshNavBadges();
        document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'media' } }));
      }
    });
  };
}

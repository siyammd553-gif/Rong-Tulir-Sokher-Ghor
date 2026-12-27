import {
  adminApi,
  emptyState,
  formatDateTime,
  icon,
  loadingHtml,
  paginate,
  paginationHtml,
  renderError,
  toBn
} from '/admin-assets/admin-core.js';
import { escapeHtml } from '/js/utils.js';

const PAGE_SIZE = 12;

const ACTION_META = {
  create: { label: 'তৈরি', tone: 'success' },
  update: { label: 'আপডেট', tone: 'info' },
  delete: { label: 'মুছে ফেলা', tone: 'danger' },
  upload: { label: 'আপলোড', tone: 'info' },
  login: { label: 'লগইন', tone: 'success' },
  logout: { label: 'লগআউট', tone: 'muted' },
  reorder: { label: 'ক্রম পরিবর্তন', tone: 'warning' }
};

const ENTITY_LABELS = {
  auth: 'লগইন / সেশন',
  product: 'পণ্য',
  category: 'ক্যাটাগরি',
  banner: 'ব্যানার',
  review: 'রিভিউ',
  order: 'অর্ডার',
  custom_order: 'কাস্টম অর্ডার',
  media: 'মিডিয়া',
  settings: 'সেটিংস'
};

function actionBadge(action) {
  const meta = ACTION_META[action] || { label: action || 'অন্যান্য', tone: 'muted' };
  return `<span class="abadge is-${meta.tone} no-dot">${escapeHtml(meta.label)}</span>`;
}

function entityLabel(entity) {
  return ENTITY_LABELS[entity] || entity || '—';
}

export async function initActivityLogs(root) {
  let logs = [];
  const filters = { query: '', entity: 'all', action: 'all', sort: 'newest', page: 1 };

  root.innerHTML = loadingHtml('অ্যাক্টিভিটি লগ লোড হচ্ছে…');

  function filteredLogs() {
    const query = filters.query.trim().toLowerCase();
    const list = logs.filter((log) => {
      if (filters.entity !== 'all' && log.entityType !== filters.entity) return false;
      if (filters.action !== 'all' && log.action !== filters.action) return false;
      if (!query) return true;
      return [log.adminName, log.details, log.action, log.entityType, log.entityId].join(' ').toLowerCase().includes(query);
    });
    return list.sort((a, b) => {
      if (filters.sort === 'oldest') return String(a.createdAt).localeCompare(String(b.createdAt)) || a.id - b.id;
      return String(b.createdAt).localeCompare(String(a.createdAt)) || b.id - a.id;
    });
  }

  function tableRowHtml(log) {
    return `
      <tr>
        <td class="logs-time" data-label="সময়">${escapeHtml(formatDateTime(log.createdAt))}</td>
        <td data-label="অ্যাডমিন"><strong>${escapeHtml(log.adminName || 'Admin')}</strong></td>
        <td data-label="কাজ">${actionBadge(log.action)}</td>
        <td data-label="ধরন">${escapeHtml(entityLabel(log.entityType))}${log.entityId ? `<small class="logs-entity-id">#${escapeHtml(String(log.entityId))}</small>` : ''}</td>
        <td data-label="বিবরণ" class="logs-details">${escapeHtml(log.details || '—')}</td>
      </tr>`;
  }

  function renderList() {
    const listEl = root.querySelector('#logs-list');
    const countEl = root.querySelector('#logs-count');
    const pager = root.querySelector('#logs-pagination');
    if (!listEl) return;
    const list = filteredLogs();
    const pageData = paginate(list, filters.page, PAGE_SIZE);
    filters.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি লগ`;
    if (!list.length) {
      listEl.innerHTML = emptyState(
        logs.length ? 'মিলে যাওয়া লগ নেই' : 'এখনো কোনো অ্যাক্টিভিটি নেই',
        logs.length ? 'খোঁজ, কাজ বা ধরন পরিবর্তন করে দেখুন।' : 'অ্যাডমিন প্যানেলে কোনো কাজ করলে তার লগ এখানে দেখা যাবে।',
        'clock'
      );
      if (pager) pager.innerHTML = '';
      return;
    }
    listEl.innerHTML = `
      <div class="admin-card logs-card">
        <div class="admin-table-wrap">
          <table class="admin-table logs-table">
            <thead>
              <tr>
                <th>সময়</th>
                <th>অ্যাডমিন</th>
                <th>কাজ</th>
                <th>ধরন</th>
                <th>বিবরণ</th>
              </tr>
            </thead>
            <tbody>${pageData.items.map(tableRowHtml).join('')}</tbody>
          </table>
        </div>
      </div>`;
    if (pager) pager.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'লগ', PAGE_SIZE);
  }

  function renderShell() {
    const entityOptions = [
      ['all', 'সব ধরন'],
      ['auth', 'লগইন / সেশন'],
      ['product', 'পণ্য'],
      ['category', 'ক্যাটাগরি'],
      ['banner', 'ব্যানার'],
      ['review', 'রিভিউ'],
      ['order', 'অর্ডার'],
      ['custom_order', 'কাস্টম অর্ডার'],
      ['media', 'মিডিয়া'],
      ['settings', 'সেটিংস']
    ].map(([value, label]) => `<option value="${value}"${filters.entity === value ? ' selected' : ''}>${label}</option>`).join('');
    const actionOptions = [
      ['all', 'সব কাজ'],
      ['create', 'তৈরি'],
      ['update', 'আপডেট'],
      ['delete', 'মুছে ফেলা'],
      ['upload', 'আপলোড'],
      ['reorder', 'ক্রম পরিবর্তন'],
      ['login', 'লগইন'],
      ['logout', 'লগআউট']
    ].map(([value, label]) => `<option value="${value}"${filters.action === value ? ' selected' : ''}>${label}</option>`).join('');
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>অ্যাক্টিভিটি লগ</h2>
          <p>অ্যাডমিন প্যানেলে কে, কখন, কী কাজ করেছে তার সম্পূর্ণ ইতিহাস দেখুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
        </div>
      </div>
      <div class="admin-toolbar admin-toolbar-multi">
        <input type="search" class="admin-input" id="logs-search" placeholder="অ্যাডমিন, বিবরণ বা কাজ খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="লগ খুঁজুন">
        <select class="admin-select" id="logs-entity-filter" aria-label="ধরন">${entityOptions}</select>
        <select class="admin-select" id="logs-action-filter" aria-label="কাজ">${actionOptions}</select>
        <select class="admin-select" id="logs-sort" aria-label="সাজানোর ক্রম">
          <option value="newest"${filters.sort === 'newest' ? ' selected' : ''}>নতুন আগে</option>
          <option value="oldest"${filters.sort === 'oldest' ? ' selected' : ''}>পুরনো আগে</option>
        </select>
        <span class="admin-toolbar-count" id="logs-count"></span>
      </div>
      <div id="logs-list"></div>
      <div id="logs-pagination" class="admin-pagination-wrap"></div>`;
    renderList();
  }

  async function load() {
    root.innerHTML = loadingHtml('অ্যাক্টিভিটি লগ লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/activity-logs');
      logs = result.logs || [];
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'logs-search') return;
    filters.query = event.target.value;
    filters.page = 1;
    renderList();
  };

  root.onchange = (event) => {
    const id = event.target.id;
    if (id === 'logs-entity-filter') filters.entity = event.target.value;
    else if (id === 'logs-action-filter') filters.action = event.target.value;
    else if (id === 'logs-sort') filters.sort = event.target.value;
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
    }
  };

  await load();
}

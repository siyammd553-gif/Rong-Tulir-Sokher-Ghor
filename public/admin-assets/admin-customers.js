import {
  adminApi,
  closeModal,
  emptyState,
  formatDateTime,
  icon,
  loadingHtml,
  openModal,
  paginate,
  paginationHtml,
  renderError,
  statusBadge,
  toBn
} from '/admin-assets/admin-core.js';
import { escapeHtml, formatTaka, paymentLabel, whatsappLink } from '/js/utils.js';

function customerRowsHtml(customers) {
  return customers.map((customer) => {
    const waLink = whatsappLink(customer.phone, `আসসালামু আলাইকুম ${customer.name}, রং তুলির শখের ঘর থেকে যোগাযোগ করছি।`);
    return `
      <tr>
        <td>
          <strong>${escapeHtml(customer.name)}</strong>
          <span class="cell-sub">${escapeHtml(customer.phone)}</span>
        </td>
        <td>${toBn(customer.totalOrders)} টি</td>
        <td class="cell-price">${formatTaka(customer.totalSpent)}</td>
        <td class="cell-nowrap">${escapeHtml(formatDateTime(customer.lastOrderAt))}</td>
        <td class="cell-address"><span>${escapeHtml(customer.address || '—')}</span></td>
        <td>
          <div class="cell-actions">
            <button type="button" class="abtn abtn-outline abtn-sm" data-action="view-customer" data-key="${escapeHtml(customer.key)}">${icon('eye')}ইতিহাস</button>
            ${waLink ? `<a class="abtn abtn-whatsapp abtn-sm" href="${escapeHtml(waLink)}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}WhatsApp</a>` : ''}
          </div>
        </td>
      </tr>`;
  }).join('');
}

function openCustomerHistory(customer) {
  const waLink = whatsappLink(customer.phone, `আসসালামু আলাইকুম ${customer.name}, রং তুলির শখের ঘর থেকে যোগাযোগ করছি।`);
  const ordersHtml = customer.orders.length
    ? customer.orders.map((order) => `
        <article class="customer-order-card">
          <div class="customer-order-head">
            <div>
              <strong>${escapeHtml(order.orderCode)}</strong>
              <small>${escapeHtml(formatDateTime(order.createdAt))}</small>
            </div>
            <div class="customer-order-badges">${statusBadge('order', order.status)}${statusBadge('payment', order.paymentStatus)}</div>
          </div>
          <ul class="customer-order-items">
            ${order.items.map((item) => `<li><span>${escapeHtml(item.name)} × ${toBn(item.qty)}</span><b>${formatTaka(item.lineTotal)}</b></li>`).join('')}
          </ul>
          <div class="customer-order-foot">
            <span>${escapeHtml(paymentLabel(order.paymentMethod))} • ডেলিভারি: ${order.deliveryFee ? formatTaka(order.deliveryFee) : 'ফ্রি'}</span>
            <strong>${formatTaka(order.total)}</strong>
          </div>
        </article>`).join('')
    : `<p class="admin-muted">কোনো অর্ডার পাওয়া যায়নি।</p>`;

  const body = openModal({
    title: `${customer.name} — অর্ডার ইতিহাস`,
    wide: true,
    html: `
      <div class="customer-profile">
        <div>
          <p><strong>ফোন:</strong> ${escapeHtml(customer.phone)}</p>
          <p><strong>ঠিকানা:</strong> ${escapeHtml(customer.address || '—')}</p>
          <p><strong>মোট অর্ডার:</strong> ${toBn(customer.totalOrders)} টি • <strong>মোট ক্রয়:</strong> ${formatTaka(customer.totalSpent)}</p>
        </div>
        <div class="customer-profile-actions">
          ${waLink ? `<a class="abtn abtn-whatsapp abtn-sm" href="${escapeHtml(waLink)}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}WhatsApp</a>` : ''}
          <button type="button" class="abtn abtn-outline abtn-sm" data-close-customer-modal>বন্ধ করুন</button>
        </div>
      </div>
      <div class="customer-orders">${ordersHtml}</div>`
  });
  body?.querySelector('[data-close-customer-modal]')?.addEventListener('click', closeModal);
}

export async function initCustomers(root) {
  let customers = [];
  const filters = { query: '', type: 'all', sort: 'recent', page: 1 };
  const PAGE_SIZE = 10;

  root.innerHTML = loadingHtml('কাস্টমার লোড হচ্ছে…');

  function filteredCustomers() {
    const query = filters.query.trim().toLowerCase();
    const queryDigits = query.replace(/\D/g, '');
    const list = customers.filter((customer) => {
      if (filters.type === 'repeat' && customer.totalOrders <= 1) return false;
      if (filters.type === 'single' && customer.totalOrders !== 1) return false;
      if (!query) return true;
      const phoneDigits = String(customer.phone || '').replace(/\D/g, '');
      return customer.name.toLowerCase().includes(query)
        || customer.phone.toLowerCase().includes(query)
        || (queryDigits && phoneDigits.includes(queryDigits));
    });
    const sorters = {
      recent: (a, b) => String(b.lastOrderAt).localeCompare(String(a.lastOrderAt)),
      orders: (a, b) => b.totalOrders - a.totalOrders || String(b.lastOrderAt).localeCompare(String(a.lastOrderAt)),
      spent: (a, b) => b.totalSpent - a.totalSpent
    };
    return list.sort(sorters[filters.sort] || sorters.recent);
  }

  function renderTable() {
    const wrap = root.querySelector('#customers-table');
    const countEl = root.querySelector('#customers-count');
    const pager = root.querySelector('#customers-pagination');
    if (!wrap) return;
    const list = filteredCustomers();
    const pageData = paginate(list, filters.page, PAGE_SIZE);
    filters.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} জন কাস্টমার`;
    if (!list.length) {
      wrap.innerHTML = emptyState(
        customers.length ? 'মিলে যাওয়া কাস্টমার নেই' : 'এখনো কোনো কাস্টমার নেই',
        customers.length ? 'খোঁজ বা ফিল্টার পরিবর্তন করে দেখুন।' : 'কোনো অর্ডার এলে কাস্টমার এখানে যুক্ত হবেন।',
        'users'
      );
      if (pager) pager.innerHTML = '';
      return;
    }
    wrap.innerHTML = `
      <table class="admin-table">
        <thead><tr><th>কাস্টমার</th><th>মোট অর্ডার</th><th>মোট ক্রয়</th><th>সর্বশেষ অর্ডার</th><th>ঠিকানা</th><th></th></tr></thead>
        <tbody>${customerRowsHtml(pageData.items)}</tbody>
      </table>`;
    if (pager) pager.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'কাস্টমার', PAGE_SIZE);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>কাস্টমার</h2>
          <p>অর্ডার করা গ্রাহকদের তালিকা, মোট ক্রয় ও অর্ডার ইতিহাস দেখুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
        </div>
      </div>
      <div class="admin-toolbar admin-toolbar-multi">
        <input type="search" class="admin-input" id="customers-search" placeholder="নাম বা ফোন নম্বর খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="কাস্টমার খুঁজুন">
        <select class="admin-select" id="customers-type" aria-label="কাস্টমারের ধরন">
          <option value="all"${filters.type === 'all' ? ' selected' : ''}>সব কাস্টমার</option>
          <option value="repeat"${filters.type === 'repeat' ? ' selected' : ''}>একাধিক অর্ডার</option>
          <option value="single"${filters.type === 'single' ? ' selected' : ''}>একটি অর্ডার</option>
        </select>
        <select class="admin-select" id="customers-sort" aria-label="সাজানোর ক্রম">
          <option value="recent"${filters.sort === 'recent' ? ' selected' : ''}>সর্বশেষ অর্ডার আগে</option>
          <option value="orders"${filters.sort === 'orders' ? ' selected' : ''}>বেশি অর্ডার আগে</option>
          <option value="spent"${filters.sort === 'spent' ? ' selected' : ''}>বেশি ক্রয় আগে</option>
        </select>
        <span class="admin-toolbar-count" id="customers-count"></span>
      </div>
      <div class="admin-card">
        <div class="admin-table-wrap" id="customers-table"></div>
        <div id="customers-pagination" class="admin-pagination-wrap"></div>
      </div>`;
    renderTable();
  }

  async function load() {
    root.innerHTML = loadingHtml('কাস্টমার লোড হচ্ছে…');
    try {
      const data = await adminApi('/api/admin/customers');
      customers = data.customers || [];
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'customers-search') return;
    filters.query = event.target.value;
    filters.page = 1;
    renderTable();
  };

  root.onchange = (event) => {
    if (event.target.id === 'customers-type') filters.type = event.target.value;
    else if (event.target.id === 'customers-sort') filters.sort = event.target.value;
    else return;
    filters.page = 1;
    renderTable();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) return load();
    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      filters.page = Number(pageBtn.dataset.page) || 1;
      renderTable();
      return;
    }
    const viewBtn = event.target.closest('[data-action="view-customer"]');
    if (viewBtn) {
      const customer = customers.find((item) => item.key === viewBtn.dataset.key);
      if (customer) openCustomerHistory(customer);
    }
  };

  await load();
}

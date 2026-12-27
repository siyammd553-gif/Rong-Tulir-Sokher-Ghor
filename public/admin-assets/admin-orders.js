import {
  ORDER_STATUS,
  PAYMENT_STATUS,
  CUSTOM_STATUS,
  adminApi,
  closeModal,
  confirmAction,
  emptyState,
  formatDateTime,
  icon,
  loadingHtml,
  openModal,
  paginate,
  paginationHtml,
  refreshNavBadges,
  renderError,
  showFormMessage,
  statusBadge,
  statusOptions,
  toast,
  toBn,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { escapeHtml, formatTaka, paymentLabel, whatsappLink } from '/js/utils.js';

let ordersUpdater = null;

function allFilterOptions(map, selected, allLabel) {
  const all = `<option value="all"${selected === 'all' ? ' selected' : ''}>${escapeHtml(allLabel)}</option>`;
  return all + Object.entries(map)
    .map(([value, info]) => `<option value="${value}"${value === selected ? ' selected' : ''}>${escapeHtml(info.label)}</option>`)
    .join('');
}

function orderRowsHtml(orders) {
  return orders.map((order) => {
    const totalQty = order.items.reduce((sum, item) => sum + item.qty, 0);
    const itemsText = order.items.length
      ? order.items.slice(0, 2).map((item) => `${escapeHtml(item.name)} × ${toBn(item.qty)}`).join(', ')
      : 'কোনো পণ্য নেই';
    return `
      <tr>
        <td>
          <span class="cell-strong">${escapeHtml(order.orderCode)}</span>
          <span class="cell-sub">${toBn(totalQty)} টি পণ্য</span>
        </td>
        <td>
          <strong>${escapeHtml(order.customerName)}</strong>
          <span class="cell-sub">${escapeHtml(order.phone)}</span>
        </td>
        <td class="cell-products">
          <span>${itemsText}</span>
          ${order.items.length > 2 ? `<span class="cell-sub">আরও ${toBn(order.items.length - 2)}টি পণ্য</span>` : ''}
        </td>
        <td class="cell-address"><span>${escapeHtml(order.address)}</span></td>
        <td class="cell-price">${formatTaka(order.total)}</td>
        <td>
          <span class="cell-sub">${escapeHtml(paymentLabel(order.paymentMethod))}</span>
          ${statusBadge('payment', order.paymentStatus)}
        </td>
        <td>${statusBadge('order', order.status)}</td>
        <td class="cell-nowrap">${escapeHtml(formatDateTime(order.createdAt))}</td>
        <td>
          <button type="button" class="abtn abtn-outline abtn-sm" data-action="view-order" data-id="${order.id}">${icon('eye')}বিস্তারিত</button>
        </td>
      </tr>`;
  }).join('');
}

export async function initOrders(root) {
  let orders = [];
  const filters = {
    query: '',
    status: 'all',
    payment: 'all',
    from: '',
    to: '',
    sort: 'newest',
    page: 1
  };
  const PAGE_SIZE = 10;

  root.innerHTML = loadingHtml('অর্ডার লোড হচ্ছে…');

  function filteredOrders() {
    const query = filters.query.trim().toLowerCase();
    const list = orders.filter((order) => {
      if (filters.status !== 'all' && order.status !== filters.status) return false;
      if (filters.payment !== 'all' && order.paymentStatus !== filters.payment) return false;
      const day = String(order.createdAt).slice(0, 10);
      if (filters.from && day < filters.from) return false;
      if (filters.to && day > filters.to) return false;
      if (!query) return true;
      const haystack = [
        order.orderCode,
        order.customerName,
        order.phone,
        order.address,
        ...order.items.map((item) => item.name)
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
    const sorters = {
      newest: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id - a.id,
      oldest: (a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id - b.id,
      total_desc: (a, b) => b.total - a.total,
      total_asc: (a, b) => a.total - b.total
    };
    return list.sort(sorters[filters.sort] || sorters.newest);
  }

  function renderTable() {
    const tableWrap = root.querySelector('#orders-table');
    const countEl = root.querySelector('#orders-count');
    const pagerEl = root.querySelector('#orders-pagination');
    if (!tableWrap) return;
    const list = filteredOrders();
    const pageData = paginate(list, filters.page, PAGE_SIZE);
    filters.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি অর্ডার`;
    if (!list.length) {
      tableWrap.innerHTML = emptyState(
        orders.length ? 'মিলে যাওয়া অর্ডার নেই' : 'এখনো কোনো অর্ডার নেই',
        orders.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে আবার চেষ্টা করুন।' : 'নতুন অর্ডার এলে এখানে দেখা যাবে।',
        'cart'
      );
      if (pagerEl) pagerEl.innerHTML = '';
      return;
    }
    tableWrap.innerHTML = `
      <table class="admin-table orders-table">
        <thead>
          <tr>
            <th>অর্ডার আইডি</th>
            <th>কাস্টমার</th>
            <th>অর্ডারকৃত পণ্য</th>
            <th>ডেলিভারি ঠিকানা</th>
            <th>মোট</th>
            <th>পেমেন্ট</th>
            <th>স্ট্যাটাস</th>
            <th>তারিখ</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${orderRowsHtml(pageData.items)}</tbody>
      </table>`;
    if (pagerEl) pagerEl.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'অর্ডার', PAGE_SIZE);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>অর্ডার ব্যবস্থাপনা</h2>
          <p>গ্রাহকের অর্ডার দেখুন, স্ট্যাটাস, পেমেন্ট ও অভ্যন্তরীণ নোট হালনাগাদ করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
        </div>
      </div>
      <div class="admin-toolbar admin-toolbar-multi">
        <input type="search" class="admin-input" id="orders-search" placeholder="অর্ডার কোড, নাম, ফোন, ঠিকানা বা পণ্য খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="অর্ডার খুঁজুন">
        <select class="admin-select" id="orders-status-filter" aria-label="অর্ডার স্ট্যাটাস">${allFilterOptions(ORDER_STATUS, filters.status, 'সব স্ট্যাটাস')}</select>
        <select class="admin-select" id="orders-payment-filter" aria-label="পেমেন্ট স্ট্যাটাস">${allFilterOptions(PAYMENT_STATUS, filters.payment, 'সব পেমেন্ট')}</select>
        <label class="admin-date-filter"><span>থেকে</span><input type="date" id="orders-from" value="${escapeHtml(filters.from)}"></label>
        <label class="admin-date-filter"><span>পর্যন্ত</span><input type="date" id="orders-to" value="${escapeHtml(filters.to)}"></label>
        <select class="admin-select" id="orders-sort" aria-label="সাজানোর ক্রম">
          <option value="newest"${filters.sort === 'newest' ? ' selected' : ''}>নতুন আগে</option>
          <option value="oldest"${filters.sort === 'oldest' ? ' selected' : ''}>পুরনো আগে</option>
          <option value="total_desc"${filters.sort === 'total_desc' ? ' selected' : ''}>বেশি টাকা আগে</option>
          <option value="total_asc"${filters.sort === 'total_asc' ? ' selected' : ''}>কম টাকা আগে</option>
        </select>
        <button type="button" class="abtn abtn-ghost abtn-sm" id="orders-clear-filters">${icon('x')}ফিল্টার মুছুন</button>
        <span class="admin-toolbar-count" id="orders-count"></span>
      </div>
      <div class="admin-card">
        <div class="admin-table-wrap" id="orders-table"></div>
        <div id="orders-pagination" class="admin-pagination-wrap"></div>
      </div>`;
    renderTable();
  }

  async function load() {
    root.innerHTML = loadingHtml('অর্ডার লোড হচ্ছে…');
    try {
      const { orders: list } = await adminApi('/api/admin/orders');
      orders = list;
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  ordersUpdater = (updated) => {
    const index = orders.findIndex((order) => order.id === updated.id);
    if (index !== -1) orders[index] = updated;
    else orders.unshift(updated);
    if (root.querySelector('#orders-table')) renderTable();
  };

  root.oninput = (event) => {
    if (event.target.id !== 'orders-search') return;
    filters.query = event.target.value;
    filters.page = 1;
    renderTable();
  };

  root.onchange = (event) => {
    const id = event.target.id;
    if (id === 'orders-status-filter') filters.status = event.target.value;
    else if (id === 'orders-payment-filter') filters.payment = event.target.value;
    else if (id === 'orders-from') filters.from = event.target.value;
    else if (id === 'orders-to') filters.to = event.target.value;
    else if (id === 'orders-sort') filters.sort = event.target.value;
    else return;
    filters.page = 1;
    renderTable();
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
      return;
    }
    if (event.target.closest('#orders-clear-filters')) {
      filters.query = '';
      filters.status = 'all';
      filters.payment = 'all';
      filters.from = '';
      filters.to = '';
      filters.sort = 'newest';
      filters.page = 1;
      renderShell();
      return;
    }
    const pageBtn = event.target.closest('[data-page]');
    if (pageBtn && !pageBtn.disabled) {
      filters.page = Number(pageBtn.dataset.page) || 1;
      renderTable();
      return;
    }
    const viewBtn = event.target.closest('[data-action="view-order"]');
    if (viewBtn) openOrderDetail(Number(viewBtn.dataset.id));
  };

  await load();
}

export async function openOrderDetail(orderId) {
  const container = openModal({
    title: 'অর্ডারের বিস্তারিত',
    html: loadingHtml('অর্ডার লোড হচ্ছে…'),
    wide: true,
    autoFocus: false
  });
  if (!container) return;

  let order;
  try {
    ({ order } = await adminApi(`/api/admin/orders/${orderId}`));
  } catch (error) {
    if (!container.isConnected) return;
    renderError(container, error?.message, () => {
      closeModal();
      openOrderDetail(orderId);
    });
    return;
  }
  if (!container.isConnected) return;

  const titleEl = document.getElementById('admin-modal-title');
  if (titleEl) titleEl.textContent = `অর্ডার ${order.orderCode}`;

  const phoneDigits = String(order.phone || '').replace(/[^\d+]/g, '');
  const waLink = whatsappLink(order.phone, `আসসালামু আলাইকুম, আপনার "${order.orderCode}" অর্ডার সম্পর্কে জানাতে চাচ্ছি।`);
  const itemsHtml = order.items.length
    ? order.items.map((item) => {
        const thumb = item.image
          ? `<img class="thumb thumb-sm" src="${escapeHtml(item.image)}" alt="" loading="lazy">`
          : `<span class="thumb-placeholder thumb-sm">${escapeHtml(Array.from(item.name || '?')[0])}</span>`;
        return `
          <div class="odetail-item">
            ${thumb}
            <div class="odetail-item-info">
              <strong>${escapeHtml(item.name)}</strong>
              <small>${toBn(item.qty)} × ${formatTaka(item.price)}</small>
            </div>
            <span class="odetail-item-total">${formatTaka(item.lineTotal)}</span>
          </div>`;
      }).join('')
    : `<div class="odetail-item"><div class="odetail-item-info"><strong>কোনো পণ্যের তথ্য পাওয়া যায়নি</strong></div></div>`;

  container.innerHTML = `
    <div class="odetail-grid">
      <div class="odetail-box">
        <h4>কাস্টমার</h4>
        <p><strong>${escapeHtml(order.customerName)}</strong></p>
        <p>
          <a href="tel:${escapeHtml(phoneDigits)}">${escapeHtml(order.phone)}</a>
          ${waLink ? ` · <a href="${escapeHtml(waLink)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : ''}
        </p>
      </div>
      <div class="odetail-box">
        <h4>ডেলিভারি ঠিকানা</h4>
        <p>${escapeHtml(order.address)}</p>
        ${order.note ? `<p><strong>নোট:</strong> ${escapeHtml(order.note)}</p>` : ''}
      </div>
      <div class="odetail-box">
        <h4>পেমেন্ট</h4>
        <p>${escapeHtml(paymentLabel(order.paymentMethod))}</p>
        ${order.paymentNumber ? `<p>নম্বর: ${escapeHtml(order.paymentNumber)}</p>` : ''}
        ${order.paymentTrx ? `<p>ট্রানজেকশন: ${escapeHtml(order.paymentTrx)}</p>` : ''}
        <p>${statusBadge('payment', order.paymentStatus)}</p>
      </div>
      <div class="odetail-box">
        <h4>অর্ডারের তথ্য</h4>
        <p>কোড: ${escapeHtml(order.orderCode)}</p>
        <p>তারিখ: ${escapeHtml(formatDateTime(order.createdAt))}</p>
        <p>${statusBadge('order', order.status)}</p>
      </div>
    </div>

    <div class="odetail-items">${itemsHtml}</div>

    <div class="odetail-totals">
      <div class="odetail-total-row"><span>সাবটোটাল</span><strong>${formatTaka(order.subtotal)}</strong></div>
      <div class="odetail-total-row"><span>ডেলিভারি ফি</span><strong>${order.deliveryFee > 0 ? formatTaka(order.deliveryFee) : 'ফ্রি'}</strong></div>
      <div class="odetail-total-row is-grand"><span>সর্বমোট</span><strong>${formatTaka(order.total)}</strong></div>
    </div>

    <form id="order-update-form" novalidate>
      <div class="odetail-controls">
        <label class="afield">
          <span>অর্ডার স্ট্যাটাস</span>
          <select name="status" class="admin-select">${statusOptions('order', order.status)}</select>
        </label>
        <label class="afield">
          <span>পেমেন্ট স্ট্যাটাস</span>
          <select name="payment_status" class="admin-select">${statusOptions('payment', order.paymentStatus)}</select>
        </label>
      </div>
      <label class="afield">
        <span>অভ্যন্তরীণ নোট (শুধু অ্যাডমিন দেখবেন)</span>
        <textarea name="internal_note" class="admin-input" rows="3" maxlength="1000" placeholder="অর্ডার সংক্রান্ত ব্যক্তিগত নোট লিখুন…">${escapeHtml(order.internalNote || '')}</textarea>
      </label>
      <p class="aform-error" data-form-notice role="alert" hidden></p>
      <div class="aform-actions">
        <button type="button" class="abtn abtn-outline" data-close-modal>বন্ধ করুন</button>
        <button type="submit" class="abtn abtn-primary">${icon('check')}আপডেট করুন</button>
      </div>
    </form>`;

  const form = container.querySelector('#order-update-form');
  const submitBtn = form.querySelector('button[type="submit"]');
  form.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormMessage(form, '');
    await withButtonLoading(submitBtn, 'আপডেট হচ্ছে…', async () => {
      try {
        const result = await adminApi(`/api/admin/orders/${order.id}`, {
          method: 'PATCH',
          body: {
            status: form.elements.status.value,
            payment_status: form.elements.payment_status.value,
            internal_note: form.elements.internal_note.value
          }
        });
        ordersUpdater?.(result.order);
        closeModal();
        toast(result.message || 'অর্ডার আপডেট করা হয়েছে।');
        await refreshNavBadges();
        document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'orders' } }));
      } catch (error) {
        showFormMessage(form, error?.message || 'অর্ডার আপডেট করা যায়নি।');
      }
    });
  });
}

function requestCardsHtml(requests) {
  return requests.map((request) => {
    const phoneDigits = String(request.phone || '').replace(/[^\d+]/g, '');
    const waLink = whatsappLink(request.phone, `আসসালামু আলাইকুম, আপনার "${request.requestCode}" কাস্টম অর্ডারের অনুরোধ সম্পর্কে কথা বলতে চাচ্ছি।`);
    return `
      <article class="request-card">
        <div class="request-top">
          <div>
            <span class="request-code">${escapeHtml(request.requestCode)}</span>
            <span class="request-date">${escapeHtml(formatDateTime(request.createdAt))}</span>
          </div>
          ${statusBadge('custom', request.status)}
        </div>
        <div class="request-person">
          <strong>${escapeHtml(request.name)}</strong>
          <span>
            <a href="tel:${escapeHtml(phoneDigits)}">${escapeHtml(request.phone)}</a>
            ${waLink ? ` · <a href="${escapeHtml(waLink)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : ''}
          </span>
        </div>
        <span class="request-type">${escapeHtml(request.productType)}</span>
        <p class="request-desc">${escapeHtml(request.description)}</p>
        ${request.referenceImage ? `
          <div class="request-ref">
            <img src="${escapeHtml(request.referenceImage)}" alt="রেফারেন্স ছবি" loading="lazy">
            <span><a href="${escapeHtml(request.referenceImage)}" target="_blank" rel="noopener noreferrer">রেফারেন্স ছবি বড় করে দেখুন</a></span>
          </div>` : ''}
        <div class="request-actions">
          <select class="admin-select" data-action="status-request" data-id="${request.id}" aria-label="${escapeHtml(request.requestCode)} এর স্ট্যাটাস">
            ${statusOptions('custom', request.status)}
          </select>
          <button type="button" class="abtn abtn-danger abtn-sm" data-action="delete-request" data-id="${request.id}">${icon('trash')}মুছুন</button>
        </div>
      </article>`;
  }).join('');
}

export async function initCustomOrders(root) {
  let requests = [];
  const filters = { query: '', status: 'all', sort: 'newest', page: 1 };
  const PAGE_SIZE = 6;

  root.innerHTML = loadingHtml('কাস্টম অর্ডার লোড হচ্ছে…');

  function filteredRequests() {
    const query = filters.query.trim().toLowerCase();
    const list = requests.filter((request) => {
      if (filters.status !== 'all' && request.status !== filters.status) return false;
      if (!query) return true;
      return [request.requestCode, request.name, request.phone, request.productType, request.description]
        .join(' ').toLowerCase().includes(query);
    });
    return list.sort((a, b) => filters.sort === 'oldest'
      ? String(a.createdAt).localeCompare(String(b.createdAt)) || a.id - b.id
      : String(b.createdAt).localeCompare(String(a.createdAt)) || b.id - a.id);
  }

  function renderList() {
    const listEl = root.querySelector('#custom-list');
    const countEl = root.querySelector('#custom-count');
    const pagerEl = root.querySelector('#custom-pagination');
    if (!listEl) return;
    const list = filteredRequests();
    const pageData = paginate(list, filters.page, PAGE_SIZE);
    filters.page = pageData.page;
    if (countEl) countEl.textContent = `${toBn(list.length)} টি অনুরোধ`;
    if (!list.length) {
      listEl.className = '';
      listEl.innerHTML = emptyState(
        requests.length ? 'মিলে যাওয়া অনুরোধ নেই' : 'এখনো কোনো কাস্টম অনুরোধ নেই',
        requests.length ? 'ফিল্টার বা খোঁজ পরিবর্তন করে দেখুন।' : 'গ্রাহক কাস্টম অর্ডারের ফর্ম পাঠালে এখানে দেখা যাবে।',
        'sparkle'
      );
      if (pagerEl) pagerEl.innerHTML = '';
      return;
    }
    listEl.className = 'request-grid';
    listEl.innerHTML = requestCardsHtml(pageData.items);
    if (pagerEl) pagerEl.innerHTML = paginationHtml(pageData.page, pageData.pages, pageData.total, 'অনুরোধ', PAGE_SIZE);
  }

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>কাস্টম অর্ডার</h2>
          <p>হাতে আঁকা কাস্টম কাজের অনুরোধগুলো দেখুন ও পরিচালনা করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
        </div>
      </div>
      <div class="admin-toolbar admin-toolbar-multi">
        <input type="search" class="admin-input" id="custom-search" placeholder="কোড, নাম, ফোন বা বিবরণ খুঁজুন…" value="${escapeHtml(filters.query)}" aria-label="কাস্টম অনুরোধ খুঁজুন">
        <select class="admin-select" id="custom-status-filter" aria-label="স্ট্যাটাস">${allFilterOptions(CUSTOM_STATUS, filters.status, 'সব স্ট্যাটাস')}</select>
        <select class="admin-select" id="custom-sort" aria-label="সাজানোর ক্রম">
          <option value="newest"${filters.sort === 'newest' ? ' selected' : ''}>নতুন আগে</option>
          <option value="oldest"${filters.sort === 'oldest' ? ' selected' : ''}>পুরনো আগে</option>
        </select>
        <span class="admin-toolbar-count" id="custom-count"></span>
      </div>
      <div id="custom-list"></div>
      <div id="custom-pagination" class="admin-pagination-wrap"></div>`;
    renderList();
  }

  async function load() {
    root.innerHTML = loadingHtml('কাস্টম অর্ডার লোড হচ্ছে…');
    try {
      const { customOrders } = await adminApi('/api/admin/custom-orders');
      requests = customOrders;
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.oninput = (event) => {
    if (event.target.id !== 'custom-search') return;
    filters.query = event.target.value;
    filters.page = 1;
    renderList();
  };

  root.onchange = async (event) => {
    if (event.target.id === 'custom-status-filter') {
      filters.status = event.target.value;
      filters.page = 1;
      renderList();
      return;
    }
    if (event.target.id === 'custom-sort') {
      filters.sort = event.target.value;
      filters.page = 1;
      renderList();
      return;
    }
    const select = event.target.closest('[data-action="status-request"]');
    if (!select) return;
    const id = Number(select.dataset.id);
    const request = requests.find((item) => item.id === id);
    if (!request) return;
    const previous = request.status;
    select.disabled = true;
    try {
      const result = await adminApi(`/api/admin/custom-orders/${id}`, {
        method: 'PATCH',
        body: { status: select.value }
      });
      Object.assign(request, result.customOrder);
      toast(result.message || 'স্ট্যাটাস আপডেট করা হয়েছে।');
      await refreshNavBadges();
      document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'custom-orders' } }));
      renderList();
    } catch (error) {
      select.value = previous;
      select.disabled = false;
      toast(error?.message || 'স্ট্যাটাস আপডেট করা যায়নি।', 'error');
    }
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
    const deleteBtn = event.target.closest('[data-action="delete-request"]');
    if (!deleteBtn) return;
    const id = Number(deleteBtn.dataset.id);
    const request = requests.find((item) => item.id === id);
    if (!request) return;
    confirmAction({
      title: 'কাস্টম অনুরোধ মুছবেন?',
      message: `${request.requestCode} — ${request.name} এর অনুরোধটি স্থায়ীভাবে মুছে ফেলা হবে। এটি আর ফিরে পাওয়া যাবে না।`,
      onConfirm: async () => {
        const result = await adminApi(`/api/admin/custom-orders/${id}`, { method: 'DELETE' });
        requests = requests.filter((item) => item.id !== id);
        toast(result.message || 'কাস্টম অনুরোধ মুছে ফেলা হয়েছে।');
        await refreshNavBadges();
        renderList();
      }
    });
  };

  await load();
}

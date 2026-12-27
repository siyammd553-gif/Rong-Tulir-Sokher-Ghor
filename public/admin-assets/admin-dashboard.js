import { formatTaka, escapeHtml as esc } from '/js/utils.js';
import {
  adminApi,
  emptyState,
  formatDateTime,
  icon,
  loadingHtml,
  ORDER_STATUS,
  renderError,
  statusBadge,
  toBn,
  toast
} from '/admin-assets/admin-core.js';

const RANGE_OPTIONS = [
  ['today', 'আজ'],
  ['7d', 'শেষ ৭ দিন'],
  ['30d', 'শেষ ৩০ দিন'],
  ['year', 'এই বছর'],
  ['custom', 'কাস্টম সময়কাল']
];

const STATUS_COLORS = {
  pending: '#d98a1f',
  confirmed: '#2c7fa3',
  processing: '#5a6fc4',
  ready_for_delivery: '#b27616',
  shipped: '#2d8f7b',
  delivered: '#3a8b55',
  cancelled: '#b34a3c'
};

const ACTIVITY_ICONS = {
  order: 'cart',
  custom: 'sparkle',
  message: 'message',
  review: 'star'
};

function compactNumber(value) {
  const number = Math.round(Number(value) || 0);
  return toBn(number.toLocaleString('en-US'));
}

function renderAreaChart(series) {
  const data = Array.isArray(series) ? series : [];
  if (!data.length) return emptyState('কোনো তথ্য নেই', 'এই সময়কালের জন্য কোনো বিক্রয় তথ্য পাওয়া যায়নি।', 'cart');
  const max = Math.max(...data.map((d) => Number(d.revenue) || 0), 500);
  const width = 680;
  const height = 250;
  const left = 50;
  const right = 18;
  const top = 18;
  const bottom = 40;
  const chartW = width - left - right;
  const chartH = height - top - bottom;
  const x = (index) => left + (data.length === 1 ? chartW / 2 : (chartW * index) / (data.length - 1));
  const y = (value) => top + chartH - (chartH * (Number(value) || 0)) / max;
  const points = data.map((item, index) => ({ x: x(index), y: y(item.revenue), item }));
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${top + chartH} L${points[0].x.toFixed(1)},${top + chartH} Z`;
  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const gy = top + chartH - chartH * ratio;
    return `
      <line x1="${left}" y1="${gy.toFixed(1)}" x2="${width - right}" y2="${gy.toFixed(1)}" class="chart-grid-line"/>
      <text x="${left - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${compactNumber(max * ratio)}</text>`;
  }).join('');
  const step = Math.max(1, Math.ceil(data.length / 6));
  const xLabels = data.map((item, index) => {
    if (index % step !== 0 && index !== data.length - 1) return '';
    const lx = x(index);
    const anchor = index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle';
    return `<text x="${lx.toFixed(1)}" y="${height - 12}" text-anchor="${anchor}" class="chart-axis-label">${esc(item.label)}</text>`;
  }).join('');
  const dots = points.map((point) => `
    <circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4" class="chart-point">
      <title>${esc(point.item.label)}: ${formatTaka(point.item.revenue)} • ${toBn(point.item.orders)} অর্ডার</title>
    </circle>`).join('');
  return `
    <svg class="dash-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="বিক্রয়ের ওভারভিউ চার্ট">
      <defs>
        <linearGradient id="dashAreaGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#b86b45" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#b86b45" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${gridLines}
      <path d="${areaPath}" fill="url(#dashAreaGradient)"/>
      <path d="${linePath}" fill="none" stroke="#8d4f32" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
      ${xLabels}
    </svg>`;
}

function renderBarChart(series) {
  const data = Array.isArray(series) ? series : [];
  if (!data.length) return emptyState('কোনো তথ্য নেই', 'মাসিক আয়ের কোনো তথ্য পাওয়া যায়নি।', 'money');
  const max = Math.max(...data.map((d) => Number(d.revenue) || 0), 500);
  const width = 680;
  const height = 240;
  const left = 50;
  const right = 16;
  const top = 18;
  const bottom = 42;
  const chartW = width - left - right;
  const chartH = height - top - bottom;
  const slot = chartW / data.length;
  const barW = Math.max(10, Math.min(34, slot * 0.58));
  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const gy = top + chartH - chartH * ratio;
    return `
      <line x1="${left}" y1="${gy.toFixed(1)}" x2="${width - right}" y2="${gy.toFixed(1)}" class="chart-grid-line"/>
      <text x="${left - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${compactNumber(max * ratio)}</text>`;
  }).join('');
  const bars = data.map((item, index) => {
    const barH = Math.max(1, (chartH * (Number(item.revenue) || 0)) / max);
    const bx = left + slot * index + (slot - barW) / 2;
    const by = top + chartH - barH;
    return `
      <g class="bar-group">
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6" class="bar-rect">
          <title>${esc(item.label)}: ${formatTaka(item.revenue)} • ${toBn(item.orders)} অর্ডার</title>
        </rect>
        <text x="${(bx + barW / 2).toFixed(1)}" y="${height - 14}" text-anchor="middle" class="chart-axis-label">${esc(item.label)}</text>
      </g>`;
  }).join('');
  return `
    <svg class="dash-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="মাসিক আয়ের চার্ট">
      ${gridLines}
      ${bars}
    </svg>`;
}

function renderDonut(distribution) {
  const data = (Array.isArray(distribution) ? distribution : []).filter((item) => item.count > 0);
  const total = data.reduce((sum, item) => sum + Number(item.count || 0), 0);
  if (!total) return emptyState('কোনো অর্ডার নেই', 'এই সময়কালে কোনো অর্ডারের স্ট্যাটাস পাওয়া যায়নি।', 'cart');
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const circles = data.map((item) => {
    const length = (Number(item.count) / total) * circumference;
    const circle = `<circle cx="60" cy="60" r="${radius}" fill="none" stroke="${STATUS_COLORS[item.status] || '#9b7a66'}" stroke-width="16" stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 60 60)"><title>${esc(ORDER_STATUS[item.status]?.label || item.status)}: ${toBn(item.count)}</title></circle>`;
    offset += length;
    return circle;
  }).join('');
  const legend = data.map((item) => `
    <li>
      <span class="dash-legend-dot" style="background:${STATUS_COLORS[item.status] || '#9b7a66'}"></span>
      <span>${esc(ORDER_STATUS[item.status]?.label || item.status)}</span>
      <strong>${toBn(item.count)}</strong>
    </li>`).join('');
  return `
    <div class="donut-wrap">
      <svg class="donut" viewBox="0 0 120 120" role="img" aria-label="অর্ডার স্ট্যাটাসের বিন্যাস">
        <circle cx="60" cy="60" r="${radius}" fill="none" stroke="#f0e5dc" stroke-width="16"/>
        ${circles}
        <text x="60" y="57" text-anchor="middle" class="donut-total">${toBn(total)}</text>
        <text x="60" y="73" text-anchor="middle" class="donut-caption">অর্ডার</text>
      </svg>
      <ul class="donut-legend">${legend}</ul>
    </div>`;
}

function renderTopProducts(products) {
  if (!products?.length) return emptyState('কোনো বিক্রয় তথ্য নেই', 'এই সময়কালে কোনো পণ্য বিক্রি হয়নি।', 'package');
  const maxQty = Math.max(...products.map((item) => Number(item.qty) || 0), 1);
  return `<ol class="top-products">${products.map((item, index) => `
    <li>
      <span class="top-rank">${toBn(index + 1)}</span>
      <div class="top-product-main">
        <div class="top-product-top"><strong>${esc(item.name)}</strong><span>${formatTaka(item.revenue)}</span></div>
        <div class="top-product-bar"><span style="width:${Math.max(6, (item.qty / maxQty) * 100).toFixed(1)}%"></span></div>
        <small>${toBn(item.qty)}টি বিক্রি</small>
      </div>
    </li>`).join('')}</ol>`;
}

function renderRecentOrders(orders) {
  if (!orders?.length) return emptyState('কোনো অর্ডার নেই', 'এই সময়কালে এখনো কোনো অর্ডার আসেনি।', 'cart');
  return `<div class="table-wrap"><table class="admin-table compact"><thead><tr><th>অর্ডার</th><th>কাস্টমার</th><th>মোট</th><th>স্ট্যাটাস</th><th>তারিখ</th></tr></thead><tbody>${orders.map((order) => `
    <tr>
      <td><strong>${esc(order.orderCode)}</strong></td>
      <td>${esc(order.customerName)}<small>${esc(order.phone)}</small></td>
      <td>${formatTaka(order.total)}</td>
      <td>${statusBadge('order', order.status)}</td>
      <td>${esc(formatDateTime(order.createdAt))}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function renderActivities(items) {
  if (!items?.length) return emptyState('কোনো অ্যাক্টিভিটি নেই', 'সাম্প্রতিক কোনো কার্যক্রম পাওয়া যায়নি।', 'clock');
  return `<ul class="activity-feed">${items.map((item) => `
    <li>
      <span class="activity-icon">${icon(ACTIVITY_ICONS[item.type] || 'clock')}</span>
      <div class="activity-body">
        <strong>${esc(item.title)}</strong>
        <p>${esc(item.detail)}</p>
        <small>${esc(formatDateTime(item.createdAt))}</small>
      </div>
      ${item.status ? (item.type === 'order' || item.type === 'custom'
        ? statusBadge(item.type, item.status)
        : `<span class="abadge is-${item.status === 'unread' || item.status === 'pending' ? 'warning' : 'success'}">${esc({ unread: 'অপঠিত', read: 'পঠিত', active: 'প্রকাশিত', pending: 'অপেক্ষমাণ' }[item.status] || item.status)}</span>`) : ''}
    </li>`).join('')}</ul>`;
}

function statCard(label, value, hint, iconName, tone = '') {
  return `
    <article class="stat-card${tone ? ` is-${tone}` : ''}">
      <span class="stat-icon">${icon(iconName)}</span>
      <div>
        <p>${esc(label)}</p>
        <strong>${value}</strong>
        <small>${esc(hint)}</small>
      </div>
    </article>`;
}

export function initDashboard(root) {
  const state = {
    range: '7d',
    from: new Date().toISOString().slice(0, 10),
    to: new Date().toISOString().slice(0, 10)
  };
  let requestSeq = 0;

  function controlsHtml(d) {
    const customHidden = state.range !== 'custom';
    return `
      <div class="dash-toolbar">
        <label class="afield afield-inline">
          <span>সময়কাল</span>
          <select id="dash-range-select">${RANGE_OPTIONS.map(([value, label]) => `<option value="${value}"${state.range === value ? ' selected' : ''}>${label}</option>`).join('')}</select>
        </label>
        <div class="dash-custom-range"${customHidden ? ' hidden' : ''}>
          <label class="afield afield-inline"><span>শুরু</span><input type="date" id="dash-from" value="${esc(state.from)}"></label>
          <label class="afield afield-inline"><span>শেষ</span><input type="date" id="dash-to" value="${esc(state.to)}"></label>
          <button type="button" class="abtn abtn-primary abtn-sm" id="dash-apply-custom">দেখান</button>
        </div>
        <button type="button" class="abtn abtn-outline abtn-sm" id="dash-refresh">${icon('refresh')}রিফ্রেশ</button>
      </div>`;
  }

  function renderPage(data) {
    const { stats, salesOverview, monthlyRevenue, statusDistribution, topProducts, recentOrders, recentActivities, quickCounts, range } = data;
    const salesTotal = (salesOverview || []).reduce((sum, item) => sum + Number(item.revenue || 0), 0);
    const salesOrders = (salesOverview || []).reduce((sum, item) => sum + Number(item.orders || 0), 0);
    root.innerHTML = `
      <div class="dash-head">
        <div>
          <p class="admin-eyebrow">ব্যবসার সারসংক্ষেপ</p>
          <h2>ওভারভিউ — ${esc(range.label)}</h2>
          <p class="admin-muted">${esc(range.from)} থেকে ${esc(range.to)} পর্যন্ত প্রকৃত ডাটা অনুযায়ী পরিসংখ্যান।</p>
        </div>
        ${controlsHtml(data)}
      </div>

      <div class="stat-grid dashboard-stats">
        ${statCard('মোট বিক্রয়', formatTaka(stats.totalRevenue), 'বাতিল বাদে এই সময়কালে', 'money', 'accent')}
        ${statCard('মোট অর্ডার', toBn(stats.totalOrders), `${toBn(stats.completedOrders)}টি ডেলিভারি সম্পন্ন`, 'cart')}
        ${statCard('মোট পণ্য', toBn(stats.totalProducts), `${toBn(stats.activeProducts)}টি সক্রিয় • ${toBn(stats.lowStock)}টি কম স্টকে`, 'package')}
        ${statCard('মোট কাস্টমার', toBn(stats.totalCustomers), 'অর্ডার করা ইউনিক কাস্টমার', 'users')}
        ${statCard('অপেক্ষমাণ অর্ডার', toBn(stats.pendingOrders), 'এই সময়কালের পেন্ডিং', 'clock', stats.pendingOrders ? 'warning' : '')}
        ${statCard('অপেক্ষমাণ রিভিউ', toBn(stats.pendingReviews), 'অনুমোদনের অপেক্ষায়', 'star')}
      </div>

      <div class="dash-quick">
        <button type="button" class="dash-quick-pill" data-go-tab="orders">${icon('cart')}অপেক্ষমাণ অর্ডার <b>${toBn(quickCounts.pendingOrders)}</b></button>
        <button type="button" class="dash-quick-pill" data-go-tab="custom-orders">${icon('sparkle')}নতুন কাস্টম অর্ডার <b>${toBn(quickCounts.newCustomOrders)}</b></button>
        <button type="button" class="dash-quick-pill" data-go-tab="reviews">${icon('star')}পেন্ডিং রিভিউ <b>${toBn(quickCounts.pendingReviews)}</b></button>
        <button type="button" class="dash-quick-pill" data-go-tab="messages">${icon('message')}অপঠিত মেসেজ <b>${toBn(quickCounts.unreadMessages)}</b></button>
        <button type="button" class="dash-quick-pill" data-go-tab="products">${icon('alert')}কম স্টক <b>${toBn(quickCounts.lowStock)}</b></button>
      </div>

      <div class="dash-grid-2">
        <section class="dash-panel">
          <div class="dash-panel-head">
            <div><p class="admin-eyebrow">Sales Overview</p><h3>বিক্রয়ের ওভারভিউ</h3></div>
            <div class="dash-panel-metric"><strong>${formatTaka(salesTotal)}</strong><small>${toBn(salesOrders)} অর্ডার</small></div>
          </div>
          ${renderAreaChart(salesOverview)}
        </section>
        <section class="dash-panel">
          <div class="dash-panel-head"><div><p class="admin-eyebrow">Monthly Revenue</p><h3>মাসিক আয় (১২ মাস)</h3></div></div>
          ${renderBarChart(monthlyRevenue)}
        </section>
      </div>

      <div class="dash-grid-2">
        <section class="dash-panel">
          <div class="dash-panel-head"><div><p class="admin-eyebrow">Top Products</p><h3>সর্বাধিক বিক্রীত পণ্য</h3></div></div>
          ${renderTopProducts(topProducts)}
        </section>
        <section class="dash-panel">
          <div class="dash-panel-head"><div><p class="admin-eyebrow">Order Status</p><h3>অর্ডার স্ট্যাটাসের বিন্যাস</h3></div></div>
          ${renderDonut(statusDistribution)}
        </section>
      </div>

      <div class="dash-grid-2">
        <section class="dash-panel">
          <div class="dash-panel-head">
            <div><p class="admin-eyebrow">Recent Orders</p><h3>সাম্প্রতিক অর্ডার</h3></div>
            <button type="button" class="abtn abtn-outline abtn-sm" data-go-tab="orders">সব অর্ডার</button>
          </div>
          ${renderRecentOrders(recentOrders)}
        </section>
        <section class="dash-panel">
          <div class="dash-panel-head"><div><p class="admin-eyebrow">Customer Activity</p><h3>সাম্প্রতিক কাস্টমার অ্যাক্টিভিটি</h3></div></div>
          ${renderActivities(recentActivities)}
        </section>
      </div>`;
  }

  async function load() {
    const seq = ++requestSeq;
    root.innerHTML = loadingHtml('ড্যাশবোর্ড লোড হচ্ছে…');
    try {
      const params = new URLSearchParams({ range: state.range });
      if (state.range === 'custom') {
        params.set('from', state.from);
        params.set('to', state.to);
      }
      const data = await adminApi(`/api/admin/dashboard?${params.toString()}`);
      if (seq !== requestSeq) return;
      renderPage(data);
    } catch (error) {
      if (seq !== requestSeq) return;
      renderError(root, error?.message, load);
    }
  }

  root.onchange = (event) => {
    if (event.target.id === 'dash-range-select') {
      state.range = event.target.value;
      const custom = root.querySelector('.dash-custom-range');
      if (custom) custom.hidden = state.range !== 'custom';
      if (state.range !== 'custom') load();
    }
  };

  root.onclick = (event) => {
    if (event.target.closest('#dash-refresh')) return load();
    if (event.target.closest('#dash-apply-custom')) {
      const from = root.querySelector('#dash-from')?.value || '';
      const to = root.querySelector('#dash-to')?.value || '';
      if (!from || !to) {
        toast('শুরুর ও শেষের তারিখ দুটোই নির্বাচন করুন।', 'error');
        return;
      }
      if (from > to) {
        toast('শুরুর তারিখ শেষের তারিখের পরে হতে পারে না।', 'error');
        return;
      }
      state.from = from;
      state.to = to;
      load();
    }
  };

  load();
}

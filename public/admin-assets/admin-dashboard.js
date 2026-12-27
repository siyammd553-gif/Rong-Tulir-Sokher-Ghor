import { adminApi, emptyState, formatDateTime, icon, loadingHtml, renderError, statusBadge } from '/admin-assets/admin-core.js';
import { escapeHtml, formatTaka, toBn } from '/js/utils.js';
import { openOrderDetail } from '/admin-assets/admin-orders.js';

function renderDashboard(stats, recentOrders) {
  const orderRows = recentOrders.length
    ? recentOrders.map((order) => {
        const itemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
        return `
          <tr>
            <td><span class="cell-strong">${escapeHtml(order.orderCode)}</span><span class="cell-sub">${toBn(itemCount)} টি পণ্য</span></td>
            <td><strong>${escapeHtml(order.customerName)}</strong><span class="cell-sub">${escapeHtml(order.phone)}</span></td>
            <td class="cell-price">${formatTaka(order.total)}</td>
            <td>${statusBadge('order', order.status)}</td>
            <td class="cell-nowrap">${escapeHtml(formatDateTime(order.createdAt))}</td>
            <td><button type="button" class="abtn abtn-outline abtn-sm" data-order-id="${order.id}">${icon('eye')}বিস্তারিত</button></td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="6">${emptyState('এখনো কোনো অর্ডার নেই', 'নতুন অর্ডার এলে এখানে দেখা যাবে।', 'cart')}</td></tr>`;

  const quickItems = [
    { tab: 'custom-orders', title: 'নতুন কাস্টম অনুরোধ', text: 'বিশেষ অর্ডারের অনুরোধ', count: stats.newCustomOrders, iconName: 'sparkle' },
    { tab: 'messages', title: 'অপাঠা মেসেজ', text: 'যোগাযোগ ফর্ম থেকে আসা মেসেজ', count: stats.unreadMessages, iconName: 'message' },
    { tab: 'reviews', title: 'অনুমোদনের অপেক্ষায় রিভিউ', text: 'নতুন রিভিউ যাচাই করুন', count: stats.pendingReviews, iconName: 'star' },
    { tab: 'products', title: 'কম স্টকের পণ্য', text: '৩টি বা তার কম স্টক আছে', count: stats.lowStock, iconName: 'package' }
  ].map((item) => `
    <button type="button" class="quick-item" data-go-tab="${item.tab}">
      <span>
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.text)}</small>
      </span>
      <span class="quick-count">${toBn(item.count)}</span>
    </button>`).join('');

  return `
    <div class="stat-grid">
      <button type="button" class="stat-card" data-go-tab="orders">
        <span class="stat-top">
          <span class="stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/></svg></span>
          <span class="abadge is-success no-dot">আয়</span>
        </span>
        <span class="stat-label">মোট বিক্রয়</span>
        <span class="stat-value">${formatTaka(stats.revenue)}</span>
        <span class="stat-hint">বাতিল অর্ডার বাদে</span>
      </button>
      <button type="button" class="stat-card" data-go-tab="orders">
        <span class="stat-top">
          <span class="stat-icon is-gold">${icon('cart')}</span>
        </span>
        <span class="stat-label">মোট অর্ডার</span>
        <span class="stat-value">${toBn(stats.totalOrders)}</span>
        <span class="stat-hint">${toBn(stats.pendingOrders)} টি অপেক্ষমাণ</span>
      </button>
      <button type="button" class="stat-card" data-go-tab="products">
        <span class="stat-top">
          <span class="stat-icon is-sage">${icon('package')}</span>
        </span>
        <span class="stat-label">সক্রিয় পণ্য</span>
        <span class="stat-value">${toBn(stats.activeProducts)}</span>
        <span class="stat-hint">মোট ${toBn(stats.totalProducts)} টির মধ্যে ${toBn(stats.lowStock)} টির স্টক কম</span>
      </button>
      <button type="button" class="stat-card" data-go-tab="custom-orders">
        <span class="stat-top">
          <span class="stat-icon is-blue">${icon('sparkle')}</span>
          ${stats.newCustomOrders > 0 ? `<span class="abadge is-warning no-dot">নতুন</span>` : ''}
        </span>
        <span class="stat-label">কাস্টম অনুরোধ</span>
        <span class="stat-value">${toBn(stats.newCustomOrders)}</span>
        <span class="stat-hint">${toBn(stats.unreadMessages)} টি অপাঠা মেসেজ · ${toBn(stats.pendingReviews)} টি রিভিউ অপেক্ষায়</span>
      </button>
    </div>

    <div class="dashboard-grid">
      <section class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>সাম্প্রতিক অর্ডার</h3>
            <p>সর্বশেষ ${toBn(recentOrders.length)} টি অর্ডার</p>
          </div>
          <button type="button" class="abtn abtn-ghost abtn-sm" data-go-tab="orders">সব অর্ডার দেখুন</button>
        </div>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>অর্ডার</th>
                <th>কাস্টমার</th>
                <th>মোট</th>
                <th>স্ট্যাটাস</th>
                <th>তারিখ</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${orderRows}</tbody>
          </table>
        </div>
      </section>

      <section class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>দ্রুত কাজ</h3>
            <p>যেসব বিষয়ে নজর দেওয়া দরকার</p>
          </div>
        </div>
        <div class="quick-list">${quickItems}</div>
      </section>
    </div>`;
}

export async function initDashboard(root) {
  root.innerHTML = loadingHtml('ড্যাশবোর্ড লোড হচ্ছে…');

  async function load() {
    try {
      const { stats, recentOrders } = await adminApi('/api/admin/stats');
      root.innerHTML = renderDashboard(stats, recentOrders);
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.onclick = (event) => {
    const button = event.target.closest('[data-order-id]');
    if (!button) return;
    openOrderDetail(Number(button.dataset.orderId));
  };

  await load();
}

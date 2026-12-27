import {
  adminApi,
  isModalOpen,
  refreshNavBadges,
  toast,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { initDashboard } from '/admin-assets/admin-dashboard.js';
import { initOrders, initCustomOrders } from '/admin-assets/admin-orders.js';
import { initProducts, initCategories, initBanners } from '/admin-assets/admin-catalog.js';
import { initReviews, initMessages } from '/admin-assets/admin-content.js';
import { initSettings } from '/admin-assets/admin-settings.js';

const TABS = {
  dashboard: { title: 'ড্যাশবোর্ড', viewId: 'view-dashboard', contentId: 'dashboard-content', init: initDashboard },
  orders: { title: 'অর্ডার', viewId: 'view-orders', contentId: 'orders-content', init: initOrders },
  'custom-orders': { title: 'কাস্টম অর্ডার', viewId: 'view-custom-orders', contentId: 'custom-content', init: initCustomOrders },
  products: { title: 'পণ্য', viewId: 'view-products', contentId: 'products-content', init: initProducts },
  categories: { title: 'ক্যাটাগরি', viewId: 'view-categories', contentId: 'categories-content', init: initCategories },
  banners: { title: 'ব্যানার', viewId: 'view-banners', contentId: 'banners-content', init: initBanners },
  reviews: { title: 'রিভিউ', viewId: 'view-reviews', contentId: 'reviews-content', init: initReviews },
  messages: { title: 'মেসেজ', viewId: 'view-messages', contentId: 'messages-content', init: initMessages },
  settings: { title: 'সেটিংস', viewId: 'view-settings', contentId: 'settings-content', init: initSettings }
};

const sidebar = document.getElementById('admin-sidebar');
const overlay = document.getElementById('admin-overlay');
const menuBtn = document.getElementById('admin-menu-btn');
const pageTitle = document.getElementById('admin-page-title');
const userName = document.getElementById('admin-user-name');
const logoutBtn = document.getElementById('admin-logout-btn');
const navButtons = Array.from(document.querySelectorAll('.admin-nav-btn'));
const views = Array.from(document.querySelectorAll('.admin-view'));

let currentTab = 'dashboard';

function tabFromHash() {
  const hash = window.location.hash.replace(/^#/, '');
  return Object.prototype.hasOwnProperty.call(TABS, hash) ? hash : 'dashboard';
}

function closeSidebar() {
  if (!sidebar || !overlay || !menuBtn) return;
  sidebar.classList.remove('is-open');
  overlay.hidden = true;
  menuBtn.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('admin-sidebar-open');
}

function openSidebar() {
  if (!sidebar || !overlay || !menuBtn) return;
  sidebar.classList.add('is-open');
  overlay.hidden = false;
  menuBtn.setAttribute('aria-expanded', 'true');
  document.body.classList.add('admin-sidebar-open');
}

function toggleSidebar() {
  if (!sidebar) return;
  if (sidebar.classList.contains('is-open')) closeSidebar();
  else openSidebar();
}

function setHash(tab) {
  const url = new URL(window.location.href);
  url.hash = tab === 'dashboard' ? '' : tab;
  window.history.replaceState(null, '', url);
}

function activateTab(tab, { updateHash = true } = {}) {
  const key = Object.prototype.hasOwnProperty.call(TABS, tab) ? tab : 'dashboard';
  const config = TABS[key];
  currentTab = key;

  for (const button of navButtons) {
    const active = button.dataset.tab === key;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }

  for (const view of views) {
    view.hidden = view.dataset.view !== key;
  }

  if (pageTitle) pageTitle.textContent = config.title;
  document.title = `${config.title} | অ্যাডমিন প্যানেল | রং তুলির শখের ঘর`;

  closeSidebar();
  if (updateHash) setHash(key);

  const root = document.getElementById(config.contentId);
  if (!root) return;
  Promise.resolve(config.init(root)).catch(() => {
    root.innerHTML = '<div class="admin-error"><h3>কিছু একটা সমস্যা হয়েছে</h3><p>পেজটি লোড করা যায়নি। আবার চেষ্টা করুন।</p></div>';
  });
}

for (const button of navButtons) {
  button.addEventListener('click', () => {
    activateTab(button.dataset.tab);
  });
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-go-tab]');
  if (!target) return;
  event.preventDefault();
  activateTab(target.dataset.goTab);
});

window.addEventListener('hashchange', () => {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash || !Object.prototype.hasOwnProperty.call(TABS, hash)) return;
  if (hash !== currentTab) activateTab(hash, { updateHash: false });
});

menuBtn?.addEventListener('click', toggleSidebar);
overlay?.addEventListener('click', closeSidebar);

window.addEventListener('resize', () => {
  if (window.innerWidth > 1020 && sidebar?.classList.contains('is-open')) closeSidebar();
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || isModalOpen()) return;
  if (sidebar?.classList.contains('is-open')) {
    closeSidebar();
    menuBtn?.focus();
  }
});

logoutBtn?.addEventListener('click', async () => {
  await withButtonLoading(logoutBtn, 'লগআউট হচ্ছে…', async () => {
    try {
      await adminApi('/api/admin/logout', { method: 'POST' });
      window.location.replace('/admin/login');
    } catch (error) {
      toast(error?.message || 'লগআউট করা যায়নি। আবার চেষ্টা করুন।', 'error');
    }
  });
});

document.addEventListener('admin:data-changed', (event) => {
  if (event.detail?.source === 'orders' && currentTab === 'dashboard') {
    activateTab('dashboard', { updateHash: false });
  }
});

async function initSession() {
  try {
    const { user } = await adminApi('/api/admin/session');
    if (userName) userName.textContent = user?.username || 'Admin';
  } catch (error) {
    toast(error?.message || 'সেশন যাচাই করা যায়নি। আবার চেষ্টা করুন।', 'error');
  }
}

async function start() {
  await initSession();
  activateTab(tabFromHash(), { updateHash: false });
  refreshNavBadges();
}

start();

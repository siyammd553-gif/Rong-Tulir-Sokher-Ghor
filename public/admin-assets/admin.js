import {
  adminApi,
  isModalOpen,
  refreshNavBadges,
  toast,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { initDashboard } from '/admin-assets/admin-dashboard.js';
import { initOrders, initCustomOrders } from '/admin-assets/admin-orders.js';
import { initCustomers } from '/admin-assets/admin-customers.js';
import { initProducts, initCategories, initBanners } from '/admin-assets/admin-catalog.js';
import { initReviews, initMessages } from '/admin-assets/admin-content.js';
import { initHomepageSettings, initContactSettings, initBusinessSettings } from '/admin-assets/admin-settings.js';
import { initMedia } from '/admin-assets/admin-media.js';
import { initActivityLogs } from '/admin-assets/admin-logs.js';

const TABS = {
  dashboard: { title: 'ড্যাশবোর্ড', viewId: 'view-dashboard', contentId: 'dashboard-content', init: initDashboard },
  products: { title: 'পণ্য', viewId: 'view-products', contentId: 'products-content', init: initProducts },
  categories: { title: 'ক্যাটাগরি', viewId: 'view-categories', contentId: 'categories-content', init: initCategories },
  orders: { title: 'অর্ডার', viewId: 'view-orders', contentId: 'orders-content', init: initOrders },
  customers: { title: 'কাস্টমার', viewId: 'view-customers', contentId: 'customers-content', init: initCustomers },
  'custom-orders': { title: 'কাস্টম অর্ডার', viewId: 'view-custom-orders', contentId: 'custom-content', init: initCustomOrders },
  banners: { title: 'ব্যানার', viewId: 'view-banners', contentId: 'banners-content', init: initBanners },
  reviews: { title: 'কাস্টমার রিভিউ', viewId: 'view-reviews', contentId: 'reviews-content', init: initReviews },
  homepage: { title: 'হোমপেজ কনটেন্ট', viewId: 'view-homepage', contentId: 'homepage-content', init: initHomepageSettings },
  media: { title: 'মিডিয়া লাইব্রেরি', viewId: 'view-media', contentId: 'media-content', init: initMedia },
  contact: { title: 'যোগাযোগ ও সোশ্যাল মিডিয়া', viewId: 'view-contact', contentId: 'contact-content', init: initContactSettings },
  business: { title: 'বিজনেস সেটিংস', viewId: 'view-business', contentId: 'business-content', init: initBusinessSettings },
  logs: { title: 'অ্যাক্টিভিটি লগ', viewId: 'view-logs', contentId: 'logs-content', init: initActivityLogs },
  messages: { title: 'যোগাযোগ বার্তা', viewId: 'view-messages', contentId: 'messages-content', init: initMessages }
};

const sidebar = document.getElementById('admin-sidebar');
const overlay = document.getElementById('admin-overlay');
const menuBtn = document.getElementById('admin-menu-btn');
const pageTitle = document.getElementById('admin-page-title');
const userName = document.getElementById('admin-user-name');
const logoutBtn = document.getElementById('admin-logout-btn');
const navButtons = Array.from(document.querySelectorAll('.admin-nav-btn[data-tab]'));
const views = Array.from(document.querySelectorAll('.admin-view'));

let currentTab = 'dashboard';

const PATH_ALIASES = {
  settings: 'business',
  business: 'business'
};

function pathForTab(tab) {
  return tab === 'business' ? '/admin/settings' : `/admin/${tab}`;
}

function tabFromPath() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname === '/admin' || pathname === '/admin/login') return 'dashboard';
  const segment = pathname.startsWith('/admin/') ? pathname.slice('/admin/'.length) : '';
  if (Object.prototype.hasOwnProperty.call(PATH_ALIASES, segment)) return PATH_ALIASES[segment];
  return Object.prototype.hasOwnProperty.call(TABS, segment) ? segment : 'dashboard';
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

function setPath(tab, { replace = false } = {}) {
  const target = pathForTab(tab);
  if (window.location.pathname === target && !window.location.hash) return;
  const state = { tab };
  if (replace) window.history.replaceState(state, '', target);
  else window.history.pushState(state, '', target);
}

function activateTab(tab, { updateHistory = true, replace = false } = {}) {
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
  if (updateHistory) setPath(key, { replace });

  const root = document.getElementById(config.contentId);
  if (!root) return;
  root.innerHTML = '<div class="admin-loading"><span class="admin-spinner"></span><p>লোড হচ্ছে…</p></div>';
  Promise.resolve(config.init(root)).catch(() => {
    root.innerHTML = '<div class="admin-error"><h3>কিছু একটা সমস্যা হয়েছে</h3><p>পেজটি লোড করা যায়নি। আবার চেষ্টা করুন।</p></div>';
  });
}

for (const button of navButtons) {
  button.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    activateTab(button.dataset.tab);
  });
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-go-tab]');
  if (!target) return;
  const anchor = target.closest('a[href]');
  if (anchor && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) return;
  event.preventDefault();
  activateTab(target.dataset.goTab);
});

window.addEventListener('popstate', () => {
  const tab = tabFromPath();
  if (tab !== currentTab) activateTab(tab, { updateHistory: false });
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
      window.location.replace('/admin');
    } catch (error) {
      toast(error?.message || 'লগআউট করা যায়নি। আবার চেষ্টা করুন।', 'error');
    }
  });
});

document.addEventListener('admin:data-changed', (event) => {
  refreshNavBadges();
  if (event.detail?.source === 'orders' && currentTab === 'dashboard') {
    activateTab('dashboard', { updateHistory: false });
  }
});

async function initSession() {
  try {
    const { user } = await adminApi('/api/admin/session');
    if (userName) userName.textContent = user?.name || user?.email || 'Admin';
  } catch (error) {
    toast(error?.message || 'সেশন যাচাই করা যায়নি। আবার চেষ্টা করুন।', 'error');
  }
}

async function start() {
  await initSession();
  activateTab(tabFromPath(), { replace: true });
  refreshNavBadges();
  setInterval(() => {
    adminApi('/api/admin/session').catch(() => {});
  }, 15 * 60 * 1000);
}

start();

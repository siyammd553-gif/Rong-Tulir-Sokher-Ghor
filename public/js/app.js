import { api } from './api.js';
import { cart } from './store.js';
import { escapeHtml, toBn, whatsappLink } from './utils.js';
import { setupModals } from './components/modals.js';
import { showToast } from './components/toast.js';
import { initBannerSlider, showBannerError } from './components/bannerSlider.js';
import { initReviewSlider, showReviewsError } from './components/reviewSlider.js';
import { productCardMarkup, productSkeletons } from './components/productCard.js';
import { createCartDrawer } from './components/cart.js';
import { createProductModal } from './components/productModal.js';
import { openCheckoutModal } from './components/checkout.js';
import { openCustomOrderModal } from './components/customOrder.js';
import { openReviewModal } from './components/reviewForm.js';
import { setupContactForm } from './components/contactForm.js';
import { showOrderSuccess, showCustomSuccess, showReviewSuccess } from './components/success.js';

const state = {
  settings: null,
  siteLoaded: false,
  siteRetries: 0,
  categories: [],
  products: [],
  productsById: new Map(),
  productsLoading: true,
  productsLoaded: false,
  productsError: '',
  activeCategory: 'all'
};

let cartDrawer = null;
let productModal = null;
let productsToken = 0;
let bannersToken = 0;
let reviewsToken = 0;

function formatWhatsappDisplay(number) {
  const digits = String(number || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 13 && digits.startsWith('880')) {
    return `+880 ${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+880 ${digits.slice(1, 5)}-${digits.slice(5)}`;
  }
  return `+${digits}`;
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el && value) el.textContent = value;
}

function setLink(id, href, { hideWhenEmpty = false } = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  if (href) {
    el.setAttribute('href', href);
    el.hidden = false;
  } else if (hideWhenEmpty) {
    el.hidden = true;
  }
}

function applySiteSettings(settings) {
  if (!settings) return;

  if (settings.brandName) {
    document.querySelectorAll('.brand-name').forEach((el) => { el.textContent = settings.brandName; });
    document.title = `${settings.brandName} | হাতে তৈরি ও হাতে আঁকা শখের সৃষ্টি`;
  }
  if (settings.brandTagline) {
    document.querySelectorAll('.brand-tag').forEach((el) => { el.textContent = settings.brandTagline; });
  }

  const phone = String(settings.phone || '').trim();
  const phoneHref = phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '';
  setText('contact-phone-value', phone);
  setText('contact-whatsapp-value', formatWhatsappDisplay(settings.whatsapp));
  setText('contact-email-value', settings.email);
  setText('contact-address-value', settings.address);
  setText('footer-phone', phone);
  setText('footer-email', settings.email);
  setText('footer-address', settings.address);
  setLink('contact-phone-link', phoneHref, { hideWhenEmpty: true });
  setLink('footer-phone', phoneHref, { hideWhenEmpty: true });

  const email = String(settings.email || '').trim();
  const emailHref = email ? `mailto:${email}` : '';
  setLink('contact-email-link', emailHref, { hideWhenEmpty: true });
  setLink('footer-email', emailHref, { hideWhenEmpty: true });

  const genericMessage = 'আসসালামু আলাইকুম! রং তুলির শখের ঘর সম্পর্কে জানতে চাই।';
  const customMessage = 'আসসালামু আলাইকুম! আমি একটি কাস্টম অর্ডার করতে চাই।';
  const waHref = whatsappLink(settings.whatsapp, genericMessage);
  const customWaHref = whatsappLink(settings.whatsapp, customMessage);
  setLink('contact-whatsapp-link', waHref, { hideWhenEmpty: true });
  setLink('contact-whatsapp-social', waHref, { hideWhenEmpty: true });
  setLink('footer-whatsapp', waHref, { hideWhenEmpty: true });
  setLink('custom-whatsapp', customWaHref, { hideWhenEmpty: true });

  const facebook = String(settings.facebook || '').trim();
  const instagram = String(settings.instagram || '').trim();
  setLink('contact-facebook', facebook, { hideWhenEmpty: true });
  setLink('contact-instagram', instagram, { hideWhenEmpty: true });
  setLink('footer-facebook', facebook, { hideWhenEmpty: true });
  setLink('footer-instagram', instagram, { hideWhenEmpty: true });

  const contactSocialRow = document.querySelector('.contact-socials .social-row');
  if (contactSocialRow && [...contactSocialRow.children].every((child) => child.hidden)) {
    contactSocialRow.closest('.contact-socials')?.setAttribute('hidden', '');
  }
  const footerSocials = document.querySelector('.footer-socials');
  if (footerSocials && [...footerSocials.children].every((child) => child.hidden)) {
    footerSocials.hidden = true;
  }
}

async function loadSite() {
  try {
    const data = await api('/api/site');
    state.settings = data.settings;
    state.siteLoaded = true;
    applySiteSettings(data.settings);
    cartDrawer?.render();
  } catch {
    if (state.siteRetries < 3) {
      state.siteRetries += 1;
      setTimeout(loadSite, 2500);
    } else {
      showToast('সাইটের তথ্য লোড করা যায়নি। পেজটি একবার রিফ্রেশ করুন।', 'error');
    }
  }
}

function deriveCategories() {
  const map = new Map();
  for (const product of state.products) {
    const category = product.category;
    if (category && !map.has(category.slug)) map.set(category.slug, category);
  }
  return [...map.values()];
}

function availableCategories() {
  return state.categories.length ? state.categories : deriveCategories();
}

function renderFilters() {
  const filtersEl = document.getElementById('category-filters');
  if (!filtersEl) return;
  const categories = availableCategories();
  if (categories.length && state.activeCategory !== 'all' && !categories.some((c) => c.slug === state.activeCategory)) {
    state.activeCategory = 'all';
  }
  const buttons = [{ slug: 'all', label: 'All' }, ...categories.map((category) => ({
    slug: category.slug,
    label: category.nameEn || category.name
  }))];
  filtersEl.innerHTML = buttons.map((button) => {
    const active = state.activeCategory === button.slug;
    return `<button type="button" class="filter-btn${active ? ' is-active' : ''}" role="tab" aria-selected="${active}" data-category="${escapeHtml(button.slug)}">${escapeHtml(button.label)}</button>`;
  }).join('');
}

function renderProducts() {
  const grid = document.getElementById('product-grid');
  if (!grid) return;
  grid.setAttribute('aria-busy', 'false');

  if (state.productsError) {
    grid.innerHTML = `
      <div class="state-block is-error">
        <h3>পণ্যগুলো এখন লোড হচ্ছে না</h3>
        <p>${escapeHtml(state.productsError)}</p>
        <button type="button" class="btn btn-outline" data-retry-products>আবার চেষ্টা করুন</button>
      </div>`;
    return;
  }

  const filtered = state.activeCategory === 'all'
    ? state.products
    : state.products.filter((product) => product.category?.slug === state.activeCategory);

  if (!filtered.length) {
    const hasAny = state.products.length > 0;
    grid.innerHTML = `
      <div class="state-block is-empty">
        <h3>${hasAny ? 'এই ক্যাটাগরিতে এখনো কোনো পণ্য নেই' : 'পণ্য আসছে শীঘ্রই'}</h3>
        <p>${hasAny ? 'অন্য কোনো ক্যাটাগরি দেখুন অথবা সব পণ্য একসাথে দেখুন।' : 'আমাদের শখের সৃষ্টিগুলো খুব শিগগিরই এখানে যোগ করা হবে।'}</p>
        ${hasAny && state.activeCategory !== 'all' ? '<button type="button" class="btn btn-outline" data-reset-filter>সব পণ্য দেখুন</button>' : ''}
      </div>`;
    return;
  }

  grid.innerHTML = filtered.map(productCardMarkup).join('');
}

function setCategory(slug) {
  state.activeCategory = slug || 'all';
  renderFilters();
  if (!state.productsLoading) renderProducts();
}

async function loadCategories() {
  try {
    const data = await api('/api/categories');
    state.categories = data.categories || [];
  } catch {
    state.categories = [];
  }
  renderFilters();
}

async function loadProducts({ silent = false } = {}) {
  const grid = document.getElementById('product-grid');
  if (!silent) {
    state.productsLoading = true;
    state.productsError = '';
    if (grid) {
      grid.setAttribute('aria-busy', 'true');
      grid.innerHTML = productSkeletons(8);
    }
    cartDrawer?.render();
  }
  const token = ++productsToken;
  try {
    const data = await api('/api/products');
    if (token !== productsToken) return;
    state.products = data.products || [];
    state.productsById = new Map(state.products.map((product) => [product.id, product]));
    state.productsLoaded = true;
    state.productsLoading = false;
    state.productsError = '';
    cart.prune(state.productsById);
    renderFilters();
    renderProducts();
    cartDrawer?.render();
  } catch (error) {
    if (token !== productsToken || silent) return;
    state.productsLoading = false;
    state.productsError = error.message || 'পণ্য লোড করা যায়নি। আবার চেষ্টা করুন।';
    renderFilters();
    renderProducts();
    cartDrawer?.render();
  }
}

async function loadBanners() {
  const slider = document.getElementById('banner-slider');
  const track = document.getElementById('banner-track');
  const dots = document.getElementById('banner-dots');
  const prev = document.getElementById('banner-prev');
  const next = document.getElementById('banner-next');
  if (!slider || !track) return;
  track.style.transform = 'none';
  track.innerHTML = '<div class="banner-skeleton" aria-hidden="true"></div>';
  slider.classList.remove('is-error');
  if (dots) dots.innerHTML = '';
  if (prev) prev.hidden = true;
  if (next) next.hidden = true;
  const token = ++bannersToken;
  try {
    const data = await api('/api/banners');
    if (token !== bannersToken) return;
    initBannerSlider(data.banners || []);
  } catch (error) {
    if (token !== bannersToken) return;
    showBannerError(error.message || 'ব্যানার লোড করা যায়নি।', () => loadBanners());
  }
}

async function loadReviews() {
  const track = document.getElementById('reviews-track');
  const dots = document.getElementById('reviews-dots');
  const prev = document.getElementById('reviews-prev');
  const next = document.getElementById('reviews-next');
  if (!track) return;
  track.style.transform = 'none';
  track.innerHTML = `
    <div class="state-block" style="flex: 1 0 100%;">
      <span class="spinner" aria-hidden="true"></span>
      <p>কাস্টমারদের ভালোবাসার গল্পগুলো আসছে…</p>
    </div>`;
  if (dots) dots.innerHTML = '';
  if (prev) prev.disabled = true;
  if (next) next.disabled = true;
  const token = ++reviewsToken;
  try {
    const data = await api('/api/reviews');
    if (token !== reviewsToken) return;
    initReviewSlider(data.reviews || []);
  } catch (error) {
    if (token !== reviewsToken) return;
    showReviewsError(error.message || 'রিভিউ লোড করা যায়নি।', () => loadReviews());
  }
}

function scrollToProducts() {
  const target = document.getElementById('products');
  if (!target) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

function addToCartFromCard(product) {
  if (!product || !product.inStock || product.stock <= 0) {
    showToast('এই পণ্যটি এখন স্টকে নেই।', 'error');
    return;
  }
  const current = cart.getQty(product.id);
  const limit = Math.max(1, Math.min(20, product.stock));
  if (current >= limit) {
    if (current >= product.stock) {
      showToast(`"${product.name}" এর সব স্টক ইতিমধ্যে আপনার কার্টে আছে।`, 'error');
    } else {
      showToast(`এই পণ্য সর্বোচ্চ ${toBn(limit)}টি যোগ করা যাবে।`, 'error');
    }
    return;
  }
  const result = cart.add(product.id, 1, product.stock);
  if (result.added) showToast(`${product.name} কার্টে যোগ হয়েছে।`);
  else showToast('পণ্যটি কার্টে যোগ করা যায়নি।', 'error');
}

function handleCheckout() {
  if (!state.siteLoaded) {
    showToast('দয়া করে একটু অপেক্ষা করুন, সাইটের তথ্য লোড হচ্ছে।', 'error');
    return;
  }
  if (!state.productsLoaded) {
    showToast('পণ্যের তথ্য লোড হচ্ছে, একটু পর আবার চেষ্টা করুন।', 'error');
    return;
  }
  const opened = openCheckoutModal({
    site: state.settings,
    productsById: state.productsById,
    onOrderSuccess: (order, whatsapp) => {
      cartDrawer?.close({ restoreFocus: false });
      showOrderSuccess(order, whatsapp);
      loadProducts({ silent: true });
    }
  });
  if (opened) cartDrawer?.close({ restoreFocus: false });
}

function setupHeader() {
  const header = document.getElementById('site-header');
  const nav = document.getElementById('main-nav');
  const toggle = document.getElementById('menu-toggle');
  const navLinks = [...document.querySelectorAll('.nav-link')];
  const sections = navLinks.map((link) => {
    const id = link.getAttribute('href')?.replace('#', '');
    const el = id ? document.getElementById(id) : null;
    return el ? { link, el } : null;
  }).filter(Boolean);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setMenu(open) {
    if (!nav || !toggle) return;
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন');
  }

  toggle?.addEventListener('click', () => {
    const isOpen = toggle.getAttribute('aria-expanded') === 'true';
    setMenu(!isOpen);
  });
  nav?.addEventListener('click', (event) => {
    if (event.target.closest('.nav-link')) setMenu(false);
  });
  document.addEventListener('click', (event) => {
    if (toggle?.getAttribute('aria-expanded') !== 'true') return;
    if (event.target.closest('#main-nav') || event.target.closest('#menu-toggle')) return;
    setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') setMenu(false);
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1020) setMenu(false);
  });

  let ticking = false;
  function updateOnScroll() {
    header?.classList.toggle('is-scrolled', window.scrollY > 14);
    if (!sections.length) return;
    const marker = window.scrollY + Math.min(window.innerHeight * 0.38, 340);
    const ordered = [...sections].sort((a, b) => (
      a.el.getBoundingClientRect().top + window.scrollY
    ) - (
      b.el.getBoundingClientRect().top + window.scrollY
    ));
    let active = ordered[0];
    for (const section of ordered) {
      if (section.el.getBoundingClientRect().top + window.scrollY <= marker) active = section;
      else break;
    }
    sections.forEach(({ link }) => {
      const isActive = link === active.link;
      link.classList.toggle('is-active', isActive);
      if (isActive) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function requestScrollUpdate() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateOnScroll();
      ticking = false;
    });
  }

  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate);
  updateOnScroll();

  const revealEls = [...document.querySelectorAll('.reveal')];
  if (reduced || !('IntersectionObserver' in window)) {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  } else {
    revealEls.forEach((el) => el.classList.add('reveal-init'));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach((el) => observer.observe(el));
  }
}

function setupInteractions() {
  const filtersEl = document.getElementById('category-filters');
  filtersEl?.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-category]');
    if (button) setCategory(button.dataset.category);
  });

  document.querySelectorAll('[data-footer-cat]').forEach((link) => {
    link.addEventListener('click', () => {
      setCategory(link.dataset.footerCat);
    });
  });

  const grid = document.getElementById('product-grid');
  grid?.addEventListener('click', (event) => {
    if (event.target.closest('[data-retry-products]')) {
      loadProducts();
      return;
    }
    if (event.target.closest('[data-reset-filter]')) {
      setCategory('all');
      return;
    }
    const control = event.target.closest('[data-action]');
    if (!control) return;
    const product = state.productsById.get(Number(control.dataset.id));
    if (!product) return;
    if (control.dataset.action === 'view') productModal?.open(product);
    else if (control.dataset.action === 'add') addToCartFromCard(product);
  });

  document.getElementById('custom-order-btn')?.addEventListener('click', () => {
    if (!state.siteLoaded) {
      showToast('দয়া করে একটু অপেক্ষা করুন, সাইটের তথ্য লোড হচ্ছে।', 'error');
      return;
    }
    openCustomOrderModal({
      site: state.settings,
      categories: availableCategories(),
      onSuccess: (result) => showCustomSuccess(result, state.settings.whatsapp)
    });
  });

  document.getElementById('write-review-btn')?.addEventListener('click', () => {
    if (!state.siteLoaded) {
      showToast('দয়া করে একটু অপেক্ষা করুন, সাইটের তথ্য লোড হচ্ছে।', 'error');
      return;
    }
    openReviewModal({
      site: state.settings,
      onSuccess: (result) => showReviewSuccess(result.message)
    });
  });
}

function init() {
  setupModals();
  setupHeader();
  setupContactForm();
  productModal = createProductModal();
  cartDrawer = createCartDrawer({
    getProduct: (id) => state.productsById.get(id),
    getSite: () => state.settings,
    isCartLoading: () => state.productsLoading && !state.productsLoaded,
    onCheckout: handleCheckout,
    onBrowse: scrollToProducts
  });
  setupInteractions();
  loadSite();
  loadCategories();
  loadProducts();
  loadBanners();
  loadReviews();
}

init();

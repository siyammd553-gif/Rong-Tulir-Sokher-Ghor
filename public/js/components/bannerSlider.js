import { escapeHtml, safeLink } from '../utils.js';

function slideMarkup(banner, index, total) {
  const href = safeLink(banner.ctaLink);
  const external = /^https?:\/\//i.test(href);
  const cta = banner.ctaText && href
    ? `<a class="btn" href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(banner.ctaText)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>`
    : '';
  const active = index === 0;
  return `
    <article class="banner-slide${active ? ' is-active' : ''}" role="group" aria-roledescription="slide" aria-label="${index + 1} / ${total}"${active ? '' : ' aria-hidden="true"'}>
      <img src="${escapeHtml(banner.image)}" alt="${escapeHtml(banner.title)}" width="1600" height="760"${active ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">
      <div class="banner-content">
        <div class="banner-content-inner">
          <div class="banner-copy">
            ${banner.badge ? `<span class="banner-badge">${escapeHtml(banner.badge)}</span>` : ''}
            <h2>${escapeHtml(banner.title)}</h2>
            ${banner.subtitle ? `<p>${escapeHtml(banner.subtitle)}</p>` : ''}
            ${cta}
          </div>
        </div>
      </div>
    </article>`;
}

export function showBannerError(message, onRetry) {
  const track = document.getElementById('banner-track');
  const slider = document.getElementById('banner-slider');
  const dots = document.getElementById('banner-dots');
  const prev = document.getElementById('banner-prev');
  const next = document.getElementById('banner-next');
  if (!track) return;
  slider?.classList.add('is-error');
  if (dots) dots.innerHTML = '';
  if (prev) prev.hidden = true;
  if (next) next.hidden = true;
  track.innerHTML = `
    <div class="banner-error">
      <span class="banner-error-mark" aria-hidden="true">!</span>
      <h2>ব্যানারগুলো এখন দেখা যাচ্ছে না</h2>
      <p>${escapeHtml(message || 'একটু পর আবার চেষ্টা করুন।')}</p>
      ${typeof onRetry === 'function' ? '<button type="button" class="btn" id="banner-retry-btn">আবার চেষ্টা করুন</button>' : ''}
    </div>`;
  if (typeof onRetry === 'function') {
    track.querySelector('#banner-retry-btn')?.addEventListener('click', () => onRetry());
  }
}

export function initBannerSlider(banners) {
  const slider = document.getElementById('banner-slider');
  const track = document.getElementById('banner-track');
  const dots = document.getElementById('banner-dots');
  const prev = document.getElementById('banner-prev');
  const next = document.getElementById('banner-next');
  if (!slider || !track) return;

  const list = Array.isArray(banners) ? banners : [];
  if (!list.length) {
    showBannerError('বর্তমানে কোনো ব্যানার যোগ করা নেই।', null);
    if (prev) prev.hidden = true;
    if (next) next.hidden = true;
    return;
  }

  slider.classList.remove('is-error');
  track.innerHTML = list.map((banner, index) => slideMarkup(banner, index, list.length)).join('');
  if (dots) {
    dots.innerHTML = list.map((banner, index) => (
      `<button type="button" role="tab" aria-label="${index + 1} নম্বর ব্যানার" aria-selected="${index === 0}" class="${index === 0 ? 'is-active' : ''}" data-index="${index}"></button>`
    )).join('');
  }
  if (prev) prev.hidden = list.length < 2;
  if (next) next.hidden = list.length < 2;

  const slides = [...track.children];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duration = 5600;
  let index = 0;
  let timer = null;
  let paused = false;
  let pointerStart = null;

  function updateDots() {
    if (!dots) return;
    [...dots.children].forEach((dot, dotIndex) => {
      const active = dotIndex === index;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-selected', String(active));
    });
  }

  function stopAuto() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function startAuto() {
    stopAuto();
    if (reducedMotion || paused || list.length < 2 || document.hidden) return;
    timer = setInterval(() => {
      if (paused || document.hidden) return;
      goTo(index + 1, false);
    }, duration);
  }

  function goTo(target, restart = true) {
    index = (target + list.length) % list.length;
    track.style.transform = `translateX(-${index * 100}%)`;
    slides.forEach((slide, slideIndex) => {
      const active = slideIndex === index;
      slide.classList.toggle('is-active', active);
      if (active) slide.removeAttribute('aria-hidden');
      else slide.setAttribute('aria-hidden', 'true');
    });
    updateDots();
    if (restart) startAuto();
  }

  prev?.addEventListener('click', () => goTo(index - 1));
  next?.addEventListener('click', () => goTo(index + 1));
  dots?.addEventListener('click', (event) => {
    const dot = event.target.closest('button[data-index]');
    if (!dot) return;
    goTo(Number(dot.dataset.index));
  });

  slider.addEventListener('mouseenter', () => {
    paused = true;
    stopAuto();
  });
  slider.addEventListener('mouseleave', () => {
    paused = false;
    startAuto();
  });
  slider.addEventListener('focusin', () => {
    paused = true;
    stopAuto();
  });
  slider.addEventListener('focusout', (event) => {
    if (slider.contains(event.relatedTarget)) return;
    paused = false;
    startAuto();
  });
  slider.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(index + 1);
    }
  });
  slider.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    pointerStart = event.clientX;
  });
  slider.addEventListener('pointerup', (event) => {
    if (pointerStart === null) return;
    const diff = event.clientX - pointerStart;
    pointerStart = null;
    if (Math.abs(diff) < 45) return;
    goTo(diff < 0 ? index + 1 : index - 1);
  });
  slider.addEventListener('pointercancel', () => {
    pointerStart = null;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAuto();
    else startAuto();
  });

  startAuto();
}

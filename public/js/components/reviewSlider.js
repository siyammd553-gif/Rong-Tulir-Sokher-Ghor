import { escapeHtml, initials, starsHtml, debounce } from '../utils.js';

function reviewMarkup(review) {
  const hasPhoto = Boolean(review.photo);
  const avatar = hasPhoto
    ? `<img src="${escapeHtml(review.photo)}" alt="${escapeHtml(review.name)}" width="46" height="46" loading="lazy" decoding="async">`
    : escapeHtml(initials(review.name));
  return `
    <article class="review-card" aria-label="${escapeHtml(review.name)}-এর রিভিউ">
      <div class="review-stars" role="img" aria-label="৫ এর মধ্যে ${Number(review.rating) || 0} স্টার">${starsHtml(review.rating)}</div>
      <p class="review-text">${escapeHtml(review.text)}</p>
      <footer class="review-footer">
        <span class="review-avatar" aria-hidden="true">${avatar}</span>
        <span>
          <span class="review-name">${escapeHtml(review.name)}</span>
          ${review.productName ? `<span class="review-product">${escapeHtml(review.productName)}</span>` : ''}
        </span>
        <span class="review-meta-right" title="যাচাইকৃত রিভিউ" aria-label="যাচাইকৃত রিভিউ">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.3 1.7 2.8-.2.9 2.7 2.3 1.7-1 2.7 1 2.7-2.3 1.7-.9 2.7-2.8-.2L12 21l-2.3-1.7-2.8.2-.9-2.7L3.7 15l1-2.7-1-2.7 2.3-1.7.9-2.7 2.8.2L12 3Z"/><path d="m8.8 12.2 2.2 2.2 4.2-4.4"/></svg>
        </span>
      </footer>
    </article>`;
}

export function showReviewsError(message, onRetry) {
  const track = document.getElementById('reviews-track');
  const dots = document.getElementById('reviews-dots');
  const prev = document.getElementById('reviews-prev');
  const next = document.getElementById('reviews-next');
  if (!track) return;
  track.style.transform = 'none';
  if (dots) dots.innerHTML = '';
  if (prev) prev.disabled = true;
  if (next) next.disabled = true;
  track.innerHTML = `
    <div class="state-block is-error" style="flex: 1 0 100%;">
      <h3>রিভিউগুলো এখন লোড হচ্ছে না</h3>
      <p>${escapeHtml(message || 'একটু পর আবার চেষ্টা করুন।')}</p>
      <button type="button" class="btn btn-outline" id="reviews-retry-btn">আবার চেষ্টা করুন</button>
    </div>`;
  track.querySelector('#reviews-retry-btn')?.addEventListener('click', () => {
    if (typeof onRetry === 'function') onRetry();
  });
}

export function initReviewSlider(reviews) {
  const track = document.getElementById('reviews-track');
  const viewport = document.getElementById('reviews-viewport');
  const dots = document.getElementById('reviews-dots');
  const prev = document.getElementById('reviews-prev');
  const next = document.getElementById('reviews-next');
  if (!track || !viewport) return;

  const list = Array.isArray(reviews) ? reviews : [];
  if (!list.length) {
    track.style.transform = 'none';
    track.innerHTML = `
      <div class="state-block is-empty" style="flex: 1 0 100%;">
        <h3>এখনো কোনো রিভিউ নেই</h3>
        <p>আপনি প্রথম রিভিউটি দিতে পারেন — আপনার অভিজ্ঞতা অন্য কাস্টমারদের সাহায্য করবে।</p>
      </div>`;
    if (dots) dots.innerHTML = '';
    if (prev) prev.disabled = true;
    if (next) next.disabled = true;
    return;
  }

  track.innerHTML = list.map(reviewMarkup).join('');
  const cards = [...track.children];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const interval = 5200;
  let index = 0;
  let timer = null;
  let paused = false;
  let pointerStart = null;

  function visibleCount() {
    const value = Number.parseInt(getComputedStyle(track).getPropertyValue('--per-view'), 10);
    return Number.isFinite(value) && value > 0 ? value : 1;
  }

  function maxIndex() {
    return Math.max(0, cards.length - visibleCount());
  }

  function pageCount() {
    return maxIndex() + 1;
  }

  function buildDots() {
    if (!dots) return;
    if (maxIndex() <= 0) {
      dots.innerHTML = '';
      return;
    }
    const pages = pageCount();
    dots.innerHTML = Array.from({ length: pages }, (_, i) => (
      `<button type="button" aria-label="${i + 1} নম্বর রিভিউ স্লাইড" class="${i === index ? 'is-active' : ''}" data-index="${i}"></button>`
    )).join('');
  }

  function updateControls() {
    if (prev) prev.disabled = maxIndex() <= 0;
    if (next) next.disabled = maxIndex() <= 0;
    if (dots) {
      [...dots.children].forEach((dot, dotIndex) => {
        dot.classList.toggle('is-active', dotIndex === index);
      });
    }
  }

  function positionTrack() {
    if (!cards.length) return;
    const gap = Number.parseFloat(getComputedStyle(track).getPropertyValue('--review-gap')) || 0;
    const step = cards[0].getBoundingClientRect().width + gap;
    track.style.transform = `translateX(-${index * step}px)`;
  }

  function stopAuto() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function startAuto() {
    stopAuto();
    if (reducedMotion || paused || maxIndex() <= 0 || document.hidden) return;
    timer = setInterval(() => {
      if (paused || document.hidden) return;
      goTo(index >= maxIndex() ? 0 : index + 1, false);
    }, interval);
  }

  function goTo(target, restart = true) {
    const max = maxIndex();
    index = Math.max(0, Math.min(max, target));
    positionTrack();
    updateControls();
    if (restart) startAuto();
  }

  function refresh() {
    const max = maxIndex();
    if (index > max) index = max;
    buildDots();
    positionTrack();
    updateControls();
    startAuto();
  }

  prev?.addEventListener('click', () => {
    const max = maxIndex();
    goTo(index <= 0 ? max : index - 1);
  });
  next?.addEventListener('click', () => {
    const max = maxIndex();
    goTo(index >= max ? 0 : index + 1);
  });
  dots?.addEventListener('click', (event) => {
    const dot = event.target.closest('button[data-index]');
    if (!dot) return;
    goTo(Number(dot.dataset.index));
  });

  viewport.addEventListener('mouseenter', () => {
    paused = true;
    stopAuto();
  });
  viewport.addEventListener('mouseleave', () => {
    paused = false;
    startAuto();
  });
  viewport.addEventListener('focusin', () => {
    paused = true;
    stopAuto();
  });
  viewport.addEventListener('focusout', (event) => {
    if (viewport.contains(event.relatedTarget)) return;
    paused = false;
    startAuto();
  });
  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    pointerStart = event.clientX;
  });
  viewport.addEventListener('pointerup', (event) => {
    if (pointerStart === null) return;
    const diff = event.clientX - pointerStart;
    pointerStart = null;
    if (Math.abs(diff) < 45) return;
    const max = maxIndex();
    if (max <= 0) return;
    if (diff < 0) goTo(index >= max ? 0 : index + 1);
    else goTo(index <= 0 ? max : index - 1);
  });
  viewport.addEventListener('pointercancel', () => {
    pointerStart = null;
  });

  window.addEventListener('resize', debounce(refresh, 140));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopAuto();
    else startAuto();
  });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(debounce(() => {
      const max = maxIndex();
      if (index > max) index = max;
      buildDots();
      positionTrack();
      updateControls();
    }, 100));
    observer.observe(viewport);
  }

  buildDots();
  requestAnimationFrame(() => {
    positionTrack();
    updateControls();
    startAuto();
  });
}

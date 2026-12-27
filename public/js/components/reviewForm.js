import { api } from '../api.js';
import { closeModal, openModal } from './modals.js';
import { showToast } from './toast.js';

const STAR_PATH = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.6 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.7l-5.5 3.1 1.3-6.2L3.1 9.3l6.3-.7L12 2.8Z"/></svg>';
const RATING_LABELS = ['খুব খারাপ', 'খারাপ', 'মাঝারি', 'ভালো', 'দারুণ'];

export function openReviewModal({ site, onSuccess }) {
  const body = document.getElementById('review-modal-body');
  if (!body) return false;
  if (!site) {
    showToast('দয়া করে একটু অপেক্ষা করুন, তথ্য লোড হচ্ছে।', 'error');
    return false;
  }

  let rating = 5;

  body.innerHTML = `
    <form id="review-form" novalidate>
      <div class="form-head">
        <h3>আপনার অভিজ্ঞতা লিখুন</h3>
        <p>আপনার মতামত অন্য কাস্টমারদের সঠিক সিদ্ধান্ত নিতে সাহায্য করবে।</p>
      </div>
      <div class="form-row two">
        <label class="field">
          <span>আপনার নাম <em>*</em></span>
          <input type="text" name="name" required minlength="2" maxlength="60" autocomplete="name" placeholder="আপনার নাম">
        </label>
        <label class="field">
          <span>পণ্যের নাম <small>(ঐচ্ছিক)</small></span>
          <input type="text" name="product_name" maxlength="120" placeholder="যেমন: হাতে আঁকা কাপ">
        </label>
      </div>
      <div class="field">
        <span>রেটিং <em>*</em></span>
        <div class="star-picker" id="star-picker" role="radiogroup" aria-label="রেটিং দিন">
          ${[1, 2, 3, 4, 5].map((value) => `
            <button type="button" role="radio" aria-checked="${value === rating}" aria-label="${value} স্টার" data-rating="${value}" class="${value <= rating ? 'is-active' : ''}">${STAR_PATH}</button>`).join('')}
          <span class="rating-label" id="rating-label">${RATING_LABELS[rating - 1]}</span>
        </div>
        <input type="hidden" name="rating" value="${rating}">
      </div>
      <label class="field">
        <span>আপনার রিভিউ <em>*</em></span>
        <textarea name="text" rows="4" required minlength="10" maxlength="800" placeholder="পণ্যের মান, প্যাকেজিং বা সার্ভিস সম্পর্কে আপনার অভিজ্ঞতা লিখুন…"></textarea>
      </label>
      <p class="form-error" id="review-error" role="alert" hidden></p>
      <button type="submit" class="btn btn-primary full-btn" id="review-submit">
        রিভিউ জমা দিন
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      </button>
    </form>`;

  const form = body.querySelector('#review-form');
  const picker = body.querySelector('#star-picker');
  const hiddenInput = form.querySelector('input[name="rating"]');
  const ratingLabel = body.querySelector('#rating-label');
  const errorEl = body.querySelector('#review-error');
  const submitBtn = body.querySelector('#review-submit');
  const submitDefault = submitBtn.innerHTML;

  function setRating(value) {
    rating = Math.max(1, Math.min(5, Number(value) || 5));
    hiddenInput.value = String(rating);
    ratingLabel.textContent = RATING_LABELS[rating - 1];
    [...picker.querySelectorAll('button[data-rating]')].forEach((button) => {
      const active = Number(button.dataset.rating) <= rating;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-checked', String(Number(button.dataset.rating) === rating));
    });
  }

  picker.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-rating]');
    if (!button) return;
    setRating(button.dataset.rating);
  });

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    errorEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const data = new FormData(form);
    const payload = {
      name: String(data.get('name') || '').trim(),
      product_name: String(data.get('product_name') || '').trim(),
      rating,
      text: String(data.get('text') || '').trim()
    };

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>রিভিউ পাঠানো হচ্ছে…';
    try {
      const result = await api('/api/reviews', { method: 'POST', body: payload });
      closeModal('review-modal');
      if (typeof onSuccess === 'function') onSuccess(result);
    } catch (error) {
      showError(error.message || 'রিভিউ পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitDefault;
    }
  });

  openModal('review-modal');
  return true;
}

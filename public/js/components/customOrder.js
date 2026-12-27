import { api } from '../api.js';
import { compressImage } from '../image.js';
import { escapeHtml } from '../utils.js';
import { closeModal, openModal } from './modals.js';
import { showToast } from './toast.js';

export function openCustomOrderModal({ site, categories, onSuccess }) {
  const body = document.getElementById('custom-modal-body');
  if (!body) return false;
  if (!site) {
    showToast('দয়া করে একটু অপেক্ষা করুন, তথ্য লোড হচ্ছে।', 'error');
    return false;
  }

  const options = (categories || []).map((category) => (
    `<option value="${escapeHtml(category.name)}">${escapeHtml(category.name)}</option>`
  )).join('');

  body.innerHTML = `
    <form id="custom-order-form" novalidate>
      <div class="form-head">
        <h3>কাস্টম অর্ডারের বিবরণ</h3>
        <p>আপনার আইডিয়া যত বিস্তারিত লিখবেন, তত সুন্দরভাবে আমরা তা তৈরি করতে পারব।</p>
      </div>
      <div class="form-row two">
        <label class="field">
          <span>আপনার নাম <em>*</em></span>
          <input type="text" name="name" required minlength="2" maxlength="80" autocomplete="name" placeholder="পুরো নাম">
        </label>
        <label class="field">
          <span>মোবাইল নম্বর <em>*</em></span>
          <input type="tel" name="phone" required autocomplete="tel" inputmode="tel" placeholder="01XXXXXXXXX" maxlength="20">
        </label>
      </div>
      <label class="field">
        <span>কী ধরনের পণ্য চান? <em>*</em></span>
        <select name="product_type" required>
          <option value="" disabled selected>পণ্যের ধরন বেছে নিন</option>
          ${options}
          <option value="অন্য কিছু / নিজের আইডিয়া">অন্য কিছু / নিজের আইডিয়া</option>
        </select>
      </label>
      <label class="field">
        <span>ডিজাইনের বিবরণ <em>*</em></span>
        <textarea name="description" rows="5" required minlength="10" maxlength="1500" placeholder="রঙ, সাইজ, লেখা, নাম বা ডিজাইনের আইডিয়া বিস্তারিত লিখুন…"></textarea>
      </label>
      <label class="field">
        <span>রেফারেন্স ছবি <small>(ঐচ্ছিক)</small></span>
        <input type="file" name="reference" id="custom-reference" accept="image/jpeg,image/png,image/webp,image/gif">
        <span class="field-hint">JPG, PNG, WEBP বা GIF — সর্বোচ্চ ৪MB। ছবি স্বয়ংক্রিয়ভাবে ছোট করে পাঠানো হবে।</span>
      </label>
      <p class="form-error" id="custom-error" role="alert" hidden></p>
      <button type="submit" class="btn btn-primary full-btn" id="custom-submit">
        রিকোয়েস্ট পাঠান
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      </button>
    </form>`;

  const form = body.querySelector('#custom-order-form');
  const errorEl = body.querySelector('#custom-error');
  const submitBtn = body.querySelector('#custom-submit');
  const submitDefault = submitBtn.innerHTML;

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
    const phoneDigits = String(data.get('phone') || '').replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      showError('মোবাইল নম্বর সঠিকভাবে দিন (১০–১৫ ডিজিট)।');
      return;
    }

    const payload = new FormData();
    payload.append('name', String(data.get('name') || '').trim());
    payload.append('phone', String(data.get('phone') || '').trim());
    payload.append('product_type', String(data.get('product_type') || '').trim());
    payload.append('description', String(data.get('description') || '').trim());

    const fileInput = body.querySelector('#custom-reference');
    const file = fileInput?.files?.[0];
    if (file) {
      payload.append('reference', file);
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>রিকোয়েস্ট পাঠানো হচ্ছে…';
    try {
      if (file) {
        submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>ছবি প্রস্তুত হচ্ছে…';
        const compressed = await compressImage(file, { maxWidth: 1600, maxHeight: 1600, quality: 0.82 });
        payload.set('reference', compressed);
        submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>রিকোয়েস্ট পাঠানো হচ্ছে…';
      }
      const result = await api('/api/custom-orders', { method: 'POST', body: payload });
      closeModal('custom-modal');
      if (typeof onSuccess === 'function') onSuccess(result);
    } catch (error) {
      showError(error.message || 'রিকোয়েস্ট পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitDefault;
    }
  });

  openModal('custom-modal');
  return true;
}

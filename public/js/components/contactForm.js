import { api } from '../api.js';

export function setupContactForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;
  const errorEl = document.getElementById('contact-error');
  const successEl = document.getElementById('contact-success');
  const submitBtn = document.getElementById('contact-submit');
  if (!submitBtn) return;
  const submitDefault = submitBtn.innerHTML;

  function showError(message) {
    if (successEl) successEl.hidden = true;
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (errorEl) errorEl.hidden = true;
    if (successEl) successEl.hidden = true;

    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    const message = String(data.get('message') || '').trim();

    if (name.length < 2) {
      showError('দয়া করে আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      showError('মোবাইল নম্বর সঠিকভাবে দিন (১০–১৫ ডিজিট)।');
      return;
    }
    if (message.length < 5) {
      showError('দয়া করে আপনার বার্তাটি লিখুন (কমপক্ষে ৫ অক্ষর)।');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>পাঠানো হচ্ছে…';
    try {
      const result = await api('/api/contact', {
        method: 'POST',
        body: { name, phone, message }
      });
      form.reset();
      if (errorEl) errorEl.hidden = true;
      if (successEl) {
        successEl.textContent = result.message || 'আপনার বার্তা পেয়েছি। আমরা শীঘ্রই যোগাযোগ করব।';
        successEl.hidden = false;
      }
    } catch (error) {
      showError(error.message || 'বার্তা পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitDefault;
    }
  });
}

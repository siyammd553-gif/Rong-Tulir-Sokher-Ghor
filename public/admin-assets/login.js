import { api } from '/js/api.js';

const form = document.getElementById('login-form');
const errorEl = document.getElementById('login-error');
const submitBtn = document.getElementById('login-submit');
const emailInput = document.getElementById('login-email');
const passwordInput = document.getElementById('login-password');

if (form && submitBtn) {
  const submitDefault = submitBtn.innerHTML;

  function showError(message) {
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (errorEl) errorEl.hidden = true;

    const email = emailInput?.value.trim() || '';
    const password = passwordInput?.value || '';
    if (!email || !password) {
      showError('ইমেইল ও পাসওয়ার্ড দুটোই দিন।');
      (email ? passwordInput : emailInput)?.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>লগইন হচ্ছে…';
    try {
      await api('/api/admin/login', {
        method: 'POST',
        body: { email, password }
      });
      window.location.replace('/admin/dashboard');
    } catch (error) {
      showError(error.message || 'লগইন করা যায়নি। আবার চেষ্টা করুন।');
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitDefault;
      passwordInput?.focus();
      passwordInput?.select();
    }
  });
}

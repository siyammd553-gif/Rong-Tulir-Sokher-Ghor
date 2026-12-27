import { api } from '/js/api.js';

const form = document.getElementById('login-form');
const errorEl = document.getElementById('login-error');
const submitBtn = document.getElementById('login-submit');
const usernameInput = document.getElementById('login-username');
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

    const username = usernameInput?.value.trim() || '';
    const password = passwordInput?.value || '';
    if (!username || !password) {
      showError('ইউজারনেম ও পাসওয়ার্ড দুটোই দিন।');
      (username ? passwordInput : usernameInput)?.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>লগইন হচ্ছে…';
    try {
      await api('/api/admin/login', {
        method: 'POST',
        body: { username, password }
      });
      window.location.replace('/admin');
    } catch (error) {
      showError(error.message || 'লগইন করা যায়নি। আবার চেষ্টা করুন।');
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitDefault;
      passwordInput?.focus();
      passwordInput?.select();
    }
  });
}

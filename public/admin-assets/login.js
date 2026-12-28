const form = document.getElementById('pin-login-form');
const pinInput = document.getElementById('admin-pin');
const submitBtn = document.getElementById('pin-login-btn');
const errorEl = document.getElementById('login-error');

function showError(message) {
  if (!errorEl) return;
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function clearError() {
  if (!errorEl) return;
  errorEl.textContent = '';
  errorEl.hidden = true;
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();
  const pin = pinInput?.value.trim() || '';
  if (!pin) {
    showError('PIN প্রবেশ করান।');
    pinInput?.focus();
    return;
  }
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.setAttribute('aria-busy', 'true');
    submitBtn.textContent = 'যাচাই করা হচ্ছে…';
  }
  try {
    const response = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ pin })
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (response.ok) {
      window.location.replace('/admin/dashboard');
      return;
    }
    showError(data?.error || 'লগইন করা যায়নি। আবার চেষ্টা করুন।');
    if (pinInput) {
      pinInput.value = '';
      pinInput.focus();
    }
  } catch {
    showError('নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.removeAttribute('aria-busy');
      submitBtn.textContent = 'প্রবেশ করুন';
    }
  }
});

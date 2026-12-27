const errorEl = document.getElementById('login-error');

const ERROR_MESSAGES = {
  google_not_configured: 'Google লগইন এখনো কনফিগার করা হয়নি। অ্যাডমিনের সাথে যোগাযোগ করুন।',
  access_denied: 'Google লগইন বাতিল করা হয়েছে।',
  invalid_state: 'লগইন যাচাই করা যায়নি। আবার চেষ্টা করুন।',
  token_exchange_failed: 'Google থেকে লগইন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।',
  invalid_token: 'Google পরিচয় যাচাই করা যায়নি। আবার চেষ্টা করুন।',
  email_unverified: 'এই Google অ্যাকাউন্টের ইমেইল যাচাই করা নেই।',
  unauthorized_account: 'এই Google অ্যাকাউন্টটি অনুমোদিত নয়। শুধু siyammd553@gmail.com অ্যাকাউন্ট দিয়ে লগইন করুন।',
  oauth_failed: 'Google লগইনে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
};

if (errorEl) {
  const code = new URLSearchParams(window.location.search).get('error');
  if (code) {
    errorEl.textContent = ERROR_MESSAGES[code] || ERROR_MESSAGES.oauth_failed;
    errorEl.hidden = false;
  }
}

const googleBtn = document.getElementById('google-login-btn');
googleBtn?.addEventListener('click', () => {
  googleBtn.classList.add('is-loading');
  googleBtn.setAttribute('aria-busy', 'true');
});

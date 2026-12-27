const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

export function toBn(value) {
  return String(value ?? '').replace(/\d/g, (digit) => BANGLA_DIGITS[Number(digit)]);
}

export function formatTaka(amount) {
  const number = Math.round(Number(amount) || 0);
  return `৳${toBn(number.toLocaleString('en-US'))}`;
}

export function compileDescription(text) {
  const safe = escapeHtml(text || '');
  return safe
    .split(/\n{2,}/)
    .map((part) => `<p>${part.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.slice(0, 2).map((part) => Array.from(part)[0]).join('');
}

export function starsHtml(rating) {
  const full = Math.max(0, Math.min(5, Number(rating) || 0));
  let html = '';
  for (let i = 1; i <= 5; i += 1) {
    html += `<svg class="${i <= full ? '' : 'star-off'}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.6 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.7l-5.5 3.1 1.3-6.2L3.1 9.3l6.3-.7L12 2.8Z"/></svg>`;
  }
  return html;
}

export function safeLink(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^(https?:\/\/|\/|#)/i.test(text)) return text;
  return '#';
}

export function whatsappLink(number, message) {
  const digits = String(number || '').replace(/\D/g, '');
  if (!digits) return '';
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${query}`;
}

export function debounce(fn, delay = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('bn-BD', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function paymentLabel(method) {
  if (method === 'bkash') return 'bKash';
  if (method === 'nagad') return 'Nagad';
  return 'ক্যাশ অন ডেলিভারি (COD)';
}

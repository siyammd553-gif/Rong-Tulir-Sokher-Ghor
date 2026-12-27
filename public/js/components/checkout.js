import { api } from '../api.js';
import { cart } from '../store.js';
import { escapeHtml, formatTaka, toBn } from '../utils.js';
import { closeModal, openModal } from './modals.js';
import { showToast } from './toast.js';

const CUSTOMER_KEY = 'rt_customer_v1';
const LOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10" width="15" height="10" rx="2.2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/></svg>';

function loadCustomer() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOMER_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCustomer(customer) {
  try {
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify({
      name: customer.name,
      phone: customer.phone,
      address: customer.address
    }));
  } catch {
    return;
  }
}

function manualMarkup(method, payment, total) {
  if (!payment?.enabled || !payment.number) return '';
  const isBkash = method === 'bkash';
  const label = isBkash ? 'বিকাশ (bKash)' : 'নগদ (Nagad)';
  return `
    <p><strong>${label}</strong> নম্বর <span class="manual-number">${escapeHtml(payment.number)}</span> এ <strong>${formatTaka(total)}</strong> সেন্ড মানি করুন। এরপর নিচের তথ্যগুলো পূরণ করুন।</p>
    <div class="form-row two">
      <label class="field">
        <span>যে নম্বর থেকে পাঠিয়েছেন <em>*</em></span>
        <input type="tel" name="payment_number" required autocomplete="tel" inputmode="tel" placeholder="01XXXXXXXXX">
      </label>
      <label class="field">
        <span>ট্রানজেকশন আইডি (TrxID) <em>*</em></span>
        <input type="text" name="payment_trx" required minlength="4" maxlength="60" placeholder="যেমন: TXN12345">
      </label>
    </div>`;
}

export function openCheckoutModal({ site, productsById, onOrderSuccess }) {
  const body = document.getElementById('checkout-body');
  if (!body) return false;
  if (!site) {
    showToast('দয়া করে একটু অপেক্ষা করুন, তথ্য লোড হচ্ছে।', 'error');
    return false;
  }

  const cartItems = cart.getItems();
  if (!cartItems.length) {
    showToast('আপনার কার্ট খালি। আগে কিছু পণ্য যোগ করুন।', 'error');
    return false;
  }

  const lines = cartItems.map((item) => ({ ...item, product: productsById.get(item.id) })).filter((line) => line.product);
  if (lines.length !== cartItems.length) {
    showToast('কার্টের কিছু পণ্য আর পাওয়া যাচ্ছে না। কার্ট আপডেট করে আবার চেষ্টা করুন।', 'error');
    return false;
  }
  const invalidLine = lines.find((line) => line.product.stock <= 0 || line.qty > line.product.stock);
  if (invalidLine) {
    showToast(`"${invalidLine.product.name}" এর স্টক শেষ বা যথেষ্ট নয়। পরিমাণ ঠিক করে আবার চেষ্টা করুন।`, 'error');
    return false;
  }

  const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.qty, 0);
  const threshold = Number(site.freeDeliveryThreshold) || 0;
  const deliveryFee = threshold > 0 && subtotal >= threshold ? 0 : Number(site.deliveryFee) || 0;
  const total = subtotal + deliveryFee;
  const customer = loadCustomer();

  const payments = site.payments || {};
  const methods = [];
  if (payments.cod !== false) {
    methods.push({ value: 'cod', label: 'ক্যাশ অন ডেলিভারি (COD)', desc: 'পণ্য হাতে পেয়ে টাকা পরিশোধ করুন।' });
  }
  if (payments.bkash?.enabled && payments.bkash.number) {
    methods.push({ value: 'bkash', label: 'বিকাশ (bKash)', desc: 'সেন্ড মানি করে TrxID দিন।' });
  }
  if (payments.nagad?.enabled && payments.nagad.number) {
    methods.push({ value: 'nagad', label: 'নগদ (Nagad)', desc: 'সেন্ড মানি করে TrxID দিন।' });
  }
  if (!methods.length) {
    showToast('বর্তমানে কোনো পেমেন্ট পদ্ধতি চালু নেই। অনুগ্রহ করে পরে আবার চেষ্টা করুন বা আমাদের সাথে যোগাযোগ করুন।', 'error');
    return false;
  }
  const defaultMethod = methods[0].value;

  body.innerHTML = `
    <form id="checkout-form">
      <div class="checkout-grid">
        <div>
          <h3 class="form-section-title">ডেলিভারি তথ্য</h3>
          <div class="form-row two">
            <label class="field">
              <span>আপনার নাম <em>*</em></span>
              <input type="text" name="name" required minlength="2" maxlength="80" autocomplete="name" placeholder="পুরো নাম" value="${escapeHtml(customer.name || '')}">
            </label>
            <label class="field">
              <span>মোবাইল নম্বর <em>*</em></span>
              <input type="tel" name="phone" required autocomplete="tel" inputmode="tel" placeholder="01XXXXXXXXX" value="${escapeHtml(customer.phone || '')}">
            </label>
          </div>
          <label class="field">
            <span>সম্পূর্ণ ডেলিভারি ঠিকানা <em>*</em></span>
            <textarea name="address" rows="3" required minlength="10" maxlength="400" autocomplete="street-address" placeholder="বাসা/হোল্ডিং, রোড, এলাকা, থানা, জেলা">${escapeHtml(customer.address || '')}</textarea>
          </label>
          <label class="field">
            <span>অর্ডার নোট <small>(ঐচ্ছিক)</small></span>
            <textarea name="note" rows="2" maxlength="500" placeholder="কোনো বিশেষ নির্দেশনা থাকলে লিখুন"></textarea>
          </label>

          <h3 class="form-section-title">পেমেন্ট পদ্ধতি</h3>
          <div class="payment-options" role="radiogroup" aria-label="পেমেন্ট পদ্ধতি">
            ${methods.map((method, index) => `
              <label class="payment-option">
                <input type="radio" name="payment_method" value="${method.value}"${index === 0 ? ' checked' : ''}>
                <span><strong>${escapeHtml(method.label)}</strong><small>${escapeHtml(method.desc)}</small></span>
              </label>`).join('')}
          </div>
          <div class="manual-payment" id="manual-payment" hidden></div>
          <div class="form-error" id="checkout-error" role="alert" hidden></div>
          <button type="submit" class="btn btn-primary full-btn" id="checkout-submit">
            অর্ডার কনফার্ম করুন &mdash; ${formatTaka(total)}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
        <aside class="checkout-summary" aria-label="অর্ডারের সারসংক্ষেপ">
          <h3>অর্ডারের সারসংক্ষেপ</h3>
          <div class="summary-items">
            ${lines.map((line) => `
              <div class="summary-item">
                <img src="${escapeHtml(line.product.image)}" alt="${escapeHtml(line.product.name)}" width="44" height="44" loading="lazy">
                <span>
                  <span class="summary-item-name">${escapeHtml(line.product.name)}</span>
                  <span class="summary-item-qty">${toBn(line.qty)} × ${formatTaka(line.product.price)}</span>
                </span>
                <span class="summary-item-total">${formatTaka(line.product.price * line.qty)}</span>
              </div>`).join('')}
          </div>
          <div class="summary-totals">
            <div class="summary-row"><span>সাবটোটাল</span><strong>${formatTaka(subtotal)}</strong></div>
            <div class="summary-row"><span>ডেলিভারি চার্জ</span>${deliveryFee > 0 ? `<strong>${formatTaka(deliveryFee)}</strong>` : '<strong class="free-text">ফ্রি</strong>'}</div>
            <div class="summary-row total"><span>সর্বমোট</span><strong>${formatTaka(total)}</strong></div>
          </div>
          <p class="secure-note">${LOCK_ICON}<span>আপনার তথ্য শুধু অর্ডার প্রক্রিয়ার জন্য ব্যবহার করা হবে। অর্ডারের পর আমাদের টিম ফোনে কনফার্ম করবে।</span></p>
        </aside>
      </div>
    </form>`;

  const form = body.querySelector('#checkout-form');
  const manual = body.querySelector('#manual-payment');
  const errorEl = body.querySelector('#checkout-error');
  const submitBtn = body.querySelector('#checkout-submit');
  const submitDefault = submitBtn.innerHTML;

  function syncManual() {
    const selected = form.querySelector('input[name="payment_method"]:checked')?.value || defaultMethod;
    if (selected === 'bkash' || selected === 'nagad') {
      manual.hidden = false;
      manual.innerHTML = manualMarkup(selected, payments[selected], total);
    } else {
      manual.hidden = true;
      manual.innerHTML = '';
    }
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    errorEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  form.addEventListener('change', (event) => {
    if (event.target.name === 'payment_method') syncManual();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const data = new FormData(form);
    const method = String(data.get('payment_method') || defaultMethod);
    const payload = {
      name: String(data.get('name') || '').trim(),
      phone: String(data.get('phone') || '').trim(),
      address: String(data.get('address') || '').trim(),
      note: String(data.get('note') || '').trim(),
      payment_method: method,
      items: cart.getItems().map((item) => ({ id: item.id, qty: item.qty }))
    };
    if (method === 'bkash' || method === 'nagad') {
      payload.payment_number = String(data.get('payment_number') || '').trim();
      payload.payment_trx = String(data.get('payment_trx') || '').trim();
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span>অর্ডার পাঠানো হচ্ছে…';
    try {
      const result = await api('/api/orders', { method: 'POST', body: payload });
      saveCustomer(payload);
      cart.clear();
      closeModal('checkout-modal');
      if (typeof onOrderSuccess === 'function') onOrderSuccess(result.order, result.whatsapp);
    } catch (error) {
      showError(error.message || 'অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitDefault;
    }
  });

  syncManual();
  openModal('checkout-modal');
  return true;
}

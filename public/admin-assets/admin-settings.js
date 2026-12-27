import {
  adminApi,
  icon,
  loadingHtml,
  refreshNavBadges,
  renderError,
  showFormMessage,
  toast,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { escapeHtml } from '/js/utils.js';

const SETTING_KEYS = [
  'brand_name',
  'brand_tagline',
  'phone',
  'whatsapp',
  'email',
  'address',
  'facebook',
  'instagram',
  'delivery_fee',
  'free_delivery_threshold',
  'bkash_enabled',
  'bkash_number',
  'nagad_enabled',
  'nagad_number'
];

function formHtml(settings) {
  const value = (key) => escapeHtml(settings[key] ?? '');
  const checked = (key) => (settings[key] === '1' ? ' checked' : '');
  return `
    <form id="settings-form">
      <p class="aform-error" data-form-notice role="alert" hidden></p>
      <div class="settings-grid">
        <section class="admin-card">
          <div class="admin-card-pad">
            <h3 class="settings-section-title">${icon('phone')}ব্র্যান্ড ও যোগাযোগ</h3>
            <label class="afield">
              <span>ব্র্যান্ডের নাম <em>*</em></span>
              <input type="text" name="brand_name" required minlength="2" maxlength="80" value="${value('brand_name')}">
            </label>
            <label class="afield">
              <span>ট্যাগলাইন <small>ঐচ্ছিক, সর্বোচ্চ ৮০ অক্ষর</small></span>
              <input type="text" name="brand_tagline" maxlength="80" value="${value('brand_tagline')}">
            </label>
            <div class="aform-grid">
              <label class="afield">
                <span>ফোন নম্বর <em>*</em></span>
                <input type="text" name="phone" required minlength="6" maxlength="40" value="${value('phone')}">
              </label>
              <label class="afield">
                <span>হোয়াটসঅ্যাপ নম্বর <small>কান্ট্রি কোডসহ</small></span>
                <input type="text" name="whatsapp" maxlength="40" placeholder="8801XXXXXXXXX" value="${value('whatsapp')}">
              </label>
              <label class="afield">
                <span>ইমেইল <small>ঐচ্ছিক</small></span>
                <input type="email" name="email" maxlength="120" value="${value('email')}">
              </label>
              <label class="afield">
                <span>ঠিকানা <em>*</em></span>
                <input type="text" name="address" required minlength="2" maxlength="200" value="${value('address')}">
              </label>
              <label class="afield span-2">
                <span>ফেসবুক পেজের লিংক <small>ঐচ্ছিক</small></span>
                <input type="url" name="facebook" maxlength="300" placeholder="https://facebook.com/..." value="${value('facebook')}">
              </label>
              <label class="afield span-2">
                <span>ইনস্টাগ্রামের লিংক <small>ঐচ্ছিক</small></span>
                <input type="url" name="instagram" maxlength="300" placeholder="https://instagram.com/..." value="${value('instagram')}">
              </label>
            </div>
          </div>
        </section>

        <section class="admin-card">
          <div class="admin-card-pad">
            <h3 class="settings-section-title">${icon('money')}ডেলিভারি ও পেমেন্ট</h3>
            <div class="aform-grid">
              <label class="afield">
                <span>ডেলিভারি ফি (৳) <em>*</em></span>
                <input type="number" name="delivery_fee" required min="0" step="1" value="${value('delivery_fee')}">
              </label>
              <label class="afield">
                <span>ফ্রি ডেলিভারির সীমা (৳) <small>০ হলে সবসময় ফি প্রযোজ্য</small></span>
                <input type="number" name="free_delivery_threshold" required min="0" step="1" value="${value('free_delivery_threshold')}">
              </label>
            </div>

            <div class="settings-divider"></div>

            <label class="acheck">
              <input type="checkbox" name="bkash_enabled"${checked('bkash_enabled')}>
              bKash পেমেন্ট চালু করুন
            </label>
            <label class="afield">
              <span>bKash নম্বর <small>চালু থাকলে অবশ্যই দিতে হবে</small></span>
              <input type="text" name="bkash_number" maxlength="40" placeholder="01XXXXXXXXX" value="${value('bkash_number')}"${settings.bkash_enabled === '1' ? ' required' : ''}>
            </label>

            <div class="settings-divider"></div>

            <label class="acheck">
              <input type="checkbox" name="nagad_enabled"${checked('nagad_enabled')}>
              Nagad পেমেন্ট চালু করুন
            </label>
            <label class="afield">
              <span>Nagad নম্বর <small>চালু থাকলে অবশ্যই দিতে হবে</small></span>
              <input type="text" name="nagad_number" maxlength="40" placeholder="01XXXXXXXXX" value="${value('nagad_number')}"${settings.nagad_enabled === '1' ? ' required' : ''}>
            </label>

            <p class="afield"><small>ক্যাশ অন ডেলিভারি সবসময় চালু থাকে। পেমেন্ট নম্বর পরিবর্তন করলে গ্রাহকদের ওয়েবসাইটে সাথে সাথে নতুন নম্বর দেখা যাবে।</small></p>
          </div>
        </section>
      </div>

      <div class="settings-actions">
        <p>পরিবর্তন সংরক্ষণ করলে ওয়েবসাইটে সাথে সাথে প্রয়োগ হবে।</p>
        <button type="submit" class="abtn abtn-primary">${icon('check')}সব পরিবর্তন সংরক্ষণ করুন</button>
      </div>
    </form>`;
}

function syncForm(form, settings) {
  for (const key of SETTING_KEYS) {
    const el = form.elements[key];
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = settings[key] === '1';
    else el.value = settings[key] ?? '';
  }
  const bkashNumber = form.elements.bkash_number;
  const nagadNumber = form.elements.nagad_number;
  if (bkashNumber) bkashNumber.required = form.elements.bkash_enabled.checked;
  if (nagadNumber) nagadNumber.required = form.elements.nagad_enabled.checked;
}

export async function initSettings(root) {
  let settings = {};

  root.innerHTML = loadingHtml('সেটিংস লোড হচ্ছে…');

  function renderShell() {
    root.innerHTML = `
      <div class="admin-head">
        <div>
          <h2>ওয়েবসাইট সেটিংস</h2>
          <p>ব্র্যান্ডের তথ্য, যোগাযোগের ঠিকানা, ডেলিভারি ফি ও পেমেন্ট অপশন নিয়ন্ত্রণ করুন।</p>
        </div>
        <div class="admin-head-actions">
          <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
        </div>
      </div>
      ${formHtml(settings)}`;
    bindForm();
  }

  function bindForm() {
    const form = root.querySelector('#settings-form');
    if (!form) return;
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      showFormMessage(form, '');
      await withButtonLoading(submitBtn, 'সংরক্ষণ হচ্ছে…', async () => {
        try {
          const payload = {};
          for (const key of SETTING_KEYS) {
            const el = form.elements[key];
            if (!el) continue;
            payload[key] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
          }
          const result = await adminApi('/api/admin/settings', { method: 'PUT', body: payload });
          settings = result.settings || settings;
          syncForm(form, settings);
          showFormMessage(form, result.message || 'সেটিংস সংরক্ষণ করা হয়েছে।', 'success');
          toast(result.message || 'সেটিংস সংরক্ষণ করা হয়েছে।');
          await refreshNavBadges();
        } catch (error) {
          showFormMessage(form, error?.message || 'সেটিংস সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
        }
      });
    });
  }

  async function load() {
    root.innerHTML = loadingHtml('সেটিংস লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/settings');
      settings = result.settings || {};
      renderShell();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  root.onchange = (event) => {
    const target = event.target;
    if (target.name !== 'bkash_enabled' && target.name !== 'nagad_enabled') return;
    const numberName = target.name === 'bkash_enabled' ? 'bkash_number' : 'nagad_number';
    const numberInput = root.querySelector(`[name="${numberName}"]`);
    if (numberInput) {
      numberInput.required = target.checked;
      if (target.checked) numberInput.focus();
    }
  };

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) load();
  };

  await load();
}

import {
  adminApi,
  icon,
  loadingHtml,
  openMediaPicker,
  refreshNavBadges,
  renderError,
  showFormMessage,
  toast,
  uploadMediaFiles,
  withButtonLoading
} from '/admin-assets/admin-core.js';
import { compressImage } from '/js/image.js';
import { escapeHtml } from '/js/utils.js';

function settingsValue(settings, key) {
  return escapeHtml(settings[key] ?? '');
}

function settingsChecked(settings, key) {
  return settings[key] === '1' ? ' checked' : '';
}

function mediaFieldHtml({ key, value, label, hint = '', required = false, clearable = false }) {
  const current = escapeHtml(value || '');
  return `
    <div class="settings-media-field" data-media-field="${key}">
      <div class="settings-media-preview">
        <img src="${current}" alt="${escapeHtml(label)}" data-media-img${value ? '' : ' hidden'}>
        <span class="settings-media-empty" data-media-empty${value ? ' hidden' : ''}>${icon('image')}<span>${escapeHtml(label)} নির্বাচন করুন</span></span>
      </div>
      <div class="settings-media-body">
        <strong>${escapeHtml(label)}${required ? ' <em>*</em>' : ''}</strong>
        <div class="settings-media-controls">
          <button type="button" class="abtn abtn-outline abtn-sm" data-media-pick="${key}">${icon('image')}মিডিয়া লাইব্রেরি</button>
          <button type="button" class="abtn abtn-outline abtn-sm" data-media-upload="${key}">${icon('upload')}নতুন আপলোড</button>
          ${clearable ? `<button type="button" class="abtn abtn-ghost abtn-sm" data-media-clear="${key}"${value ? '' : ' disabled'}>${icon('x')}সরান</button>` : ''}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-media-file="${key}" hidden>
        </div>
        ${hint ? `<small>${escapeHtml(hint)}</small>` : ''}
        <input type="hidden" data-media-value="${key}" value="${current}">
      </div>
    </div>`;
}

function setMediaFieldValue(root, key, path) {
  const field = root.querySelector(`[data-media-field="${key}"]`);
  if (!field) return;
  const safePath = path || '';
  const valueInput = field.querySelector('[data-media-value]');
  if (valueInput) valueInput.value = safePath;
  const img = field.querySelector('[data-media-img]');
  if (img) {
    if (safePath) {
      img.src = safePath;
      img.hidden = false;
    } else {
      img.removeAttribute('src');
      img.hidden = true;
    }
  }
  const empty = field.querySelector('[data-media-empty]');
  if (empty) empty.hidden = Boolean(safePath);
  const clear = field.querySelector('[data-media-clear]');
  if (clear) clear.disabled = !safePath;
}

function readMediaValue(root, key) {
  return root.querySelector(`[data-media-value="${key}"]`)?.value || '';
}

async function uploadSettingImage(root, key, file, button) {
  try {
    await withButtonLoading(button, 'আপলোড হচ্ছে…', async () => {
      const compressed = await compressImage(file, { maxWidth: 1800, maxHeight: 1800, quality: 0.86, maxBytes: 3 * 1024 * 1024 });
      const result = await uploadMediaFiles([compressed]);
      const path = result.media?.[0]?.path;
      if (!path) throw new Error('ছবি আপলোড করা যায়নি।');
      setMediaFieldValue(root, key, path);
      toast('ছবি আপলোড ও নির্বাচন করা হয়েছে।');
    });
  } catch (error) {
    toast(error?.message || 'ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।', 'error');
  }
}

function bindSettingsMedia(root, onExtraClick) {
  root.onclick = (event) => {
    let handled = false;
    const pickButton = event.target.closest('[data-media-pick]');
    if (pickButton) {
      const key = pickButton.dataset.mediaPick;
      openMediaPicker({
        onSelect: (path) => {
          setMediaFieldValue(root, key, path);
          toast('মিডিয়া লাইব্রেরি থেকে ছবি নির্বাচন করা হয়েছে।');
        }
      });
      handled = true;
    }
    const uploadButton = !handled ? event.target.closest('[data-media-upload]') : null;
    if (uploadButton) {
      const key = uploadButton.dataset.mediaUpload;
      root.querySelector(`[data-media-file="${key}"]`)?.click();
      handled = true;
    }
    const clearButton = !handled ? event.target.closest('[data-media-clear]') : null;
    if (clearButton) {
      setMediaFieldValue(root, clearButton.dataset.mediaClear, '');
      handled = true;
    }
    if (!handled && typeof onExtraClick === 'function') onExtraClick(event);
  };

  root.onchange = async (event) => {
    const fileInput = event.target.closest('[data-media-file]');
    if (!fileInput) return;
    const key = fileInput.dataset.mediaFile;
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    const button = root.querySelector(`[data-media-upload="${key}"]`);
    await uploadSettingImage(root, key, file, button);
  };
}

function settingsHeader(title, description) {
  return `
    <div class="admin-head">
      <div>
        <h2>${title}</h2>
        <p>${description}</p>
      </div>
      <div class="admin-head-actions">
        <button type="button" class="abtn abtn-outline" data-action="refresh">${icon('refresh')}রিফ্রেশ</button>
      </div>
    </div>`;
}

function settingsActions() {
  return `
    <div class="settings-actions">
      <p>পরিবর্তন সংরক্ষণ করলে ওয়েবসাইটে সাথে সাথে প্রয়োগ হবে।</p>
      <button type="submit" class="abtn abtn-primary">${icon('check')}পরিবর্তন সংরক্ষণ করুন</button>
    </div>`;
}

async function saveSettings(root, form, payload, button) {
  showFormMessage(form, '');
  await withButtonLoading(button, 'সংরক্ষণ হচ্ছে…', async () => {
    try {
      const result = await adminApi('/api/admin/settings', { method: 'PUT', body: payload });
      showFormMessage(form, result.message || 'সেটিংস সংরক্ষণ করা হয়েছে।', 'success');
      toast(result.message || 'সেটিংস সংরক্ষণ করা হয়েছে।');
      await refreshNavBadges();
      document.dispatchEvent(new CustomEvent('admin:data-changed', { detail: { source: 'settings' } }));
      return result;
    } catch (error) {
      showFormMessage(form, error?.message || 'সেটিংস সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
      return null;
    }
  });
}

function whyRowHtml(item = {}) {
  return `
    <div class="settings-list-row" data-why-row>
      <span class="settings-row-index" data-row-index>১</span>
      <div class="settings-list-fields">
        <input type="text" class="admin-input" data-why-title placeholder="আইটেমের শিরোনাম" maxlength="80" value="${escapeHtml(item.title || '')}" aria-label="আইটেমের শিরোনাম">
        <textarea class="admin-input" data-why-desc rows="2" maxlength="300" placeholder="আইটেমের বর্ণনা" aria-label="আইটেমের বর্ণনা">${escapeHtml(item.desc || '')}</textarea>
      </div>
      <button type="button" class="abtn abtn-ghost abtn-sm settings-row-remove" data-action="remove-why-row" aria-label="আইটেম মুছুন">${icon('trash')}</button>
    </div>`;
}

function stepRowHtml(text = '') {
  return `
    <div class="settings-list-row settings-step-row" data-step-row>
      <span class="settings-row-index" data-row-index>১</span>
      <div class="settings-list-fields">
        <input type="text" class="admin-input" data-step-text maxlength="200" placeholder="ধাপের বর্ণনা" value="${escapeHtml(text)}" aria-label="ধাপের বর্ণনা">
      </div>
      <button type="button" class="abtn abtn-ghost abtn-sm settings-row-remove" data-action="remove-step-row" aria-label="ধাপ মুছুন">${icon('trash')}</button>
    </div>`;
}

function aboutImageRowHtml(item = {}) {
  const image = item.image || '';
  return `
    <div class="settings-list-row settings-about-image-row" data-about-image-row>
      <div class="settings-about-thumb" data-about-thumb>
        <img src="${escapeHtml(image)}" alt="" data-about-thumb-img${image ? '' : ' hidden'}>
        <span data-about-thumb-empty${image ? ' hidden' : ''}>${icon('image')}</span>
      </div>
      <div class="settings-list-fields">
        <input type="text" class="admin-input" data-about-image placeholder="ছবির পাথ (/images/...) বা নির্বাচন করুন" maxlength="200" value="${escapeHtml(image)}" aria-label="ছবির পাথ">
        <input type="text" class="admin-input" data-about-caption placeholder="ছবির ক্যাপশন (ঐচ্ছিক)" maxlength="120" value="${escapeHtml(item.caption || '')}" aria-label="ছবির ক্যাপশন">
      </div>
      <div class="settings-about-actions">
        <button type="button" class="abtn abtn-outline abtn-sm" data-action="about-pick-image" aria-label="মিডিয়া লাইব্রেরি থেকে ছবি নির্বাচন">${icon('image')}</button>
        <button type="button" class="abtn abtn-outline abtn-sm" data-action="about-upload-image" aria-label="নতুন ছবি আপলোড">${icon('upload')}</button>
        <button type="button" class="abtn abtn-ghost abtn-sm" data-action="remove-about-image" aria-label="ছবি সরান">${icon('trash')}</button>
      </div>
    </div>`;
}

function updateAboutThumb(row) {
  const path = row.querySelector('[data-about-image]')?.value.trim() || '';
  const img = row.querySelector('[data-about-thumb-img]');
  const empty = row.querySelector('[data-about-thumb-empty]');
  if (img) {
    if (path) {
      img.src = path;
      img.hidden = false;
    } else {
      img.removeAttribute('src');
      img.hidden = true;
    }
  }
  if (empty) empty.hidden = Boolean(path);
}

function reindexRows(container, rowSelector) {
  container.querySelectorAll(rowSelector).forEach((row, index) => {
    const badge = row.querySelector('[data-row-index]');
    if (badge) badge.textContent = String(index + 1).toLocaleString('bn-BD');
  });
}

function parseSettingList(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function initHomepageSettings(root) {
  let settings = {};

  root.innerHTML = loadingHtml('হোমপেজ কনটেন্ট লোড হচ্ছে…');

  function renderShell() {
    const whyItems = parseSettingList(settings.why_items);
    const steps = parseSettingList(settings.custom_steps);
    const aboutImages = parseSettingList(settings.about_images);
    root.innerHTML = `
      ${settingsHeader('হোমপেজ কনটেন্ট', 'হিরো, কেন বেছে নেবেন, কাস্টম অর্ডার ও আমাদের গল্পের সব লেখা ও ছবি নিয়ন্ত্রণ করুন।')}
      <form id="homepage-settings-form">
        <p class="aform-error" data-form-notice role="alert" hidden></p>
        <div class="settings-grid">
          <section class="admin-card settings-card-wide">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('home')}হিরো সেকশন</h3>
              <div class="aform-grid">
                <label class="afield span-2">
                  <span>মূল শিরোনাম <em>*</em></span>
                  <input type="text" name="hero_heading" required minlength="3" maxlength="150" value="${settingsValue(settings, 'hero_heading')}">
                </label>
                <label class="afield">
                  <span>হাইলাইট অংশ <small>শিরোনামের রঙিন অংশ</small></span>
                  <input type="text" name="hero_heading_highlight" maxlength="100" value="${settingsValue(settings, 'hero_heading_highlight')}">
                </label>
                <label class="afield">
                  <span>CTA বাটনের লেখা</span>
                  <input type="text" name="hero_cta_text" maxlength="60" value="${settingsValue(settings, 'hero_cta_text')}">
                </label>
                <label class="afield span-2">
                  <span>সাবটাইটেল</span>
                  <textarea name="hero_subtitle" rows="3" maxlength="400">${settingsValue(settings, 'hero_subtitle')}</textarea>
                </label>
                <label class="afield">
                  <span>প্রধান বাটনের লিংক <small>#সেকশন, /পথ বা https://</small></span>
                  <input type="text" name="hero_cta_link" maxlength="200" value="${settingsValue(settings, 'hero_cta_link')}">
                </label>
                <label class="afield">
                  <span>সেকেন্ডারি বাটনের লেখা</span>
                  <input type="text" name="hero_secondary_text" maxlength="60" value="${settingsValue(settings, 'hero_secondary_text')}">
                </label>
                <label class="afield">
                  <span>সেকেন্ডারি বাটনের লিংক</span>
                  <input type="text" name="hero_secondary_link" maxlength="200" value="${settingsValue(settings, 'hero_secondary_link')}">
                </label>
                <div class="span-2">
                  ${mediaFieldHtml({
                    key: 'hero_image',
                    value: settings.hero_image,
                    label: 'হিরো ছবি',
                    required: true,
                    hint: 'হিরো সেকশনের বড় ছবি। মিডিয়া লাইব্রেরি থেকে বেছে নিন বা নতুন ছবি আপলোড করুন।'
                  })}
                </div>
              </div>
            </div>
          </section>

          <section class="admin-card settings-card-wide">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('star')}কেন বেছে নেবেন সেকশন</h3>
              <div class="aform-grid">
                <label class="afield">
                  <span>শিরোনাম <em>*</em></span>
                  <input type="text" name="why_heading" required minlength="3" maxlength="150" value="${settingsValue(settings, 'why_heading')}">
                </label>
                <label class="afield">
                  <span>সাবটাইটেল</span>
                  <input type="text" name="why_subtitle" maxlength="300" value="${settingsValue(settings, 'why_subtitle')}">
                </label>
              </div>
              <div class="settings-divider"></div>
              <div class="settings-list-head">
                <div><strong>বৈশিষ্ট্য তালিকা</strong><small>১–৮টি আইটেম; শিরোনাম ও বর্ণনা দিন।</small></div>
                <button type="button" class="abtn abtn-outline abtn-sm" data-action="add-why-row">${icon('plus')}আইটেম যোগ করুন</button>
              </div>
              <div class="settings-list" id="why-items-list">
                ${(whyItems.length ? whyItems : [{}]).map(whyRowHtml).join('')}
              </div>
            </div>
          </section>

          <section class="admin-card settings-card-wide">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('sparkle')}কাস্টম অর্ডার সেকশন</h3>
              <div class="aform-grid">
                <label class="afield span-2">
                  <span>শিরোনাম <em>*</em></span>
                  <input type="text" name="custom_heading" required minlength="3" maxlength="150" value="${settingsValue(settings, 'custom_heading')}">
                </label>
                <label class="afield span-2">
                  <span>বর্ণনা <em>*</em></span>
                  <textarea name="custom_description" required minlength="10" maxlength="1000" rows="4">${settingsValue(settings, 'custom_description')}</textarea>
                </label>
                <label class="afield">
                  <span>বাটনের লেখা</span>
                  <input type="text" name="custom_cta_text" maxlength="60" value="${settingsValue(settings, 'custom_cta_text')}">
                </label>
                <div class="afield"></div>
                <div class="span-2">
                  ${mediaFieldHtml({
                    key: 'custom_image',
                    value: settings.custom_image,
                    label: 'কাস্টম অর্ডার ছবি',
                    required: true,
                    hint: 'এই সেকশনের পাশের ছবি।'
                  })}
                </div>
              </div>
              <div class="settings-divider"></div>
              <div class="settings-list-head">
                <div><strong>ধাপ তালিকা</strong><small>১–৬টি ধাপ; গ্রাহককে কীভাবে কাস্টম অর্ডার করবেন তা বুঝিয়ে দিন।</small></div>
                <button type="button" class="abtn abtn-outline abtn-sm" data-action="add-step-row">${icon('plus')}ধাপ যোগ করুন</button>
              </div>
              <div class="settings-list" id="custom-steps-list">
                ${(steps.length ? steps : ['']).map(stepRowHtml).join('')}
              </div>
            </div>
          </section>

          <section class="admin-card settings-card-wide">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('message')}আমাদের গল্প সেকশন</h3>
              <div class="aform-grid">
                <label class="afield"><span>শিরোনাম <em>*</em></span><input type="text" name="about_heading" required minlength="3" maxlength="150" value="${settingsValue(settings, 'about_heading')}"></label>
                <label class="afield"><span>সিগনেচার লাইন</span><input type="text" name="about_signature" maxlength="200" value="${settingsValue(settings, 'about_signature')}"></label>
                <label class="afield span-2"><span>সূচনা বাক্য <em>*</em></span><textarea name="about_lead" required minlength="5" maxlength="300" rows="2">${settingsValue(settings, 'about_lead')}</textarea></label>
                <label class="afield span-2"><span>মূল বিবরণ <em>*</em> <small>নতুন প্যারাগ্রাফের জন্য ফাঁকা লাইন দিন</small></span><textarea name="about_description" required minlength="10" maxlength="5000" rows="7">${settingsValue(settings, 'about_description')}</textarea></label>
                <label class="afield span-2"><span>সিগনেচারের নাম</span><input type="text" name="about_signature_name" maxlength="120" value="${settingsValue(settings, 'about_signature_name')}"></label>
              </div>
              <div class="settings-divider"></div>
              <div class="settings-list-head">
                <div><strong>গল্পের ছবি</strong><small>সর্বোচ্চ ৮টি ছবি; প্রতিটিতে ক্যাপশন যোগ করতে পারেন।</small></div>
                <button type="button" class="abtn abtn-outline abtn-sm" data-action="add-about-image">${icon('plus')}ছবি যোগ করুন</button>
              </div>
              <div class="settings-list" id="about-images-list">
                ${aboutImages.map(aboutImageRowHtml).join('')}
              </div>
            </div>
          </section>
        </div>
        ${settingsActions()}
      </form>`;
    reindexRows(root.querySelector('#why-items-list'), '[data-why-row]');
    reindexRows(root.querySelector('#custom-steps-list'), '[data-step-row]');
  }

  function bindForm() {
    const form = root.querySelector('#homepage-settings-form');
    if (!form) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const whyRows = Array.from(form.querySelectorAll('[data-why-row]')).map((row) => ({
        title: row.querySelector('[data-why-title]')?.value.trim() || '',
        desc: row.querySelector('[data-why-desc]')?.value.trim() || ''
      }));
      const steps = Array.from(form.querySelectorAll('[data-step-row]'))
        .map((row) => row.querySelector('[data-step-text]')?.value.trim() || '')
        .filter(Boolean);
      const aboutImages = Array.from(form.querySelectorAll('[data-about-image-row]')).map((row) => ({
        image: row.querySelector('[data-about-image]')?.value.trim() || '',
        caption: row.querySelector('[data-about-caption]')?.value.trim() || ''
      })).filter((item) => item.image);
      const payload = {
        hero_heading: form.elements.hero_heading.value,
        hero_heading_highlight: form.elements.hero_heading_highlight.value,
        hero_subtitle: form.elements.hero_subtitle.value,
        hero_image: readMediaValue(root, 'hero_image'),
        hero_cta_text: form.elements.hero_cta_text.value,
        hero_cta_link: form.elements.hero_cta_link.value,
        hero_secondary_text: form.elements.hero_secondary_text.value,
        hero_secondary_link: form.elements.hero_secondary_link.value,
        why_heading: form.elements.why_heading.value,
        why_subtitle: form.elements.why_subtitle.value,
        why_items: JSON.stringify(whyRows),
        custom_heading: form.elements.custom_heading.value,
        custom_description: form.elements.custom_description.value,
        custom_image: readMediaValue(root, 'custom_image'),
        custom_cta_text: form.elements.custom_cta_text.value,
        custom_steps: JSON.stringify(steps),
        about_heading: form.elements.about_heading.value,
        about_lead: form.elements.about_lead.value,
        about_description: form.elements.about_description.value,
        about_images: JSON.stringify(aboutImages),
        about_signature: form.elements.about_signature.value,
        about_signature_name: form.elements.about_signature_name.value
      };
      const hadSuccess = form.querySelector('[data-form-notice]')?.classList.contains('aform-success');
      const result = await saveSettings(root, form, payload, form.querySelector('button[type="submit"]'));
      if (result?.settings) {
        settings = result.settings;
        if (hadSuccess) showFormMessage(form, result.message || 'সেটিংস সংরক্ষণ করা হয়েছে।', 'success');
      }
    });
  }

  function bindDynamicRows() {
    root.oninput = (event) => {
      if (!event.target.matches('[data-about-image]')) return;
      updateAboutThumb(event.target.closest('[data-about-image-row]'));
    };
  }

  function handleHomepageAction(event) {
    if (event.target.closest('[data-action="refresh"]')) {
      load();
      return;
    }
    const addWhy = event.target.closest('[data-action="add-why-row"]');
    if (addWhy) {
      const list = root.querySelector('#why-items-list');
      if (list.querySelectorAll('[data-why-row]').length >= 8) {
        toast('সর্বোচ্চ ৮টি আইটেম যোগ করা যাবে।', 'error');
        return;
      }
      list.insertAdjacentHTML('beforeend', whyRowHtml());
      reindexRows(list, '[data-why-row]');
      list.lastElementChild?.querySelector('input')?.focus();
      return;
    }
    const removeWhy = event.target.closest('[data-action="remove-why-row"]');
    if (removeWhy) {
      const list = root.querySelector('#why-items-list');
      if (list.querySelectorAll('[data-why-row]').length <= 1) {
        toast('কমপক্ষে একটি আইটেম থাকতে হবে।', 'error');
        return;
      }
      removeWhy.closest('[data-why-row]')?.remove();
      reindexRows(list, '[data-why-row]');
      return;
    }
    const addStep = event.target.closest('[data-action="add-step-row"]');
    if (addStep) {
      const list = root.querySelector('#custom-steps-list');
      if (list.querySelectorAll('[data-step-row]').length >= 6) {
        toast('সর্বোচ্চ ৬টি ধাপ যোগ করা যাবে।', 'error');
        return;
      }
      list.insertAdjacentHTML('beforeend', stepRowHtml());
      reindexRows(list, '[data-step-row]');
      list.lastElementChild?.querySelector('input')?.focus();
      return;
    }
    const removeStep = event.target.closest('[data-action="remove-step-row"]');
    if (removeStep) {
      const list = root.querySelector('#custom-steps-list');
      if (list.querySelectorAll('[data-step-row]').length <= 1) {
        toast('কমপক্ষে একটি ধাপ থাকতে হবে।', 'error');
        return;
      }
      removeStep.closest('[data-step-row]')?.remove();
      reindexRows(list, '[data-step-row]');
      return;
    }
    const addAbout = event.target.closest('[data-action="add-about-image"]');
    if (addAbout) {
      const list = root.querySelector('#about-images-list');
      if (list.querySelectorAll('[data-about-image-row]').length >= 8) {
        toast('সর্বোচ্চ ৮টি ছবি যোগ করা যাবে।', 'error');
        return;
      }
      list.insertAdjacentHTML('beforeend', aboutImageRowHtml());
      list.lastElementChild?.querySelector('[data-about-image]')?.focus();
      return;
    }
    const row = event.target.closest('[data-about-image-row]');
    if (!row) return;
    if (event.target.closest('[data-action="remove-about-image"]')) {
      row.remove();
      return;
    }
    if (event.target.closest('[data-action="about-pick-image"]')) {
      openMediaPicker({
        onSelect: (path) => {
          row.querySelector('[data-about-image]').value = path;
          updateAboutThumb(row);
        }
      });
      return;
    }
    const uploadButton = event.target.closest('[data-action="about-upload-image"]');
    if (uploadButton) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp,image/gif';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          await withButtonLoading(uploadButton, 'আপলোড হচ্ছে…', async () => {
            const compressed = await compressImage(file, { maxWidth: 1400, maxHeight: 1400, quality: 0.85, maxBytes: 2.5 * 1024 * 1024 });
            const result = await uploadMediaFiles([compressed]);
            const path = result.media?.[0]?.path;
            if (!path) throw new Error('ছবি আপলোড করা যায়নি।');
            row.querySelector('[data-about-image]').value = path;
            updateAboutThumb(row);
            toast('ছবি আপলোড করা হয়েছে।');
          });
        } catch (error) {
          toast(error?.message || 'ছবি আপলোড করা যায়নি।', 'error');
        }
      });
      input.click();
    }
  }

  async function load() {
    root.innerHTML = loadingHtml('হোমপেজ কনটেন্ট লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/settings');
      settings = result.settings || {};
      renderShell();
      bindForm();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  bindDynamicRows();
  bindSettingsMedia(root, handleHomepageAction);
  await load();
}

export async function initContactSettings(root) {
  let settings = {};

  root.innerHTML = loadingHtml('যোগাযোগ সেটিংস লোড হচ্ছে…');

  function renderShell() {
    root.innerHTML = `
      ${settingsHeader('যোগাযোগ ও সোশ্যাল মিডিয়া', 'ফোন, হোয়াটসঅ্যাপ, ইমেইল, ঠিকানা, সোশ্যাল লিংক, ফুটার বর্ণনা ও যোগাযোগ সেকশনের লেখা নিয়ন্ত্রণ করুন।')}
      <form id="contact-settings-form">
        <p class="aform-error" data-form-notice role="alert" hidden></p>
        <div class="settings-grid">
          <section class="admin-card">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('phone')}যোগাযোগের তথ্য</h3>
              <div class="aform-grid">
                <label class="afield span-2"><span>যোগাযোগ সেকশনের শিরোনাম <em>*</em></span><input type="text" name="contact_heading" required minlength="3" maxlength="150" value="${settingsValue(settings, 'contact_heading')}"></label>
                <label class="afield span-2"><span>যোগাযোগ সেকশনের সাবটাইটেল</span><textarea name="contact_subtitle" rows="2" maxlength="300">${settingsValue(settings, 'contact_subtitle')}</textarea></label>
                <label class="afield"><span>ফোন নম্বর <em>*</em></span><input type="text" name="phone" required minlength="6" maxlength="40" value="${settingsValue(settings, 'phone')}"></label>
                <label class="afield"><span>হোয়াটসঅ্যাপ নম্বর <small>কান্ট্রি কোডসহ, ১০–১৫ ডিজিট</small></span><input type="text" name="whatsapp" maxlength="40" placeholder="8801XXXXXXXXX" value="${settingsValue(settings, 'whatsapp')}"></label>
                <label class="afield"><span>ইমেইল <small>ঐচ্ছিক</small></span><input type="email" name="email" maxlength="120" value="${settingsValue(settings, 'email')}"></label>
                <label class="afield"><span>ঠিকানা <em>*</em></span><input type="text" name="address" required minlength="2" maxlength="200" value="${settingsValue(settings, 'address')}"></label>
                <label class="afield span-2"><span>ফেসবুক পেজের লিংক</span><input type="url" name="facebook" maxlength="300" placeholder="https://facebook.com/..." value="${settingsValue(settings, 'facebook')}"></label>
                <label class="afield span-2"><span>ইনস্টাগ্রামের লিংক</span><input type="url" name="instagram" maxlength="300" placeholder="https://instagram.com/..." value="${settingsValue(settings, 'instagram')}"></label>
                <label class="afield span-2"><span>ফুটার বর্ণনা <small>ওয়েবসাইটের ফুটারে দেখানো হয়</small></span><textarea name="footer_description" rows="4" maxlength="500">${settingsValue(settings, 'footer_description')}</textarea></label>
              </div>
            </div>
          </section>

          <section class="admin-card">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('message')}গ্রাহকের মেসেজ</h3>
              <p class="settings-note">যোগাযোগ ফর্মের মাধ্যমে আসা সব মেসেজ দেখতে, পড়া হয়েছে চিহ্নিত করতে ও মুছতে মেসেজ পেজে যান।</p>
              <div class="settings-contact-actions">
                <button type="button" class="abtn abtn-outline" data-go-tab="messages">${icon('message')}মেসেজ দেখুন <span class="admin-nav-badge" id="settings-messages-badge" hidden></span></button>
              </div>
            </div>
          </section>
        </div>
        ${settingsActions()}
      </form>`;
  }

  function bindForm() {
    const form = root.querySelector('#contact-settings-form');
    if (!form) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = {
        contact_heading: form.elements.contact_heading.value,
        contact_subtitle: form.elements.contact_subtitle.value,
        phone: form.elements.phone.value,
        whatsapp: form.elements.whatsapp.value,
        email: form.elements.email.value,
        address: form.elements.address.value,
        facebook: form.elements.facebook.value,
        instagram: form.elements.instagram.value,
        footer_description: form.elements.footer_description.value
      };
      const result = await saveSettings(root, form, payload, form.querySelector('button[type="submit"]'));
      if (result?.settings) settings = result.settings;
    });
  }

  async function load() {
    root.innerHTML = loadingHtml('যোগাযোগ সেটিংস লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/settings');
      settings = result.settings || {};
      renderShell();
      bindForm();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  bindSettingsMedia(root, (event) => {
    if (event.target.closest('[data-action="refresh"]')) load();
  });
  await load();
}

export async function initBusinessSettings(root) {
  let settings = {};

  root.innerHTML = loadingHtml('বিজনেস সেটিংস লোড হচ্ছে…');

  function renderShell() {
    root.innerHTML = `
      ${settingsHeader('বিজনেস সেটিংস', 'ব্র্যান্ড পরিচয়, লোগো, ডেলিভারি ফি, ক্যাশ অন ডেলিভারি, বিকাশ/নগদ ও অর্ডার নোটিফিকেশন নিয়ন্ত্রণ করুন।')}
      <form id="business-settings-form">
        <p class="aform-error" data-form-notice role="alert" hidden></p>
        <div class="settings-grid">
          <section class="admin-card">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('home')}ব্র্যান্ড পরিচয়</h3>
              <div class="aform-grid">
                <label class="afield span-2"><span>ব্র্যান্ডের নাম <em>*</em></span><input type="text" name="brand_name" required minlength="2" maxlength="80" value="${settingsValue(settings, 'brand_name')}"></label>
                <label class="afield span-2"><span>ট্যাগলাইন / স্লোগান</span><input type="text" name="brand_tagline" maxlength="80" value="${settingsValue(settings, 'brand_tagline')}"></label>
                <label class="afield"><span>মুদ্রা</span><select name="currency"><option value="BDT" selected>BDT — বাংলাদেশি টাকা (৳)</option></select></label>
                <div class="span-2">
                  ${mediaFieldHtml({
                    key: 'logo_image',
                    value: settings.logo_image,
                    label: 'ব্র্যান্ড লোগো',
                    clearable: true,
                    hint: 'হেডার ও ফুটারে লোগো হিসেবে দেখানো হবে। খালি রাখলে ডিফল্ট লোগো দেখানো হবে। স্বচ্ছ PNG লোগোর ট্রান্সপারেন্সি অক্ষুণ্ণ থাকবে।'
                  })}
                </div>
              </div>
            </div>
          </section>

          <section class="admin-card">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('money')}ডেলিভারি ও পেমেন্ট</h3>
              <div class="aform-grid">
                <label class="afield"><span>ডেলিভারি ফি (৳) <em>*</em></span><input type="number" name="delivery_fee" required min="0" max="10000" step="1" value="${settingsValue(settings, 'delivery_fee')}"></label>
                <label class="afield"><span>ফ্রি ডেলিভারির সীমা (৳) <small>০ হলে সবসময় ফি প্রযোজ্য</small></span><input type="number" name="free_delivery_threshold" required min="0" max="1000000" step="1" value="${settingsValue(settings, 'free_delivery_threshold')}"></label>
              </div>
              <div class="settings-divider"></div>
              <label class="acheck"><input type="checkbox" name="cod_enabled"${settingsChecked(settings, 'cod_enabled')}> ক্যাশ অন ডেলিভারি (COD) চালু রাখুন</label>
              <p class="settings-hint">বন্ধ করলে চেকআউটে COD অপশন দেখাবে না এবং COD অর্ডার নেওয়া হবে না।</p>

              <div class="settings-divider"></div>
              <label class="acheck"><input type="checkbox" name="bkash_enabled"${settingsChecked(settings, 'bkash_enabled')}> bKash পেমেন্ট চালু করুন</label>
              <label class="afield"><span>bKash নম্বর <small>চালু থাকলে অবশ্যই দিতে হবে</small></span><input type="text" name="bkash_number" maxlength="40" placeholder="01XXXXXXXXX" value="${settingsValue(settings, 'bkash_number')}"></label>

              <div class="settings-divider"></div>
              <label class="acheck"><input type="checkbox" name="nagad_enabled"${settingsChecked(settings, 'nagad_enabled')}> Nagad পেমেন্ট চালু করুন</label>
              <label class="afield"><span>Nagad নম্বর <small>চালু থাকলে অবশ্যই দিতে হবে</small></span><input type="text" name="nagad_number" maxlength="40" placeholder="01XXXXXXXXX" value="${settingsValue(settings, 'nagad_number')}"></label>
            </div>
          </section>

          <section class="admin-card settings-card-wide">
            <div class="admin-card-pad">
              <h3 class="settings-section-title">${icon('megaphone')}নতুন অর্ডারের নোটিফিকেশন</h3>
              <div class="aform-grid">
                <div class="span-2">
                  <label class="acheck"><input type="checkbox" name="notify_on_order"${settingsChecked(settings, 'notify_on_order')}> নতুন অর্ডার এলে নোটিফিকেশন চালু রাখুন</label>
                  <p class="settings-hint">নোটিফিকেশনের জন্য নিচের যেকোনো একটি ঠিকানা দিন। না দিলে যোগাযোগের ইমেইল ব্যবহার হবে।</p>
                </div>
                <label class="afield"><span>নোটিফিকেশন ইমেইল <small>ঐচ্ছিক</small></span><input type="email" name="notify_email" maxlength="120" value="${settingsValue(settings, 'notify_email')}"></label>
                <label class="afield"><span>নোটিফিকেশন হোয়াটসঅ্যাপ <small>কান্ট্রি কোডসহ</small></span><input type="text" name="notify_whatsapp" maxlength="40" placeholder="8801XXXXXXXXX" value="${settingsValue(settings, 'notify_whatsapp')}"></label>
              </div>
            </div>
          </section>
        </div>
        ${settingsActions()}
      </form>`;
  }

  function syncPaymentFields() {
    const form = root.querySelector('#business-settings-form');
    if (!form) return;
    const bkashEnabled = form.elements.bkash_enabled.checked;
    const nagadEnabled = form.elements.nagad_enabled.checked;
    if (form.elements.bkash_number) form.elements.bkash_number.required = bkashEnabled;
    if (form.elements.nagad_number) form.elements.nagad_number.required = nagadEnabled;
  }

  function bindForm() {
    const form = root.querySelector('#business-settings-form');
    if (!form) return;
    syncPaymentFields();
    form.addEventListener('change', (event) => {
      if (event.target.name === 'bkash_enabled' || event.target.name === 'nagad_enabled') {
        syncPaymentFields();
        if (event.target.checked) {
          const numberInput = form.elements[event.target.name === 'bkash_enabled' ? 'bkash_number' : 'nagad_number'];
          numberInput?.focus();
        }
      }
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = {
        brand_name: form.elements.brand_name.value,
        brand_tagline: form.elements.brand_tagline.value,
        logo_image: readMediaValue(root, 'logo_image'),
        currency: form.elements.currency.value,
        delivery_fee: form.elements.delivery_fee.value,
        free_delivery_threshold: form.elements.free_delivery_threshold.value,
        cod_enabled: form.elements.cod_enabled.checked ? '1' : '0',
        bkash_enabled: form.elements.bkash_enabled.checked ? '1' : '0',
        bkash_number: form.elements.bkash_number.value,
        nagad_enabled: form.elements.nagad_enabled.checked ? '1' : '0',
        nagad_number: form.elements.nagad_number.value,
        notify_on_order: form.elements.notify_on_order.checked ? '1' : '0',
        notify_email: form.elements.notify_email.value,
        notify_whatsapp: form.elements.notify_whatsapp.value
      };
      const result = await saveSettings(root, form, payload, form.querySelector('button[type="submit"]'));
      if (result?.settings) settings = result.settings;
    });
  }

  async function load() {
    root.innerHTML = loadingHtml('বিজনেস সেটিংস লোড হচ্ছে…');
    try {
      const result = await adminApi('/api/admin/settings');
      settings = result.settings || {};
      renderShell();
      bindForm();
    } catch (error) {
      renderError(root, error?.message, load);
    }
  }

  bindSettingsMedia(root, (event) => {
    if (event.target.closest('[data-action="refresh"]')) load();
  });
  await load();
}

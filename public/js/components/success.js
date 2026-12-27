import { escapeHtml, formatTaka, toBn, paymentLabel, whatsappLink } from '../utils.js';
import { openModal } from './modals.js';

const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.4 4.4L19 7.3"/></svg>';
const WHATSAPP_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.87 9.87 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2Zm5.8 14.16c-.24.68-1.42 1.31-1.96 1.35-.5.04-.98.23-3.3-.69-2.78-1.1-4.55-3.94-4.69-4.13-.14-.19-1.12-1.49-1.12-2.84 0-1.35.71-2.02.96-2.3.25-.28.55-.35.73-.35.18 0 .37 0 .53.01.17.01.4-.06.62.48.23.55.78 1.91.85 2.05.07.14.12.31.02.5-.1.19-.15.31-.3.48-.15.17-.31.38-.44.51-.15.14-.3.3-.13.59.17.28.75 1.24 1.61 2.01 1.11.99 2.04 1.29 2.33 1.44.28.14.45.12.62-.07.17-.19.72-.83.91-1.12.19-.29.38-.24.64-.14.26.09 1.63.77 1.91.91.28.14.47.21.54.33.07.12.07.68-.17 1.36Z"/></svg>';

export function openSuccessPanel({ title, message, codeLabel = '', code = '', summaryHtml = '', actionsHtml = '' }) {
  const body = document.getElementById('success-modal-body');
  if (!body) return;
  body.innerHTML = `
    <div class="success-panel">
      <div class="success-icon">${CHECK_ICON}</div>
      <h2 id="success-modal-title">${escapeHtml(title)}</h2>
      <p>${escapeHtml(message)}</p>
      ${code ? `<div class="order-code-box"><small>${escapeHtml(codeLabel)}</small><strong>${escapeHtml(code)}</strong></div>` : ''}
      ${summaryHtml}
      <div class="success-actions">
        ${actionsHtml}
        <button type="button" class="btn btn-outline" data-close-modal>ঠিক আছে</button>
      </div>
    </div>`;
  openModal('success-modal');
}

export function showOrderSuccess(order, whatsapp) {
  const payLabel = paymentLabel(order.paymentMethod);
  const summaryHtml = `
    <div class="success-summary">
      <div class="summary-row"><span>গ্রাহকের নাম</span><strong>${escapeHtml(order.customerName)}</strong></div>
      <div class="summary-row"><span>মোট পণ্য</span><strong>${toBn(order.items?.length || 0)} ধরনের</strong></div>
      <div class="summary-row"><span>মোট পরিমাণ</span><strong>${formatTaka(order.total)}</strong></div>
      <div class="summary-row"><span>পেমেন্ট পদ্ধতি</span><strong>${escapeHtml(payLabel)}</strong></div>
      ${order.deliveryFee > 0 ? '' : '<div class="summary-row"><span>ডেলিভারি</span><strong>ফ্রি</strong></div>'}
      ${order.paymentStatus === 'awaiting_verification' ? '<div class="summary-row"><span>পেমেন্ট অবস্থা</span><strong>যাচাই করা হবে</strong></div>' : ''}
    </div>`;

  const message = `আসসালামু আলাইকুম! আমি একটি অর্ডার করেছি।\nঅর্ডার আইডি: ${order.orderCode}\nনাম: ${order.customerName}\nমোট: ${formatTaka(order.total)}\nঅনুগ্রহ করে আমার অর্ডারটি কনফার্ম করুন।`;
  const waHref = whatsappLink(whatsapp, message);
  const actionsHtml = waHref
    ? `<a class="btn whatsapp-btn" href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer">${WHATSAPP_ICON} WhatsApp-এ কনফার্ম করুন</a>`
    : '';

  openSuccessPanel({
    title: 'অর্ডার সফলভাবে জমা হয়েছে!',
    message: `ধন্যবাদ ${order.customerName}! আপনার অর্ডারটি আমরা পেয়েছি। আমাদের টিম শীঘ্রই কনফার্ম করার জন্য আপনার সাথে যোগাযোগ করবে।`,
    codeLabel: 'আপনার অর্ডার আইডি',
    code: order.orderCode,
    summaryHtml,
    actionsHtml
  });
}

export function showCustomSuccess(result, whatsapp) {
  const message = `আসসালামু আলাইকুম! আমি একটি কাস্টম অর্ডারের রিকোয়েস্ট দিয়েছি।\nরিকোয়েস্ট নম্বর: ${result.requestCode}\nআমার আইডিয়াটি নিয়ে বিস্তারিত আলোচনা করতে চাই।`;
  const waHref = whatsappLink(whatsapp, message);
  const actionsHtml = waHref
    ? `<a class="btn whatsapp-btn" href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer">${WHATSAPP_ICON} WhatsApp-এ কথা বলুন</a>`
    : '';
  openSuccessPanel({
    title: 'রিকোয়েস্ট পেয়ে গেছি!',
    message: result.message || 'আপনার কাস্টম অর্ডারের রিকোয়েস্টটি আমরা পেয়েছি। আমাদের টিম শীঘ্রই আপনার সাথে যোগাযোগ করবে।',
    codeLabel: 'আপনার রিকোয়েস্ট নম্বর',
    code: result.requestCode,
    actionsHtml
  });
}

export function showReviewSuccess(message) {
  openSuccessPanel({
    title: 'রিভিউ পেয়ে গেছি!',
    message: message || 'আপনার অভিজ্ঞতা শেয়ার করার জন্য অসংখ্য ধন্যবাদ। রিভিউটি যাচাই করে শীঘ্রই ওয়েবসাইটে প্রকাশ করা হবে।'
  });
}

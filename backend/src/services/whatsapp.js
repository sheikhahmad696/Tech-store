/**
 * WhatsApp delivery of invoices.
 *  - Configured (Admin > Invoice & WhatsApp): uploads the PDF to the WhatsApp Business Cloud API and
 *    sends it to the shopkeeper automatically.
 *  - Not configured / failed: returns a ready-made wa.me link + message so the user can send manually.
 */
const fs = require('fs');
const path = require('path');
const db = require('../db');
const audit = require('./audit');
const settingsSvc = require('./settings');
const orders = require('./orders');
const { buildInvoicePdf } = require('./invoice-pdf');
const { INVOICE_DIR } = require('../config');
const { HttpError, bad, notFound, normalizePhone, money, nowISO, fmtInvoiceDate, safeFileName } = require('../util');

function messageFor(tpl, order, invoice, shopkeeper) {
  const map = {
    order_no: order.order_no, total: money(order.grand_total), invoice_no: invoice.invoice_no,
    shop_name: order.shop_name || order.shopkeeper_name, shopkeeper: order.shopkeeper_name, date: fmtInvoiceDate(order.created_at),
  };
  return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
}

/** Render the invoice PDF for an order (creating the invoice record if needed) */
async function renderInvoice(user, orderId) {
  const full = orders.getFull(orderId);
  if (!full) throw notFound('Order not found');
  if (full.status === 'Draft') throw bad('Submit the order first. Draft orders have no invoice.');
  const invoice = orders.ensureInvoice(full, user);
  const settings = settingsSvc.getAll();
  const shopkeeper = db.shopkeepers.find(full.shopkeeper_id);
  const bytes = await buildInvoicePdf({ order: full, items: full.items, invoice, settings, shopkeeper });
  const file = `${safeFileName(invoice.invoice_no)}.pdf`;
  fs.writeFileSync(path.join(INVOICE_DIR, file), bytes); // kept on disk as an archive copy
  return { bytes, invoice, order: full, shopkeeper, settings, file };
}

async function graph(settings, pathPart, init) {
  const url = `https://graph.facebook.com/${settings.wa_api_version || 'v20.0'}/${pathPart}`;
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${settings.wa_access_token}`, ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && (data.error.error_user_msg || data.error.message)) || `WhatsApp API error (${res.status})`);
  return data;
}

async function sendInvoice(user, orderId) {
  const r = await renderInvoice(user, orderId);
  const { settings, invoice, order, shopkeeper, bytes } = r;
  const phone = normalizePhone(shopkeeper && (shopkeeper.whatsapp || shopkeeper.mobile), settings.wa_country_code || '92');
  if (!phone) throw bad('This shopkeeper has no WhatsApp / mobile number');
  const text = messageFor(settings.wa_message, order, invoice, shopkeeper);
  const link = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  const configured = settings.wa_enabled === 'true' && settings.wa_phone_number_id && settings.wa_access_token;

  if (!configured) {
    return { sent: false, configured: false, reason: 'WhatsApp API is not configured. Use the WhatsApp link and attach the downloaded PDF.', link, message: text, phone };
  }
  try {
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', 'application/pdf');
    form.append('file', new Blob([bytes], { type: 'application/pdf' }), `${invoice.invoice_no}.pdf`);
    const media = await graph(settings, `${settings.wa_phone_number_id}/media`, { method: 'POST', body: form });

    const filename = `${invoice.invoice_no}.pdf`;
    const payload = settings.wa_template_name
      ? {
          messaging_product: 'whatsapp', to: phone, type: 'template',
          template: {
            name: settings.wa_template_name, language: { code: settings.wa_template_lang || 'en' },
            components: [
              { type: 'header', parameters: [{ type: 'document', document: { id: media.id, filename } }] },
              { type: 'body', parameters: [{ type: 'text', text: order.order_no }, { type: 'text', text: money(order.grand_total) }] },
            ],
          },
        }
      : { messaging_product: 'whatsapp', to: phone, type: 'document', document: { id: media.id, filename, caption: text } };
    const sent = await graph(settings, `${settings.wa_phone_number_id}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const messageId = sent.messages && sent.messages[0] ? sent.messages[0].id : '';
    db.invoices.update(invoice.id, { whatsapp_status: 'sent', whatsapp_sent_at: nowISO(), whatsapp_message_id: messageId });
    audit.log(user, 'Invoice sent via WhatsApp', 'invoice', invoice.id, `${invoice.invoice_no} to +${phone}`);
    return { sent: true, configured: true, phone, message: text, messageId };
  } catch (e) {
    db.invoices.update(invoice.id, { whatsapp_status: 'failed' });
    audit.log(user, 'WhatsApp send failed', 'invoice', invoice.id, `${invoice.invoice_no}: ${e.message}`);
    throw new HttpError(502, `WhatsApp could not send the invoice: ${e.message}`, { link, message: text, phone });
  }
}

module.exports = { renderInvoice, sendInvoice, messageFor };

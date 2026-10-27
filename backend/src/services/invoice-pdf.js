/**
 * Builds the invoice PDF, laid out like TechShop_Invoice_v2.xlsx
 * (same sections, colours and wording; everything configurable from Admin > Invoice Template).
 */
const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { UPLOAD_DIR, ASSETS_DIR } = require('../config');
const { fmtInvoiceDate, money } = require('../util');

const W = 595.28;
const H = 841.89;
const M = 30;
const CW = W - M * 2;

const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const C = {
  ink: hex('#0F172A'), text: hex('#334155'), mute: hex('#64748B'), head: hex('#1E293B'),
  panel: hex('#F1F5F9'), zebra: hex('#F8FAFC'), line: hex('#E2E8F0'), blue: hex('#0284C7'),
  sky: hex('#E0F2FE'), white: rgb(1, 1, 1), red: hex('#FF0000'), green: hex('#16A34A'), amber: hex('#D97706'),
};

function logoPath(settings) {
  if (settings.logo) {
    const p = path.join(UPLOAD_DIR, 'branding', path.basename(settings.logo));
    if (fs.existsSync(p)) return p;
  }
  const d = path.join(ASSETS_DIR, 'logo.png');
  return fs.existsSync(d) ? d : null;
}

async function buildInvoicePdf({ order, items, invoice, settings, shopkeeper }) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${invoice.invoice_no}`);
  doc.setProducer('TechShop');
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const boldItalic = await doc.embedFont(StandardFonts.HelveticaBoldOblique);

  // Standard PDF fonts only cover Latin text: unsupported characters become "?"
  const safe = (t, font) => String(t ?? '').replace(/\s+/g, ' ').split('').map((ch) => { try { font.encodeText(ch); return ch; } catch { return '?'; } }).join('');
  const width = (t, font, size) => font.widthOfTextAtSize(safe(t, font), size);
  function wrap(text, font, size, maxW) {
    const out = [];
    for (const para of String(text ?? '').split('\n')) {
      let line = '';
      for (const word of safe(para, font).split(' ')) {
        const tryLine = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(tryLine, size) <= maxW) { line = tryLine; continue; }
        if (line) out.push(line);
        line = word;
        while (font.widthOfTextAtSize(line, size) > maxW && line.length > 1) { // very long word
          let cut = line.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > maxW) cut--;
          out.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
      out.push(line);
    }
    return out;
  }

  let page;
  let y; // distance from the top of the page
  const newPage = () => { page = doc.addPage([W, H]); y = M; };
  const rect = (x, top, w, h, color) => page.drawRectangle({ x, y: H - top - h, width: w, height: h, color });
  const hline = (x1, x2, top, color = C.line, t = 0.6) => page.drawLine({ start: { x: x1, y: H - top }, end: { x: x2, y: H - top }, thickness: t, color });
  function text(t, x, baseline, { font = reg, size = 9.5, color = C.text, align = 'left', maxW } = {}) {
    let s = safe(t, font);
    if (maxW) while (s.length > 1 && font.widthOfTextAtSize(s, size) > maxW) s = s.slice(0, -1);
    const w = font.widthOfTextAtSize(s, size);
    const px = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    page.drawText(s, { x: px, y: H - baseline, size, font, color });
  }

  const pdfStatus = order.payment_status === 'Paid' ? ['PAID', C.green] : order.payment_status === 'Partial' ? ['PARTIALLY PAID', C.amber] : ['UNPAID', C.red];
  const addr = [shopkeeper && shopkeeper.address, shopkeeper && shopkeeper.area, shopkeeper && shopkeeper.city].filter(Boolean).join(', ');

  newPage();

  // ---------- header: logo + INVOICE ----------
  const lp = logoPath(settings);
  let drewLogo = false;
  if (lp) {
    try {
      const bytes = fs.readFileSync(lp);
      const img = bytes[0] === 0x89 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const lh = 52; const lw = Math.min((img.width / img.height) * lh, 230);
      page.drawImage(img, { x: M, y: H - y - lh, width: lw, height: lw / (img.width / img.height) });
      drewLogo = true;
    } catch (e) { /* unreadable logo: fall back to the company name */ }
  }
  if (!drewLogo) text(settings.company_name, M, y + 28, { font: bold, size: 16, color: C.ink, maxW: 260 });
  text('INVOICE', W - M, y + 26, { font: bold, size: 26, color: C.ink, align: 'right' });
  text(`Invoice No: ${invoice.invoice_no}`, W - M, y + 42, { font: bold, size: 10.5, color: C.ink, align: 'right' });
  text(`Order No: ${order.order_no}`, W - M, y + 55, { size: 9.5, align: 'right' });
  text(`Date: ${fmtInvoiceDate(order.created_at)}`, W - M, y + 68, { size: 9.5, align: 'right' });
  text(`Status: ${pdfStatus[0]}`, W - M, y + 81, { font: bold, size: 10.5, color: pdfStatus[1], align: 'right' });
  y += 90;

  // ---------- store / customer boxes ----------
  const bw = (CW - 10) / 2;
  const boxTop = y;
  const left = [
    [settings.company_name, true],
    [settings.company_address, false],
    [`Phone: ${settings.company_phone}`, false],
    [`Email: ${settings.company_email}${settings.company_web ? ' | Web: ' + settings.company_web : ''}`, false],
  ];
  const right = [
    [`Shop: ${order.shop_name || order.shopkeeper_name}`, true],
    [`Shopkeeper: ${order.shopkeeper_name}`, false],
    [`Contact No: ${(shopkeeper && (shopkeeper.mobile || shopkeeper.whatsapp)) || '-'}`, false],
    [`Address: ${addr || '-'}`, false],
    [`Customer ID: ${(shopkeeper && shopkeeper.code) || '-'}`, false],
  ];
  const boxLines = (rows, w) => rows.flatMap(([t, b]) => wrap(t, b ? bold : reg, b ? 10.5 : 9, w - 16).map((l) => [l, b]));
  const L = boxLines(left, bw);
  const R = boxLines(right, bw);
  const bodyH = Math.max(L.length, R.length) * 14 + 12;
  [[M, 'STORE INFORMATION', L], [M + bw + 10, 'CUSTOMER DETAILS (BILL TO)', R]].forEach(([x, title, lines]) => {
    rect(x, boxTop, bw, 20, C.head);
    text(title, x + 8, boxTop + 14, { font: bold, size: 10, color: C.white });
    rect(x, boxTop + 20, bw, bodyH, C.panel);
    lines.forEach(([t, b], i) => text(t, x + 8, boxTop + 20 + 16 + i * 14, { font: b ? bold : reg, size: b ? 10.5 : 9, color: b ? C.ink : C.text }));
  });
  y = boxTop + 20 + bodyH + 14;

  // ---------- items table ----------
  const cols = [
    { k: 'n', label: '#', w: 26, align: 'center' },
    { k: 'item', label: 'Item Description & Specifications', w: 188, align: 'left' },
    { k: 'cat', label: 'Category', w: 84, align: 'left' },
    { k: 'qty', label: 'Qty', w: 36, align: 'center' },
    { k: 'price', label: 'Unit Price\n(PKR)', w: 66, align: 'right' },
    { k: 'disc', label: 'Discount\n(PKR)', w: 62, align: 'right' },
    { k: 'total', label: 'Total Amount\n(PKR)', w: 73, align: 'right' },
  ];
  const sx = []; let acc = M; for (const c of cols) { sx.push(acc); acc += c.w; }
  const pad = 6;
  const cellX = (i) => (cols[i].align === 'right' ? sx[i] + cols[i].w - pad : cols[i].align === 'center' ? sx[i] + cols[i].w / 2 : sx[i] + pad);

  function tableHeader() {
    rect(M, y, CW, 28, C.head);
    cols.forEach((c, i) => c.label.split('\n').forEach((ln, j, arr) => {
      const base = y + (arr.length === 1 ? 17 : 12 + j * 10);
      text(ln, cellX(i), base, { font: bold, size: 8.5, color: C.white, align: c.align });
    }));
    y += 28;
  }
  const FOOT_RESERVE = 40; // footer bar + margin
  tableHeader();
  items.forEach((it, idx) => {
    const nameLines = wrap(it.name, reg, 9.5, cols[1].w - pad * 2).slice(0, 3);
    const rowH = Math.max(22, 7 + nameLines.length * 10.5 + (it.sku ? 8.5 : 0));
    if (y + rowH > H - 150) { newPage(); tableHeader(); }
    rect(M, y, CW, rowH, idx % 2 ? C.zebra : C.white);
    hline(M, M + CW, y + rowH);
    const mid = y + rowH / 2 + 3;
    text(String(idx + 1), cellX(0), mid, { size: 9, align: 'center' });
    nameLines.forEach((ln, j) => text(ln, cellX(1), y + 12 + j * 10.5, { size: 9.5, color: C.ink }));
    if (it.sku) text(`Code: ${it.sku}`, cellX(1), y + 12 + nameLines.length * 10.5 - 1, { size: 7, color: C.mute });
    text(it.category, cellX(2), mid, { size: 9, maxW: cols[2].w - pad * 2 });
    text(String(it.qty), cellX(3), mid, { size: 9, align: 'center' });
    text(money(it.unit_price), cellX(4), mid, { size: 9, align: 'right' });
    text(it.discount ? money(it.discount) : '-', cellX(5), mid, { size: 9, align: 'right' });
    text(money(it.line_total), cellX(6), mid, { font: bold, size: 9, color: C.ink, align: 'right' });
    y += rowH;
  });
  y += 12;

  // ---------- payment + totals ----------
  const taxLabel = `${settings.tax_label || 'Sales Tax / GST'} (${Number(order.tax_percent) || 0}%):`;
  const totals = [['Subtotal:', money(order.subtotal)], [taxLabel, money(order.tax_amount)], ['Discount (PKR):', money(order.total_discount)]];
  const showPaid = order.paid_amount > 0;
  const blockH = Math.max(80, totals.length * 20 + 28 + (showPaid ? 40 : 0));
  const terms = wrap(settings.terms, reg, 8.5, 330);
  const termsH = 16 + terms.length * 11;
  if (y + blockH + 16 + Math.max(termsH, 56) + 10 + 32 > H - M) newPage();

  const top = y;
  text('PAYMENT METHOD & BANK DETAILS', M, top + 12, { font: bold, size: 10, color: C.ink });
  let py = top + 28;
  const payLines = [
    `Bank: ${settings.bank_name} | Account Title: ${settings.account_title}`,
    `Account / IBAN: ${settings.iban}`,
    settings.wallet,
  ].filter(Boolean).flatMap((t) => wrap(t, reg, 9, 280));
  payLines.forEach((t) => { text(t, M, py, { size: 9 }); py += 14; });
  if (order.notes) {
    py += 6;
    text('NOTES', M, py, { font: bold, size: 9, color: C.ink }); py += 12;
    wrap(order.notes, reg, 8.5, 280).slice(0, 4).forEach((t) => { text(t, M, py, { size: 8.5, color: C.mute }); py += 11; });
  }

  const tx = W - M - 235; // totals box left edge
  let ty = top;
  totals.forEach(([label, val]) => {
    text(label, tx + 150, ty + 14, { font: bold, size: 10, color: C.ink, align: 'right' });
    text(val, W - M - 8, ty + 14, { size: 10, align: 'right' });
    hline(tx, W - M, ty + 20);
    ty += 20;
  });
  rect(tx, ty + 2, 235, 26, C.blue);
  text('NET TOTAL AMOUNT:', tx + 8, ty + 20, { font: bold, size: 11, color: C.white });
  text(money(order.grand_total), W - M - 8, ty + 20, { font: bold, size: 12, color: C.white, align: 'right' });
  ty += 30;
  if (showPaid) {
    text('Paid:', tx + 150, ty + 14, { font: bold, size: 10, color: C.ink, align: 'right' });
    text(money(order.paid_amount), W - M - 8, ty + 14, { size: 10, align: 'right' });
    text('Balance Due:', tx + 150, ty + 32, { font: bold, size: 10, color: C.red, align: 'right' });
    text(money(order.grand_total - order.paid_amount), W - M - 8, ty + 32, { font: bold, size: 10, color: C.red, align: 'right' });
    ty += 38;
  }
  y = Math.max(py, ty) + 16;

  // ---------- terms + signature ----------
  if (y + Math.max(termsH, 56) + 10 + 32 > H - M) newPage();
  text('TERMS & CONDITIONS', M, y + 10, { font: bold, size: 10, color: C.ink });
  let tyy = y + 26;
  terms.forEach((t) => { text(t, M, tyy, { size: 8.5, color: C.mute }); tyy += 11; });
  const sigX1 = W - M - 170;
  hline(sigX1, W - M, y + 36, C.text, 0.8);
  text(settings.signature_label || 'Authorized Signature & Stamp', W - M - 85, y + 50, { font: bold, size: 9.5, color: C.ink, align: 'center' });
  y = Math.max(tyy, y + 56) + 10;

  // ---------- footer bar (pinned to the bottom of the last page) ----------
  const fy = Math.max(y + 6, H - M - 26);
  rect(M, fy, CW, 26, C.sky);
  text(settings.footer, W / 2, fy + 17, { font: boldItalic, size: 10, color: C.blue, align: 'center', maxW: CW - 16 });

  const pages = doc.getPages();
  if (pages.length > 1) {
    pages.forEach((pg, i) => pg.drawText(`Page ${i + 1} of ${pages.length}`, { x: W - M - 50, y: 14, size: 7.5, font: reg, color: C.mute }));
  }
  return doc.save();
}

module.exports = { buildInvoicePdf };

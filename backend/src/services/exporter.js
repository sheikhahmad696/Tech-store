const ExcelJS = require('exceljs');
const db = require('../db');
const inventory = require('./inventory');
const reports = require('./reports');
const { localDate, bad } = require('../util');

function sheet(wb, name, columns, rows) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(([header, key, width, fmt]) => ({ header, key, width: width || 16, style: fmt ? { numFmt: fmt } : undefined }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  rows.forEach((r) => ws.addRow(r));
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return ws;
}

const NUM = '#,##0.##';

function build(type, q = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'TechShop';
  const today = localDate();
  const cats = new Map(db.categories.rows.map((c) => [c.id, c.name]));

  switch (type) {
    case 'orders': {
      const orders = reports.ordersBetween(q.from, q.to, { onlySales: false }).sort((a, b) => b.id - a.id);
      sheet(wb, 'Orders', [
        ['Order No', 'order_no', 14], ['Date', 'date', 14], ['Team Member', 'user_name', 18], ['Shopkeeper', 'shopkeeper_name', 20], ['Shop', 'shop_name', 24],
        ['Subtotal', 'subtotal', 12, NUM], ['Discount', 'total_discount', 12, NUM], ['Tax', 'tax_amount', 10, NUM], ['Grand Total', 'grand_total', 14, NUM],
        ['Status', 'status', 12], ['Payment', 'payment_status', 12], ['Paid', 'paid_amount', 12, NUM], ['Notes', 'notes', 30],
      ], orders.map((o) => ({ ...o, date: localDate(o.created_at) })));
      const ids = new Map(orders.map((o) => [o.id, o]));
      sheet(wb, 'Order Items', [
        ['Order No', 'order_no', 14], ['Code', 'sku', 16], ['Product', 'name', 28], ['Category', 'category', 18],
        ['Qty', 'qty', 8], ['Unit Price', 'unit_price', 12, NUM], ['Discount', 'discount', 12, NUM], ['Total', 'line_total', 14, NUM],
      ], db.order_items.rows.filter((i) => ids.has(i.order_id)).map((i) => ({ ...i, order_no: ids.get(i.order_id).order_no })));
      return [wb, `orders-${today}`];
    }
    case 'products': {
      const rows = db.products.all().map((p) => ({ ...p, category: cats.get(p.category_id) || '', subcategory: cats.get(p.subcategory_id) || '', active: p.active ? 'Active' : 'Inactive' }));
      sheet(wb, 'Products', [
        ['Code / SKU', 'sku', 16], ['Name', 'name', 30], ['Category', 'category', 18], ['Subcategory', 'subcategory', 18], ['Brand', 'brand', 14],
        ['Purchase Price', 'purchase_price', 14, NUM], ['Selling Price', 'selling_price', 14, NUM], ['Discount Type', 'discount_type', 14], ['Discount Value', 'discount_value', 14, NUM],
        ['Quantity Tiers', 'quantity_tiers', 28], ['Final Price', 'final_price', 12, NUM], ['Stock', 'stock_qty', 10], ['Min Stock', 'min_stock', 10], ['Status', 'active', 10],
      ], rows);
      return [wb, `products-${today}`];
    }
    case 'shopkeepers': {
      sheet(wb, 'Shopkeepers', [
        ['Code', 'code', 10], ['Name', 'name', 20], ['Shop', 'shop_name', 26], ['Mobile', 'mobile', 16], ['WhatsApp', 'whatsapp', 16],
        ['Address', 'address', 30], ['City', 'city', 14], ['Area', 'area', 14], ['Email', 'email', 24], ['Tax / Business Info', 'tax_info', 20], ['Notes', 'notes', 30], ['Status', 'status', 10],
      ], db.shopkeepers.all().map((s) => ({ ...s, status: s.active ? 'Active' : 'Inactive' })));
      return [wb, `shopkeepers-${today}`];
    }
    case 'sales': {
      const orders = reports.ordersBetween(q.from, q.to);
      const ids = new Map(orders.map((o) => [o.id, o]));
      sheet(wb, 'Sales', [
        ['Date', 'date', 12], ['Order No', 'order_no', 14], ['Team Member', 'user_name', 18], ['Shop', 'shop_name', 24], ['Code', 'sku', 14], ['Product', 'name', 28],
        ['Category', 'category', 18], ['Qty', 'qty', 8], ['Unit Price', 'unit_price', 12, NUM], ['Discount', 'discount', 12, NUM], ['Total', 'line_total', 14, NUM],
      ], db.order_items.rows.filter((i) => ids.has(i.order_id)).map((i) => { const o = ids.get(i.order_id); return { ...i, date: localDate(o.created_at), order_no: o.order_no, user_name: o.user_name, shop_name: o.shop_name || o.shopkeeper_name }; }));
      return [wb, `sales-${today}`];
    }
    case 'inventory': {
      sheet(wb, 'Stock', [
        ['Code / SKU', 'sku', 16], ['Product', 'name', 30], ['Category', 'category_name', 18], ['Total In', 'total_in', 10], ['Sold', 'sold', 10], ['Available', 'available', 10], ['Min Stock', 'min_stock', 10], ['Status', 'status', 10],
      ], inventory.summary());
      sheet(wb, 'Stock History', [
        ['Date', 'created_at', 22], ['Code', 'sku', 14], ['Product', 'product_name', 28], ['Type', 'type', 12], ['Qty', 'qty', 8], ['Balance', 'balance_after', 10], ['Reference', 'reference', 18], ['Note', 'note', 28], ['By', 'user_name', 16],
      ], db.stock_movements.all().sort((a, b) => b.id - a.id));
      return [wb, `inventory-${today}`];
    }
    case 'report': {
      const name = q.name || 'sales';
      const range = { from: q.from, to: q.to, group: q.group };
      if (name === 'sales') {
        const r = reports.sales(range);
        sheet(wb, 'Sales', [['Period', 'period', 24], ['Orders', 'orders', 10], ['Subtotal', 'subtotal', 14, NUM], ['Discount', 'discount', 14, NUM], ['Tax', 'tax', 12, NUM], ['Total', 'total', 14, NUM], ['Paid', 'paid', 14, NUM]], [...r.rows, { period: 'TOTAL', ...r.totals }]);
      } else if (name === 'products') {
        const r = reports.products(range);
        const cols = [['Code', 'sku', 16], ['Product', 'name', 28], ['Category', 'category_name', 18], ['Qty Sold', 'qty_sold', 10], ['Revenue', 'revenue', 14, NUM], ['Stock', 'stock_qty', 10], ['Min Stock', 'min_stock', 10]];
        sheet(wb, 'Best Selling', cols, r.best_selling);
        sheet(wb, 'Slow Moving', cols, r.slow_moving);
        sheet(wb, 'Low Stock', cols, r.low_stock);
        sheet(wb, 'Out of Stock', cols, r.out_of_stock);
      } else if (name === 'users') {
        sheet(wb, 'Team Members', [['Team Member', 'user_name', 22], ['Orders', 'orders', 10], ['Sales', 'sales', 14, NUM], ['Discount Given', 'discount', 14, NUM]], reports.users(range).rows);
      } else if (name === 'shopkeepers') {
        sheet(wb, 'Shopkeepers', [['Shopkeeper', 'shopkeeper_name', 20], ['Shop', 'shop_name', 26], ['Orders', 'orders', 10], ['Total Purchases', 'purchases', 16, NUM], ['Paid', 'paid', 14, NUM], ['Outstanding', 'outstanding', 14, NUM], ['Last Order', 'last_order', 12]], reports.shopkeepers(range).rows);
      } else throw bad('Unknown report');
      return [wb, `report-${name}-${today}`];
    }
    default:
      throw bad('Unknown export type');
  }
}

async function send(res, type, q) {
  const [wb, base] = build(type, q);
  if (q.format === 'csv') {
    const buf = await wb.csv.writeBuffer();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
    return res.send(Buffer.from(buf));
  }
  const buf = await wb.xlsx.writeBuffer();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
  res.send(Buffer.from(buf));
}

module.exports = { build, send };

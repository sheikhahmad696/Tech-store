# TechShop - Order, Invoice & Inventory System

React (mobile-first) + Node/Express. **Data is stored in Excel files** — no database to install or manage. The server keeps data in memory and writes the workbooks back ~0.3 s after each change (atomic write), with an optional Vercel Blob sync so the files also survive on Vercel.

## Quick start

No database needed. Requires Node.js 18 or newer.

```bash
npm run install:all        # installs root, backend and frontend packages
cp backend/.env.example backend/.env      # (Windows: copy)  - optional, defaults work
npm run dev                # API on :5000, web app on :5173
```

Open http://localhost:5173 (on a phone on the same Wi-Fi: `http://<your-pc-ip>:5173`).

| Account | Login | Password |
|---|---|---|
| Admin | `admin@techshop.pk` | `Admin@123` |
| Demo team member | `sales@techshop.pk` | `Sales@123` |

**Change both passwords after the first sign-in** (Account page) or delete the demo user (Team & Users > Deactivate).

### Production (one process)

```bash
npm run build      # builds the React app into frontend/dist
npm start          # the API now also serves the web app on http://localhost:5000
```

### Deploying to Vercel

See [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md). In short: no database is needed, but set `JWT_SECRET` and `BLOB_READ_WRITE_TOKEN` (from a Vercel Blob store) so your data and logins survive restarts and redeploys.

## The Excel "database" (`backend/data/`)

| File | Sheets |
|---|---|
| `users.xlsx` | Users (passwords are stored hashed) |
| `catalog.xlsx` | Categories (incl. subcategories via `parent_id`), Products |
| `inventory.xlsx` | StockMovements (stock history) |
| `shopkeepers.xlsx` | Shopkeepers |
| `orders.xlsx` | Orders, OrderItems |
| `invoices.xlsx` | Invoices (numbers, WhatsApp status) |
| `settings.xlsx` | Settings (company, invoice template, WhatsApp) |
| `audit_log.xlsx` | AuditLog |

* The files are created automatically on startup if they are missing (with a header row per sheet). The mapping of tables to files/sheets/columns lives in `backend/src/schema.json`.
* The server keeps data in memory and writes the files ~0.3 s after each change (atomic write). If a file is open in Excel on Windows it cannot be written: the server retries every 5 s and logs a message - close the file.
* You may edit the files by hand (keep the header row). Then use **Excel Export > Reload data from Excel files** (or restart the server).
* Quantity prices live in one cell, e.g. `1-9:1000 | 10-49:900 | 50+:800`.
* Run **one** server instance only (a file database cannot be shared by two processes). Back up the `data` folder regularly.
* `npm run db:status` (in `backend/`) prints a row count per table; `npm run db:init` creates the workbooks without starting the server.

## Features

* **Roles**: Admin (everything) and Team member (place orders). Admins set per-user permissions (create orders, add/edit shopkeepers, generate invoices, send WhatsApp).
* **Auth**: email/username + password, forgot/reset password (e-mail via SMTP, or the link is printed in the server console), change password, JWT sessions, login throttling, instant sign-out when a user is deactivated or their password/role changes.
* **Catalog**: products with SKU, category/subcategory, brand, purchase/selling price, discounts (percentage, fixed, **quantity tiers**), final price, stock, minimum stock, multiple images (add/replace/delete/main), active/inactive. Search by name/code/brand/category; filters for category, subcategory, brand, price, stock, discount.
* **Orders**: shopkeeper -> products -> quantities -> review -> confirm (or save as draft). Statuses Draft/Pending/Confirmed/Processing/Dispatched/Delivered/Cancelled; payment Unpaid/Partial/Paid. Admin can edit items, status, payments and cancel (stock is restored automatically). Team members see their own orders.
* **Invoices**: numbered `TS-2026-01`, PDF laid out like your `TechShop_Invoice_v2.xlsx` (logo, store/customer boxes, items, bank details, totals, terms, signature, footer; multi-page when long). Everything on it is configurable in **Invoice & WhatsApp**.
* **WhatsApp**: with the WhatsApp Business Cloud API configured the PDF is uploaded and sent automatically; otherwise a ready `wa.me` link + message opens WhatsApp and the PDF can be attached manually.
* **Inventory**: current / sold / available, low & out-of-stock, Stock In / Stock Out / Set count, full stock history. Orders deduct stock, cancellations restore it.
* **Dashboard & reports**: all requested cards and charts; sales (daily/weekly/monthly/custom), products (best/slow/low/none), team, shopkeepers (with outstanding).
* **Excel/CSV export** of orders, products, shopkeepers, sales, inventory and every report.
* **Audit log** of logins, user/product/price/discount/order/invoice/stock/settings changes with before/after values.

## WhatsApp automatic sending - setup

1. Create a Meta developer app with the WhatsApp product and a business phone number.
2. In **Invoice & WhatsApp > WhatsApp** enable it and enter the *Phone number ID* and a permanent *access token* (or set `WHATSAPP_TOKEN` in `.env`).
3. WhatsApp only allows free-form messages to customers who wrote to you in the last 24 hours. To message shopkeepers first, create an approved **template** (header: *Document*, body with two variables: order number, total) and enter its name in the settings.

## Notes & limits

* Excel files are fine for a small team and thousands of products/orders; for heavy concurrent use a real database would be needed later (all data access is in `backend/src/db.js` and `services/`).
* Invoice PDFs use standard Latin fonts; characters such as Urdu script print as `?`. Tell me if you need Urdu names on invoices (a font can be embedded).
* Uploaded images and archived invoice PDFs are in `backend/data/uploads` and `backend/data/invoices`. On Vercel these live in `/tmp` and do **not** persist across restarts/redeploys — only the 8 data workbooks are synced to Blob (see VERCEL_DEPLOYMENT.md).
* Not included yet (listed as "later" in your requirements): Google/Microsoft login and two-factor authentication.

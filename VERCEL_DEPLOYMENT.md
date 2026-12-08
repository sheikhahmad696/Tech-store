# Deploying TechShop to Vercel (Unified Frontend + Backend)

Both the **React Frontend (Vite SPA)** and **Node.js / Express Backend** are configured to deploy together seamlessly as a single project on Vercel.

**There is no database.** All data lives in 8 Excel workbooks (`backend/data/*.xlsx`). Because Vercel's serverless filesystem is read-only except `/tmp` — and `/tmp` is wiped on redeploy and instance recycle — the workbooks are synced to a **Vercel Blob store** so your data survives. Set that up in step 3 below; without it, all data entered on the live site would be lost.

---

## 1. Architecture Summary

- **Frontend:**
  - Build output: `frontend/dist`
  - SPA routing: Handled via `vercel.json` rewrites (all client routes like `/products`, `/admin/dashboard`, `/login` route to `index.html`).
- **Backend API:**
  - Entry point: `api/index.js` (Serverless Function)
  - All `/api/*` requests route directly to the Express app.
  - Image uploads and assets under `/uploads/*` route to the Express static handler.
  - Data is read from / written to Excel workbooks. On first request the server downloads the workbooks from Blob into `/tmp/data`; every save writes the local file and uploads it back to Blob.
- **Local Development:**
  - Unchanged! Run `npm run dev` from root to run both frontend and backend concurrently. Locally the workbooks live in `backend/data/` and no Blob store is needed.

---

## 2. Deploy Steps on Vercel

1. **Import the repository into Vercel:**
   - Push your code to GitHub / GitLab / Bitbucket.
   - Go to [vercel.com/new](https://vercel.com/new) and select your repository.

2. **Project Settings in Vercel:**
   - **Framework Preset:** `Other` (or Vite)
   - **Root Directory:** `./` (Leave as default root)
   - **Build Command:** `npm run build`
   - **Output Directory:** `frontend/dist`
   - **Install Command:** `npm install`

3. **Create a Blob store (required — this is where your data lives):**
   - In the Vercel dashboard, open your project, then go to the **Storage** tab.
   - Click **Create**, choose **Blob**, give it a name (e.g. `techshop-data`), and create it.
   - Vercel will offer to connect it to your project — accept. This adds `BLOB_READ_WRITE_TOKEN` to your project's environment variables automatically.
   - If it does not add the variable automatically: open the store, go to its **Settings / .env.local** section, copy the `BLOB_READ_WRITE_TOKEN` value, and add it manually under your project's **Settings > Environment Variables** (all environments: Production, Preview, Development).

4. **Environment Variables:**
   Under **Settings > Environment Variables** on Vercel, add the following:

   | Variable | Value / Description | Required |
   |---|---|---|
   | `BLOB_READ_WRITE_TOKEN` | Token of the Blob store created in step 3 (auto-added when you connect the store) | **Yes — without it, data is lost on redeploy/restart** |
   | `JWT_SECRET` | A secure random string (e.g. 32+ characters). Without it, everyone is logged out on every cold start | **Yes** |
   | `ADMIN_EMAIL` | Admin email (e.g. `admin@techshop.pk`) | Optional |
   | `ADMIN_PASSWORD` | Admin password (e.g. `Admin@123`) | Optional |
   | `SEED_DEMO` | Set to `true` if you want demo products/categories auto-seeded on first run | Optional |

   No database variables are needed. If an old deployment still has `DATABASE_URL`, `DB_HOST`, `DB_PASSWORD` or similar variables set, **delete them** — they are no longer read.

5. **Click Deploy:**
   Vercel will install dependencies, build the frontend into `frontend/dist`, and package `api/index.js` into serverless functions. On first run the 8 workbooks are created empty in Blob (plus the admin/demo users from step 4).

---

## 3. How persistence works on Vercel

- The 8 data workbooks (`users.xlsx`, `catalog.xlsx`, `inventory.xlsx`, `shopkeepers.xlsx`, `orders.xlsx`, `invoices.xlsx`, `settings.xlsx`, `audit_log.xlsx`) are stored as blobs under a `techshop-data/<hash>/` prefix. The hash is derived from your Blob token, so the blob URLs are not guessable — but keep the token secret, because anyone who knows a blob URL could download that workbook (it contains password hashes).
- Every save uploads the changed workbook to Blob (debounced ~0.3 s after the last change), so data is safe even if the instance is recycled seconds later.
- You can download a workbook at any time from the Vercel dashboard (Storage > your Blob store) as a backup, or open it in Excel to inspect/edit the data. If you replace a workbook in the store, use **Admin > System > Reload data from Excel files** (or redeploy) to make the app pick it up.

## 4. Known limits on Vercel

- **Uploaded images and archived invoice PDFs do NOT persist.** Product/category/branding images and saved invoice PDFs live in `/tmp/data/uploads` and `/tmp/data/invoices`, which Vercel wipes. The product records, orders and invoices themselves (the data) are safe in Blob — only the image files are affected. Re-upload an image if it disappears after a redeploy.
- **One writer at a time.** Excel files are single-writer: if Vercel runs two instances at once under heavy traffic, the last save wins. For a small shop with one admin this is not a problem in practice, but do not use the Vercel deployment for heavy concurrent use.
- **Cold starts.** The first request after a deploy downloads the workbooks from Blob (fast — a few KB each) and then serves everything from memory.

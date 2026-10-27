# Deploying TechShop to Vercel (Unified Frontend + Backend)

Both the **React Frontend (Vite SPA)** and **Node.js / Express Backend (PostgreSQL & Supabase)** are now configured to deploy together seamlessly as a single project on Vercel.

---

## 1. Architecture Summary

- **Frontend:**
  - Build output: `frontend/dist`
  - SPA routing: Handled via `vercel.json` rewrites (all client routes like `/products`, `/admin/dashboard`, `/login` route to `index.html`).
- **Backend API:**
  - Entry point: `api/index.js` (Serverless Function)
  - All `/api/*` requests route directly to the Express app.
  - Image uploads and assets under `/uploads/*` route to the Express static handler.
  - Supabase / PostgreSQL database connection is initialized with connection pooling and lazy memoization so cold starts run smoothly without file permission errors.
- **Local Development:**
  - Unchanged! Run `npm run dev` from root to run both frontend and backend concurrently.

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

3. **Environment Variables:**
   Under **Settings > Environment Variables** on Vercel, add the following:

   | Variable | Value / Description | Required |
   |---|---|---|
   | `DATABASE_URL` | Your Supabase / PostgreSQL connection string (or use separate `DB_HOST`, `DB_PASSWORD`, etc.) | **Yes** |
   | `JWT_SECRET` | A secure random string (e.g. 32+ characters) | **Yes** |
   | `ADMIN_EMAIL` | Admin email (e.g. `admin@techshop.pk`) | Optional |
   | `ADMIN_PASSWORD` | Admin password (e.g. `Admin@123`) | Optional |
   | `SEED_DEMO` | Set to `true` if you want demo products/categories auto-seeded on first run | Optional |
   | `DB_SSL` | `true` | Recommended for Supabase |

4. **Click Deploy:**
   Vercel will install dependencies, build the frontend into `frontend/dist`, and package `api/index.js` into serverless functions.

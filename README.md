# Mana Polam (మన పొలం) – Smart Farm Management & Expense Tracker

A mobile-first Progressive Web App (PWA) designed for Indian paddy farmers to digitize cultivation expenses, fields, seasons, crops, and financial insights across multiple agricultural lands and historical seasons.

## Implemented Modules (Stages 2–4 Complete)

- **Land Management:** Add, edit, view, and soft-archive agricultural fields (`FLD-001`, village, acreage, survey number, optional/one-tap phone GPS coordinates, notes).
- **Cultivation Season Management:** Field-specific **Tolakari (Kharif)**, **Dalava (Rabi)**, **Summer Crop**, and custom seasons with configurable default months and full historical preservation.
- **Crop Management & Individual Crop Dashboard:** Paddy & extensible crop records with acreage warnings, status lifecycle (`Planned` / `In Progress` / `Harvested` / `Completed`), category & activity breakdowns, transaction ledger, activity timeline, P&L summary, and live Open-Meteo weather forecasts.
- **Expense Management & Dynamic Activity Aggregation:** Quick-Add Expense FAB with tap-friendly categories, one-tap activity chips, INR (`₹`) formatting, full filtering, and 6 aggregation views (`Transactions`, `By Category`, `By Activity`, `By Field`, `By Season`, `By Crop`).
- **Labour Attendance & Wage Management:** Group & individual daily attendance (with Edit & sync-safe Archive), auto-posting to Labour expenses, Worker Directory, Wage Payments & Advances (without double-counting expenses), and Pending Wages reports.
- **Harvest, Sales & P&L:** Record harvest yield (bags, kg, tonnes), crop sales, buyer details, and transportation charges to compute Net Revenue, Net Profit/Loss, and Profit/Loss per Acre.
- **Reports & Exports:** Preview and export Farm Summary, Crop P&L, Field, Season, Category, Labour Attendance, and Outstanding Wage reports to **Excel (`.xlsx`)** and **PDF (`.pdf`)**.
- **Farm Dashboard:** Live KPI cards and 5 Recharts visualizations derived directly from recorded transactions.
- **Offline-First & Backup:** IndexedDB (`Dexie.js`) primary storage, offline PWA service worker caching (`vite-plugin-pwa`), outbox sync queue (`client_tx_id`), JSON backup/restore, Light/Dark themes, and English + Telugu (`తెలుగు`) i18n support.

## Project Structure

```text
├── public/                 # Favicon & PWA Android PNG icons (192x192, 512x512)
├── supabase/
│   ├── migrations/         # Normalized PostgreSQL schema + RLS + aggregation views
│   └── seed.sql            # Reference catalogs (season templates & activities)
└── src/
    ├── app/                # Responsive mobile bottom-nav / desktop sidebar shell
    ├── db/                 # Dexie IndexedDB schema, repository, sample dataset
    ├── domain/             # Types, INR/date formatters, Zod validation, aggregations
    ├── i18n/               # en.json and te.json dictionaries
    ├── modules/            # dashboard, fields, seasons, crops, expenses, settings
    └── shared/             # Reusable touch-friendly UI components
```

## Running Locally

### Prerequisites
- Node.js 20+ and npm

### Commands
```bash
# 1. Install dependencies
npm install

# 2. Start local dev server (accessible on phone via local Wi-Fi with --host)
npm run dev -- --host

# 3. Run unit & IndexedDB workflow tests
npm test

# 4. Type-check & build production PWA bundle
npm run build
```

> On Windows PowerShell if `npm.ps1` is blocked by execution policy, use `npm.cmd` (e.g., `npm.cmd run dev`).

## Database Setup & Deployment

### Supabase (PostgreSQL) Setup
1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run in order:
   - [supabase/migrations/0001_initial_core_mvp.sql](supabase/migrations/0001_initial_core_mvp.sql)
   - [supabase/migrations/0002_labour_and_wages.sql](supabase/migrations/0002_labour_and_wages.sql)
   - [supabase/migrations/0003_harvest_and_sales.sql](supabase/migrations/0003_harvest_and_sales.sql)
   - [supabase/seed.sql](supabase/seed.sql)

### Deploying the PWA (Vercel / Netlify / Cloudflare Pages)
1. Push the repository to GitHub.
2. Connect the repo to **Vercel** or **Cloudflare Pages**:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
3. Open the deployed HTTPS URL on an Android Chrome browser and tap **Install App / Add to Home Screen** to install **Mana Polam** as a standalone mobile app.

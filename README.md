<div align="center">

# Capstone Finance

**Personal student wallet and shared capstone project treasury tracker in Philippine Pesos (`₱`).**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)
![Turso](https://img.shields.io/badge/Turso-libSQL-4FF8D2?style=for-the-badge&logo=turso&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-Ready-000000?style=for-the-badge&logo=vercel&logoColor=white)

</div>

---

## Overview

**Capstone Finance** combines a **Personal Student Wallet** (Cash, GCash, Maya, Bank, daily safe-to-spend pacing, and ring-fenced savings pockets) with **Multi-Tenant Group Project Treasuries** (invite codes, treasurer verification queues, searchable CSV-exportable ledgers, and Bill of Materials planning)—backed by **Turso (libSQL)** and deployable at **$0 cost** on **Vercel** (recommended, zero 15-minute container sleep) or **Render**.

---

## Interface Showcase

<p align="center">
  <img src="docs/screenshots/01-landing-auth.png" alt="Capstone Finance — Personal Allowance & Group Project Funds Hub" width="100%" />
</p>

---

## Key Features

- **Personal Wallet (`My Wallet`)**
  - **Daily Safe-to-Spend**: Automatically subtracts ring-fenced Savings Pockets and unpaid Group Dues, paced to your next allowance date (Philippine Time `Asia/Manila`).
  - **Multi-Wallet Balances**: Track Cash, GCash, Maya, and Bank separately.
  - **One-Click Allowance & Savings Pockets**: Log recurring allowances and protect savings targets.
  - **Group Obligations & Atomic Transfers**: Pay any group from your personal wallet—deducting your wallet and crediting the group ledger in a single atomic database transaction.
- **Shared Group Projects (Multi-Tenant)**
  - **6-Character Invite Codes & Roles**: Create groups (`equal_goal` or `fixed_periodic` dues) as Treasurer and invite teammates.
  - **Treasurer Verification Queue**: Member-submitted contributions start as `pending` until verified; rejecting a pending contribution atomically refunds the member's personal wallet.
  - **Audit-Ready Ledger & Safe CSV Export**: Filter by type, category, or search term and export formula-safe CSV reports.
  - **Bill of Materials (BOM) Planner**: Track component unit prices, quantities, supplier links, and projected surplus/funding gap, with one-click purchase-to-expense logging.
- **Security & Performance**
  - Async `crypto.scrypt` password hashing with timing-equalized login, HTTP-only `SameSite=Lax` JWT cookies, same-origin mutation protection, rate limiting, security headers, and strict group/role authorization.
  - Code-split Vite frontend with immutable asset caching and build-time schema migrations.

---

## Project Structure

```text
Capstone_Finance/
├── api/
│   └── index.ts                  # Vercel Serverless Function entrypoint (Express)
├── scripts/
│   └── migrate.ts                # Build-time Turso/SQLite schema migration runner
├── server.ts                     # Local dev (Vite HMR) & Render Node production server
├── server/
│   ├── app.ts                    # Shared Express app, auth, security middleware & routes
│   ├── auth.ts                   # Async scrypt hashing, JWT cookie helpers, rate limiter
│   ├── db.ts                     # Turso/libSQL client, versioned schema init, health check
│   ├── validators.ts             # Date, URL, PHT timezone & money rounding helpers
│   └── routes/
│       ├── wallet.ts             # Personal wallet, savings goals, obligations & transfers
│       └── groups.ts             # Multi-tenant groups, members, ledger, verification & BOM
├── src/
│   ├── App.tsx                   # Lazy-loaded shell, routing, theme & workspace switcher
│   ├── types.ts                  # Shared TypeScript interfaces
│   ├── lib/api.ts                # Typed fetch client
│   └── components/
│       ├── AuthScreen.tsx        # Sign in & account registration
│       ├── ErrorBoundary.tsx     # Top-level crash recovery boundary
│       ├── ui.tsx                # Shared modal, confirm dialog, progress ring, formatters
│       ├── wallet/               # WalletOverviewTab, Transactions, Pockets, Obligations
│       ├── group/                # GroupOverviewTab, Ledger, Budget (BOM), Members
│       └── modals/               # QuickAdd, CreateJoinGroup, ProfileSettings, Tutorial
├── tests/
│   └── api.test.ts               # Built-in node:test API security & integrity test suite
├── vercel.json                   # Zero-sleep Vercel deployment config (recommended)
└── render.yaml                   # Optimized Render Blueprint (Singapore region)
```

---

## Local Development

**Prerequisites:** Node.js `>= 20`

No external database is needed locally—if `TURSO_DATABASE_URL` is omitted, the server automatically creates and uses `data/local.db` (SQLite).

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Available Scripts

```bash
npm run dev          # Start Express + Vite HMR dev server on http://localhost:3000
npm run build        # Build Vite frontend + esbuild-bundled dist/server.js
npm run build:vercel # Build Vite frontend + run Turso schema migration
npm run db:migrate   # Run idempotent schema migrations
npm start            # Run compiled production server (node dist/server.js)
npm run lint         # TypeScript check (tsc --noEmit)
npm test             # Run API security & financial integrity tests
```

---

## Free, Fast Production Deployment

### Option 1: Vercel Hobby (Recommended — $0, Instant CDN, No 15-Min Container Sleep)

This repository includes [`vercel.json`](./vercel.json) and [`api/index.ts`](./api/index.ts). The React SPA is served globally from Vercel's CDN while `/api/*` runs as a same-origin Node.js Serverless Function connected to Turso.

1. Create a free **Turso** database in the **Singapore (`sin`)** region (closest to the Philippines):
   ```bash
   turso db create capstone-finance --location sin
   turso db show capstone-finance --url
   turso db tokens create capstone-finance
   ```
2. Import this GitHub repository on [vercel.com](https://vercel.com) (Hobby plan — free, no credit card).
3. Add these **Environment Variables** in Vercel Project Settings:
   - `TURSO_DATABASE_URL` = `libsql://<your-db>.turso.io`
   - `TURSO_AUTH_TOKEN` = `<your-turso-auth-token>`
   - `JWT_SECRET` = `<random 32+ character string>`
   - `SKIP_RUNTIME_MIGRATE` = `1` *(optional — migrations already run during `build:vercel`)*
4. Deploy! Static assets load instantly from CDN and API routes stay on the exact same domain for HTTP-only cookies.

### Option 2: Render Free Web Service (Optimized — $0)

This repository also includes an optimized [`render.yaml`](./render.yaml) configured for the **Singapore** region, pre-compiled `dist/server.js` (no `tsx` runtime overhead), build-time migrations, and a 0-DB `/api/ping` health endpoint.

1. Deploy via Render Blueprints and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` (use a Turso Singapore DB to match Render's Singapore region).
2. *(Optional)* Point a free pinger such as [cron-job.org](https://cron-job.org) at `https://<your-service>.onrender.com/api/ping` every 10–14 minutes during active hours to avoid Render Free's 15-minute spin-down.

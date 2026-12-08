<div align="center">

# FinEz

**Effortless student wallet, allowance pacing, and shared funds tracker in Philippine Pesos (`₱`).**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8_Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)
![Turso](https://img.shields.io/badge/Turso-libSQL-4FF8D2?style=for-the-badge&logo=turso&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-Zero_Sleep-000000?style=for-the-badge&logo=vercel&logoColor=white)

</div>

---

## Overview

**FinEz** is built for everyday student money—combining a **Customizable Personal Wallet** (Cash, GCash, Maya, GoTyme, SeaBank, BPI, BDO, ShopeePay, Beep Card, Coin Jar, or any custom wallet) with **Shared Student Funds** for dorm bills, org & class dues, barkada trips/ambagan, and group projects.

Deployable at **$0 cost** on **Vercel Hobby** (global CDN + same-origin Express serverless API) with **Turso (libSQL)**.

---

## Key Features

- **Customizable Student Wallets (`My Wallet`)**
  - **Add, Rename, Recolor & Archive Wallets**: Start with Cash, GCash, Maya, and Bank, or add presets like GoTyme, SeaBank, BPI, BDO, ShopeePay, Beep Card, and Scholarship accounts with bespoke SVG emblems.
  - **1-Tap Balance Sync**: Enter what your real e-wallet or bank currently shows and auto-reconcile the exact centavo difference.
  - **Smart Receipt Paste & CSV Import**: Paste GCash, Maya, or PH bank SMS/email alerts—or upload a CSV statement—to extract amount, wallet, date, category, and note automatically.
  - **Free Auto-Log from Phone**: Personal revocable webhook link in Account Settings for **iPhone Shortcuts** or **Android MacroDroid** notification capture.
  - **Daily Safe-to-Spend & Savings Pockets**: Automatically deducts ring-fenced savings and unpaid shared fund dues, paced to your next allowance date (`Asia/Manila`).
  - **Wallet-to-Wallet Transfers & CSV Export**: Move funds between any two wallets without distorting income/expense totals, and export formula-safe CSVs.
- **Shared Student Funds (Multi-Tenant)**
  - **6-Character Invite Codes & Roles**: Create shared funds for dormmates, orgs, barkada trips, or group projects with Equal Goal Share or Fixed Per-Member Dues.
  - **Treasurer Verification & Atomic Transfers**: Pay from any personal wallet; rejecting a pending contribution atomically refunds the member's wallet.
  - **Planned Buys & Group Lifecycle**: Track planned shared purchases with links, rotate invite codes, hand off the treasurer role, leave, or delete funds cleanly.
- **Security & Performance**
  - Strict TypeScript, async `crypto.scrypt` password hashing, timing-equalized login, `token_version` session revocation on password change / sign-out-all, same-origin CSRF checks, rate limiting, security headers, exact centavo arithmetic, and code-split Vite bundles.

---

## Local Development

**Prerequisites:** Node.js `>= 20`

No external database is needed locally—if `TURSO_DATABASE_URL` is omitted, FinEz automatically creates and uses `data/local.db` (SQLite).

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

```bash
npm run dev          # Start Express + Vite HMR dev server on http://localhost:3000
npm run build        # Build Vite frontend + esbuild-bundled dist/server.js
npm run build:vercel # Build Vite frontend + run Turso schema migration
npm run db:migrate   # Run idempotent schema migrations
npm start            # Run compiled production server (node dist/server.js)
npm run lint         # Strict TypeScript check (tsc --noEmit)
npm test             # Run API security, wallet & financial integrity tests
```

---

## $0 Production Deployment (Vercel + Turso)

1. Create a free **Turso** database in **Singapore (`sin`)**:
   ```bash
   turso db create finez --location sin
   turso db show finez --url
   turso db tokens create finez
   ```
2. Import this repository on [vercel.com](https://vercel.com) (Hobby plan — free, no credit card).
3. Set Environment Variables in Vercel:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - `JWT_SECRET` *(32+ random characters)*
   - `SKIP_RUNTIME_MIGRATE` = `1`
4. Deploy! [`vercel.json`](./vercel.json) builds Vite, runs `npm run db:migrate`, serves static assets from CDN, and routes `/api/*` to [`api/index.ts`](./api/index.ts).

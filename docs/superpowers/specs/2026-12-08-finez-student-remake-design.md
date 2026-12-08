# FinEz — General Student Finance Remake Design

**Date:** 2026-12-08  
**Brand:** FinEz (replacing *Capstone Finance*)  
**Cost Constraint:** $0 developer cost, $0 user cost (Vercel Hobby + Turso Free)

---

## 1. Intent & Why

Broaden the application from a capstone-project-only tracker into **FinEz**, an everyday personal finance and shared-funds hub for **all students** (allowance pacing, custom PH wallets, dorm/boarding bills, org & class funds, barkada trips/ambagan, and group projects), while solving manual-entry friction with zero-cost wallet sync tools and elevating the visual craft to an intentional, indie-designed level.

---

## 2. Approaches Considered

| Approach | Summary | Tradeoff |
| :--- | :--- | :--- |
| **Approach A (Selected)** | Full **FinEz** student rebrand + **Custom Wallets** + all 3 $0 wallet-sync tools (**1-Tap Balance Sync**, **Smart Receipt Paste / CSV Import**, **Personal Auto-Capture Webhook**) + **Indie-Craft Icon & Badge System**. | Slightly larger schema & UI scope, but solves both general-student appeal and manual-entry friction completely at $0. |
| **Approach B** | Lean **FinEz** rebrand + Custom Wallets + 1-Tap Balance Sync only (no Receipt Paste / CSV Import / Auto-Capture Webhook). | Smaller UI surface, but leaves users typing transactions one by one. |

---

## 3. Product & Scope

### 3.1 General Student Rebrand ("FinEz")
* Replace all "Capstone Finance", "capstone project", and hardware-only copy across UI, `index.html`, `public/manifest.webmanifest`, `TutorialModal`, `AuthScreen`, and `README.md`.
* Reframe **Group projects** → **Shared funds** (works for dorm rent/utilities, org & class funds, barkada trips/ambagan, and school projects).
* Reframe **Bill of Materials (BOM)** → **Planned buys** (general shared shopping & expense planner with supplier/store links, quantities, and purchase-to-expense logging).
* Update default categories to everyday student life:
  * **Personal:** Food & Coffee, Commute & Rides, School & Books, Dorm & Bills, Mobile & WiFi, Hangouts & Fun, Subscriptions, Personal, Other.
  * **Shared Fund Contributions:** Weekly Share, Monthly Dues, Chip-In / Ambag, Event Fee, Reimbursement, Other.
  * **Shared Fund Expenses:** Food & Supplies, Rent & Utilities, Events & Venues, Printing & Materials, Transport & Delivery, Tech & Subscriptions, Equipment & Parts, General Expense.
* Keep `treasurer` / `member` database roles intact (zero breaking API/DB change), displayed cleanly as **Treasurer** / **Member** across shared funds.

### 3.2 Custom Wallets (`user_wallets`)
* Replace hardcoded Cash/GCash/Maya/Bank with customizable per-user wallets.
* Existing and new users automatically receive 4 starter wallets (`Cash`, `GCash`, `Maya`, `Bank`) mapped seamlessly to existing transactions with **zero data loss**.
* Users can:
  * **Add** unlimited custom wallets with presets (`GCash`, `Maya`, `GoTyme`, `SeaBank`, `BPI`, `BDO`, `ShopeePay`, `Beep Card`, `Cash`, `Bank`, `Coin Jar`, `Custom`), custom name, brand/icon badge, color accent, and optional starting balance.
  * **Edit / Rename / Recolor** any wallet.
  * **Archive / Delete** unused wallets (transactions remain safely in history).
  * **Transfer** funds between any two custom wallets (`wallet_transfers` using `from_wallet_id` / `to_wallet_id`).

### 3.3 Three Zero-Cost Wallet Sync Tools
1. **1-Tap Balance Sync ("Sync balance"):**
   * Button directly on each wallet card (`POST /api/wallet/wallets/:id/reconcile`).
   * User enters their real balance from GCash/Maya/bank; the server computes the exact centavo difference and inserts a clean `"Balance sync"` adjustment entry (never corrupts past entries).
2. **Smart Receipt Paste & CSV Import:**
   * New **"Import / Paste"** modal accessible from My Wallet (`src/lib/receiptParser.ts`, 100% client-side).
   * Parses common Philippine SMS & email receipt formats (GCash, Maya, BPI, BDO, SeaBank, GoTyme, UnionBank) to extract amount, direction (`expense` vs `allowance`), wallet match, date, and merchant/note for 1-click confirmation.
   * Supports uploading bank/e-wallet CSV exports with preview + bulk import.
3. **Auto-Capture from Phone (Personal Webhook):**
   * Per-user revocable `webhook_token` on `users` (`POST /api/auth/webhook-token/rotate`) and `POST /api/wallet/ingest/:token` (rate-limited).
   * Accepts `{ text }` (raw SMS/notification text parsed server-side) or structured `{ amount, type, wallet, note, category, date }`.
   * Presented in Account Settings under **"Auto-log from phone"** with copyable URL + short 3-step guide for free **iPhone Shortcuts** and **Android MacroDroid**.

---

## 4. Indie-Craft Visual & Icon System

* **Palette & Tokens (Dark-first + crisp Light mode):**
  * Dark surfaces: `#111319` canvas, `#191C25` primary card, `#222634` elevated surface, `#2C3144` hairline border.
  * Light surfaces: `#F5F7FC` canvas, `#FFFFFF` card, `#EEF1F9` elevated surface, `#DFE4F2` hairline border.
  * Accents: Cobalt `#4640DE` / Periwinkle `#7C82F6` (brand & shared funds), Mint `#76E5A6` (positive cash / safe-to-spend), Warm Butter `#F4E878` (personal highlight), Tangerine `#F97316` (pending / alerts).
* **Typography:** `Plus Jakarta Sans` (clean geometric sans, tight display tracking) + `JetBrains Mono` (`tabular-nums`) strictly for currency amounts, invite codes, and shortcuts. Sentence-case labels throughout (no all-caps eyebrow clutter).
* **Bespoke Brand & Wallet Badges (`src/components/icons/BrandBadges.tsx`):**
  * Custom **FinEz** SVG monogram logo (folded coin/bolt geometric mark in cobalt + mint) for sidebar, auth screen, favicon, and PWA icon.
  * Hand-crafted duotone SVG emblems for Philippine wallets (`GCash` cobalt wave-G, `Maya` emerald M-pill, `GoTyme` aqua/navy mark, `SeaBank` coral wave-S, `BPI` crimson crest, `BDO` royal blue monogram, `ShopeePay` tangerine bag, `Cash` layered crisp bills, `Bank` minimalist vault/columns, `Beep` transit tap card, `Coin Jar` savings vessel).
* **Semantic Category & Status Micro-Badges (`src/components/icons/CategoryBadge.tsx`):**
  * Every spending category gets a color-coded tactile micro-badge with a distinct icon + subtle `ring-1 ring-inset` hairline border.
  * Status pills use micro indicators (pulsing amber dot for Pending, emerald check badge for Verified/Settled, sleek cobalt shield for Treasurer, subtle balance-sync badge for reconciliations).
* **Surface Hierarchy:** Varied radii (`rounded-[28px]` hero wallet card → `rounded-3xl` panels → `rounded-2xl` interactive rows/tiles → `rounded-xl` buttons/inputs → `rounded-full` status pills) with subtle inner highlights (`ring-1 ring-inset`) rather than identical flat boxes.

---

## 5. Backward-Compatible Database Migration (Schema v4)

To guarantee **zero risk to live Turso production data**, all schema changes are strictly additive (no destructive table drops):

1. Create `user_wallets` (`id, user_id, slug, name, kind, icon_key, color_key, is_archived, sort_order, created_at`) with unique `(user_id, slug)` where `slug IS NOT NULL`.
2. Add `wallet_id INTEGER REFERENCES user_wallets(id) ON DELETE SET NULL` to `personal_transactions`.
3. Add `from_wallet_id INTEGER` and `to_wallet_id INTEGER` to `wallet_transfers`.
4. Add `webhook_token TEXT` (with unique index where non-null) to `users`.
5. Automatically seed default wallets (`cash`, `gcash`, `maya`, `bank`) for existing users and backfill `wallet_id` / `from_wallet_id` / `to_wallet_id` inside the idempotent v4 migration, while keeping legacy `wallet` / `from_wallet` / `to_wallet` kind columns populated (`cash | gcash | maya | bank`) so existing `CHECK` constraints remain satisfied without rebuilding tables.

---

## 6. Verification & Rollout

* Keep `"strict": true` TypeScript (`npm run lint` = 0 errors).
* Expand `tests/api.test.ts` to cover custom wallet CRUD, custom wallet transfers, 1-tap balance reconciliation, SMS receipt parser, and webhook ingestion + token rotation.
* Build (`npm run build`), verify bundle chunks stay lean, push to `main`, and verify live on Vercel (`https://capstone-finance.vercel.app`).

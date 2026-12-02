# Project Specification: Personal & Group Student Finance Hub

## 1. Context & Objective
Evolve the existing **Capstone Finance** web application (React 19, TypeScript, Tailwind CSS v4, Node.js/Express, Turso/libSQL + local SQLite fallback) from a single-tenant group treasury into a **multi-context student finance platform**.

The upgraded application must allow students to manage two distinct financial scopes seamlessly within a single interface:
1. **Personal Allowance Wallet (`scope: 'personal'`):** Private management of recurring allowances (*baon*), daily expenses, payment methods (Cash, GCash, Maya, Bank), daily safe-to-spend burn rates, and savings goals.
2. **Group Project Workspaces (`scope: 'group'`):** Multi-tenant shared project treasuries (retaining all existing Capstone Finance capabilities: Overview analytics, Ledger with CSV export, BOM Budgeting with one-click Buy, and Fair-Share Member tracking) with invite-code joining, role-based access, and cross-ledger contribution linking.

---

## 2. Tech Stack & Constraints
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons, `date-fns`.
- **Backend:** Node.js (20+), Express 4, TypeScript (`tsx`).
- **Database:** Turso (`@libsql/client`) in production with automatic local SQLite fallback (`data/local.db`) in development. All schema changes must be idempotent and run via automatic startup migrations.
- **Auth & Security:** Existing `crypto.scrypt` password hashing, HTTP-only JWT session cookies, and `requireAuth` middleware. Enforce strict row-level ownership/membership checks on all API routes.
- **Currency:** Philippine Pesos (`₱` / `PHP`).

---

## 3. Database Schema & Migrations

Create or migrate the database to support multi-tenancy, personal wallets, and linked cross-ledger transfers. Ensure backward compatibility or clean migration of existing single-tenant tables (`members`, `transactions`, `projected_expenses`, `settings`).

### Required Tables

1. **`users`** (Update existing)
   - `id` (TEXT/INTEGER PK)
   - `email` (TEXT UNIQUE NOT NULL)
   - `name` (TEXT NOT NULL)
   - `password_hash` (TEXT NOT NULL)
   - `allowance_amount` (REAL DEFAULT 0)
   - `allowance_cycle` (TEXT DEFAULT 'weekly' — `'weekly' | 'biweekly' | 'monthly'`)
   - `next_allowance_date` (TEXT — ISO date string)
   - `created_at` (TEXT)

2. **`personal_transactions`** (New)
   - `id` (TEXT/INTEGER PK)
   - `user_id` (FK -> `users.id` ON DELETE CASCADE)
   - `type` (TEXT NOT NULL — `'allowance' | 'expense' | 'group_transfer'`)
   - `amount` (REAL NOT NULL)
   - `category` (TEXT NOT NULL — e.g., `'Allowance'`, `'Food & Drinks'`, `'Transportation'`, `'School & Printing'`, `'Mobile Load/Data'`, `'Personal'`, `'Group Contribution'`)
   - `wallet` (TEXT NOT NULL DEFAULT `'cash'` — `'cash' | 'gcash' | 'maya' | 'bank'`)
   - `linked_group_id` (TEXT/INTEGER NULLABLE FK -> `groups.id` ON DELETE SET NULL)
   - `linked_group_tx_id` (TEXT/INTEGER NULLABLE FK -> `group_transactions.id` ON DELETE SET NULL)
   - `date` (TEXT NOT NULL)
   - `note` (TEXT)
   - `created_at` (TEXT)

3. **`savings_goals`** (New)
   - `id` (TEXT/INTEGER PK)
   - `user_id` (FK -> `users.id` ON DELETE CASCADE)
   - `title` (TEXT NOT NULL)
   - `target_amount` (REAL NOT NULL)
   - `saved_amount` (REAL DEFAULT 0)
   - `deadline` (TEXT NULLABLE)
   - `created_at` (TEXT)

4. **`groups`** (New — replaces global single-tenant scope)
   - `id` (TEXT/INTEGER PK)
   - `name` (TEXT NOT NULL)
   - `invite_code` (TEXT UNIQUE NOT NULL — e.g., 6-char alphanumeric)
   - `funding_goal` (REAL DEFAULT 0)
   - `split_mode` (TEXT DEFAULT `'equal_goal'` — `'equal_goal' | 'fixed_periodic'`)
   - `periodic_due_amount` (REAL DEFAULT 0)
   - `created_by` (FK -> `users.id`)
   - `created_at` (TEXT)

5. **`group_members`** (Replaces `members`)
   - `id` (TEXT/INTEGER PK)
   - `group_id` (FK -> `groups.id` ON DELETE CASCADE)
   - `user_id` (FK -> `users.id` ON DELETE SET NULL — nullable to allow tracking teammates without registered accounts)
   - `display_name` (TEXT NOT NULL)
   - `role` (TEXT DEFAULT `'member'` — `'treasurer' | 'member'`)
   - `created_at` (TEXT)

6. **`group_transactions`** (Replaces `transactions`)
   - `id` (TEXT/INTEGER PK)
   - `group_id` (FK -> `groups.id` ON DELETE CASCADE)
   - `member_id` (FK -> `group_members.id` ON DELETE RESTRICT)
   - `type` (TEXT NOT NULL — `'contribution' | 'expense'`)
   - `amount` (REAL NOT NULL)
   - `category` (TEXT NOT NULL)
   - `status` (TEXT DEFAULT `'verified'` — `'verified' | 'pending'`)
   - `proof_ref` (TEXT NULLABLE — e.g., GCash reference number or receipt note)
   - `date` (TEXT NOT NULL)
   - `description` (TEXT)
   - `created_by_user_id` (FK -> `users.id`)
   - `created_at` (TEXT)

7. **`group_projected_expenses`** (Replaces `projected_expenses`)
   - `id` (TEXT/INTEGER PK)
   - `group_id` (FK -> `groups.id` ON DELETE CASCADE)
   - `name` (TEXT NOT NULL)
   - `link` (TEXT NULLABLE — validated `http://` or `https://`)
   - `price` (REAL NOT NULL)
   - `quantity` (INTEGER NOT NULL DEFAULT 1)
   - `purchased` (INTEGER DEFAULT 0 — boolean `0 | 1`)
   - `created_at` (TEXT)

---

## 4. Backend API Requirements (`/api/*`)

All endpoints (except `/api/auth/*` and `/api/health`) must verify JWT session authentication and enforce authorization:
- Personal routes must filter strictly by `req.user.id`.
- Group routes must verify that `req.user.id` exists in `group_members` for the target `:groupId`.
- Destructive group actions (editing `funding_goal`, removing members, deleting verified transactions, verifying pending payments) should check `role === 'treasurer'`.

### Key Endpoints to Implement
- **Personal Wallet:**
  - `GET /api/wallet/summary`: Returns personal cash balance, breakdown by payment method (`cash`, `gcash`, `maya`, `bank`), total savings ring-fenced, upcoming pending group obligations across all joined groups, and computed **Daily Safe-to-Spend Limit**:
    $$\text{Daily Safe-to-Spend} = \max\left(0, \frac{\text{Available Personal Cash} - \text{Ring-Fenced Savings} - \text{Pending Group Obligations}}{\max(1, \text{Days Until Next Allowance})}\right)$$
  - `GET /api/wallet/transactions`, `POST /api/wallet/transactions`, `PATCH /api/wallet/transactions/:id`, `DELETE /api/wallet/transactions/:id`
  - `POST /api/wallet/quick-allowance`: One-click log of configured recurring allowance into selected wallet.
  - `CRUD /api/wallet/savings-goals`
  - `GET /api/wallet/obligations`: Aggregates user's target share vs. paid contributions across all joined groups.
- **Cross-Ledger Contribution Transfer (Atomic Transaction):**
  - `POST /api/wallet/contribute-to-group`:
    - Accepts `{ groupId, amount, wallet, date, proofRef, note }`.
    - Executes inside a database transaction (`db.batch` / SQL transaction):
      1. Inserts a `group_transfer` outflow into `personal_transactions`.
      2. Inserts a `contribution` inflow into `group_transactions` (set `status = 'verified'` if user is treasurer, or `'pending'` if member).
      3. Links both records via `linked_group_tx_id`.
- **Groups & Workspaces:**
  - `GET /api/groups`: Lists all groups the authenticated user belongs to, including their role and current balance summary.
  - `POST /api/groups`: Creates a new group, generates a unique 6-character `invite_code`, and adds creator to `group_members` with `role = 'treasurer'`.
  - `POST /api/groups/join`: Accepts `{ inviteCode }`, validates group, and attaches `user_id` to an unlinked matching `group_members` row or inserts a new member row.
  - Scope all existing group endpoints under `/api/groups/:groupId/*` (`overview`, `transactions`, `members`, `bom`, `bom/:itemId/buy`).
  - Upgrade `POST /api/groups/:groupId/bom/:itemId/buy` to accept optional `{ actualPrice, category }` so shipping fees or discounts are accurately logged when converting a BOM item into an expense.

---

## 5. Frontend Architecture & UI Layout

Implement a responsive **Context-Switcher Shell** that isolates Personal Wallet state from Group Workspace state while keeping navigation symmetrical.

### Layout Structure
1. **Desktop Sidebar (240px fixed):**
   - **Personal Section:** Pinned **My Wallet** item with live Safe-to-Spend badge.
   - **Group Projects Section:** List of user's groups with color indicators + **`+ Create / Join Group`** button.
   - **Footer:** User profile & allowance cycle settings modal trigger.
2. **Mobile Navigation:**
   - **Top Header:** Prominent **Workspace Switcher Pill** (`[ My Wallet ▾ ]` or `[ Group Name ▾ ]`) opening a bottom sheet to switch contexts, plus a quick-record button.
   - **Bottom Tab Bar:** 4 contextual tabs + central floating **`+` Quick-Add FAB**.
3. **Contextual Sub-Navigation:**
   - **When `My Wallet` (`/wallet/*`) is active (Emerald/Teal accent theme):**
     - `Overview`: Safe-to-Spend hero card, Wallet breakdown (Cash vs. GCash/Maya), Pending Group Obligations alert card, and spending charts.
     - `Transactions`: Filterable personal ledger (`wallet`, `category`, `type`, search) + one-click *"Log Weekly Allowance"* button.
     - `Pockets & Goals`: Savings goals progress cards + allowance schedule configuration.
     - `Obligations`: Unified table of owed vs. paid contributions across every group project, with a direct **"Pay Now"** button triggering the Cross-Ledger Transfer modal.
   - **When a `Group Workspace` (`/groups/:groupId/*`) is active (Indigo/Amber accent theme):**
     - `Overview`: Treasury summary, editable Funding Goal progress, and Recharts analytics.
     - `Ledger`: Searchable/filterable group ledger, pending contribution verification queue (for treasurers), and CSV export.
     - `Budgeting`: BOM table, Available Cash vs. Remaining BOM surplus/shortfall bar, and **Buy** confirmation modal.
     - `Members`: Fair-share / periodic dues progress bars, member management, and invite code copy pill.
4. **Global Quick-Add Modal (`N` shortcut on desktop, `+` FAB on mobile):**
   - Displays a prominent context badge at the top (`Logging to: My Wallet (Personal)` vs. `Logging to: [Group Name] (Shared)`).
   - When in Personal mode, includes a **"Pay Group Contribution"** tab/toggle that executes the atomic cross-ledger transfer.

---

## 6. Execution Plan for CLI Agent

Follow this step-by-step order to avoid breaking existing functionality:
1. **Inspect & Map:** Read the current server entry point, database initialization/migration file, auth middleware, and frontend router/layout files.
2. **Database Layer:** Write idempotent migration logic in the DB initialization module to create `personal_transactions`, `savings_goals`, `groups`, `group_members`, `group_transactions`, and `group_projected_expenses`, and migrate any legacy single-tenant records into a default group if legacy tables exist.
3. **Backend API:** Implement `/api/wallet/*` routes, `/api/groups/*` multi-tenant routes, role/membership authorization helpers, and the atomic `POST /api/wallet/contribute-to-group` endpoint.
4. **Frontend Shell & Context:** Build `WorkspaceContext` and the responsive `AppShell` (desktop sidebar + mobile workspace pill & bottom nav) with distinct color accents per context.
5. **Personal Wallet Views:** Implement `/wallet/overview`, `/wallet/transactions`, `/wallet/pockets`, and `/wallet/obligations`.
6. **Refactor Group Views:** Scope existing `Overview`, `Ledger`, `Budgeting`, and `Members` components to read `:groupId` from route params, add the BOM **Buy** price/category confirmation modal, and add treasurer verification controls.
7. **Verification:** Test database startup from scratch (SQLite local fallback), verify cross-ledger transfer balances match on both personal and group sides, and run TypeScript type-checking (`tsc --noEmit`).
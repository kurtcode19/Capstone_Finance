# Capstone Finance — System Overview & Summary

## 1. What It Does

**Capstone Finance** is a full-stack web application built as a shared treasury and project-budget workspace for student and engineering capstone teams. It centralizes group cash pooling (in Philippine Pesos, `₱`), expense tracking, per-member contribution fairness, and hardware/component bill-of-materials (BOM) planning in a single, always-on dashboard.

---

## 2. Problems It Solves

Capstone and thesis groups typically manage shared funds across messy group chats, manual spreadsheets, and scattered receipts, which leads to:

- **Lack of transparency:** Teammates do not know how much cash is actually on hand or where pooled money went.
- **Unfair or untracked contributions:** It is difficult to see who is caught up on weekly contributions and how much each member still owes toward the group target.
- **Budget overruns and surprise costs:** Hardware, sensors, fabrication, and shipping costs are rarely compared against available cash before purchasing.
- **Manual double-entry:** Buying a planned component usually requires updating a parts list *and* separately recording the expense.
- **Unreliable free-tier hosting:** Free databases like Supabase pause after 7 days of inactivity, breaking group access right before a defense or milestone.

**Capstone Finance** solves these by giving every member a real-time view of the group's treasury, automated equal-share calculations, an integrated BOM-to-expense workflow, CSV reporting, and an always-on Turso database.

---

## 3. Core Features

### Interactive Treasury Dashboard (`Overview`)
- **Live Cash Position:** Displays Available Cash Balance, Total Contributions, and Total Expenses in a high-contrast summary panel.
- **Editable Funding Goal:** Tracks percentage progress and remaining amount toward the team's target budget, editable inline and persisted in the database.
- **Visual Analytics:**
  - **Member Contributions Chart:** Switch between total contributions per member and stacked daily contribution views.
  - **Contribution Trend Chart:** Tracks cash inflow across Day, Week, and Month timeframes.
  - **Spending by Category:** Proportional breakdown showing where funds are spent (e.g., *Hardware & Components*, *PCB & Fabrication*, *Software & Hosting*).
- **Recent Activity Feed:** Shows the latest 5 transactions with click-to-edit access and a shortcut to the full ledger.

### Global Transaction Recording & Full Ledger (`Ledger`)
- **Quick Recording Anywhere:** Accessible from the top bar on every page or via the **`N`** keyboard shortcut.
- **Full CRUD with Categories:** Record, edit, or delete contributions and expenses with structured categories, dates, descriptions, and member attribution.
- **Search, Filter & Summary Strip:** Filter by text (description, member, date, recorder), type (*All / Contributions / Expenses*), and category, with live recalculated Inflow, Outflow, and Net totals.
- **One-Click CSV Export:** Exports filtered ledger entries for financial reports, liquidation, and capstone documentation.

### Team Roster & Equal-Share Tracking (`Members`)
- **Fair-Share Standings:** Automatically calculates the per-member equal-share target (`Funding Goal ÷ Team Size`) and displays each teammate's progress bar and remaining balance.
- **Roster Management:** Add, inline-rename, or remove members while preserving historical transactions safely.
- **Per-Member Contribution History:** Filterable and sortable contribution log for auditing individual payments.

### Bill of Materials & Budgeting (`Budgeting`)
- **Surplus vs. Funding Gap Analysis:** Continuously compares **Available Cash Balance** against **Remaining Planned BOM** to show whether the team has a projected surplus or a funding shortfall.
- **Component Planning:** Track component names, unit prices, quantities (with live line subtotals), and validated supplier links (`http://` / `https://`).
- **One-Click Purchase Workflow:** Marking a planned component as **Purchased** automatically updates its status and optionally logs the total cost directly as an Expense transaction under *Hardware & Components*.

---

## 4. Architecture & Technical Highlights

| Layer | Technology & Role |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Recharts, Motion, Lucide Icons, `date-fns` |
| **Backend** | Node.js (20+), Express 4, TypeScript (`tsx`) |
| **Database** | **Turso (libSQL)** in production (always-on, zero inactivity pauses) with automatic local SQLite fallback (`data/local.db`) for local development and automatic schema initialization/migrations on startup |
| **Authentication & Security** | Built-in email/password auth using Node `crypto.scrypt` + timing-safe verification, signed HTTP-only JWT session cookies (`SameSite=Lax`, `Secure` in production), `requireAuth` middleware on all data routes, server-side input validation, and safe URL enforcement |
| **Deployment** | Render Web Service (`render.yaml` Blueprint) with dynamic `PORT` binding, `trust proxy`, `/api/health` database health check endpoint, and dev-only dynamic Vite loading for low production RAM usage |

---

## 5. Database Schema

The application automatically initializes and migrates 5 relational tables on startup:

- **`users`** — Registered team accounts (`id`, `email`, `password_hash`, `created_at`).
- **`members`** — Capstone group roster (`id`, `name`, `created_at`).
- **`transactions`** — Contributions and expenses (`id`, `member_id`, `type`, `amount`, `category`, `date`, `description`, `created_by_email`, `created_at`).
- **`projected_expenses`** — Planned bill of materials (`id`, `name`, `link`, `price`, `quantity`, `purchased`, `created_at`).
- **`settings`** — Persistent key-value workspace settings such as `monthly_goal`.

---

## 6. Typical Team Workflow

1. **Sign up & set up:** A team member creates an account, sets the capstone funding goal, and adds all group members.
2. **Plan the BOM:** The team lists required parts, quantities, prices, and supplier links in **Budgeting** to see the total required funds.
3. **Collect & track pool funds:** As members contribute weekly, entries are logged via **Record transaction** (`N`), immediately updating equal-share progress and dashboard charts.
4. **Purchase & liquidate:** When buying parts, clicking **Buy** marks the component purchased and deducts it from the cash balance automatically. At the end of the project, the team exports the **Ledger** to CSV for final liquidation.

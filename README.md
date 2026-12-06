<div align="center">

# 💰 Capstone Finance

**A modern group finance, contribution, and budgeting tracker built for capstone project teams.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)
![Turso](https://img.shields.io/badge/Turso-libSQL-4FF8D2?style=for-the-badge&logo=turso&logoColor=black)
![Render](https://img.shields.io/badge/Render-Web_Service-46E3B7?style=for-the-badge&logo=render&logoColor=black)

</div>

---

## ✨ Overview

**Capstone Finance** helps student and capstone teams transparently manage shared project funds in Philippine Pesos (`₱`). Track member contributions, record hardware and project expenses, monitor progress toward a shared funding goal, and plan projected component costs — all backed by an **always-on Turso (libSQL)** database that never sleeps.

---

## Project Highlights

| | |
| :--- | :--- |
| **Role** | Full-Stack Developer |
| **Category** | Web Application · Group Finance & Budgeting Tracker |
| **Core Stack** | React 19, TypeScript, Tailwind CSS v4, Node.js, Express 4, Turso (libSQL), Recharts, JWT |
| **Engineering Focus** | Persistent zero-sleep libSQL storage with HTTP-only JWT authentication & server validation |

- **Transparent Shared Fund Tracking (₱)**: Real-time balance, editable funding goals, per-member contribution totals, and interactive growth charts.
- **Audit-Ready Ledger & Budgeting**: Searchable contribution/expense ledger with one-click CSV export and a component budget planner comparing current balance against projected costs.
- **Always-On Deployment**: Auto-initializing Turso (libSQL) in production (with automatic local SQLite fallback in dev) and signed HTTP-only JWT cookie authentication.

---

## Interface Showcase

<p align="center">
  <img src="docs/screenshots/01-landing-auth.png" alt="Capstone Finance — Personal Allowance & Group Project Funds Hub" width="100%" />
</p>

---

## 🚀 Key Features

- **📊 Interactive Dashboard**
  - Live **Total Balance**, **Contributions**, **Expenses**, and **Goal Progress** cards.
  - **Editable Funding Goal** persisted in the database (update directly from the dashboard).
  - **Member Contributions Chart** with Total vs. Stacked Daily views.
  - **Growth Trend Chart** across Day, Week, and Month timeframes.
  - **Quick Add Transaction** form for recording contributions and expenses on the spot.
- **👥 Member Management**
  - Add/remove team members and view per-member contribution totals.
  - Filterable and sortable **Detailed Contribution Ledger** per member.
- **📜 Searchable Transaction Ledger**
  - Search by description, member, date, or creator email.
  - Filter by **All**, **Contributions**, or **Expenses**.
  - One-click **CSV Export** for reports, liquidation, and documentation.
- **🧮 Project Budgeting & Components**
  - Plan capstone hardware/software components with estimated prices and reference links.
  - Live **Current Balance vs. Total Projected** summary showing your **Projected Surplus** or **Funding Gap**.
- **🔒 Built-In Authentication & Security**
  - Email/password registration and login powered by Node `crypto.scrypt` password hashing and signed HTTP-only JWT cookies.
  - All `/api/*` data endpoints are authenticated and server-validated (including safe `http://` / `https://` URL checks).
- **⚡ Always-On & Render-Ready**
  - Uses **Turso (libSQL)** — no 7-day inactivity pauses.
  - Auto-initializes database tables and indexes on startup (zero manual SQL migrations).
  - Includes a `/api/health` endpoint, dynamic `PORT` binding, production-only static serving (Vite is only loaded in dev), and a `render.yaml` Blueprint.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Recharts, Motion, Lucide Icons, date-fns |
| **Backend** | Node.js (20+), Express 4, `tsx`, `cookie-parser`, `jsonwebtoken` |
| **Database** | Turso (`@libsql/client`) in production · Automatic local SQLite (`data/local.db`) in development |
| **Deployment** | Render Web Service (`render.yaml` Blueprint) |

---

## 📁 Project Structure

```text
Capstone_Finance/
├── server.ts                  # Express app, API routes, health check, static/Vite serving
├── server/
│   ├── db.ts                  # Turso/libSQL client, auto schema initialization, health check
│   └── auth.ts                # scrypt password hashing, JWT cookie helpers, requireAuth middleware
├── src/
│   ├── App.tsx                # Top-level app layout, navigation, auth & data state
│   ├── types.ts               # Shared TypeScript interfaces
│   ├── lib/api.ts             # Typed fetch client with cookie credentials
│   └── components/
│       ├── AuthScreen.tsx     # Sign in & account creation screen
│       ├── DashboardTab.tsx   # KPIs, editable goal, charts, quick-add form
│       ├── MembersTab.tsx     # Member roster, totals & contribution ledger
│       ├── LedgerTab.tsx      # Searchable/filterable ledger + CSV export
│       ├── BudgetTab.tsx      # Projected components + surplus/funding gap tracker
│       └── ui.tsx             # Reusable navigation, segmented controls & stat cards
├── render.yaml                # Render Blueprint for one-click/reproducible deploys
└── .env.example               # Environment variable template
```

---

## 🔌 API Overview

| Endpoint | Auth | Description |
| :--- | :---: | :--- |
| `GET /api/health` | Public | Server & database connectivity health check |
| `POST /api/auth/register` | Public | Create account & set HTTP-only session cookie |
| `POST /api/auth/login` | Public | Authenticate & set HTTP-only session cookie |
| `POST /api/auth/logout` | Public | Clear session cookie |
| `GET /api/auth/me` | Public | Return currently signed-in user (or `null`) |
| `GET / POST / DELETE /api/members` | Required | Manage group members |
| `GET / POST / DELETE /api/transactions` | Required | Manage contributions and expenses |
| `GET / POST / DELETE /api/projected-expenses` | Required | Manage projected component costs |
| `GET /api/stats` | Required | Aggregated totals, trends, and member breakdowns |
| `PUT /api/settings/monthly-goal` | Required | Update the team's funding goal |

---

## 💻 Local Development

**Prerequisites:** Node.js `>= 20`

No external database setup is needed locally — if `TURSO_DATABASE_URL` is omitted, the server automatically creates and uses a local SQLite database at `data/local.db`.

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server (Express + Vite HMR)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, and start tracking!

### Available Scripts

```bash
npm run dev      # Start Express + Vite dev server on http://localhost:3000
npm run build    # Build production frontend bundle to dist/
npm start        # Run production server (serves dist/ + API)
npm run lint     # Type-check with TypeScript (tsc --noEmit)
```

---

## 🗄️ Setting Up Turso (Free, Always-On Database)

Turso's free tier **never pauses** due to inactivity and connects cleanly over HTTP/libSQL from Render.

```bash
# Install the Turso CLI
curl -sSfL https://get.tur.so/install.sh | bash

# Authenticate and create your database
turso auth login
turso db create capstone-finance

# Get your connection URL and auth token
turso db show capstone-finance --url
turso db tokens create capstone-finance
```

---

## ☁️ Deploying to Render

This repository includes a [`render.yaml`](./render.yaml) Blueprint.

1. Connect this repository in the **Render Dashboard** as a **Web Service** (or via **Blueprints**).
2. Configure the following **Environment Variables**:
   - `NODE_ENV` = `production`
   - `TURSO_DATABASE_URL` = `libsql://<your-db>.turso.io`
   - `TURSO_AUTH_TOKEN` = `<your-turso-auth-token>`
   - `JWT_SECRET` = `<any 32+ character random string>` *(auto-generated if using Blueprint)*
3. Verify service settings:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. **Tip for Render's Free Tier:** Turso never sleeps, so your data stays warm. If you use Render's free Web Service tier (which spins down after 15 minutes of inactivity), you can point a free uptime monitor (e.g., UptimeRobot or cron-job.org) at `https://<your-service>.onrender.com/api/health` every 10–14 minutes to avoid cold starts.

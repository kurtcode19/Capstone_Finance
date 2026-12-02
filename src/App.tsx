import React, { useCallback, useEffect, useState } from "react";
import {
  Calculator,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Users,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "./lib/api";
import { AuthScreen } from "./components/AuthScreen";
import { DashboardTab } from "./components/DashboardTab";
import { LedgerTab } from "./components/LedgerTab";
import { MembersTab } from "./components/MembersTab";
import { BudgetTab } from "./components/BudgetTab";
import { MobileNavButton, NavButton } from "./components/ui";
import type {
  AuthUser,
  Member,
  NewTransactionPayload,
  ProjectedExpense,
  Stats,
  Transaction,
} from "./types";

export default function App() {
  const [activeTab, setActiveTab] = useState<
    "dashboard" | "transactions" | "members" | "budget"
  >("dashboard");
  const [members, setMembers] = useState<Member[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [projectedExpenses, setProjectedExpenses] = useState<ProjectedExpense[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    document.title = "Capstone Finance";
  }, []);

  const showToast = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      setTimeout(() => setToast(null), 3500);
    },
    []
  );

  // Restore active session from HTTP-only cookie
  useEffect(() => {
    api
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const [membersData, transactionsData, statsData, projectedData] =
        await Promise.all([
          api.getMembers(),
          api.getTransactions(),
          api.getStats(),
          api.getProjectedExpenses(),
        ]);

      setMembers(membersData);
      setTransactions(transactionsData);
      setStats(statsData);
      setProjectedExpenses(projectedData);
    } catch (err: any) {
      console.error("Error fetching data:", err);
      if (String(err?.message || "").toLowerCase().includes("authentication")) {
        setUser(null);
      } else {
        showToast(err.message || "Failed to load data", "error");
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (user) {
      setLoading(true);
      fetchData();
    } else {
      setLoading(false);
    }
  }, [user, fetchData]);

  const addTransaction = async (payload: NewTransactionPayload) => {
    try {
      await api.addTransaction(payload);
      await fetchData();
      showToast("Transaction recorded successfully");
    } catch (err: any) {
      showToast(err.message || "Failed to record transaction", "error");
    }
  };

  const deleteTransaction = async (id: number) => {
    try {
      await api.deleteTransaction(id);
      await fetchData();
      showToast("Transaction deleted successfully");
    } catch (err: any) {
      showToast(err.message || "Failed to delete transaction", "error");
    }
  };

  const addMember = async (name: string) => {
    try {
      await api.addMember(name);
      await fetchData();
      showToast("Member added successfully");
    } catch (err: any) {
      showToast(err.message || "Failed to add member", "error");
    }
  };

  const deleteMember = async (id: number) => {
    try {
      await api.deleteMember(id);
      await fetchData();
      showToast("Member deleted successfully");
    } catch (err: any) {
      showToast(err.message || "Failed to delete member", "error");
    }
  };

  const addProjectedExpense = async (data: Omit<ProjectedExpense, "id">) => {
    try {
      await api.addProjectedExpense(data);
      await fetchData();
      showToast("Component added successfully");
    } catch (err: any) {
      showToast(err.message || "Failed to add component", "error");
    }
  };

  const deleteProjectedExpense = async (id: number) => {
    try {
      await api.deleteProjectedExpense(id);
      await fetchData();
      showToast("Component deleted successfully");
    } catch (err: any) {
      showToast(err.message || "Failed to delete component", "error");
    }
  };

  const updateMonthlyGoal = async (newGoal: number) => {
    try {
      await api.updateMonthlyGoal(newGoal);
      await fetchData();
      showToast("Funding goal updated");
    } catch (err: any) {
      showToast(err.message || "Failed to update goal", "error");
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      setUser(null);
      showToast("Logged out successfully");
    } catch (err: any) {
      showToast(err.message || "Failed to log out", "error");
    }
  };

  if (authLoading || (user && loading)) {
    return (
      <div className="flex h-screen items-center justify-center bg-stone-50">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen onAuthSuccess={setUser} onToast={showToast} />
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 50 }}
              className={`fixed bottom-8 right-4 z-[100] rounded-xl px-6 py-3 font-medium text-white shadow-lg ${
                toast.type === "success" ? "bg-emerald-600" : "bg-rose-600"
              }`}
            >
              {toast.message}
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F3] text-stone-900 font-sans data-grid">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/70 backdrop-blur-xl border-b border-stone-200/60">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900 text-white shadow-lg shadow-stone-200">
                <Wallet className="h-5 w-5" />
              </div>
              <span className="text-lg font-bold tracking-[-0.03em] text-stone-900">
                Capstone<span className="text-brand-500">Finance</span>
              </span>
            </div>

            <div className="hidden h-6 w-px bg-stone-200 md:block"></div>

            <div className="hidden items-center gap-1 md:flex">
              <NavButton
                active={activeTab === "dashboard"}
                onClick={() => setActiveTab("dashboard")}
                icon={<LayoutDashboard className="h-4 w-4" />}
                label="Overview"
              />
              <NavButton
                active={activeTab === "members"}
                onClick={() => setActiveTab("members")}
                icon={<Users className="h-4 w-4" />}
                label="Members"
              />
              <NavButton
                active={activeTab === "transactions"}
                onClick={() => setActiveTab("transactions")}
                icon={<History className="h-4 w-4" />}
                label="Ledger"
              />
              <NavButton
                active={activeTab === "budget"}
                onClick={() => setActiveTab("budget")}
                icon={<Calculator className="h-4 w-4" />}
                label="Budgeting"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2.5 rounded-full bg-stone-100/80 px-4 py-1.5 md:flex">
              <div className="h-2 w-2 rounded-full bg-brand-500 animate-pulse"></div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {user.email.split("@")[0]}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="group flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white transition-all hover:border-rose-200 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4 text-stone-400 transition-colors group-hover:text-rose-500" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Nav */}
      <nav className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 md:hidden">
        <div className="flex items-center gap-2 rounded-full border border-white/20 bg-stone-900/90 p-2 backdrop-blur-xl shadow-2xl">
          <MobileNavButton
            active={activeTab === "dashboard"}
            onClick={() => setActiveTab("dashboard")}
            icon={<LayoutDashboard className="h-5 w-5" />}
            label="Overview"
          />
          <MobileNavButton
            active={activeTab === "members"}
            onClick={() => setActiveTab("members")}
            icon={<Users className="h-5 w-5" />}
            label="Members"
          />
          <MobileNavButton
            active={activeTab === "transactions"}
            onClick={() => setActiveTab("transactions")}
            icon={<History className="h-5 w-5" />}
            label="Ledger"
          />
          <MobileNavButton
            active={activeTab === "budget"}
            onClick={() => setActiveTab("budget")}
            icon={<Calculator className="h-5 w-5" />}
            label="Budgeting"
          />
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-6 pt-28 pb-32">
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 50 }}
              className={`fixed bottom-20 right-4 z-[100] rounded-xl px-6 py-3 font-medium text-white shadow-lg md:bottom-8 ${
                toast.type === "success" ? "bg-emerald-600" : "bg-rose-600"
              }`}
            >
              {toast.message}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {activeTab === "dashboard" && (
            <DashboardTab
              stats={stats}
              members={members}
              onAddTransaction={addTransaction}
              onUpdateGoal={updateMonthlyGoal}
            />
          )}

          {activeTab === "transactions" && (
            <LedgerTab
              transactions={transactions}
              onDelete={deleteTransaction}
            />
          )}

          {activeTab === "members" && (
            <MembersTab
              members={members}
              onAdd={addMember}
              onDelete={deleteMember}
              stats={stats?.memberStats || []}
              transactions={transactions.filter(
                (t) => t.type === "contribution"
              )}
              onDeleteTransaction={deleteTransaction}
            />
          )}

          {activeTab === "budget" && (
            <BudgetTab
              expenses={projectedExpenses}
              currentBalance={stats?.balance || 0}
              onAdd={addProjectedExpense}
              onDelete={deleteProjectedExpense}
            />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

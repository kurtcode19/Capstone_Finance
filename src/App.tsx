import React, { useCallback, useEffect, useState } from "react";
import {
  Calculator,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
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
import { TransactionModal } from "./components/TransactionModal";
import type {
  AuthUser,
  Member,
  ProjectedExpense,
  ProjectedExpensePayload,
  Stats,
  Transaction,
  TransactionPayload,
} from "./types";

type TabId = "dashboard" | "transactions" | "members" | "budget";

const TAB_META: Record<TabId, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Overview",
    subtitle: "Live treasury position, contributions, and spending",
  },
  transactions: {
    title: "Ledger",
    subtitle: "Search, edit, and export every group transaction",
  },
  members: {
    title: "Members",
    subtitle: "Team roster and equal-share contribution standings",
  },
  budget: {
    title: "Budgeting",
    subtitle: "Planned components and bill of materials",
  },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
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

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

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

  // Restore session
  useEffect(() => {
    api
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  // Keyboard shortcut: press "n" to open Record Transaction modal
  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setEditingTx(null);
        setTxModalOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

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

  const openNewTransaction = () => {
    setEditingTx(null);
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  const handleSaveTransaction = async (
    payload: TransactionPayload,
    editId?: number
  ) => {
    try {
      if (editId) {
        await api.updateTransaction(editId, payload);
        showToast("Transaction updated");
      } else {
        await api.addTransaction(payload);
        showToast("Transaction recorded");
      }
      await fetchData();
    } catch (err: any) {
      showToast(err.message || "Failed to save transaction", "error");
      throw err;
    }
  };

  const deleteTransaction = async (id: number) => {
    try {
      await api.deleteTransaction(id);
      await fetchData();
      showToast("Transaction deleted");
    } catch (err: any) {
      showToast(err.message || "Failed to delete transaction", "error");
    }
  };

  const addMember = async (name: string) => {
    try {
      await api.addMember(name);
      await fetchData();
      showToast("Member added");
    } catch (err: any) {
      showToast(err.message || "Failed to add member", "error");
    }
  };

  const renameMember = async (id: number, name: string) => {
    try {
      await api.updateMember(id, name);
      await fetchData();
      showToast("Member updated");
    } catch (err: any) {
      showToast(err.message || "Failed to update member", "error");
    }
  };

  const deleteMember = async (id: number) => {
    try {
      await api.deleteMember(id);
      await fetchData();
      showToast("Member removed");
    } catch (err: any) {
      showToast(err.message || "Failed to remove member", "error");
    }
  };

  const addProjectedExpense = async (data: ProjectedExpensePayload) => {
    try {
      await api.addProjectedExpense(data);
      await fetchData();
      showToast("Component added");
    } catch (err: any) {
      showToast(err.message || "Failed to add component", "error");
    }
  };

  const updateProjectedExpense = async (
    id: number,
    data: ProjectedExpensePayload
  ) => {
    try {
      await api.updateProjectedExpense(id, data);
      await fetchData();
      showToast("Component updated");
    } catch (err: any) {
      showToast(err.message || "Failed to update component", "error");
    }
  };

  const markProjectedExpensePurchased = async (
    id: number,
    recordAsExpense: boolean
  ) => {
    try {
      await api.markProjectedExpensePurchased(id, recordAsExpense);
      await fetchData();
      showToast(
        recordAsExpense
          ? "Marked purchased and logged as expense"
          : "Marked as purchased"
      );
    } catch (err: any) {
      showToast(err.message || "Failed to update component", "error");
    }
  };

  const deleteProjectedExpense = async (id: number) => {
    try {
      await api.deleteProjectedExpense(id);
      await fetchData();
      showToast("Component removed");
    } catch (err: any) {
      showToast(err.message || "Failed to remove component", "error");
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
      showToast("Signed out");
    } catch (err: any) {
      showToast(err.message || "Failed to sign out", "error");
    }
  };

  if (authLoading || (user && loading)) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas">
        <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
      </div>
    );
  }

  const toastEl = (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.16 }}
          className={`fixed bottom-20 right-5 z-[100] rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg lg:bottom-6 ${
            toast.type === "success" ? "bg-slate-900" : "bg-red-600"
          }`}
        >
          {toast.message}
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!user) {
    return (
      <>
        <AuthScreen onAuthSuccess={setUser} onToast={showToast} />
        {toastEl}
      </>
    );
  }

  const navItems: {
    id: TabId;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: "dashboard",
      label: "Overview",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "transactions",
      label: "Ledger",
      icon: <History className="h-4 w-4" />,
      count: transactions.length,
    },
    {
      id: "members",
      label: "Members",
      icon: <Users className="h-4 w-4" />,
      count: members.length,
    },
    {
      id: "budget",
      label: "Budgeting",
      icon: <Calculator className="h-4 w-4" />,
      count: projectedExpenses.filter((e) => !e.purchased).length,
    },
  ];

  const currentMeta = TAB_META[activeTab];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-line px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white">
            <Wallet className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-900">
            Capstone Finance
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-100 text-slate-950"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className={active ? "text-brand-600" : "text-slate-400"}>
                    {item.icon}
                  </span>
                  {item.label}
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="num rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200/80">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-line p-3">
          <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {user.email.split("@")[0]}
              </p>
              <p className="truncate text-[11px] text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="lg:pl-60">
        {/* Top Action Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white lg:hidden">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                {currentMeta.title}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openNewTransaction}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Record transaction</span>
              <kbd className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-200 md:inline">
                N
              </kbd>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600 lg:hidden"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-8 lg:pb-10">
          {activeTab === "dashboard" && (
            <DashboardTab
              stats={stats}
              members={members}
              transactions={transactions}
              onOpenNewTransaction={openNewTransaction}
              onEditTransaction={openEditTransaction}
              onNavigateLedger={() => setActiveTab("transactions")}
              onUpdateGoal={updateMonthlyGoal}
            />
          )}

          {activeTab === "transactions" && (
            <LedgerTab
              transactions={transactions}
              onEdit={openEditTransaction}
              onDelete={deleteTransaction}
            />
          )}

          {activeTab === "members" && (
            <MembersTab
              members={members}
              monthlyGoal={stats?.monthlyGoal || 50000}
              totalContributions={stats?.totalContributions || 0}
              onAdd={addMember}
              onRename={renameMember}
              onDelete={deleteMember}
              stats={stats?.memberStats || []}
              transactions={transactions.filter(
                (t) => t.type === "contribution"
              )}
              onEditTransaction={openEditTransaction}
              onDeleteTransaction={deleteTransaction}
            />
          )}

          {activeTab === "budget" && (
            <BudgetTab
              expenses={projectedExpenses}
              currentBalance={stats?.balance || 0}
              onAdd={addProjectedExpense}
              onUpdate={updateProjectedExpense}
              onMarkPurchased={markProjectedExpensePurchased}
              onDelete={deleteProjectedExpense}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-4">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
                  active ? "text-brand-700" : "text-slate-500"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        members={members}
        editing={editingTx}
        onSave={handleSaveTransaction}
      />

      {toastEl}
    </div>
  );
}

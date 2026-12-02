import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Calculator,
  ChevronDown,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  PiggyBank,
  Plus,
  Receipt,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "./lib/api";
import { AuthScreen } from "./components/AuthScreen";
import { formatPeso } from "./components/ui";
import { WalletOverviewTab } from "./components/wallet/WalletOverviewTab";
import { WalletTransactionsTab } from "./components/wallet/WalletTransactionsTab";
import { WalletPocketsTab } from "./components/wallet/WalletPocketsTab";
import { WalletObligationsTab } from "./components/wallet/WalletObligationsTab";
import { GroupOverviewTab } from "./components/group/GroupOverviewTab";
import { GroupLedgerTab } from "./components/group/GroupLedgerTab";
import { GroupBudgetTab } from "./components/group/GroupBudgetTab";
import { GroupMembersTab } from "./components/group/GroupMembersTab";
import {
  QuickAddModal,
  type QuickAddPreset,
} from "./components/modals/QuickAddModal";
import { CreateJoinGroupModal } from "./components/modals/CreateJoinGroupModal";
import { ProfileSettingsModal } from "./components/modals/ProfileSettingsModal";
import type {
  AllowanceCycle,
  AuthUser,
  ContributeToGroupPayload,
  GroupMember,
  GroupObligation,
  GroupStats,
  GroupSummary,
  GroupTransaction,
  GroupTransactionPayload,
  PersonalTransaction,
  PersonalTransactionPayload,
  ProjectedExpense,
  ProjectedExpensePayload,
  SavingsGoal,
  SavingsGoalPayload,
  SplitMode,
  WalletSummary,
  WalletType,
} from "./types";

type WalletTab = "overview" | "transactions" | "pockets" | "obligations";
type GroupTab = "overview" | "ledger" | "budgeting" | "members";

type RouteState =
  | { scope: "personal"; tab: WalletTab }
  | { scope: "group"; groupId: number; tab: GroupTab };

const GROUP_DOT_COLORS = [
  "bg-indigo-500",
  "bg-amber-500",
  "bg-violet-500",
  "bg-sky-500",
  "bg-rose-500",
];

function parseRouteFromPath(pathname: string): RouteState {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "groups" && parts[1]) {
    const gid = parseInt(parts[1], 10);
    if (Number.isInteger(gid) && gid > 0) {
      const tab = (
        ["overview", "ledger", "budgeting", "members"].includes(parts[2])
          ? parts[2]
          : "overview"
      ) as GroupTab;
      return { scope: "group", groupId: gid, tab };
    }
  }
  const wTab = (
    parts[0] === "wallet" &&
    ["overview", "transactions", "pockets", "obligations"].includes(parts[1])
      ? parts[1]
      : "overview"
  ) as WalletTab;
  return { scope: "personal", tab: wTab };
}

function buildPath(route: RouteState): string {
  if (route.scope === "personal") return `/wallet/${route.tab}`;
  return `/groups/${route.groupId}/${route.tab}`;
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [route, setRoute] = useState<RouteState>(() =>
    parseRouteFromPath(window.location.pathname)
  );

  // Global workspace data
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [walletSummary, setWalletSummary] = useState<WalletSummary | null>(
    null
  );
  const [walletTx, setWalletTx] = useState<PersonalTransaction[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [obligations, setObligations] = useState<GroupObligation[]>([]);

  // Active group scoped data
  const [activeGroup, setActiveGroup] = useState<GroupSummary | null>(null);
  const [groupStats, setGroupStats] = useState<GroupStats | null>(null);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [groupTx, setGroupTx] = useState<GroupTransaction[]>([]);
  const [groupBom, setGroupBom] = useState<ProjectedExpense[]>([]);
  const [groupLoading, setGroupLoading] = useState(false);

  // Modals & UI state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddPreset, setQuickAddPreset] = useState<QuickAddPreset | null>(
    null
  );
  const [editingPersonalTx, setEditingPersonalTx] =
    useState<PersonalTransaction | null>(null);
  const [editingGroupTx, setEditingGroupTx] =
    useState<GroupTransaction | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [mobileSwitcherOpen, setMobileSwitcherOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const navigate = useCallback((next: RouteState) => {
    setRoute(next);
    const nextPath = buildPath(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () =>
      setRoute(parseRouteFromPath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    document.title =
      route.scope === "personal"
        ? "My Wallet · Capstone Finance"
        : `${activeGroup?.name || "Group"} · Capstone Finance`;
  }, [route, activeGroup]);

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

  const refreshWalletAndGroups = useCallback(async () => {
    try {
      const [summaryData, txData, goalsData, oblData, groupsData] =
        await Promise.all([
          api.getWalletSummary(),
          api.getWalletTransactions(),
          api.getSavingsGoals(),
          api.getWalletObligations(),
          api.getGroups(),
        ]);
      setWalletSummary(summaryData);
      setWalletTx(txData);
      setSavingsGoals(goalsData);
      setObligations(oblData);
      setGroups(groupsData);
    } catch (err: any) {
      if (String(err?.message || "").toLowerCase().includes("authentication")) {
        setUser(null);
      } else {
        showToast(err.message || "Failed to load wallet data", "error");
      }
    }
  }, [showToast]);

  const refreshActiveGroup = useCallback(
    async (groupId: number) => {
      setGroupLoading(true);
      try {
        const [overviewData, membersData, txData, bomData] = await Promise.all([
          api.getGroupOverview(groupId),
          api.getGroupMembers(groupId),
          api.getGroupTransactions(groupId),
          api.getGroupBom(groupId),
        ]);
        setActiveGroup(overviewData.group);
        setGroupStats(overviewData.stats);
        setGroupMembers(membersData);
        setGroupTx(txData);
        setGroupBom(bomData);
      } catch (err: any) {
        showToast(err.message || "Unable to load group workspace", "error");
        navigate({ scope: "personal", tab: "overview" });
      } finally {
        setGroupLoading(false);
      }
    },
    [showToast, navigate]
  );

  useEffect(() => {
    if (user) {
      refreshWalletAndGroups();
    }
  }, [user, refreshWalletAndGroups]);

  useEffect(() => {
    if (user && route.scope === "group") {
      refreshActiveGroup(route.groupId);
    }
  }, [user, route.scope, route.scope === "group" ? route.groupId : null, refreshActiveGroup]);

  // Keyboard shortcut: press N for Quick Add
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
      if (
        e.key.toLowerCase() === "n" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setEditingPersonalTx(null);
        setEditingGroupTx(null);
        setQuickAddPreset(null);
        setQuickAddOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const refreshAll = async () => {
    await refreshWalletAndGroups();
    if (route.scope === "group") {
      await refreshActiveGroup(route.groupId);
    }
  };

  // --- Handlers ---
  const openQuickAdd = (preset: QuickAddPreset | null = null) => {
    setEditingPersonalTx(null);
    setEditingGroupTx(null);
    setQuickAddPreset(preset);
    setQuickAddOpen(true);
  };

  const openPayGroup = (groupId: number, amount: number) => {
    if (route.scope !== "personal") {
      navigate({ scope: "personal", tab: "obligations" });
    }
    openQuickAdd({ mode: "pay_group", groupId, amount });
  };

  const handleSavePersonalTx = async (
    payload: PersonalTransactionPayload,
    editId?: number
  ) => {
    try {
      if (editId) {
        await api.updateWalletTransaction(editId, payload);
        showToast("Transaction updated");
      } else {
        await api.addWalletTransaction(payload);
        showToast("Transaction recorded");
      }
      await refreshWalletAndGroups();
    } catch (err: any) {
      showToast(err.message || "Failed to save transaction", "error");
      throw err;
    }
  };

  const handleDeletePersonalTx = async (id: number) => {
    try {
      await api.deleteWalletTransaction(id);
      await refreshWalletAndGroups();
      showToast("Transaction deleted");
    } catch (err: any) {
      showToast(err.message || "Failed to delete transaction", "error");
    }
  };

  const handleQuickAllowance = async (wallet: WalletType = "cash") => {
    try {
      await api.logQuickAllowance(wallet);
      const { user: refreshed } = await api.me();
      if (refreshed) setUser(refreshed);
      await refreshWalletAndGroups();
      showToast("Allowance logged");
    } catch (err: any) {
      showToast(err.message || "Failed to log allowance", "error");
    }
  };

  const handleContributeToGroup = async (payload: ContributeToGroupPayload) => {
    try {
      const res = await api.contributeToGroup(payload);
      await refreshAll();
      showToast(
        res.status === "verified"
          ? `Paid ${res.groupName} (verified)`
          : `Paid ${res.groupName} (pending treasurer verification)`
      );
    } catch (err: any) {
      showToast(err.message || "Transfer failed", "error");
      throw err;
    }
  };

  const handleSaveProfile = async (payload: {
    name: string;
    allowance_amount: number;
    allowance_cycle: AllowanceCycle;
    next_allowance_date: string | null;
  }) => {
    try {
      const { user: updated } = await api.updateProfile(payload);
      setUser(updated);
      await refreshWalletAndGroups();
      showToast("Profile & allowance updated");
    } catch (err: any) {
      showToast(err.message || "Failed to update settings", "error");
      throw err;
    }
  };

  const handleCreateGroup = async (payload: {
    name: string;
    funding_goal: number;
    split_mode: SplitMode;
    periodic_due_amount: number;
  }) => {
    try {
      const created = await api.createGroup(payload);
      await refreshWalletAndGroups();
      navigate({ scope: "group", groupId: created.id, tab: "overview" });
      showToast(`Created "${created.name}" (Code: ${created.invite_code})`);
    } catch (err: any) {
      showToast(err.message || "Failed to create group", "error");
      throw err;
    }
  };

  const handleJoinGroup = async (inviteCode: string) => {
    try {
      const joined = await api.joinGroup(inviteCode);
      await refreshWalletAndGroups();
      navigate({ scope: "group", groupId: joined.id, tab: "overview" });
      showToast(
        joined.alreadyMember
          ? `Opened "${joined.name}"`
          : `Joined "${joined.name}"`
      );
    } catch (err: any) {
      showToast(err.message || "Failed to join group", "error");
      throw err;
    }
  };

  const handleSaveGroupTx = async (
    payload: GroupTransactionPayload,
    editId?: number
  ) => {
    if (route.scope !== "group") return;
    try {
      if (editId) {
        await api.updateGroupTransaction(route.groupId, editId, payload);
        showToast("Group transaction updated");
      } else {
        await api.addGroupTransaction(route.groupId, payload);
        showToast("Group transaction recorded");
      }
      await refreshAll();
    } catch (err: any) {
      showToast(err.message || "Failed to save transaction", "error");
      throw err;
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

  const toastEl = (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.16 }}
          className={`fixed bottom-24 right-5 z-[100] rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg lg:bottom-6 ${
            toast.type === "success" ? "bg-slate-900" : "bg-red-600"
          }`}
        >
          {toast.message}
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas">
        <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen onAuthSuccess={setUser} onToast={showToast} />
        {toastEl}
      </>
    );
  }

  const isPersonal = route.scope === "personal";

  const personalTabs: {
    id: WalletTab;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: "overview",
      label: "Overview",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "transactions",
      label: "Transactions",
      icon: <Receipt className="h-4 w-4" />,
    },
    {
      id: "pockets",
      label: "Pockets",
      icon: <PiggyBank className="h-4 w-4" />,
    },
    {
      id: "obligations",
      label: "Obligations",
      icon: <ArrowRightLeft className="h-4 w-4" />,
    },
  ];

  const groupTabs: { id: GroupTab; label: string; icon: React.ReactNode }[] = [
    {
      id: "overview",
      label: "Overview",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "ledger",
      label: "Ledger",
      icon: <History className="h-4 w-4" />,
    },
    {
      id: "budgeting",
      label: "Budgeting",
      icon: <Calculator className="h-4 w-4" />,
    },
    {
      id: "members",
      label: "Members",
      icon: <Users className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar (240px fixed) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-line px-5">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-white transition-colors ${
              isPersonal ? "bg-brand-600" : "bg-indigo-600"
            }`}
          >
            <Wallet className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-900">
            Capstone Finance
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* Personal Section */}
          <div>
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold text-slate-400">
              Personal
            </p>
            <button
              type="button"
              onClick={() => navigate({ scope: "personal", tab: "overview" })}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                isPersonal
                  ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200/70"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Wallet
                  className={`h-4 w-4 ${
                    isPersonal ? "text-brand-600" : "text-slate-400"
                  }`}
                />
                My Wallet
              </span>
              <span className="num rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
                {formatPeso(walletSummary?.dailySafeToSpend || 0, 0)}/d
              </span>
            </button>

            {isPersonal && (
              <div className="mt-1.5 space-y-0.5 pl-3">
                {personalTabs.map((t) => {
                  const active = route.tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => navigate({ scope: "personal", tab: t.id })}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? "bg-slate-100 text-slate-950"
                          : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                      }`}
                    >
                      <span
                        className={active ? "text-brand-600" : "text-slate-400"}
                      >
                        {t.icon}
                      </span>
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Group Projects Section */}
          <div>
            <div className="mb-1.5 flex items-center justify-between px-2.5">
              <p className="text-[11px] font-semibold text-slate-400">
                Group projects
              </p>
              <button
                type="button"
                onClick={() => setGroupModalOpen(true)}
                title="Create or join group"
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1">
              {groups.map((g, idx) => {
                const isActiveGroup =
                  route.scope === "group" && route.groupId === g.id;
                return (
                  <div key={g.id}>
                    <button
                      type="button"
                      onClick={() =>
                        navigate({
                          scope: "group",
                          groupId: g.id,
                          tab: "overview",
                        })
                      }
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        isActiveGroup
                          ? "bg-indigo-50 text-indigo-950 ring-1 ring-indigo-200/70"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            GROUP_DOT_COLORS[idx % GROUP_DOT_COLORS.length]
                          }`}
                        />
                        <span className="truncate">{g.name}</span>
                      </span>
                      {g.pending_count > 0 && g.role === "treasurer" && (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          {g.pending_count}
                        </span>
                      )}
                    </button>

                    {isActiveGroup && (
                      <div className="mt-1 space-y-0.5 pl-3">
                        {groupTabs.map((t) => {
                          const active = route.tab === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() =>
                                navigate({
                                  scope: "group",
                                  groupId: g.id,
                                  tab: t.id,
                                })
                              }
                              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                                active
                                  ? "bg-slate-100 text-slate-950"
                                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                              }`}
                            >
                              <span
                                className={
                                  active ? "text-indigo-600" : "text-slate-400"
                                }
                              >
                                {t.icon}
                              </span>
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setGroupModalOpen(true)}
                className="mt-1 flex w-full items-center gap-2 rounded-xl border border-dashed border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Create / Join group
              </button>
            </div>
          </div>
        </div>

        {/* Footer: Profile & Allowance Settings + Logout */}
        <div className="border-t border-line p-3">
          <div className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-80"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  Allowance settings
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              title="Profile & allowance settings"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="lg:pl-60">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            {/* Mobile Workspace Switcher Pill */}
            <button
              type="button"
              onClick={() => setMobileSwitcherOpen(true)}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold lg:hidden ${
                isPersonal
                  ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"
                  : "bg-indigo-50 text-indigo-900 ring-1 ring-indigo-200"
              }`}
            >
              {isPersonal ? (
                <Wallet className="h-3.5 w-3.5 text-brand-600" />
              ) : (
                <Users className="h-3.5 w-3.5 text-indigo-600" />
              )}
              <span className="max-w-[140px] truncate">
                {isPersonal ? "My Wallet" : activeGroup?.name || "Group"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>

            {/* Desktop Context Title */}
            <div className="hidden lg:block">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-slate-900">
                  {isPersonal
                    ? `My Wallet · ${personalTabs.find((t) => t.id === route.tab)?.label}`
                    : `${activeGroup?.name || "Group"} · ${groupTabs.find((t) => t.id === route.tab)?.label}`}
                </h1>
              </div>
              <p className="text-xs text-slate-500">
                {isPersonal
                  ? "Private allowance, daily safe-to-spend, and savings pockets"
                  : "Shared project treasury, ledger, and bill of materials"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openQuickAdd()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-colors sm:px-4 sm:text-sm ${
                isPersonal
                  ? "bg-brand-600 hover:bg-brand-700"
                  : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Record</span>
              <kbd className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white md:inline">
                N
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              aria-label="Settings"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 lg:hidden"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:px-8 lg:pb-10">
          {route.scope === "personal" && (
            <>
              {route.tab === "overview" && (
                <WalletOverviewTab
                  summary={walletSummary}
                  obligations={obligations}
                  transactions={walletTx}
                  onPayGroup={openPayGroup}
                  onLogAllowance={() => handleQuickAllowance("cash")}
                  onOpenSettings={() => setProfileModalOpen(true)}
                  onEditTransaction={(tx) => {
                    setEditingPersonalTx(tx);
                    setEditingGroupTx(null);
                    setQuickAddOpen(true);
                  }}
                  onNavigateTab={(tab) =>
                    navigate({ scope: "personal", tab })
                  }
                />
              )}

              {route.tab === "transactions" && (
                <WalletTransactionsTab
                  transactions={walletTx}
                  allowanceAmount={walletSummary?.allowanceAmount || 0}
                  allowanceCycle={walletSummary?.allowanceCycle || "weekly"}
                  onLogAllowance={handleQuickAllowance}
                  onEdit={(tx) => {
                    setEditingPersonalTx(tx);
                    setEditingGroupTx(null);
                    setQuickAddOpen(true);
                  }}
                  onDelete={handleDeletePersonalTx}
                />
              )}

              {route.tab === "pockets" && (
                <WalletPocketsTab
                  user={user}
                  goals={savingsGoals}
                  onSaveProfile={handleSaveProfile}
                  onAddGoal={async (payload) => {
                    await api.addSavingsGoal(payload);
                    await refreshWalletAndGroups();
                    showToast("Savings pocket created");
                  }}
                  onUpdateGoal={async (id, payload) => {
                    await api.updateSavingsGoal(id, payload);
                    await refreshWalletAndGroups();
                    showToast("Savings pocket updated");
                  }}
                  onDeleteGoal={async (id) => {
                    await api.deleteSavingsGoal(id);
                    await refreshWalletAndGroups();
                    showToast("Savings pocket removed");
                  }}
                />
              )}

              {route.tab === "obligations" && (
                <WalletObligationsTab
                  obligations={obligations}
                  onPayNow={openPayGroup}
                  onOpenGroup={(groupId) =>
                    navigate({ scope: "group", groupId, tab: "overview" })
                  }
                  onCreateOrJoinGroup={() => setGroupModalOpen(true)}
                />
              )}
            </>
          )}

          {route.scope === "group" && (
            <>
              {groupLoading && !activeGroup ? (
                <div className="flex h-64 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                </div>
              ) : activeGroup ? (
                <>
                  {route.tab === "overview" && (
                    <GroupOverviewTab
                      group={activeGroup}
                      stats={groupStats}
                      members={groupMembers}
                      transactions={groupTx}
                      onOpenNewTransaction={() => openQuickAdd()}
                      onEditTransaction={(tx) => {
                        setEditingGroupTx(tx);
                        setEditingPersonalTx(null);
                        setQuickAddOpen(true);
                      }}
                      onNavigateLedger={() =>
                        navigate({
                          scope: "group",
                          groupId: activeGroup.id,
                          tab: "ledger",
                        })
                      }
                      onUpdateGoal={async (newGoal) => {
                        await api.updateGroup(activeGroup.id, {
                          funding_goal: newGoal,
                        });
                        await refreshAll();
                        showToast("Funding goal updated");
                      }}
                    />
                  )}

                  {route.tab === "ledger" && (
                    <GroupLedgerTab
                      group={activeGroup}
                      transactions={groupTx}
                      onEdit={(tx) => {
                        setEditingGroupTx(tx);
                        setEditingPersonalTx(null);
                        setQuickAddOpen(true);
                      }}
                      onVerify={async (txId, action) => {
                        await api.verifyGroupTransaction(
                          activeGroup.id,
                          txId,
                          action
                        );
                        await refreshAll();
                        showToast(
                          action === "verify"
                            ? "Contribution verified"
                            : "Contribution rejected"
                        );
                      }}
                      onDelete={async (id) => {
                        await api.deleteGroupTransaction(activeGroup.id, id);
                        await refreshAll();
                        showToast("Transaction deleted");
                      }}
                    />
                  )}

                  {route.tab === "budgeting" && (
                    <GroupBudgetTab
                      expenses={groupBom}
                      currentBalance={groupStats?.balance || 0}
                      onAdd={async (payload) => {
                        await api.addGroupBomItem(activeGroup.id, payload);
                        await refreshActiveGroup(activeGroup.id);
                        showToast("Component added");
                      }}
                      onUpdate={async (id, payload) => {
                        await api.updateGroupBomItem(
                          activeGroup.id,
                          id,
                          payload
                        );
                        await refreshActiveGroup(activeGroup.id);
                        showToast("Component updated");
                      }}
                      onBuy={async (id, payload) => {
                        await api.buyGroupBomItem(activeGroup.id, id, payload);
                        await refreshAll();
                        showToast(
                          payload.recordAsExpense
                            ? "Purchased & logged as expense"
                            : "Marked as purchased"
                        );
                      }}
                      onDelete={async (id) => {
                        await api.deleteGroupBomItem(activeGroup.id, id);
                        await refreshActiveGroup(activeGroup.id);
                        showToast("Component removed");
                      }}
                    />
                  )}

                  {route.tab === "members" && (
                    <GroupMembersTab
                      group={activeGroup}
                      members={groupMembers}
                      totalContributions={groupStats?.totalContributions || 0}
                      stats={groupStats?.memberStats || []}
                      transactions={groupTx.filter(
                        (t) => t.type === "contribution"
                      )}
                      onAdd={async (displayName) => {
                        await api.addGroupMember(activeGroup.id, displayName);
                        await refreshAll();
                        showToast("Member added");
                      }}
                      onRename={async (id, displayName) => {
                        await api.renameGroupMember(
                          activeGroup.id,
                          id,
                          displayName
                        );
                        await refreshAll();
                        showToast("Member renamed");
                      }}
                      onDelete={async (id) => {
                        await api.deleteGroupMember(activeGroup.id, id);
                        await refreshAll();
                        showToast("Member removed");
                      }}
                      onEditTransaction={(tx) => {
                        setEditingGroupTx(tx);
                        setEditingPersonalTx(null);
                        setQuickAddOpen(true);
                      }}
                      onDeleteTransaction={async (id) => {
                        await api.deleteGroupTransaction(activeGroup.id, id);
                        await refreshAll();
                        showToast("Contribution deleted");
                      }}
                    />
                  )}
                </>
              ) : null}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar + Central Floating Quick-Add FAB */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-5 items-center">
          {(isPersonal ? personalTabs.slice(0, 2) : groupTabs.slice(0, 2)).map(
            (item) => {
              const active = route.tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    isPersonal
                      ? navigate({
                          scope: "personal",
                          tab: item.id as WalletTab,
                        })
                      : navigate({
                          scope: "group",
                          groupId: route.groupId,
                          tab: item.id as GroupTab,
                        })
                  }
                  className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${
                    active
                      ? isPersonal
                        ? "text-brand-700"
                        : "text-indigo-700"
                      : "text-slate-500"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            }
          )}

          {/* Central Floating FAB */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openQuickAdd()}
              aria-label="Quick add transaction"
              className={`-mt-6 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg transition-transform active:scale-95 ${
                isPersonal ? "bg-brand-600" : "bg-indigo-600"
              }`}
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {(isPersonal ? personalTabs.slice(2, 4) : groupTabs.slice(2, 4)).map(
            (item) => {
              const active = route.tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    isPersonal
                      ? navigate({
                          scope: "personal",
                          tab: item.id as WalletTab,
                        })
                      : navigate({
                          scope: "group",
                          groupId: route.groupId,
                          tab: item.id as GroupTab,
                        })
                  }
                  className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${
                    active
                      ? isPersonal
                        ? "text-brand-700"
                        : "text-indigo-700"
                      : "text-slate-500"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            }
          )}
        </div>
      </nav>

      {/* Mobile Workspace Switcher Bottom Sheet */}
      <AnimatePresence>
        {mobileSwitcherOpen && (
          <div className="fixed inset-0 z-50 flex items-end lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSwitcherOpen(false)}
              className="fixed inset-0 bg-slate-950/40"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-full rounded-t-3xl bg-white p-5 pb-8 shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Switch workspace
                </h3>
                <button
                  type="button"
                  onClick={() => setMobileSwitcherOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    navigate({ scope: "personal", tab: "overview" });
                    setMobileSwitcherOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-medium ${
                    isPersonal
                      ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"
                      : "bg-slate-50 text-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Wallet className="h-4 w-4 text-brand-600" />
                    My Wallet (Personal)
                  </span>
                  <span className="num text-xs font-semibold text-emerald-700">
                    {formatPeso(walletSummary?.dailySafeToSpend || 0, 0)}/d
                  </span>
                </button>

                {groups.map((g, idx) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      navigate({
                        scope: "group",
                        groupId: g.id,
                        tab: "overview",
                      });
                      setMobileSwitcherOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-medium ${
                      route.scope === "group" && route.groupId === g.id
                        ? "bg-indigo-50 text-indigo-900 ring-1 ring-indigo-200"
                        : "bg-slate-50 text-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          GROUP_DOT_COLORS[idx % GROUP_DOT_COLORS.length]
                        }`}
                      />
                      {g.name}
                    </span>
                    <span className="num text-xs text-slate-500">
                      {formatPeso(g.balance, 0)}
                    </span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setMobileSwitcherOpen(false);
                    setGroupModalOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-3 text-xs font-semibold text-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Create or join a group
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSwitcherOpen(false);
                    handleLogout();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium text-red-600"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <QuickAddModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        scope={route.scope}
        activeGroup={activeGroup}
        groups={groups}
        groupMembers={groupMembers}
        editingPersonal={editingPersonalTx}
        editingGroup={editingGroupTx}
        preset={quickAddPreset}
        onSavePersonal={handleSavePersonalTx}
        onContributeToGroup={handleContributeToGroup}
        onSaveGroup={handleSaveGroupTx}
      />

      <CreateJoinGroupModal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        onCreate={handleCreateGroup}
        onJoin={handleJoinGroup}
      />

      <ProfileSettingsModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        user={user}
        onSave={handleSaveProfile}
      />

      {toastEl}
    </div>
  );
}

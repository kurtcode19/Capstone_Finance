import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowRightLeft,
  Calculator,
  ChevronDown,
  HelpCircle,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  Settings,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "./lib/api";
import { AuthScreen } from "./components/AuthScreen";
import { formatPeso } from "./components/ui";
import type { QuickAddPreset } from "./components/modals/QuickAddModal";

const WalletOverviewTab = lazy(() =>
  import("./components/wallet/WalletOverviewTab").then((m) => ({
    default: m.WalletOverviewTab,
  }))
);
const WalletTransactionsTab = lazy(() =>
  import("./components/wallet/WalletTransactionsTab").then((m) => ({
    default: m.WalletTransactionsTab,
  }))
);
const WalletPocketsTab = lazy(() =>
  import("./components/wallet/WalletPocketsTab").then((m) => ({
    default: m.WalletPocketsTab,
  }))
);
const WalletObligationsTab = lazy(() =>
  import("./components/wallet/WalletObligationsTab").then((m) => ({
    default: m.WalletObligationsTab,
  }))
);
const GroupOverviewTab = lazy(() =>
  import("./components/group/GroupOverviewTab").then((m) => ({
    default: m.GroupOverviewTab,
  }))
);
const GroupLedgerTab = lazy(() =>
  import("./components/group/GroupLedgerTab").then((m) => ({
    default: m.GroupLedgerTab,
  }))
);
const GroupBudgetTab = lazy(() =>
  import("./components/group/GroupBudgetTab").then((m) => ({
    default: m.GroupBudgetTab,
  }))
);
const GroupMembersTab = lazy(() =>
  import("./components/group/GroupMembersTab").then((m) => ({
    default: m.GroupMembersTab,
  }))
);
const QuickAddModal = lazy(() =>
  import("./components/modals/QuickAddModal").then((m) => ({
    default: m.QuickAddModal,
  }))
);
const CreateJoinGroupModal = lazy(() =>
  import("./components/modals/CreateJoinGroupModal").then((m) => ({
    default: m.CreateJoinGroupModal,
  }))
);
const ProfileSettingsModal = lazy(() =>
  import("./components/modals/ProfileSettingsModal").then((m) => ({
    default: m.ProfileSettingsModal,
  }))
);
const TutorialModal = lazy(() =>
  import("./components/modals/TutorialModal").then((m) => ({
    default: m.TutorialModal,
  }))
);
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
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [mobileSwitcherOpen, setMobileSwitcherOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    const attr = document.documentElement.getAttribute("data-theme");
    return attr === "light" ? "light" : "dark";
  });
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const groupReqIdRef = useRef(0);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("capstone-theme", next);
      } catch {
        // ignore storage error
      }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute("content", next === "dark" ? "#121318" : "#F4F6FB");
      }
      return next;
    });
  }, []);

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
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, type });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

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
      // summary already includes obligations (single SQL query, no duplicate /obligations call)
      const [summaryData, txData, goalsData, groupsData] = await Promise.all([
        api.getWalletSummary(),
        api.getWalletTransactions(),
        api.getSavingsGoals(),
        api.getGroups(),
      ]);
      setWalletSummary(summaryData);
      setWalletTx(txData);
      setSavingsGoals(goalsData);
      setObligations(summaryData.obligations ?? []);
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
      const reqId = ++groupReqIdRef.current;
      setGroupLoading(true);
      setActiveGroup((prev) => (prev && prev.id === groupId ? prev : null));
      try {
        const [overviewData, membersData, txData, bomData] = await Promise.all([
          api.getGroupOverview(groupId),
          api.getGroupMembers(groupId),
          api.getGroupTransactions(groupId),
          api.getGroupBom(groupId),
        ]);
        if (reqId !== groupReqIdRef.current) return;
        setActiveGroup(overviewData.group);
        setGroupStats(overviewData.stats);
        setGroupMembers(membersData);
        setGroupTx(txData);
        setGroupBom(bomData);
      } catch (err: any) {
        if (reqId !== groupReqIdRef.current) return;
        showToast(err.message || "Unable to load group workspace", "error");
        navigate({ scope: "personal", tab: "overview" });
      } finally {
        if (reqId === groupReqIdRef.current) {
          setGroupLoading(false);
        }
      }
    },
    [showToast, navigate]
  );

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      localStorage.setItem("capstone-tutorial-seen", "1");
    } catch {
      // ignore storage error
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    try {
      if (!localStorage.getItem("capstone-tutorial-seen")) {
        setTutorialOpen(true);
      }
    } catch {
      // ignore storage error
    }
  }, [user]);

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

  // Keyboard shortcut: press N for Quick Add (only when no modal is open)
  useEffect(() => {
    if (
      !user ||
      quickAddOpen ||
      groupModalOpen ||
      profileModalOpen ||
      tutorialOpen ||
      mobileSwitcherOpen
    ) {
      return;
    }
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
  }, [
    user,
    quickAddOpen,
    groupModalOpen,
    profileModalOpen,
    tutorialOpen,
    mobileSwitcherOpen,
  ]);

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
      const res = await api.logQuickAllowance(wallet);
      setUser((prev) =>
        prev ? { ...prev, next_allowance_date: res.nextAllowanceDate } : prev
      );
      await refreshWalletAndGroups();
      showToast("Allowance logged");
    } catch (err: any) {
      showToast(err.message || "Failed to log allowance", "error");
    }
  };

  const runAction = async (
    action: () => Promise<void>,
    fallbackError: string
  ) => {
    try {
      await action();
    } catch (err: any) {
      showToast(err?.message || fallbackError, "error");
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
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.16 }}
          className={`fixed bottom-28 right-5 z-[100] rounded-2xl px-4 py-2.5 text-sm font-semibold shadow-xl lg:bottom-6 ${
            toast.type === "success"
              ? "bg-ink text-canvas"
              : "bg-rose-600 text-white"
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
        <AuthScreen
          onAuthSuccess={setUser}
          onToast={showToast}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenTutorial={() => setTutorialOpen(true)}
        />
        <Suspense fallback={null}>
          {tutorialOpen && (
            <TutorialModal open={tutorialOpen} onClose={closeTutorial} />
          )}
        </Suspense>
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
      {/* Desktop Sidebar (256px fixed) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                isPersonal
                  ? "bg-mint text-[#0E1F16]"
                  : "bg-brand-600 text-white"
              }`}
            >
              <Wallet className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight text-ink">
              Capstone Finance
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label="Toggle color theme"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-elevated text-muted transition-colors hover:text-ink"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-butter" />
            ) : (
              <Moon className="h-4 w-4 text-brand-600" />
            )}
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-3.5">
          {/* Personal Section */}
          <div>
            <p className="mb-2 px-2.5 text-xs font-semibold text-subtle">
              Personal
            </p>
            <button
              type="button"
              onClick={() => navigate({ scope: "personal", tab: "overview" })}
              className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                isPersonal
                  ? "bg-elevated text-ink ring-1 ring-line"
                  : "text-muted hover:bg-elevated/60 hover:text-ink"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                    isPersonal
                      ? "bg-mint/15 text-mint"
                      : "bg-elevated text-subtle"
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5" />
                </span>
                My Wallet
              </span>
              <span className="num rounded-full bg-mint/15 px-2 py-0.5 text-[11px] font-bold text-emerald-500">
                {formatPeso(walletSummary?.dailySafeToSpend || 0, 0)}/d
              </span>
            </button>

            {isPersonal && (
              <div className="mt-2 space-y-1 pl-2">
                {personalTabs.map((t) => {
                  const active = route.tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => navigate({ scope: "personal", tab: t.id })}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-muted hover:bg-elevated hover:text-ink"
                      }`}
                    >
                      <span className={active ? "text-white" : "text-subtle"}>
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
            <div className="mb-2 flex items-center justify-between px-2.5">
              <p className="text-xs font-semibold text-subtle">
                Group projects
              </p>
              <button
                type="button"
                onClick={() => setGroupModalOpen(true)}
                title="Create or join group"
                className="flex h-6 w-6 items-center justify-center rounded-lg text-muted transition-colors hover:bg-elevated hover:text-ink"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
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
                      className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                        isActiveGroup
                          ? "bg-elevated text-ink ring-1 ring-line"
                          : "text-muted hover:bg-elevated/60 hover:text-ink"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            GROUP_DOT_COLORS[idx % GROUP_DOT_COLORS.length]
                          }`}
                        />
                        <span className="truncate">{g.name}</span>
                      </span>
                      {g.pending_count > 0 && g.role === "treasurer" && (
                        <span className="rounded-full bg-tangerine/20 px-2 py-0.5 text-[10px] font-bold text-tangerine">
                          {g.pending_count}
                        </span>
                      )}
                    </button>

                    {isActiveGroup && (
                      <div className="mt-1.5 space-y-1 pl-2">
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
                              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                                active
                                  ? "bg-brand-600 text-white shadow-sm"
                                  : "text-muted hover:bg-elevated hover:text-ink"
                              }`}
                            >
                              <span
                                className={
                                  active ? "text-white" : "text-subtle"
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
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-3 py-2.5 text-xs font-semibold text-muted transition-colors hover:border-periwinkle hover:bg-elevated hover:text-ink"
              >
                <Plus className="h-3.5 w-3.5" />
                Create or join group
              </button>
            </div>
          </div>
        </div>

        {/* Footer: Guide + Profile & Allowance Settings + Logout */}
        <div className="space-y-2 border-t border-line p-3.5">
          <button
            type="button"
            onClick={() => setTutorialOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl border border-line bg-elevated/40 px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:bg-elevated"
          >
            <span className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-periwinkle" />
              How to use guide
            </span>
            <span className="rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted">
              5 steps
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 rounded-2xl bg-elevated/70 p-2">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-butter text-xs font-extrabold text-[#141625]">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-ink">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-muted">
                  Allowance settings
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              title="Profile & allowance settings"
              className="rounded-xl p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="rounded-xl p-1.5 text-muted transition-colors hover:bg-rose-500/15 hover:text-rose-500"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-canvas/85 px-4 backdrop-blur-xl sm:px-8">
          <div className="flex items-center gap-3">
            {/* Mobile Workspace Switcher Pill */}
            <button
              type="button"
              onClick={() => setMobileSwitcherOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-xs lg:hidden"
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full ${
                  isPersonal
                    ? "bg-mint text-[#0E1F16]"
                    : "bg-brand-600 text-white"
                }`}
              >
                {isPersonal ? (
                  <Wallet className="h-3 w-3" />
                ) : (
                  <Users className="h-3 w-3" />
                )}
              </span>
              <span className="max-w-[140px] truncate">
                {isPersonal ? "My Wallet" : activeGroup?.name || "Group"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-muted" />
            </button>

            {/* Desktop Context Title */}
            <div className="hidden lg:block">
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-bold tracking-tight text-ink">
                  {isPersonal
                    ? personalTabs.find((t) => t.id === route.tab)?.label
                    : `${activeGroup?.name || "Group"} — ${groupTabs.find((t) => t.id === route.tab)?.label}`}
                </h1>
              </div>
              <p className="text-xs text-muted">
                {isPersonal
                  ? "Private allowance, daily safe-to-spend, and savings pockets"
                  : "Shared project treasury, ledger, and bill of materials"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTutorialOpen(true)}
              aria-label="How to use guide"
              title="How to use guide"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-xs font-bold text-muted shadow-xs transition-colors hover:text-ink sm:px-3"
            >
              <HelpCircle className="h-4 w-4 text-periwinkle" />
              <span className="hidden md:inline">Guide</span>
            </button>

            {/* Theme Switcher Pill (Visible on both Mobile & Desktop) */}
            <div
              role="group"
              aria-label="Color theme"
              className="inline-flex items-center rounded-full border border-line bg-surface p-0.5 shadow-xs"
            >
              <button
                type="button"
                onClick={() => theme !== "light" && toggleTheme()}
                aria-label="Light mode"
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold transition-all ${
                  theme === "light"
                    ? "bg-brand-600 text-white shadow-xs"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Light</span>
              </button>
              <button
                type="button"
                onClick={() => theme !== "dark" && toggleTheme()}
                aria-label="Dark mode"
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold transition-all ${
                  theme === "dark"
                    ? "bg-elevated text-ink shadow-xs"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dark</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => openQuickAdd()}
              className="hidden items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.98] sm:inline-flex sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Record</span>
              <kbd className="ml-1 hidden rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white md:inline">
                N
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              aria-label="Settings"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:text-ink lg:hidden"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-5 pb-32 sm:px-8 sm:py-6 lg:pb-12">
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              </div>
            }
          >
          {route.scope === "personal" && (
            <>
              {route.tab === "overview" && (
                <WalletOverviewTab
                  userName={user.name}
                  theme={theme}
                  summary={walletSummary}
                  obligations={obligations}
                  transactions={walletTx}
                  onOpenQuickAdd={() => openQuickAdd()}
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
                  onAddGoal={(payload) =>
                    runAction(async () => {
                      await api.addSavingsGoal(payload);
                      await refreshWalletAndGroups();
                      showToast("Savings pocket created");
                    }, "Failed to create savings pocket")
                  }
                  onUpdateGoal={(id, payload) =>
                    runAction(async () => {
                      await api.updateSavingsGoal(id, payload);
                      await refreshWalletAndGroups();
                      showToast("Savings pocket updated");
                    }, "Failed to update savings pocket")
                  }
                  onDeleteGoal={(id) =>
                    runAction(async () => {
                      await api.deleteSavingsGoal(id);
                      await refreshWalletAndGroups();
                      showToast("Savings pocket removed");
                    }, "Failed to remove savings pocket")
                  }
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
                      currentUserId={user.id}
                      theme={theme}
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
                      onUpdateGoal={(newGoal) =>
                        runAction(async () => {
                          await api.updateGroup(activeGroup.id, {
                            funding_goal: newGoal,
                          });
                          await refreshAll();
                          showToast("Funding goal updated");
                        }, "Failed to update funding goal")
                      }
                    />
                  )}

                  {route.tab === "ledger" && (
                    <GroupLedgerTab
                      group={activeGroup}
                      currentUserId={user.id}
                      transactions={groupTx}
                      onEdit={(tx) => {
                        setEditingGroupTx(tx);
                        setEditingPersonalTx(null);
                        setQuickAddOpen(true);
                      }}
                      onVerify={(txId, action) =>
                        runAction(async () => {
                          await api.verifyGroupTransaction(
                            activeGroup.id,
                            txId,
                            action
                          );
                          await refreshAll();
                          showToast(
                            action === "verify"
                              ? "Contribution verified"
                              : "Contribution rejected & refunded"
                          );
                        }, "Failed to process verification")
                      }
                      onDelete={(id) =>
                        runAction(async () => {
                          await api.deleteGroupTransaction(activeGroup.id, id);
                          await refreshAll();
                          showToast("Transaction deleted");
                        }, "Failed to delete transaction")
                      }
                    />
                  )}

                  {route.tab === "budgeting" && (
                    <GroupBudgetTab
                      isTreasurer={activeGroup.role === "treasurer"}
                      expenses={groupBom}
                      currentBalance={groupStats?.balance || 0}
                      onAdd={(payload) =>
                        runAction(async () => {
                          await api.addGroupBomItem(activeGroup.id, payload);
                          await refreshActiveGroup(activeGroup.id);
                          showToast("Component added");
                        }, "Failed to add component")
                      }
                      onUpdate={(id, payload) =>
                        runAction(async () => {
                          await api.updateGroupBomItem(
                            activeGroup.id,
                            id,
                            payload
                          );
                          await refreshActiveGroup(activeGroup.id);
                          showToast("Component updated");
                        }, "Failed to update component")
                      }
                      onBuy={(id, payload) =>
                        runAction(async () => {
                          await api.buyGroupBomItem(activeGroup.id, id, payload);
                          await refreshAll();
                          showToast(
                            payload.recordAsExpense
                              ? "Purchased & logged as expense"
                              : "Marked as purchased"
                          );
                        }, "Failed to record purchase")
                      }
                      onDelete={(id) =>
                        runAction(async () => {
                          await api.deleteGroupBomItem(activeGroup.id, id);
                          await refreshActiveGroup(activeGroup.id);
                          showToast("Component removed");
                        }, "Failed to remove component")
                      }
                    />
                  )}

                  {route.tab === "members" && (
                    <GroupMembersTab
                      group={activeGroup}
                      currentUserId={user.id}
                      members={groupMembers}
                      totalContributions={groupStats?.totalContributions || 0}
                      stats={groupStats?.memberStats || []}
                      transactions={groupTx.filter(
                        (t) => t.type === "contribution"
                      )}
                      onAdd={(displayName) =>
                        runAction(async () => {
                          await api.addGroupMember(activeGroup.id, displayName);
                          await refreshAll();
                          showToast("Member added");
                        }, "Failed to add member")
                      }
                      onRename={(id, displayName) =>
                        runAction(async () => {
                          await api.renameGroupMember(
                            activeGroup.id,
                            id,
                            displayName
                          );
                          await refreshAll();
                          showToast("Member renamed");
                        }, "Failed to rename member")
                      }
                      onDelete={(id) =>
                        runAction(async () => {
                          await api.deleteGroupMember(activeGroup.id, id);
                          await refreshAll();
                          showToast("Member removed");
                        }, "Failed to remove member")
                      }
                      onEditTransaction={(tx) => {
                        setEditingGroupTx(tx);
                        setEditingPersonalTx(null);
                        setQuickAddOpen(true);
                      }}
                      onDeleteTransaction={(id) =>
                        runAction(async () => {
                          await api.deleteGroupTransaction(activeGroup.id, id);
                          await refreshAll();
                          showToast("Contribution deleted");
                        }, "Failed to delete contribution")
                      }
                    />
                  )}
                </>
              ) : null}
            </>
          )}
          </Suspense>
        </main>
      </div>

      {/* Mobile Floating Pill Bottom Navigation Dock */}
      <nav className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:hidden">
        <div className="mobile-pill-dock pointer-events-auto flex w-full max-w-sm items-center justify-between rounded-[28px] px-3 py-2">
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
                  className={`flex flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-[10px] font-semibold transition-all ${
                    active ? "dock-item-active" : "dock-item-inactive"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                      active
                        ? theme === "light"
                          ? "bg-brand-600 text-white"
                          : isPersonal
                            ? "bg-mint text-[#0E1F16]"
                            : "bg-periwinkle text-white"
                        : ""
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            }
          )}

          {/* Center Tactile Quick-Add Button */}
          <div className="px-1">
            <button
              type="button"
              onClick={() => openQuickAdd()}
              aria-label="Quick add transaction"
              className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-transform active:scale-95 ${
                theme === "light"
                  ? "bg-tangerine text-white"
                  : isPersonal
                    ? "bg-butter text-[#141625]"
                    : "bg-brand-600 text-white"
              }`}
            >
              <Plus className="h-5 w-5 stroke-[2.5]" />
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
                  className={`flex flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-[10px] font-semibold transition-all ${
                    active ? "dock-item-active" : "dock-item-inactive"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
                      active
                        ? theme === "light"
                          ? "bg-brand-600 text-white"
                          : isPersonal
                            ? "bg-mint text-[#0E1F16]"
                            : "bg-periwinkle text-white"
                        : ""
                    }`}
                  >
                    {item.icon}
                  </span>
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
              className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.2 }}
              className="surface-card relative z-10 w-full rounded-t-[28px] p-5 pb-8 shadow-2xl"
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  Switch workspace
                </h3>
                <button
                  type="button"
                  onClick={() => setMobileSwitcherOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-muted"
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
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-sm font-semibold ${
                    isPersonal
                      ? "bg-elevated text-ink ring-1 ring-mint/60"
                      : "bg-elevated/50 text-muted"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-mint/20 text-emerald-500">
                      <Wallet className="h-4 w-4" />
                    </span>
                    My Wallet (Personal)
                  </span>
                  <span className="num text-xs font-bold text-emerald-500">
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
                    className={`flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-sm font-semibold ${
                      route.scope === "group" && route.groupId === g.id
                        ? "bg-elevated text-ink ring-1 ring-periwinkle/60"
                        : "bg-elevated/50 text-muted"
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
                    <span className="num text-xs text-muted">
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
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line py-3 text-xs font-bold text-periwinkle"
                >
                  <Plus className="h-4 w-4" />
                  Create or join a group
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSwitcherOpen(false);
                    setTutorialOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-elevated/70 py-2.5 text-xs font-bold text-ink"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-periwinkle" />
                  How to use guide
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSwitcherOpen(false);
                    handleLogout();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold text-rose-500"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modals (lazy-loaded on demand) */}
      <Suspense fallback={null}>
        {quickAddOpen && (
          <QuickAddModal
            open={quickAddOpen}
            onClose={() => setQuickAddOpen(false)}
            scope={route.scope}
            currentUserId={user.id}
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
        )}

        {groupModalOpen && (
          <CreateJoinGroupModal
            open={groupModalOpen}
            onClose={() => setGroupModalOpen(false)}
            onCreate={handleCreateGroup}
            onJoin={handleJoinGroup}
          />
        )}

        {profileModalOpen && (
          <ProfileSettingsModal
            open={profileModalOpen}
            onClose={() => setProfileModalOpen(false)}
            user={user}
            onSave={handleSaveProfile}
          />
        )}

        {tutorialOpen && (
          <TutorialModal open={tutorialOpen} onClose={closeTutorial} />
        )}
      </Suspense>

      {toastEl}
    </div>
  );
}

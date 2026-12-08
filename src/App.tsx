import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ChevronDown,
  HelpCircle,
  Loader2,
  Moon,
  Plus,
  Settings,
  Sun,
  Users,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "./lib/api";
import { getErrorMessage } from "./lib/csv";
import { AuthScreen } from "./components/AuthScreen";
import {
  DesktopSidebar,
  GROUP_TABS,
  MobileBottomDock,
  MobileWorkspaceSheet,
  PERSONAL_TABS,
  type GroupTab,
  type RouteState,
  type WalletTab,
} from "./components/AppNavigation";
import type { QuickAddPreset } from "./components/modals/QuickAddModal";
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
  SavingsGoal,
  SplitMode,
  UserWallet,
  UserWalletPayload,
  WalletSummary,
  WalletTransfer,
  WalletTransferPayload,
  WalletType,
} from "./types";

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
const GroupSettingsModal = lazy(() =>
  import("./components/modals/GroupSettingsModal").then((m) => ({
    default: m.GroupSettingsModal,
  }))
);
const ManageWalletsModal = lazy(() =>
  import("./components/modals/ManageWalletsModal").then((m) => ({
    default: m.ManageWalletsModal,
  }))
);
const ReconcileWalletModal = lazy(() =>
  import("./components/modals/ReconcileWalletModal").then((m) => ({
    default: m.ReconcileWalletModal,
  }))
);
const ImportReceiptModal = lazy(() =>
  import("./components/modals/ImportReceiptModal").then((m) => ({
    default: m.ImportReceiptModal,
  }))
);
const TutorialModal = lazy(() =>
  import("./components/modals/TutorialModal").then((m) => ({
    default: m.TutorialModal,
  }))
);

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
  const [userWallets, setUserWallets] = useState<UserWallet[]>([]);
  const [walletTx, setWalletTx] = useState<PersonalTransaction[]>([]);
  const [walletTransfers, setWalletTransfers] = useState<WalletTransfer[]>([]);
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
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [walletsModalOpen, setWalletsModalOpen] = useState(false);
  const [reconcileTarget, setReconcileTarget] = useState<UserWallet | null>(
    null
  );
  const [importModalOpen, setImportModalOpen] = useState(false);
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
        localStorage.setItem("finez-theme", next);
      } catch {
        // ignore storage error
      }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute("content", next === "dark" ? "#111319" : "#F5F7FC");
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
        ? "My Wallet · FinEz"
        : `${activeGroup?.name || "Shared Fund"} · FinEz`;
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
      .then(({ user: u }) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const refreshWalletAndGroups = useCallback(async () => {
    try {
      const [summaryData, txData, transfersData, goalsData, groupsData] =
        await Promise.all([
          api.getWalletSummary(),
          api.getWalletTransactions(),
          api.getWalletTransfers(),
          api.getSavingsGoals(),
          api.getGroups(),
        ]);
      setWalletSummary(summaryData);
      setUserWallets(summaryData.wallets ?? []);
      setWalletTx(txData);
      setWalletTransfers(transfersData);
      setSavingsGoals(goalsData);
      setObligations(summaryData.obligations ?? []);
      setGroups(groupsData);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to load wallet data");
      if (msg.toLowerCase().includes("authentication") || msg.toLowerCase().includes("revoked")) {
        setUser(null);
      } else {
        showToast(msg, "error");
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
      } catch (err: unknown) {
        if (reqId !== groupReqIdRef.current) return;
        showToast(
          getErrorMessage(err, "Unable to load group workspace"),
          "error"
        );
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

  const currentGroupId = route.scope === "group" ? route.groupId : null;
  useEffect(() => {
    if (user && currentGroupId !== null) {
      refreshActiveGroup(currentGroupId);
    }
  }, [user, currentGroupId, refreshActiveGroup]);

  // Keyboard shortcut: press N for Quick Add (only when no modal is open)
  useEffect(() => {
    if (
      !user ||
      quickAddOpen ||
      groupModalOpen ||
      groupSettingsOpen ||
      walletsModalOpen ||
      Boolean(reconcileTarget) ||
      importModalOpen ||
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
    groupSettingsOpen,
    walletsModalOpen,
    reconcileTarget,
    importModalOpen,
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

  const runAction = async (
    action: () => Promise<void>,
    fallbackError: string
  ) => {
    try {
      await action();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, fallbackError), "error");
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
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to save transaction"), "error");
      throw err;
    }
  };

  const handleTransferWallet = async (payload: WalletTransferPayload) => {
    try {
      const created = await api.addWalletTransfer(payload);
      await refreshWalletAndGroups();
      showToast(
        `Moved funds from ${created.from_wallet_name || created.from_wallet.toUpperCase()} to ${created.to_wallet_name || created.to_wallet.toUpperCase()}`
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to move funds"), "error");
      throw err;
    }
  };

  const handleDeletePersonalTx = async (id: number) => {
    await runAction(async () => {
      await api.deleteWalletTransaction(id);
      await refreshWalletAndGroups();
      showToast("Transaction deleted");
    }, "Failed to delete transaction");
  };

  const handleDeleteWalletTransfer = async (id: number) => {
    await runAction(async () => {
      await api.deleteWalletTransfer(id);
      await refreshWalletAndGroups();
      showToast("Wallet transfer removed");
    }, "Failed to remove transfer");
  };

  const handleQuickAllowance = async (
    wallet: WalletType = "cash",
    walletId?: number
  ) => {
    await runAction(async () => {
      const res = await api.logQuickAllowance(wallet, walletId);
      setUser((prev) =>
        prev ? { ...prev, next_allowance_date: res.nextAllowanceDate } : prev
      );
      await refreshWalletAndGroups();
      showToast("Allowance logged");
    }, "Failed to log allowance");
  };

  const handleAddWallet = async (payload: UserWalletPayload) => {
    try {
      await api.addWallet(payload);
      await refreshWalletAndGroups();
      showToast(`Added "${payload.name}" wallet`);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to add wallet"), "error");
      throw err;
    }
  };

  const handleUpdateWallet = async (
    id: number,
    payload: Partial<UserWalletPayload>
  ) => {
    try {
      await api.updateWallet(id, payload);
      await refreshWalletAndGroups();
      showToast("Wallet updated");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to update wallet"), "error");
      throw err;
    }
  };

  const handleDeleteWallet = async (id: number) => {
    await runAction(async () => {
      const res = await api.deleteWallet(id);
      await refreshWalletAndGroups();
      showToast(res.archived ? "Wallet archived" : "Wallet removed");
    }, "Failed to remove wallet");
  };

  const handleReconcileWallet = async (
    walletId: number,
    targetBalance: number,
    note?: string
  ) => {
    try {
      const res = await api.reconcileWallet(walletId, { targetBalance, note });
      await refreshWalletAndGroups();
      showToast(
        res.adjusted
          ? "Wallet balance synced"
          : "Wallet was already up to date"
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to sync balance"), "error");
      throw err;
    }
  };

  const handleBulkImport = async (
    items: {
      type: "allowance" | "expense";
      amount: number;
      wallet_id: number;
      category: string;
      date: string;
      note: string;
    }[]
  ) => {
    try {
      const res = await api.bulkImportTransactions(items);
      await refreshWalletAndGroups();
      showToast(
        `Imported ${res.imported} ${res.imported === 1 ? "entry" : "entries"}`
      );
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to import entries"), "error");
      throw err;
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
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Transfer failed"), "error");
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
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to update settings"), "error");
      throw err;
    }
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string
  ) => {
    try {
      await api.changePassword(currentPassword, newPassword);
      showToast("Password updated & other sessions signed out");
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to update password"), "error");
      throw err;
    }
  };

  const handleLogoutAll = async () => {
    await runAction(async () => {
      await api.logoutAll();
      setUser(null);
      showToast("Signed out on all devices");
    }, "Failed to revoke sessions");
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
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to create group"), "error");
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
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to join group"), "error");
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
    } catch (err: unknown) {
      showToast(getErrorMessage(err, "Failed to save transaction"), "error");
      throw err;
    }
  };

  const handleLogout = async () => {
    await runAction(async () => {
      await api.logout();
      setUser(null);
      showToast("Signed out");
    }, "Failed to sign out");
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

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <DesktopSidebar
        user={user}
        route={route}
        theme={theme}
        groups={groups}
        walletSummary={walletSummary}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
        onOpenGroupModal={() => setGroupModalOpen(true)}
        onOpenTutorial={() => setTutorialOpen(true)}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
      />

      {/* Main Content Shell */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-canvas/85 px-4 backdrop-blur-xl sm:px-8">
          <div className="flex items-center gap-3">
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

            <div className="hidden lg:block">
              <h1 className="text-base font-bold tracking-tight text-ink">
                {isPersonal
                  ? PERSONAL_TABS.find((t) => t.id === route.tab)?.label
                  : `${activeGroup?.name || "Group"} — ${GROUP_TABS.find((t) => t.id === route.tab)?.label}`}
              </h1>
              <p className="text-xs text-muted">
                {isPersonal
                  ? "Custom wallets, daily safe-to-spend, and savings pockets"
                  : "Shared student fund, ledger, and planned buys"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isPersonal && activeGroup && (
              <button
                type="button"
                onClick={() => setGroupSettingsOpen(true)}
                aria-label="Fund settings"
                title="Fund settings"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-xs font-bold text-muted shadow-xs transition-colors hover:text-ink sm:px-3"
              >
                <Settings className="h-4 w-4 text-periwinkle" />
                <span className="hidden md:inline">Fund settings</span>
              </button>
            )}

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
              aria-label="Account settings"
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
                    wallets={userWallets}
                    obligations={obligations}
                    transactions={walletTx}
                    onOpenQuickAdd={() => openQuickAdd()}
                    onOpenImport={() => setImportModalOpen(true)}
                    onManageWallets={() => setWalletsModalOpen(true)}
                    onReconcileWallet={(w) => setReconcileTarget(w)}
                    onPayGroup={openPayGroup}
                    onLogAllowance={() =>
                      handleQuickAllowance(
                        userWallets[0]?.kind || "cash",
                        userWallets[0]?.id
                      )
                    }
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
                    transfers={walletTransfers}
                    wallets={userWallets}
                    allowanceAmount={walletSummary?.allowanceAmount || 0}
                    allowanceCycle={walletSummary?.allowanceCycle || "weekly"}
                    onLogAllowance={handleQuickAllowance}
                    onOpenImport={() => setImportModalOpen(true)}
                    onEdit={(tx) => {
                      setEditingPersonalTx(tx);
                      setEditingGroupTx(null);
                      setQuickAddOpen(true);
                    }}
                    onDelete={handleDeletePersonalTx}
                    onDeleteTransfer={handleDeleteWalletTransfer}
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
                        onOpenGroupSettings={() => setGroupSettingsOpen(true)}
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
                            await api.buyGroupBomItem(
                              activeGroup.id,
                              id,
                              payload
                            );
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
                            await api.addGroupMember(
                              activeGroup.id,
                              displayName
                            );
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

      <MobileBottomDock
        route={route}
        theme={theme}
        onNavigate={navigate}
        onOpenQuickAdd={() => openQuickAdd()}
      />

      <MobileWorkspaceSheet
        open={mobileSwitcherOpen}
        route={route}
        groups={groups}
        walletSummary={walletSummary}
        onClose={() => setMobileSwitcherOpen(false)}
        onNavigate={navigate}
        onOpenGroupModal={() => setGroupModalOpen(true)}
        onOpenTutorial={() => setTutorialOpen(true)}
        onLogout={handleLogout}
      />

      {/* Modals (lazy-loaded on demand) */}
      <Suspense fallback={null}>
        {quickAddOpen && (
          <QuickAddModal
            open={quickAddOpen}
            onClose={() => setQuickAddOpen(false)}
            scope={route.scope}
            currentUserId={user.id}
            wallets={userWallets}
            activeGroup={activeGroup}
            groups={groups}
            groupMembers={groupMembers}
            editingPersonal={editingPersonalTx}
            editingGroup={editingGroupTx}
            preset={quickAddPreset}
            onSavePersonal={handleSavePersonalTx}
            onTransferWallet={handleTransferWallet}
            onContributeToGroup={handleContributeToGroup}
            onSaveGroup={handleSaveGroupTx}
          />
        )}

        {walletsModalOpen && (
          <ManageWalletsModal
            open={walletsModalOpen}
            onClose={() => setWalletsModalOpen(false)}
            wallets={userWallets}
            onAddWallet={handleAddWallet}
            onUpdateWallet={handleUpdateWallet}
            onDeleteWallet={handleDeleteWallet}
          />
        )}

        {reconcileTarget && (
          <ReconcileWalletModal
            open={Boolean(reconcileTarget)}
            wallet={reconcileTarget}
            onClose={() => setReconcileTarget(null)}
            onReconcile={handleReconcileWallet}
          />
        )}

        {importModalOpen && (
          <ImportReceiptModal
            open={importModalOpen}
            onClose={() => setImportModalOpen(false)}
            wallets={userWallets}
            onImportItems={handleBulkImport}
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

        {groupSettingsOpen && activeGroup && (
          <GroupSettingsModal
            open={groupSettingsOpen}
            onClose={() => setGroupSettingsOpen(false)}
            group={activeGroup}
            currentUserId={user.id}
            members={groupMembers}
            onUpdateGroup={(payload) =>
              runAction(async () => {
                await api.updateGroup(activeGroup.id, payload);
                await refreshAll();
                showToast("Group settings updated");
              }, "Failed to update group settings")
            }
            onRegenerateCode={() =>
              runAction(async () => {
                const { invite_code } = await api.regenerateGroupCode(
                  activeGroup.id
                );
                await refreshAll();
                showToast(`New invite code: ${invite_code}`);
              }, "Failed to rotate invite code")
            }
            onTransferTreasurer={(memberId) =>
              runAction(async () => {
                const { newTreasurerName } = await api.transferGroupTreasurer(
                  activeGroup.id,
                  memberId
                );
                await refreshAll();
                showToast(`${newTreasurerName} is now group treasurer`);
              }, "Failed to transfer treasurer role")
            }
            onLeaveGroup={() =>
              runAction(async () => {
                await api.leaveGroup(activeGroup.id);
                setActiveGroup(null);
                await refreshWalletAndGroups();
                navigate({ scope: "personal", tab: "overview" });
                showToast("Left group");
              }, "Failed to leave group")
            }
            onDeleteGroup={() =>
              runAction(async () => {
                const deletedName = activeGroup.name;
                await api.deleteGroup(activeGroup.id);
                setActiveGroup(null);
                await refreshWalletAndGroups();
                navigate({ scope: "personal", tab: "overview" });
                showToast(`Deleted "${deletedName}"`);
              }, "Failed to delete group")
            }
          />
        )}

        {profileModalOpen && (
          <ProfileSettingsModal
            open={profileModalOpen}
            onClose={() => setProfileModalOpen(false)}
            user={user}
            onSave={handleSaveProfile}
            onChangePassword={handleChangePassword}
            onLogoutAll={handleLogoutAll}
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

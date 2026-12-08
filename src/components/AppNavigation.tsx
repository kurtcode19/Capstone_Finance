import React from "react";
import {
  ArrowRightLeft,
  Calculator,
  HelpCircle,
  History,
  LayoutDashboard,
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
import { formatPeso } from "./ui";
import type { AuthUser, GroupSummary, WalletSummary } from "../types";

export type WalletTab = "overview" | "transactions" | "pockets" | "obligations";
export type GroupTab = "overview" | "ledger" | "budgeting" | "members";

export type RouteState =
  | { scope: "personal"; tab: WalletTab }
  | { scope: "group"; groupId: number; tab: GroupTab };

export const GROUP_DOT_COLORS = [
  "bg-indigo-500",
  "bg-amber-500",
  "bg-violet-500",
  "bg-sky-500",
  "bg-rose-500",
];

export const PERSONAL_TABS: {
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

export const GROUP_TABS: {
  id: GroupTab;
  label: string;
  icon: React.ReactNode;
}[] = [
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

export function DesktopSidebar({
  user,
  route,
  theme,
  groups,
  walletSummary,
  onToggleTheme,
  onNavigate,
  onOpenGroupModal,
  onOpenTutorial,
  onOpenProfileModal,
  onLogout,
}: {
  user: AuthUser;
  route: RouteState;
  theme: "dark" | "light";
  groups: GroupSummary[];
  walletSummary: WalletSummary | null;
  onToggleTheme: () => void;
  onNavigate: (next: RouteState) => void;
  onOpenGroupModal: () => void;
  onOpenTutorial: () => void;
  onOpenProfileModal: () => void;
  onLogout: () => void;
}) {
  const isPersonal = route.scope === "personal";

  return (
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
          onClick={onToggleTheme}
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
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
            onClick={() => onNavigate({ scope: "personal", tab: "overview" })}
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
              {PERSONAL_TABS.map((t) => {
                const active = route.tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onNavigate({ scope: "personal", tab: t.id })}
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
            <p className="text-xs font-semibold text-subtle">Group projects</p>
            <button
              type="button"
              onClick={onOpenGroupModal}
              title="Create or join group"
              aria-label="Create or join group"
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
                      onNavigate({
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
                      {GROUP_TABS.map((t) => {
                        const active = route.tab === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              onNavigate({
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
                              className={active ? "text-white" : "text-subtle"}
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
              onClick={onOpenGroupModal}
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
          onClick={onOpenTutorial}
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
            onClick={onOpenProfileModal}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-85"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-butter text-xs font-extrabold text-[#141625]">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-ink">{user.name}</p>
              <p className="truncate text-[11px] text-muted">
                Account &amp; allowance
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={onOpenProfileModal}
            title="Account & allowance settings"
            aria-label="Account and allowance settings"
            className="rounded-xl p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-xl p-1.5 text-muted transition-colors hover:bg-rose-500/15 hover:text-rose-500"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

export function MobileBottomDock({
  route,
  theme,
  onNavigate,
  onOpenQuickAdd,
}: {
  route: RouteState;
  theme: "dark" | "light";
  onNavigate: (next: RouteState) => void;
  onOpenQuickAdd: () => void;
}) {
  const isPersonal = route.scope === "personal";

  const renderTabs = (
    items: { id: string; label: string; icon: React.ReactNode }[]
  ) =>
    items.map((item) => {
      const active = route.tab === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() =>
            isPersonal
              ? onNavigate({
                  scope: "personal",
                  tab: item.id as WalletTab,
                })
              : onNavigate({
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
    });

  return (
    <nav
      aria-label="Mobile navigation"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:hidden"
    >
      <div className="mobile-pill-dock pointer-events-auto flex w-full max-w-sm items-center justify-between rounded-[28px] px-3 py-2">
        {renderTabs(
          isPersonal ? PERSONAL_TABS.slice(0, 2) : GROUP_TABS.slice(0, 2)
        )}

        <div className="px-1">
          <button
            type="button"
            onClick={onOpenQuickAdd}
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

        {renderTabs(
          isPersonal ? PERSONAL_TABS.slice(2, 4) : GROUP_TABS.slice(2, 4)
        )}
      </div>
    </nav>
  );
}

export function MobileWorkspaceSheet({
  open,
  route,
  groups,
  walletSummary,
  onClose,
  onNavigate,
  onOpenGroupModal,
  onOpenTutorial,
  onLogout,
}: {
  open: boolean;
  route: RouteState;
  groups: GroupSummary[];
  walletSummary: WalletSummary | null;
  onClose: () => void;
  onNavigate: (next: RouteState) => void;
  onOpenGroupModal: () => void;
  onOpenTutorial: () => void;
  onLogout: () => void;
}) {
  const isPersonal = route.scope === "personal";

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end lg:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Switch workspace"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.2 }}
            className="surface-card relative z-10 w-full rounded-t-[28px] p-5 pb-8 shadow-2xl"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">Switch workspace</h3>
              <button
                type="button"
                aria-label="Close workspace switcher"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onNavigate({ scope: "personal", tab: "overview" });
                  onClose();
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
                    onNavigate({
                      scope: "group",
                      groupId: g.id,
                      tab: "overview",
                    });
                    onClose();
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
                  onClose();
                  onOpenGroupModal();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line py-3 text-xs font-bold text-periwinkle"
              >
                <Plus className="h-4 w-4" />
                Create or join a group
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTutorial();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-elevated/70 py-2.5 text-xs font-bold text-ink"
              >
                <HelpCircle className="h-3.5 w-3.5 text-periwinkle" />
                How to use guide
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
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
  );
}

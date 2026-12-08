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
  UserWallet,
  UserWalletPayload,
  WalletSummary,
  WalletTransfer,
  WalletTransferPayload,
  WalletType,
} from "../types";

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth & Profile
  me: () => request<{ user: AuthUser | null }>("/api/auth/me"),
  login: (email: string, password: string) =>
    request<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string, name?: string) =>
    request<{ user: AuthUser }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    }),
  logout: () =>
    request<{ success: boolean }>("/api/auth/logout", { method: "POST" }),
  logoutAll: () =>
    request<{ success: boolean }>("/api/auth/logout-all", { method: "POST" }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ success: boolean }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getWebhookToken: () => request<{ token: string }>("/api/auth/webhook-token"),
  rotateWebhookToken: () =>
    request<{ token: string }>("/api/auth/webhook-token/rotate", {
      method: "POST",
    }),

  // Custom Wallets
  getWallets: () => request<UserWallet[]>("/api/wallet/wallets"),
  addWallet: (payload: UserWalletPayload) =>
    request<UserWallet>("/api/wallet/wallets", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateWallet: (
    id: number,
    payload: Partial<UserWalletPayload> & { is_archived?: boolean }
  ) =>
    request<UserWallet>(`/api/wallet/wallets/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteWallet: (id: number) =>
    request<{ success: boolean; archived: boolean }>(`/api/wallet/wallets/${id}`, {
      method: "DELETE",
    }),
  reconcileWallet: (
    id: number,
    payload: { targetBalance: number; note?: string }
  ) =>
    request<{ adjusted: boolean; delta: number; newBalance: number }>(
      `/api/wallet/wallets/${id}/reconcile`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  bulkImportTransactions: (
    items: {
      type: "allowance" | "expense";
      amount: number;
      wallet_id?: number;
      wallet?: WalletType;
      category?: string;
      date: string;
      note?: string;
    }[]
  ) =>
    request<{ imported: number }>("/api/wallet/transactions/bulk", {
      method: "POST",
      body: JSON.stringify({ items }),
    }),
  updateProfile: (payload: {
    name?: string;
    allowance_amount?: number;
    allowance_cycle?: AllowanceCycle;
    next_allowance_date?: string | null;
  }) =>
    request<{ user: AuthUser }>("/api/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Personal Wallet
  getWalletSummary: () => request<WalletSummary>("/api/wallet/summary"),
  getWalletObligations: () =>
    request<GroupObligation[]>("/api/wallet/obligations"),
  getWalletTransactions: () =>
    request<PersonalTransaction[]>("/api/wallet/transactions"),
  addWalletTransaction: (payload: PersonalTransactionPayload) =>
    request<PersonalTransaction>("/api/wallet/transactions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateWalletTransaction: (id: number, payload: PersonalTransactionPayload) =>
    request<PersonalTransaction>(`/api/wallet/transactions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteWalletTransaction: (id: number) =>
    request<{ success: boolean }>(`/api/wallet/transactions/${id}`, {
      method: "DELETE",
    }),
  getWalletTransfers: () => request<WalletTransfer[]>("/api/wallet/transfers"),
  addWalletTransfer: (payload: WalletTransferPayload) =>
    request<WalletTransfer>("/api/wallet/transfers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteWalletTransfer: (id: number) =>
    request<{ success: boolean }>(`/api/wallet/transfers/${id}`, {
      method: "DELETE",
    }),
  logQuickAllowance: (wallet: WalletType = "cash", walletId?: number) =>
    request<{ transaction: PersonalTransaction; nextAllowanceDate: string }>(
      "/api/wallet/quick-allowance",
      {
        method: "POST",
        body: JSON.stringify({ wallet, wallet_id: walletId }),
      }
    ),
  contributeToGroup: (payload: ContributeToGroupPayload) =>
    request<{
      personalTransactionId: number;
      groupTransactionId: number;
      status: "verified" | "pending";
      groupName: string;
    }>("/api/wallet/contribute-to-group", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Savings Goals
  getSavingsGoals: () => request<SavingsGoal[]>("/api/wallet/savings-goals"),
  addSavingsGoal: (payload: SavingsGoalPayload) =>
    request<SavingsGoal>("/api/wallet/savings-goals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSavingsGoal: (id: number, payload: SavingsGoalPayload) =>
    request<SavingsGoal>(`/api/wallet/savings-goals/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteSavingsGoal: (id: number) =>
    request<{ success: boolean }>(`/api/wallet/savings-goals/${id}`, {
      method: "DELETE",
    }),

  // Groups
  getGroups: () => request<GroupSummary[]>("/api/groups"),
  createGroup: (payload: {
    name: string;
    funding_goal: number;
    split_mode: SplitMode;
    periodic_due_amount?: number;
  }) =>
    request<GroupSummary>("/api/groups", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  joinGroup: (inviteCode: string) =>
    request<{
      id: number;
      name: string;
      role: "treasurer" | "member";
      alreadyMember: boolean;
    }>("/api/groups/join", {
      method: "POST",
      body: JSON.stringify({ inviteCode }),
    }),
  updateGroup: (
    groupId: number,
    payload: {
      name?: string;
      funding_goal?: number;
      split_mode?: SplitMode;
      periodic_due_amount?: number;
    }
  ) =>
    request<GroupSummary>(`/api/groups/${groupId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  regenerateGroupCode: (groupId: number) =>
    request<{ invite_code: string }>(
      `/api/groups/${groupId}/regenerate-code`,
      { method: "POST" }
    ),
  transferGroupTreasurer: (groupId: number, memberId: number) =>
    request<{ success: boolean; newTreasurerName: string }>(
      `/api/groups/${groupId}/transfer-treasurer`,
      {
        method: "POST",
        body: JSON.stringify({ memberId }),
      }
    ),
  leaveGroup: (groupId: number) =>
    request<{ success: boolean }>(`/api/groups/${groupId}/leave`, {
      method: "POST",
    }),
  deleteGroup: (groupId: number) =>
    request<{ success: boolean }>(`/api/groups/${groupId}`, {
      method: "DELETE",
    }),

  // Scoped Group Resources
  getGroupOverview: (groupId: number) =>
    request<{ group: GroupSummary; stats: GroupStats }>(
      `/api/groups/${groupId}/overview`
    ),
  getGroupMembers: (groupId: number) =>
    request<GroupMember[]>(`/api/groups/${groupId}/members`),
  addGroupMember: (groupId: number, display_name: string) =>
    request<GroupMember>(`/api/groups/${groupId}/members`, {
      method: "POST",
      body: JSON.stringify({ display_name }),
    }),
  renameGroupMember: (groupId: number, memberId: number, display_name: string) =>
    request<GroupMember>(`/api/groups/${groupId}/members/${memberId}`, {
      method: "PUT",
      body: JSON.stringify({ display_name }),
    }),
  deleteGroupMember: (groupId: number, memberId: number) =>
    request<{ success: boolean }>(`/api/groups/${groupId}/members/${memberId}`, {
      method: "DELETE",
    }),

  getGroupTransactions: (groupId: number) =>
    request<GroupTransaction[]>(`/api/groups/${groupId}/transactions`),
  addGroupTransaction: (groupId: number, payload: GroupTransactionPayload) =>
    request<GroupTransaction>(`/api/groups/${groupId}/transactions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateGroupTransaction: (
    groupId: number,
    txId: number,
    payload: GroupTransactionPayload
  ) =>
    request<GroupTransaction>(`/api/groups/${groupId}/transactions/${txId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  verifyGroupTransaction: (
    groupId: number,
    txId: number,
    action: "verify" | "reject"
  ) =>
    request<{ success: boolean; status: string }>(
      `/api/groups/${groupId}/transactions/${txId}/verify`,
      {
        method: "POST",
        body: JSON.stringify({ action }),
      }
    ),
  deleteGroupTransaction: (groupId: number, txId: number) =>
    request<{ success: boolean }>(
      `/api/groups/${groupId}/transactions/${txId}`,
      { method: "DELETE" }
    ),

  getGroupBom: (groupId: number) =>
    request<ProjectedExpense[]>(`/api/groups/${groupId}/bom`),
  addGroupBomItem: (groupId: number, payload: ProjectedExpensePayload) =>
    request<ProjectedExpense>(`/api/groups/${groupId}/bom`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateGroupBomItem: (
    groupId: number,
    itemId: number,
    payload: ProjectedExpensePayload
  ) =>
    request<ProjectedExpense>(`/api/groups/${groupId}/bom/${itemId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  buyGroupBomItem: (
    groupId: number,
    itemId: number,
    payload: {
      actualPrice?: number;
      category?: string;
      recordAsExpense: boolean;
    }
  ) =>
    request<{ success: boolean }>(`/api/groups/${groupId}/bom/${itemId}/buy`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteGroupBomItem: (groupId: number, itemId: number) =>
    request<{ success: boolean }>(`/api/groups/${groupId}/bom/${itemId}`, {
      method: "DELETE",
    }),
};

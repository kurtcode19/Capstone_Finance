export type AllowanceCycle = "weekly" | "biweekly" | "monthly";
export type WalletType = "cash" | "gcash" | "maya" | "bank";
export type SplitMode = "equal_goal" | "fixed_periodic";

export type AuthUser = {
  id: number;
  email: string;
  name: string;
  allowance_amount: number;
  allowance_cycle: AllowanceCycle;
  next_allowance_date: string | null;
};

// --- Personal Wallet ---
export type PersonalTransaction = {
  id: number;
  type: "allowance" | "expense" | "group_transfer";
  amount: number;
  category: string;
  wallet: WalletType;
  linked_group_id: number | null;
  linked_group_tx_id: number | null;
  linked_group_name: string | null;
  date: string;
  note: string;
};

export type PersonalTransactionPayload = {
  type: "allowance" | "expense" | "group_transfer";
  amount: number;
  category: string;
  wallet: WalletType;
  date: string;
  note: string;
};

export type WalletTransfer = {
  id: number;
  from_wallet: WalletType;
  to_wallet: WalletType;
  amount: number;
  date: string;
  note: string;
};

export type WalletTransferPayload = {
  from_wallet: WalletType;
  to_wallet: WalletType;
  amount: number;
  date: string;
  note: string;
};

export type SavingsGoal = {
  id: number;
  title: string;
  target_amount: number;
  saved_amount: number;
  deadline: string | null;
};

export type SavingsGoalPayload = {
  title: string;
  target_amount: number;
  saved_amount: number;
  deadline: string | null;
};

export type GroupObligation = {
  groupId: number;
  groupName: string;
  role: "treasurer" | "member";
  splitMode: SplitMode;
  targetShare: number;
  verifiedPaid: number;
  pendingPaid: number;
  remaining: number;
};

export type WalletSummary = {
  personalBalance: number;
  totalInflow: number;
  totalOutflow: number;
  walletBreakdown: Record<WalletType, number>;
  ringFencedSavings: number;
  pendingGroupObligations: number;
  daysUntilNextAllowance: number;
  isAllowanceOverdue?: boolean;
  nextAllowanceDate: string | null;
  allowanceAmount: number;
  allowanceCycle: AllowanceCycle;
  dailySafeToSpend: number;
  categoryBreakdown: { category: string; amount: number }[];
  dailySpendTrend: { date: string; amount: number }[];
  obligations?: GroupObligation[];
};

export type ContributeToGroupPayload = {
  groupId: number;
  amount: number;
  wallet: WalletType;
  date: string;
  proofRef?: string;
  note?: string;
};

// --- Multi-Tenant Groups ---
export type GroupSummary = {
  id: number;
  name: string;
  invite_code: string;
  funding_goal: number;
  split_mode: SplitMode;
  periodic_due_amount: number;
  role: "treasurer" | "member";
  member_count: number;
  balance: number;
  pending_count: number;
};

export type GroupMember = {
  id: number;
  group_id: number;
  user_id: number | null;
  display_name: string;
  role: "treasurer" | "member";
  email: string | null;
};

export type GroupTransaction = {
  id: number;
  group_id: number;
  member_id: number | null;
  member_name: string | null;
  type: "contribution" | "expense";
  amount: number;
  category: string;
  status: "verified" | "pending";
  proof_ref: string | null;
  date: string;
  description: string;
  created_by_user_id?: number | null;
  created_by_email: string | null;
};

export type GroupTransactionPayload = {
  type: "contribution" | "expense";
  amount: number;
  member_id: number | null;
  category: string;
  date: string;
  description: string;
  proof_ref?: string;
};

export type GroupStats = {
  totalContributions: number;
  pendingContributions: number;
  pendingCount: number;
  totalExpenses: number;
  balance: number;
  fundingGoal: number;
  splitMode: SplitMode;
  periodicDueAmount: number;
  memberStats: { member_id?: number; name: string; total_contribution: number }[];
  categoryBreakdown: { category: string; amount: number }[];
  dailyTrend: { date: string; amount: number }[];
  weeklyTrend: { week: string; amount: number }[];
  monthlyTrend: { month: string; amount: number }[];
  memberDailyStats: Record<string, string | number>[];
};

export type ProjectedExpense = {
  id: number;
  name: string;
  link: string;
  price: number;
  quantity: number;
  purchased: boolean;
};

export type ProjectedExpensePayload = {
  name: string;
  link: string;
  price: number;
  quantity: number;
  purchased?: boolean;
};

export type ToastHandler = (message: string, type?: "success" | "error") => void;

export const WALLET_OPTIONS: { value: WalletType; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "gcash", label: "GCash" },
  { value: "maya", label: "Maya" },
  { value: "bank", label: "Bank" },
];

export const PERSONAL_EXPENSE_CATEGORIES = [
  "Food & Drinks",
  "Transportation",
  "School & Printing",
  "Mobile Load/Data",
  "Personal",
  "Subscriptions",
  "Other",
];

export const CONTRIBUTION_CATEGORIES = [
  "Weekly Contribution",
  "Initial Pool",
  "Milestone Top-Up",
  "Reimbursement",
  "Other Contribution",
];

export const EXPENSE_CATEGORIES = [
  "Hardware & Components",
  "PCB & Fabrication",
  "Software & Hosting",
  "Shipping & Delivery",
  "Printing & Documentation",
  "Testing & Tools",
  "General Expense",
];

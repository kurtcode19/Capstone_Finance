export type AuthUser = {
  id: number;
  email: string;
};

export type Member = {
  id: number;
  name: string;
};

export type Transaction = {
  id: number;
  member_id: number | null;
  member_name: string | null;
  type: "contribution" | "expense";
  amount: number;
  category: string;
  date: string;
  description: string;
  created_by_email: string | null;
};

export type NewTransactionPayload = {
  type: "contribution" | "expense";
  amount: number;
  member_id: number | null;
  category: string;
  date: string;
  description: string;
};

export type Stats = {
  totalContributions: number;
  totalExpenses: number;
  balance: number;
  memberStats: { name: string; total_contribution: number }[];
  dailyTrend: { date: string; amount: number }[];
  weeklyTrend: { week: string; amount: number }[];
  monthlyTrend: { month: string; amount: number }[];
  memberDailyStats: Record<string, string | number>[];
  monthlyGoal: number;
};

export type ProjectedExpense = {
  id: number;
  name: string;
  link: string;
  price: number;
};

export type ToastHandler = (message: string, type?: "success" | "error") => void;

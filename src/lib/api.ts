import type {
  AuthUser,
  Member,
  ProjectedExpense,
  ProjectedExpensePayload,
  Stats,
  Transaction,
  TransactionPayload,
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
  // Auth
  me: () => request<{ user: AuthUser | null }>("/api/auth/me"),
  login: (email: string, password: string) =>
    request<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string) =>
    request<{ user: AuthUser }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () =>
    request<{ success: boolean }>("/api/auth/logout", { method: "POST" }),

  // Members
  getMembers: () => request<Member[]>("/api/members"),
  addMember: (name: string) =>
    request<Member>("/api/members", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  updateMember: (id: number, name: string) =>
    request<Member>(`/api/members/${id}`, {
      method: "PUT",
      body: JSON.stringify({ name }),
    }),
  deleteMember: (id: number) =>
    request<{ success: boolean }>(`/api/members/${id}`, { method: "DELETE" }),

  // Transactions
  getTransactions: () => request<Transaction[]>("/api/transactions"),
  addTransaction: (payload: TransactionPayload) =>
    request<Transaction>("/api/transactions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTransaction: (id: number, payload: TransactionPayload) =>
    request<Transaction>(`/api/transactions/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteTransaction: (id: number) =>
    request<{ success: boolean }>(`/api/transactions/${id}`, {
      method: "DELETE",
    }),

  // Projected Expenses
  getProjectedExpenses: () =>
    request<ProjectedExpense[]>("/api/projected-expenses"),
  addProjectedExpense: (payload: ProjectedExpensePayload) =>
    request<ProjectedExpense>("/api/projected-expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProjectedExpense: (id: number, payload: ProjectedExpensePayload) =>
    request<ProjectedExpense>(`/api/projected-expenses/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  markProjectedExpensePurchased: (id: number, recordAsExpense: boolean) =>
    request<{ success: boolean }>(`/api/projected-expenses/${id}/purchase`, {
      method: "POST",
      body: JSON.stringify({ recordAsExpense }),
    }),
  deleteProjectedExpense: (id: number) =>
    request<{ success: boolean }>(`/api/projected-expenses/${id}`, {
      method: "DELETE",
    }),

  // Stats & Settings
  getStats: () => request<Stats>("/api/stats"),
  updateMonthlyGoal: (monthlyGoal: number) =>
    request<{ monthlyGoal: number }>("/api/settings/monthly-goal", {
      method: "PUT",
      body: JSON.stringify({ monthlyGoal }),
    }),
};

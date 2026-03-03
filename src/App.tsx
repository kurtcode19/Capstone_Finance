import React, { useState, useEffect } from "react";
import { 
  LayoutDashboard, 
  PlusCircle, 
  History, 
  Users, 
  TrendingUp, 
  TrendingDown, 
  Wallet,
  Loader2,
  Trash2,
  LogOut,
  User,
  LogIn
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
} from "recharts";
import { format } from "date-fns";
import { createClient, User as SupabaseUser } from "@supabase/supabase-js";

// Initialize Supabase client for Auth
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

// Only create client if URL is valid to prevent white page crash
const supabase = supabaseUrl && supabaseUrl.startsWith('http') 
  ? createClient(supabaseUrl, supabaseAnonKey) 
  : null;

type Member = {
  id: number;
  name: string;
};

type Transaction = {
  id: number;
  member_id: number | null;
  member_name: string | null;
  type: 'contribution' | 'expense';
  amount: number;
  category: string;
  date: string;
  description: string;
  created_by_email: string | null;
};

type Stats = {
  totalContributions: number;
  totalExpenses: number;
  balance: number;
  memberStats: { name: string; total_contribution: number }[];
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions' | 'members'>('dashboard');
  const [members, setMembers] = useState<Member[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isConfigured, setIsConfigured] = useState(true);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (!supabase) {
      setIsConfigured(false);
      setAuthLoading(false);
      return;
    }

    // Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchData = async () => {
    if (!user) return;
    try {
      const [membersRes, transactionsRes, statsRes] = await Promise.all([
        fetch('/api/members'),
        fetch('/api/transactions'),
        fetch('/api/stats')
      ]);
      
      const [membersData, transactionsData, statsData] = await Promise.all([
        membersRes.json(),
        transactionsRes.json(),
        statsRes.json()
      ]);

      // Check if any response indicates missing configuration
      if (membersData.error?.includes("SUPABASE_URL") || statsData.error?.includes("SUPABASE_URL")) {
        setIsConfigured(false);
        return;
      }

      setIsConfigured(true);

      if (Array.isArray(membersData)) {
        setMembers(membersData);
      }
      if (Array.isArray(transactionsData)) {
        setTransactions(transactionsData);
      }
      if (statsData && !statsData.error) {
        setStats(statsData);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const addTransaction = async (data: any) => {
    await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, created_by_email: user?.email })
    });
    fetchData();
  };

  const deleteTransaction = async (id: number) => {
    try {
      const res = await fetch(`/api/transactions/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete transaction');
      await fetchData();
      showToast('Transaction deleted successfully');
    } catch (error) {
      console.error("Error deleting transaction:", error);
      showToast('Failed to delete transaction', 'error');
    }
  };

  const addMember = async (name: string) => {
    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      if (res.ok) {
        await fetchData();
        showToast('Member added successfully');
      } else {
        showToast('Failed to add member', 'error');
      }
    } catch (error) {
      showToast('Error adding member', 'error');
    }
  };

  const deleteMember = async (id: number) => {
    try {
      const res = await fetch(`/api/members/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete member');
      await fetchData();
      showToast('Member deleted successfully');
    } catch (error) {
      console.error("Error deleting member:", error);
      showToast('Failed to delete member', 'error');
    }
  };

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
      showToast('Logged out successfully');
    }
  };

  if (authLoading || (user && loading)) {
    return (
      <div className="flex h-screen items-center justify-center bg-stone-50">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4">
        <div className="max-w-md w-full rounded-2xl border border-stone-200 bg-white p-8 shadow-sm text-center">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
            <Wallet className="h-8 w-8 text-emerald-600" />
          </div>
          <h2 className="mb-2 text-2xl font-bold text-stone-900">Setup Required</h2>
          <p className="mb-8 text-stone-500">
            Please add your <code className="bg-stone-100 px-1 rounded">VITE_SUPABASE_URL</code> and <code className="bg-stone-100 px-1 rounded">VITE_SUPABASE_ANON_KEY</code> to the environment variables to start tracking your finances.
          </p>
          <div className="space-y-4">
            <div className="text-left text-sm">
              <p className="font-semibold text-stone-700 mb-1">How to fix:</p>
              <ol className="list-decimal list-inside space-y-2 text-stone-500">
                <li>Go to your Supabase Dashboard</li>
                <li>Copy Project URL and Anon Key</li>
                <li>Add them to the <strong>Secrets</strong> panel in AI Studio with <code className="bg-stone-100 px-1 rounded">VITE_</code> prefix</li>
                <li>The app will refresh automatically</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onToast={showToast} />;
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans">
      {/* Sidebar / Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-stone-200 bg-white px-6 py-3 md:top-0 md:bottom-auto md:border-b md:border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="hidden items-center gap-4 md:flex">
            <div className="flex items-center gap-2">
              <Wallet className="h-6 w-6 text-emerald-600" />
              <span className="text-xl font-bold tracking-tight">CapstoneFinance</span>
            </div>
            <div className="h-6 w-px bg-stone-200"></div>
            <div className="flex items-center gap-2 text-sm text-stone-500">
              <User className="h-4 w-4" />
              <span className="max-w-[150px] truncate">{user.email}</span>
              <button 
                onClick={handleLogout}
                className="ml-2 rounded-lg p-1 hover:bg-stone-100 hover:text-rose-600 transition-colors"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
          
          <div className="flex w-full justify-around gap-8 md:w-auto md:justify-end">
            <NavButton 
              active={activeTab === 'dashboard'} 
              onClick={() => setActiveTab('dashboard')}
              icon={<LayoutDashboard className="h-5 w-5" />}
              label="Dashboard"
            />
            <NavButton 
              active={activeTab === 'members'} 
              onClick={() => setActiveTab('members')}
              icon={<Users className="h-5 w-5" />}
              label="Members & Contributions"
            />
            <NavButton 
              active={activeTab === 'transactions'} 
              onClick={() => setActiveTab('transactions')}
              icon={<History className="h-5 w-5" />}
              label="All Transactions"
            />
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-4 pt-8 pb-24 md:pt-24 md:pb-8">
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 50 }}
              className={`fixed bottom-20 right-4 z-[100] rounded-xl px-6 py-3 font-medium text-white shadow-lg md:bottom-8 ${
                toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
              }`}
            >
              {toast.message}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              {/* Stats Grid */}
              <div className="grid gap-6 sm:grid-cols-3">
                <StatCard 
                  title="Total Balance" 
                  value={stats?.balance || 0} 
                  icon={<Wallet className="h-6 w-6" />}
                  color="bg-emerald-50 text-emerald-700"
                />
                <StatCard 
                  title="Contributions" 
                  value={stats?.totalContributions || 0} 
                  icon={<TrendingUp className="h-6 w-6" />}
                  color="bg-blue-50 text-blue-700"
                />
                <StatCard 
                  title="Expenses" 
                  value={stats?.totalExpenses || 0} 
                  icon={<TrendingDown className="h-6 w-6" />}
                  color="bg-rose-50 text-rose-700"
                />
              </div>

              <div className="grid gap-8 lg:grid-cols-2">
                {/* Contribution Chart */}
                <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-6 text-lg font-semibold">Member Contributions</h3>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats?.memberStats}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} />
                        <YAxis axisLine={false} tickLine={false} />
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                        />
                        <Bar dataKey="total_contribution" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Quick Add Form */}
                <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-6 text-lg font-semibold">Quick Add Transaction</h3>
                  <TransactionForm members={members} onSubmit={addTransaction} />
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'transactions' && (
            <motion.div
              key="transactions"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold tracking-tight">Transaction History</h2>
              </div>
              <TransactionList transactions={transactions} onDelete={deleteTransaction} />
            </motion.div>
          )}

          {activeTab === 'members' && (
            <motion.div
              key="members"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div className="flex flex-col gap-2">
                <h2 className="text-3xl font-bold tracking-tight text-stone-900">Members & Contributions</h2>
                <p className="text-stone-500">Manage group members and track their individual contribution history.</p>
              </div>
              
              <MemberManagement 
                members={members} 
                onAdd={addMember} 
                onDelete={deleteMember} 
                stats={stats?.memberStats || []} 
                transactions={transactions.filter(t => t.type === 'contribution')}
                onDeleteTransaction={deleteTransaction}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function AuthScreen({ onToast }: { onToast: (m: string, t?: 'success' | 'error') => void }) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      onToast('Supabase not configured', 'error');
      return;
    }
    setLoading(true);
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onToast('Welcome back!');
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        onToast('Signup successful! Please check your email.');
      }
    } catch (err: any) {
      onToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full rounded-3xl border border-stone-200 bg-white p-8 shadow-xl"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-200">
            <Wallet className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-bold text-stone-900">CapstoneFinance</h1>
          <p className="text-stone-500 mt-2">{isLogin ? 'Sign in to manage your group' : 'Create an account for your group'}</p>
        </div>

        <form onSubmit={handleAuth} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wider text-stone-500">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-4 py-3 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="name@example.com"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wider text-stone-500">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-4 py-3 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              placeholder="••••••••"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 py-4 font-semibold text-white transition-all hover:bg-stone-800 active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (isLogin ? <LogIn className="h-5 w-5" /> : <User className="h-5 w-5" />)}
            {isLogin ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button 
            onClick={() => setIsLogin(!isLogin)}
            className="text-sm font-medium text-emerald-600 hover:text-emerald-700"
          >
            {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-col items-center gap-1 transition-colors md:flex-row md:gap-2 md:rounded-lg md:px-4 md:py-2 ${
        active 
          ? 'text-emerald-600 md:bg-emerald-50' 
          : 'text-stone-500 hover:text-stone-900 md:hover:bg-stone-100'
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium md:text-sm">{label}</span>
    </button>
  );
}

function StatCard({ title, value, icon, color }: { title: string; value: number; icon: React.ReactNode; color: string }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition-transform hover:scale-[1.02]">
      <div className="flex items-center gap-4">
        <div className={`rounded-xl p-3 ${color}`}>
          {icon}
        </div>
        <div>
          <p className="text-sm font-medium text-stone-500">{title}</p>
          <p className="text-2xl font-bold tracking-tight">
            ₱{value.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>
    </div>
  );
}

function TransactionForm({ members, onSubmit }: { members: Member[]; onSubmit: (data: any) => void }) {
  const [type, setType] = useState<'contribution' | 'expense'>('contribution');
  const [amount, setAmount] = useState('');
  const [memberId, setMemberId] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || (type === 'contribution' && !memberId)) return;
    
    onSubmit({
      type,
      amount: parseFloat(amount),
      member_id: type === 'contribution' ? parseInt(memberId) : null,
      category: category || (type === 'contribution' ? 'Weekly Contribution' : 'General Expense'),
      date,
      description
    });

    setAmount('');
    setMemberId('');
    setCategory('');
    setDescription('');
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setType('contribution')}
          className={`flex-1 rounded-lg py-2 text-sm font-medium transition-all ${
            type === 'contribution' ? 'bg-emerald-600 text-white shadow-md' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
          }`}
        >
          Contribution
        </button>
        <button
          type="button"
          onClick={() => setType('expense')}
          className={`flex-1 rounded-lg py-2 text-sm font-medium transition-all ${
            type === 'expense' ? 'bg-rose-600 text-white shadow-md' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
          }`}
        >
          Expense
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-xs font-semibold uppercase tracking-wider text-stone-500">Amount</label>
          <input
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-xl border border-stone-200 px-4 py-2 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            required
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold uppercase tracking-wider text-stone-500">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-4 py-2 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            required
          />
        </div>
      </div>

      {type === 'contribution' && (
        <div className="space-y-1">
          <label className="text-xs font-semibold uppercase tracking-wider text-stone-500">Member</label>
          <select
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-4 py-2 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            required
          >
            <option value="">Select Member</option>
            {members.map(m => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wider text-stone-500">Category / Description</label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Weekly Contribution Week 5, Printing costs..."
          className="w-full rounded-xl border border-stone-200 px-4 py-2 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
      </div>

      <button
        type="submit"
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 py-3 font-semibold text-white transition-all hover:bg-stone-800 active:scale-[0.98]"
      >
        <PlusCircle className="h-5 w-5" />
        Add Transaction
      </button>
    </form>
  );
}

function TransactionList({ transactions, onDelete }: { transactions: Transaction[]; onDelete: (id: number) => void }) {
  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 py-12 text-stone-500">
        <History className="mb-2 h-12 w-12 opacity-20" />
        <p>No transactions yet</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-stone-500">
            <tr>
              <th className="px-6 py-4">Date</th>
              <th className="px-6 py-4">Type</th>
              <th className="px-6 py-4">Member / Description</th>
              <th className="px-6 py-4 text-right">Amount</th>
              <th className="px-6 py-4 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {transactions.map((t) => (
              <tr key={t.id} className="group hover:bg-stone-50/50">
                <td className="whitespace-nowrap px-6 py-4 text-sm text-stone-600">
                  {format(new Date(t.date), 'MMM dd, yyyy')}
                </td>
                <td className="px-6 py-4">
                  <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${
                    t.type === 'contribution' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                  }`}>
                    {t.type}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <div className="text-sm font-medium text-stone-900">
                    {t.member_name || 'Group Expense'}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-stone-500">
                    <span>{t.description || t.category}</span>
                    {t.created_by_email && (
                      <>
                        <span className="h-1 w-1 rounded-full bg-stone-300"></span>
                        <span className="italic">by {t.created_by_email.split('@')[0]}</span>
                      </>
                    )}
                  </div>
                </td>
                <td className={`whitespace-nowrap px-6 py-4 text-right text-sm font-bold ${
                  t.type === 'contribution' ? 'text-emerald-600' : 'text-rose-600'
                }`}>
                  {t.type === 'contribution' ? '+' : '-'}₱{t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </td>
                <td className="px-6 py-4 text-center">
                  <button 
                    onClick={() => {
                      console.log("Delete transaction clicked:", t.id);
                      onDelete(t.id);
                    }}
                    className="rounded-lg p-2 text-stone-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MemberManagement({ 
  members, 
  onAdd, 
  onDelete, 
  stats,
  transactions,
  onDeleteTransaction
}: { 
  members: Member[]; 
  onAdd: (name: string) => void; 
  onDelete: (id: number) => void; 
  stats: { name: string; total_contribution: number }[];
  transactions: Transaction[];
  onDeleteTransaction: (id: number) => void;
}) {
  const [newName, setNewName] = useState('');
  const [filterMember, setFilterMember] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const filteredTransactions = transactions
    .filter(t => filterMember === 'all' || t.member_id?.toString() === filterMember)
    .sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim()) {
      onAdd(newName.trim());
      setNewName('');
    }
  };

  return (
    <div className="space-y-10">
      {/* Top Section: Summary & Add Member */}
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h3 className="mb-4 text-lg font-semibold flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-emerald-600" />
              Add New Member
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Enter member name"
                className="w-full rounded-xl border border-stone-200 px-4 py-2 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                required
              />
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-700 transition-all active:scale-[0.98]"
              >
                Add Member
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
            <div className="bg-stone-50 px-6 py-4 border-b border-stone-100">
              <h3 className="font-semibold text-stone-800">Member Summary</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-stone-50/50 text-[10px] font-bold uppercase tracking-widest text-stone-400">
                  <tr>
                    <th className="px-6 py-3">Member Name</th>
                    <th className="px-6 py-3 text-right">Total Contributed</th>
                    <th className="px-6 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {members.map((m) => {
                    const memberStat = stats.find(s => s.name === m.name);
                    return (
                      <tr key={m.id} className="hover:bg-stone-50/30 transition-colors">
                        <td className="px-6 py-4 font-medium text-stone-900">{m.name}</td>
                        <td className="px-6 py-4 text-right font-bold text-emerald-600">
                          ₱{(memberStat?.total_contribution || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <button 
                            onClick={() => {
                              if (window.confirm(`Are you sure you want to delete ${m.name}? This will unassign their transactions.`)) {
                                onDelete(m.id);
                              }
                            }}
                            className="rounded-lg p-2 text-stone-300 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Section: Detailed Contributions Table */}
      <div className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-xl font-bold text-stone-800">Detailed Contribution Ledger</h3>
          
          <div className="flex flex-wrap items-center gap-3">
            <select 
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">All Members</option>
              {members.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>

            <button 
              onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm hover:bg-stone-50"
            >
              {sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}
            </button>

            <div className="text-sm text-stone-500 font-medium">
              Records: {filteredTransactions.length}
            </div>
          </div>
        </div>
        
        <div className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-stone-900 text-[10px] font-bold uppercase tracking-widest text-stone-400">
                <tr>
                  <th className="px-6 py-4 text-stone-200">Date</th>
                  <th className="px-6 py-4 text-stone-200">Member</th>
                  <th className="px-6 py-4 text-stone-200">Description</th>
                  <th className="px-6 py-4 text-right text-stone-200">Amount</th>
                  <th className="px-6 py-4 text-center text-stone-200">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-stone-400 italic">
                      No contribution records found.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-stone-50/50 transition-colors">
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {format(new Date(t.date), 'MMM dd, yyyy')}
                      </td>
                      <td className="px-6 py-4 font-semibold text-stone-900">
                        {t.member_name || 'Unknown'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-stone-500">{t.description || 'Weekly Contribution'}</div>
                        {t.created_by_email && (
                          <div className="text-[10px] italic text-stone-400">Added by {t.created_by_email.split('@')[0]}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right font-bold text-emerald-600">
                        ₱{t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button 
                          onClick={() => {
                            if (window.confirm('Delete this contribution record?')) {
                              onDeleteTransaction(t.id);
                            }
                          }}
                          className="rounded-lg p-2 text-stone-300 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

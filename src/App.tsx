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
  LogIn,
  ExternalLink,
  Calculator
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
  AreaChart,
  Area,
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
  dailyTrend: { date: string; amount: number }[];
  weeklyTrend: { week: string; amount: number }[];
  monthlyTrend: { month: string; amount: number }[];
  memberDailyStats: any[];
  monthlyGoal: number;
};

type ProjectedExpense = {
  id: string;
  name: string;
  link: string;
  price: number;
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions' | 'members' | 'budget'>('dashboard');
  const [members, setMembers] = useState<Member[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [timeframe, setTimeframe] = useState<'day' | 'week' | 'month'>('week');
  const [memberView, setMemberView] = useState<'total' | 'daily'>('total');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isConfigured, setIsConfigured] = useState(true);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [projectedExpenses, setProjectedExpenses] = useState<ProjectedExpense[]>([]);

  useEffect(() => {
    document.title = "Capstone Finance";
  }, []);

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
      const [membersRes, transactionsRes, statsRes, projectedRes] = await Promise.all([
        fetch('/api/members'),
        fetch('/api/transactions'),
        fetch('/api/stats'),
        fetch('/api/projected-expenses')
      ]);
      
      const [membersData, transactionsData, statsData, projectedData] = await Promise.all([
        membersRes.json(),
        transactionsRes.json(),
        statsRes.json(),
        projectedRes.json()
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
      if (Array.isArray(projectedData)) {
        setProjectedExpenses(projectedData);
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

  const addProjectedExpense = async (data: Omit<ProjectedExpense, 'id'>) => {
    try {
      const res = await fetch('/api/projected-expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (res.ok) {
        await fetchData();
        showToast('Component added successfully');
      } else {
        const errorData = await res.json();
        showToast(errorData.error || 'Failed to add component', 'error');
      }
    } catch (error) {
      showToast('Error adding component', 'error');
    }
  };

  const deleteProjectedExpense = async (id: string) => {
    try {
      const res = await fetch(`/api/projected-expenses/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchData();
        showToast('Component deleted successfully');
      } else {
        const errorData = await res.json();
        showToast(errorData.error || 'Failed to delete component', 'error');
      }
    } catch (error) {
      showToast('Error deleting component', 'error');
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
    <div className="min-h-screen bg-[#F5F5F3] text-stone-900 font-sans data-grid">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/70 backdrop-blur-xl border-b border-stone-200/60">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900 text-white shadow-lg shadow-stone-200">
                <Wallet className="h-5 w-5" />
              </div>
              <span className="text-lg font-bold tracking-[-0.03em] text-stone-900">Capstone<span className="text-brand-500">Finance</span></span>
            </div>
            
            <div className="hidden h-6 w-px bg-stone-200 md:block"></div>
            
            <div className="hidden items-center gap-1 md:flex">
              <NavButton 
                active={activeTab === 'dashboard'} 
                onClick={() => setActiveTab('dashboard')}
                icon={<LayoutDashboard className="h-4 w-4" />}
                label="Overview"
              />
              <NavButton 
                active={activeTab === 'members'} 
                onClick={() => setActiveTab('members')}
                icon={<Users className="h-4 w-4" />}
                label="Members"
              />
              <NavButton 
                active={activeTab === 'transactions'} 
                onClick={() => setActiveTab('transactions')}
                icon={<History className="h-4 w-4" />}
                label="Ledger"
              />
              <NavButton 
                active={activeTab === 'budget'} 
                onClick={() => setActiveTab('budget')}
                icon={<Calculator className="h-4 w-4" />}
                label="Budgeting"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2.5 rounded-full bg-stone-100/80 px-4 py-1.5 md:flex">
              <div className="h-2 w-2 rounded-full bg-brand-500 animate-pulse"></div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">{user.email.split('@')[0]}</span>
            </div>
            <button 
              onClick={handleLogout}
              className="group flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white transition-all hover:border-rose-200 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4 text-stone-400 transition-colors group-hover:text-rose-500" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Nav */}
      <nav className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 md:hidden">
        <div className="flex items-center gap-2 rounded-full border border-white/20 bg-stone-900/90 p-2 backdrop-blur-xl shadow-2xl">
          <MobileNavButton 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')}
            icon={<LayoutDashboard className="h-5 w-5" />}
          />
          <MobileNavButton 
            active={activeTab === 'members'} 
            onClick={() => setActiveTab('members')}
            icon={<Users className="h-5 w-5" />}
          />
          <MobileNavButton 
            active={activeTab === 'transactions'} 
            onClick={() => setActiveTab('transactions')}
            icon={<History className="h-5 w-5" />}
          />
          <MobileNavButton 
            active={activeTab === 'budget'} 
            onClick={() => setActiveTab('budget')}
            icon={<Calculator className="h-5 w-5" />}
          />
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-6 pt-28 pb-32">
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
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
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
                <motion.div 
                  whileHover={{ y: -4 }}
                  className="glass-card rounded-[2rem] p-6 transition-all duration-300"
                >
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">Goal Progress</p>
                    <div className="rounded-xl bg-brand-50 p-2 text-brand-600">
                      <TrendingUp className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="flex items-end justify-between mb-2">
                    <span className="font-mono text-2xl font-medium tracking-tight text-stone-900">
                      {Math.round(((stats?.totalContributions || 0) / (stats?.monthlyGoal || 1)) * 100)}%
                    </span>
                    <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">₱{(stats?.monthlyGoal || 0).toLocaleString()}</span>
                  </div>
                  <div className="h-1.5 w-full bg-stone-100 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, ((stats?.totalContributions || 0) / (stats?.monthlyGoal || 1)) * 100)}%` }}
                      transition={{ duration: 1.5, ease: "circOut" }}
                      className="h-full bg-brand-500 rounded-full"
                    />
                  </div>
                </motion.div>
              </div>

              <div className="grid gap-8 lg:grid-cols-2">
                {/* Member Contribution Chart */}
                <div className="glass-card rounded-[2rem] p-8">
                  <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
                    <div>
                      <h3 className="text-lg font-bold tracking-tight text-stone-900">Member Contributions</h3>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mt-1">Breakdown by member</p>
                    </div>
                    <SegmentedControl 
                      options={[
                        { value: 'total', label: 'Total' },
                        { value: 'daily', label: 'Daily' }
                      ]}
                      value={memberView}
                      onChange={setMemberView}
                    />
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={memberView === 'total' ? stats?.memberStats : stats?.memberDailyStats}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f4" />
                        <XAxis 
                          dataKey={memberView === 'total' ? 'name' : 'date'} 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#a8a29e', fontSize: 10, fontWeight: 600 }}
                          dy={10}
                        />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#a8a29e', fontSize: 10, fontWeight: 600 }}
                          tickFormatter={(value) => `₱${value >= 1000 ? (value/1000).toFixed(1) + 'k' : value}`}
                        />
                        <Tooltip 
                          cursor={{ fill: '#f5f5f4', radius: 8 }}
                          contentStyle={{ 
                            borderRadius: '20px', 
                            border: 'none', 
                            boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)',
                            padding: '12px 16px'
                          }}
                          itemStyle={{ fontWeight: 700, fontSize: '12px' }}
                          labelStyle={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#a8a29e', marginBottom: '4px' }}
                        />
                        {memberView === 'total' ? (
                          <Bar dataKey="total_contribution" fill="#10b981" radius={[8, 8, 8, 8]} barSize={32} />
                        ) : (
                          members.map((m, idx) => (
                            <Bar 
                              key={m.id} 
                              dataKey={m.name} 
                              stackId="a" 
                              fill={['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'][idx % 5]} 
                              radius={idx === members.length - 1 ? [8, 8, 0, 0] : [0, 0, 0, 0]}
                              barSize={32}
                            />
                          ))
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Growth Trend Chart */}
                <div className="glass-card rounded-[2rem] p-8">
                  <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
                    <div>
                      <h3 className="text-lg font-bold tracking-tight text-stone-900">Growth Trend</h3>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mt-1">Contribution flow</p>
                    </div>
                    <SegmentedControl 
                      options={[
                        { value: 'day', label: 'Day' },
                        { value: 'week', label: 'Week' },
                        { value: 'month', label: 'Month' }
                      ]}
                      value={timeframe}
                      onChange={setTimeframe}
                    />
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={
                        timeframe === 'day' ? stats?.dailyTrend :
                        timeframe === 'week' ? stats?.weeklyTrend :
                        stats?.monthlyTrend
                      }>
                        <defs>
                          <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15}/>
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f4" />
                        <XAxis 
                          dataKey={timeframe === 'day' ? 'date' : timeframe === 'week' ? 'week' : 'month'} 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#a8a29e', fontSize: 10, fontWeight: 600 }}
                          dy={10}
                        />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#a8a29e', fontSize: 10, fontWeight: 600 }}
                          tickFormatter={(value) => `₱${value >= 1000 ? (value/1000).toFixed(1) + 'k' : value}`}
                        />
                        <Tooltip 
                          contentStyle={{ 
                            borderRadius: '20px', 
                            border: 'none', 
                            boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)',
                            padding: '12px 16px'
                          }}
                          itemStyle={{ fontWeight: 700, fontSize: '12px' }}
                          labelStyle={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#a8a29e', marginBottom: '4px' }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="amount" 
                          stroke="#3b82f6" 
                          strokeWidth={4}
                          fillOpacity={1} 
                          fill="url(#colorAmount)" 
                          animationDuration={2000}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="grid gap-8 lg:grid-cols-2">
                {/* Quick Add Form */}
                <div className="glass-card rounded-[2rem] p-8">
                  <h3 className="mb-8 text-lg font-bold tracking-tight text-stone-900">Quick Add Transaction</h3>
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
              className="space-y-8"
            >
              <div className="flex flex-col gap-2">
                <h2 className="text-3xl font-bold tracking-tight text-stone-900">Transaction History</h2>
                <p className="text-stone-500">A detailed log of all contributions and expenses.</p>
              </div>
              <div className="glass-card rounded-[2rem] p-8">
                <TransactionList transactions={transactions} onDelete={deleteTransaction} />
              </div>
            </motion.div>
          )}

          {activeTab === 'members' && (
            <motion.div
              key="members"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-10"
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

          {activeTab === 'budget' && (
            <motion.div
              key="budget"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-10"
            >
              <div className="flex flex-col gap-2">
                <h2 className="text-3xl font-bold tracking-tight text-stone-900">Projected Expenses</h2>
                <p className="text-stone-500">Plan your project costs by listing components, links, and prices.</p>
              </div>
              
              <ProjectedExpenses 
                expenses={projectedExpenses} 
                onAdd={addProjectedExpense}
                onDelete={deleteProjectedExpense}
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
    <div className="flex min-h-screen items-center justify-center bg-[#F5F5F3] p-6 data-grid">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "circOut" }}
        className="glass-card w-full max-w-md overflow-hidden rounded-[2.5rem] p-10"
      >
        <div className="mb-10 text-center">
          <motion.div 
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-[2rem] bg-stone-900 text-white shadow-2xl shadow-stone-200"
          >
            <Wallet className="h-10 w-10" />
          </motion.div>
          <h1 className="text-4xl font-bold tracking-[-0.04em] text-stone-900">Capstone<span className="text-brand-500">Finance</span></h1>
          <p className="mt-3 text-sm font-medium text-stone-400">
            {isLogin ? 'Welcome back to your dashboard' : 'Start managing your group finances'}
          </p>
        </div>

        <form onSubmit={handleAuth} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-stone-200/60 bg-white/50 px-5 py-4 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
              placeholder="name@example.com"
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-stone-200/60 bg-white/50 px-5 py-4 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
              placeholder="••••••••"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="group relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-2xl bg-stone-900 py-4.5 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (isLogin ? <LogIn className="h-5 w-5" /> : <User className="h-5 w-5" />)}
            <span>{isLogin ? 'Sign In' : 'Create Account'}</span>
            <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
          </button>
        </form>

        <div className="mt-8 text-center">
          <button 
            onClick={() => setIsLogin(!isLogin)}
            className="text-xs font-bold uppercase tracking-widest text-brand-600 transition-colors hover:text-brand-700"
          >
            {isLogin ? "Need an account? Sign up" : "Already registered? Sign in"}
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
      className={`relative flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all duration-300 ${
        active ? 'text-stone-900' : 'text-stone-400 hover:text-stone-600'
      }`}
    >
      {icon}
      <span>{label}</span>
      {active && (
        <motion.div 
          layoutId="nav-pill"
          className="absolute inset-0 -z-10 rounded-full bg-stone-100"
          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
        />
      )}
    </button>
  );
}

function MobileNavButton({ active, onClick, icon }: { active: boolean; onClick: () => void; icon: React.ReactNode }) {
  return (
    <button 
      onClick={onClick}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition-all duration-300 ${
        active ? 'bg-white text-stone-900' : 'text-stone-400 hover:text-white'
      }`}
    >
      {icon}
    </button>
  );
}

function SegmentedControl({ 
  options, 
  value, 
  onChange 
}: { 
  options: { value: string; label: string }[]; 
  value: string; 
  onChange: (v: any) => void 
}) {
  return (
    <div className="flex p-1 bg-stone-100/80 rounded-xl">
      {options.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all ${
            value === opt.value 
              ? 'bg-white text-stone-900 shadow-sm' 
              : 'text-stone-400 hover:text-stone-600'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function StatCard({ title, value, icon, color }: { title: string; value: number; icon: React.ReactNode; color: string }) {
  return (
    <motion.div 
      whileHover={{ y: -4 }}
      className="glass-card group rounded-[2rem] p-6 transition-all duration-300"
    >
      <div className="flex items-start justify-between">
        <div className={`rounded-2xl p-3 transition-colors duration-300 ${color}`}>
          {icon}
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">{title}</p>
          <p className="font-mono text-2xl font-medium tracking-tight text-stone-900 mt-1">
            ₱{value.toLocaleString(undefined, { minimumFractionDigits: 0 })}
          </p>
        </div>
      </div>
      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-stone-100">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: '100%' }}
          transition={{ duration: 1.5, ease: "circOut" }}
          className={`h-full opacity-20 ${color.split(' ')[1]}`}
        />
      </div>
    </motion.div>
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
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex gap-2 rounded-2xl bg-stone-100 p-1">
        <button
          type="button"
          onClick={() => setType('contribution')}
          className={`flex-1 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all duration-300 ${
            type === 'contribution' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-400 hover:text-stone-600'
          }`}
        >
          Contribution
        </button>
        <button
          type="button"
          onClick={() => setType('expense')}
          className={`flex-1 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all duration-300 ${
            type === 'expense' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-400 hover:text-stone-600'
          }`}
        >
          Expense
        </button>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Amount</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 font-medium text-stone-400">₱</span>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 pl-8 pr-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
            required
          />
        </div>
      </div>

      {type === 'contribution' && (
        <div className="space-y-2">
          <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Member</label>
          <select
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
            required
          >
            <option value="">Select Member</option>
            {members.map(m => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-2">
        <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Description</label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Weekly Contribution Week 5..."
          className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
        />
      </div>

      <button
        type="submit"
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 py-4 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98]"
      >
        <PlusCircle className="h-5 w-5" />
        Record Transaction
      </button>
    </form>
  );
}

function TransactionList({ transactions, onDelete }: { transactions: Transaction[]; onDelete: (id: number) => void }) {
  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-stone-200 py-20 text-stone-400">
        <History className="mb-4 h-12 w-12 opacity-20" />
        <p className="text-sm font-medium">No transactions recorded yet</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-stone-100">
            <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Date</th>
            <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Description</th>
            <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Member</th>
            <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Amount</th>
            <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-50">
          <AnimatePresence mode="popLayout">
            {transactions.map((t) => (
              <motion.tr
                key={t.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, x: -20 }}
                className="group transition-colors hover:bg-stone-50/50"
              >
                <td className="py-5">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-stone-900">{format(new Date(t.date), 'MMM dd, yyyy')}</span>
                    <span className="text-[10px] font-medium text-stone-400 uppercase tracking-wider">{format(new Date(t.date), 'EEEE')}</span>
                  </div>
                </td>
                <td className="py-5">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-stone-800">{t.description || t.category}</span>
                    <span className="text-[10px] text-stone-400">Added by {t.created_by_email?.split('@')[0] || 'System'}</span>
                  </div>
                </td>
                <td className="py-5">
                  {t.type === 'contribution' ? (
                    <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                      {t.member_name || 'N/A'}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-stone-400 italic">Expense</span>
                  )}
                </td>
                <td className="py-5 text-right">
                  <span className={`text-sm font-bold tabular-nums ${t.type === 'contribution' ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {t.type === 'contribution' ? '+' : '-'}₱{t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </td>
                <td className="py-5 text-right">
                  <button
                    onClick={() => onDelete(t.id)}
                    className="rounded-xl p-2 text-stone-300 transition-all hover:bg-rose-50 hover:text-rose-500 opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </motion.tr>
            ))}
          </AnimatePresence>
        </tbody>
      </table>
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
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <div className="glass-card rounded-[2rem] p-8">
            <h3 className="mb-6 text-lg font-bold tracking-tight text-stone-900">Add New Member</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Full Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter member name..."
                  className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                  required
                />
              </div>
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 py-4 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98]"
              >
                <PlusCircle className="h-5 w-5" />
                Add Member
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="glass-card rounded-[2rem] p-8">
            <h3 className="mb-8 text-lg font-bold tracking-tight text-stone-900">Member Summary</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-stone-100">
                    <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Member Name</th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Total Contributed</th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {members.map((m) => {
                    const memberStat = stats.find(s => s.name === m.name);
                    return (
                      <tr key={m.id} className="group transition-colors hover:bg-stone-50/50">
                        <td className="py-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-sm font-bold text-stone-600">
                              {m.name.charAt(0)}
                            </div>
                            <span className="text-sm font-semibold text-stone-800">{m.name}</span>
                          </div>
                        </td>
                        <td className="py-5 text-right">
                          <span className="text-sm font-bold tabular-nums text-emerald-600">
                            ₱{(memberStat?.total_contribution || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="py-5 text-right">
                          <button 
                            onClick={() => {
                              if (window.confirm(`Are you sure you want to delete ${m.name}? This will unassign their transactions.`)) {
                                onDelete(m.id);
                              }
                            }}
                            className="rounded-xl p-2 text-stone-300 transition-all hover:bg-rose-50 hover:text-rose-500 opacity-0 group-hover:opacity-100"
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

      <div className="glass-card rounded-[2rem] p-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-bold tracking-tight text-stone-900">Detailed Contribution Ledger</h3>
          
          <div className="flex flex-wrap items-center gap-3">
            <select 
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              className="rounded-xl border border-stone-200/60 bg-stone-50/50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-stone-600 focus:border-brand-500 focus:bg-white focus:outline-none"
            >
              <option value="all">All Members</option>
              {members.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>

            <button 
              onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="flex items-center gap-2 rounded-xl border border-stone-200/60 bg-stone-50/50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-stone-600 hover:bg-stone-100"
            >
              {sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-stone-100">
                <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Date</th>
                <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Member</th>
                <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Description</th>
                <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Amount</th>
                <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {filteredTransactions.filter(t => t.type === 'contribution').map((t) => (
                <tr key={t.id} className="group transition-colors hover:bg-stone-50/50">
                  <td className="py-5 text-sm font-medium text-stone-600">{format(new Date(t.date), 'MMM dd, yyyy')}</td>
                  <td className="py-5">
                    <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                      {t.member_name}
                    </span>
                  </td>
                  <td className="py-5 text-sm text-stone-600">{t.description || t.category}</td>
                  <td className="py-5 text-right font-bold tabular-nums text-emerald-600">₱{t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                  <td className="py-5 text-right">
                    <button 
                      onClick={() => onDeleteTransaction(t.id)}
                      className="rounded-xl p-2 text-stone-300 transition-all hover:bg-rose-50 hover:text-rose-500 opacity-0 group-hover:opacity-100"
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
    </div>
  );
}

function ProjectedExpenses({ 
  expenses, 
  onAdd, 
  onDelete 
}: { 
  expenses: ProjectedExpense[]; 
  onAdd: (exp: Omit<ProjectedExpense, 'id'>) => void; 
  onDelete: (id: string) => void; 
}) {
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [price, setPrice] = useState('');

  const total = expenses.reduce((sum, exp) => sum + exp.price, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name && price) {
      onAdd({ name, link, price: parseFloat(price) });
      setName('');
      setLink('');
      setPrice('');
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <div className="glass-card rounded-[2rem] p-8">
            <h3 className="mb-6 text-lg font-bold tracking-tight text-stone-900">Add Component</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Component Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Arduino Uno, GPS Module..."
                  className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Reference Link (Optional)</label>
                <input
                  type="url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">Estimated Price</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-medium text-stone-400">₱</span>
                  <input
                    type="number"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 pl-8 pr-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 py-4 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98]"
              >
                <PlusCircle className="h-5 w-5" />
                Add to List
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="glass-card rounded-[2rem] p-8">
            <div className="mb-8 flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight text-stone-900">Component List</h3>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">Total Projected</p>
                <p className="text-2xl font-bold text-brand-600">₱{total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-stone-100">
                    <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Component</th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Price</th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {expenses.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-20 text-center text-stone-400">
                        <Calculator className="mx-auto mb-4 h-12 w-12 opacity-10" />
                        <p className="text-sm font-medium">No components added yet</p>
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => (
                      <tr key={exp.id} className="group transition-colors hover:bg-stone-50/50">
                        <td className="py-5">
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold text-stone-800">{exp.name}</span>
                            {exp.link && (
                              <a 
                                href={exp.link} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="mt-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand-600 hover:text-brand-700"
                              >
                                <ExternalLink className="h-3 w-3" />
                                View Link
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-5 text-right">
                          <span className="text-sm font-bold tabular-nums text-stone-900">
                            ₱{exp.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="py-5 text-right">
                          <button 
                            onClick={() => onDelete(exp.id)}
                            className="rounded-xl p-2 text-stone-300 transition-all hover:bg-rose-50 hover:text-rose-500 opacity-0 group-hover:opacity-100"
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
    </div>
  );
}

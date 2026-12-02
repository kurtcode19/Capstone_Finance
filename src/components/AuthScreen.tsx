import React, { useState } from "react";
import { Loader2, LogIn, User, Wallet } from "lucide-react";
import { motion } from "motion/react";
import { api } from "../lib/api";
import type { AuthUser, ToastHandler } from "../types";

export function AuthScreen({
  onAuthSuccess,
  onToast,
}: {
  onAuthSuccess: (user: AuthUser) => void;
  onToast: ToastHandler;
}) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        const { user } = await api.login(email, password);
        onToast("Welcome back!");
        onAuthSuccess(user);
      } else {
        const { user } = await api.register(email, password);
        onToast("Account created! Welcome to Capstone Finance.");
        onAuthSuccess(user);
      }
    } catch (err: any) {
      onToast(err.message || "Authentication failed", "error");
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
          <h1 className="text-4xl font-bold tracking-[-0.04em] text-stone-900">
            Capstone<span className="text-brand-500">Finance</span>
          </h1>
          <p className="mt-3 text-sm font-medium text-stone-400">
            {isLogin
              ? "Welcome back to your dashboard"
              : "Start managing your group finances"}
          </p>
        </div>

        <form onSubmit={handleAuth} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-stone-200/60 bg-white/50 px-5 py-4 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
              placeholder="name@example.com"
              autoComplete="email"
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-stone-200/60 bg-white/50 px-5 py-4 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
              placeholder="••••••••"
              minLength={6}
              autoComplete={isLogin ? "current-password" : "new-password"}
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="group relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-2xl bg-stone-900 py-4.5 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : isLogin ? (
              <LogIn className="h-5 w-5" />
            ) : (
              <User className="h-5 w-5" />
            )}
            <span>{isLogin ? "Sign In" : "Create Account"}</span>
            <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
          </button>
        </form>

        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setIsLogin(!isLogin)}
            className="text-xs font-bold uppercase tracking-widest text-brand-600 transition-colors hover:text-brand-700"
          >
            {isLogin
              ? "Need an account? Sign up"
              : "Already registered? Sign in"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

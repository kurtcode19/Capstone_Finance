import React, { useState } from "react";
import { CheckCircle2, Loader2, Wallet } from "lucide-react";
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
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        const { user } = await api.login(email, password);
        onToast("Signed in");
        onAuthSuccess(user);
      } else {
        const { user } = await api.register(email, password, name);
        onToast("Account created");
        onAuthSuccess(user);
      }
    } catch (err: any) {
      onToast(err.message || "Authentication failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="hidden flex-col justify-between bg-slate-950 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
            <Wallet className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight">
            Capstone Finance
          </span>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-4xl font-semibold leading-[1.15] tracking-tight text-white">
            Personal allowance and group project funds, in one hub.
          </h1>
          <p className="text-base leading-relaxed text-slate-400">
            Track your daily safe-to-spend budget across Cash, GCash, Maya, and
            Bank — and settle group project contributions with one click.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-slate-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-500" />
              Daily safe-to-spend limit synced with allowance &amp; group dues
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-500" />
              Multi-group project treasuries with 6-char invite codes
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-500" />
              Atomic cross-ledger transfers from your wallet to any project
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-500">
          Capstone Finance · Student Finance Hub
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col items-center justify-center bg-canvas px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              Capstone Finance
            </span>
          </div>

          <div className="mb-7">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              {isLogin ? "Sign in to your account" : "Create your account"}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {isLogin
                ? "Open your personal wallet and group workspaces."
                : "Start tracking your allowance and shared projects."}
            </p>
          </div>

          <form
            onSubmit={handleAuth}
            className="surface-card space-y-4 rounded-2xl p-6"
          >
            {!isLogin && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  Full name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="field-input"
                  placeholder="e.g. Juan Dela Cruz"
                  autoComplete="name"
                  required
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                Email address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input"
                placeholder="you@university.edu"
                autoComplete="email"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field-input"
                placeholder="Minimum 6 characters"
                minLength={6}
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isLogin ? "Sign in" : "Create account"}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            {isLogin ? "New here? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => setIsLogin(!isLogin)}
              className="font-semibold text-brand-600 hover:text-brand-700"
            >
              {isLogin ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

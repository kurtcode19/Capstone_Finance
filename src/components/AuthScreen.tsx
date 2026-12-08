import React, { useState } from "react";
import { ArrowRight, CheckCircle2, HelpCircle, Loader2, Moon, ShieldCheck, Sparkles, Sun } from "lucide-react";
import { api } from "../lib/api";
import { FinEzLogo, WalletEmblem } from "./icons/BrandBadges";
import type { AuthUser, ToastHandler } from "../types";

export function AuthScreen({
  onAuthSuccess,
  onToast,
  theme,
  onToggleTheme,
  onOpenTutorial,
}: {
  onAuthSuccess: (user: AuthUser) => void;
  onToast: ToastHandler;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onOpenTutorial: () => void;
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
    <div className="grid min-h-screen bg-canvas lg:grid-cols-12">
      {/* Left Brand Showcase (Inspired by Image 2's vibrant cobalt splash + Image 1's tactile card) */}
      <div className="relative hidden overflow-hidden bg-brand-600 p-12 text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7">
        {/* Geometric accents */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-tangerine/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full bg-mint/20 blur-3xl" />
        <div className="pointer-events-none absolute right-14 top-14 h-5 w-5 rotate-12 rounded-sm bg-tangerine" />
        <div className="pointer-events-none absolute bottom-32 right-24 h-3.5 w-3.5 rounded-full bg-butter" />

        <div className="relative z-10 flex items-center gap-3">
          <FinEzLogo size={42} className="shadow-lg" />
          <div>
            <span className="text-xl font-extrabold tracking-tight">FinEz</span>
            <p className="text-[11px] font-medium text-indigo-100/80">
              Student Finance, Simplified
            </p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-xl space-y-8 py-10">
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-white xl:text-5xl">
              Your allowance, custom wallets, and shared funds — made effortless.
            </h1>
            <p className="max-w-md text-base leading-relaxed text-indigo-100/90">
              Pace your daily baon across Cash, GCash, Maya, GoTyme, or any bank
              — and split dorm bills, org dues, trips, or class projects cleanly.
            </p>
          </div>

          {/* Mini Preview Virtual Card */}
          <div className="max-w-sm overflow-hidden rounded-3xl bg-[#161822] shadow-2xl ring-1 ring-white/15">
            <div className="flex items-center justify-between bg-butter px-5 py-3.5 text-[#141625]">
              <div>
                <p className="text-xs font-extrabold">Student Wallet</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <WalletEmblem iconKey="cash" colorKey="emerald" size="sm" />
                  <WalletEmblem iconKey="gcash" colorKey="sky" size="sm" />
                  <WalletEmblem iconKey="maya" colorKey="teal" size="sm" />
                  <WalletEmblem iconKey="gotyme" colorKey="cyan" size="sm" />
                </div>
              </div>
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="flex items-end justify-between px-5 py-4">
              <div>
                <p className="text-xs text-slate-400">Daily safe-to-spend</p>
                <p className="num mt-0.5 text-2xl font-extrabold tracking-tight text-white">
                  ₱325.00
                  <span className="ml-1 text-xs font-medium text-mint">/ day</span>
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-mint/15 px-2.5 py-1 text-[11px] font-semibold text-mint ring-1 ring-inset ring-mint/30">
                <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                Balance synced
              </span>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-indigo-50/90">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-mint" />
              Custom wallets with 1-tap balance sync &amp; smart SMS receipt paste
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-butter" />
              Shared funds for dorms, orgs, barkada trips, and group projects
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-200" />
              Automatic daily safe-to-spend synced with savings &amp; shared dues
            </li>
          </ul>
        </div>

        <p className="relative z-10 text-xs font-medium text-indigo-200/80">
          FinEz · Built for everyday student money
        </p>
      </div>

      {/* Right Auth Panel (Works great as Mobile App Onboarding too) */}
      <div className="relative flex flex-col justify-between bg-canvas px-5 py-8 sm:px-8 lg:col-span-6 lg:justify-center lg:py-12 xl:col-span-5">
        {/* Top-Right Guide + Theme Switcher */}
        <div className="mb-4 flex items-center justify-end gap-2 lg:absolute lg:right-8 lg:top-6 lg:mb-0">
          <button
            type="button"
            onClick={onOpenTutorial}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-xs transition-colors hover:bg-elevated"
          >
            <HelpCircle className="h-3.5 w-3.5 text-periwinkle" />
            How to use
          </button>

          <div
            role="group"
            aria-label="Color theme"
            className="inline-flex items-center rounded-full border border-line bg-surface p-0.5 shadow-xs"
          >
            <button
              type="button"
              onClick={() => theme !== "light" && onToggleTheme()}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                theme === "light"
                  ? "bg-brand-600 text-white shadow-xs"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => theme !== "dark" && onToggleTheme()}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                theme === "dark"
                  ? "bg-elevated text-ink shadow-xs"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>
        {/* Mobile Cobalt Header Banner */}
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-brand-600 p-6 text-white lg:hidden">
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-tangerine/40 blur-2xl" />
          <div className="relative z-10 flex items-center gap-2.5">
            <FinEzLogo size={36} />
            <span className="text-lg font-extrabold tracking-tight">FinEz</span>
          </div>
          <p className="relative z-10 mt-3 text-sm leading-relaxed text-indigo-100">
            Track your daily allowance, customize wallets, and manage shared
            student funds from one place.
          </p>
        </div>

        <div className="mx-auto w-full max-w-sm">
          <div className="mb-6">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink">
              {isLogin ? "Welcome back" : "Create your FinEz account"}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {isLogin
                ? "Sign in to open your student wallet and shared funds."
                : "Set up your custom wallets and daily safe-to-spend in seconds."}
            </p>
          </div>

          <form
            onSubmit={handleAuth}
            className="surface-card space-y-4 rounded-3xl p-6"
          >
            {!isLogin && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-full-name"
                  className="text-xs font-semibold text-muted"
                >
                  Full name
                </label>
                <input
                  id="auth-full-name"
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
              <label
                htmlFor="auth-email"
                className="text-xs font-semibold text-muted"
              >
                Email address
              </label>
              <input
                id="auth-email"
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
              <label
                htmlFor="auth-password"
                className="text-xs font-semibold text-muted"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field-input"
                placeholder={isLogin ? "Enter your password" : "Minimum 8 characters"}
                minLength={isLogin ? 6 : 8}
                maxLength={128}
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>{isLogin ? "Sign in" : "Create account"}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            {isLogin ? "New here? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => setIsLogin(!isLogin)}
              className="font-bold text-periwinkle hover:underline"
            >
              {isLogin ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>

        <div className="h-4 lg:hidden" />
      </div>
    </div>
  );
}

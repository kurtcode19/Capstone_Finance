import React from "react";
import { motion } from "motion/react";

export function NavButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all duration-300 ${
        active ? "text-stone-900" : "text-stone-400 hover:text-stone-600"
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

export function MobileNavButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`flex h-12 w-12 items-center justify-center rounded-full transition-all duration-300 ${
        active ? "bg-white text-stone-900" : "text-stone-400 hover:text-white"
      }`}
    >
      {icon}
    </button>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex p-1 bg-stone-100/80 rounded-xl">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all ${
            value === opt.value
              ? "bg-white text-stone-900 shadow-sm"
              : "text-stone-400 hover:text-stone-600"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function StatCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}) {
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
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">
            {title}
          </p>
          <p className="font-mono text-2xl font-medium tracking-tight text-stone-900 mt-1">
            ₱{value.toLocaleString(undefined, { minimumFractionDigits: 0 })}
          </p>
        </div>
      </div>
      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-stone-100">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: "100%" }}
          transition={{ duration: 1.5, ease: "circOut" }}
          className={`h-full opacity-20 ${color.split(" ")[1]}`}
        />
      </div>
    </motion.div>
  );
}

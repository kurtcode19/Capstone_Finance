import React from "react";
import {
  BookOpen,
  Bus,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Coffee,
  Cpu,
  Home,
  PartyPopper,
  Printer,
  RefreshCw,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Ticket,
  Users,
  Wallet,
  Wifi,
} from "lucide-react";

interface CategoryVisual {
  icon: React.ReactNode;
  pillClass: string;
}

function getCategoryVisual(category: string): CategoryVisual {
  const c = category.toLowerCase();

  if (c.includes("food") || c.includes("coffee") || c.includes("drink")) {
    return {
      icon: <Coffee className="h-3 w-3" />,
      pillClass:
        "bg-amber-500/12 text-amber-500 ring-1 ring-inset ring-amber-500/25",
    };
  }
  if (c.includes("commute") || c.includes("transport") || c.includes("ride") || c.includes("shipping")) {
    return {
      icon: <Bus className="h-3 w-3" />,
      pillClass:
        "bg-sky-500/12 text-sky-500 ring-1 ring-inset ring-sky-500/25",
    };
  }
  if (c.includes("school") || c.includes("book") || c.includes("tuition")) {
    return {
      icon: <BookOpen className="h-3 w-3" />,
      pillClass:
        "bg-indigo-500/12 text-indigo-400 ring-1 ring-inset ring-indigo-500/25",
    };
  }
  if (c.includes("dorm") || c.includes("rent") || c.includes("bill") || c.includes("utilit")) {
    return {
      icon: <Home className="h-3 w-3" />,
      pillClass:
        "bg-teal-500/12 text-teal-500 ring-1 ring-inset ring-teal-500/25",
    };
  }
  if (c.includes("mobile") || c.includes("wifi") || c.includes("load") || c.includes("data")) {
    return {
      icon: <Wifi className="h-3 w-3" />,
      pillClass:
        "bg-cyan-500/12 text-cyan-400 ring-1 ring-inset ring-cyan-500/25",
    };
  }
  if (c.includes("hangout") || c.includes("fun") || c.includes("event") || c.includes("venue")) {
    return {
      icon: <PartyPopper className="h-3 w-3" />,
      pillClass:
        "bg-pink-500/12 text-pink-400 ring-1 ring-inset ring-pink-500/25",
    };
  }
  if (c.includes("subscription") || c.includes("software") || c.includes("hosting")) {
    return {
      icon: <Repeat className="h-3 w-3" />,
      pillClass:
        "bg-violet-500/12 text-violet-400 ring-1 ring-inset ring-violet-500/25",
    };
  }
  if (c.includes("print") || c.includes("material") || c.includes("doc")) {
    return {
      icon: <Printer className="h-3 w-3" />,
      pillClass:
        "bg-orange-500/12 text-orange-500 ring-1 ring-inset ring-orange-500/25",
    };
  }
  if (c.includes("hardware") || c.includes("pcb") || c.includes("equipment") || c.includes("tech")) {
    return {
      icon: <Cpu className="h-3 w-3" />,
      pillClass:
        "bg-blue-500/12 text-blue-400 ring-1 ring-inset ring-blue-500/25",
    };
  }
  if (c.includes("balance sync") || c.includes("opening balance")) {
    return {
      icon: <RefreshCw className="h-3 w-3" />,
      pillClass:
        "bg-cyan-500/12 text-cyan-400 ring-1 ring-inset ring-cyan-500/25",
    };
  }
  if (c.includes("allowance") || c.includes("grant") || c.includes("reimburse")) {
    return {
      icon: <CalendarCheck className="h-3 w-3" />,
      pillClass:
        "bg-emerald-500/12 text-emerald-500 ring-1 ring-inset ring-emerald-500/25",
    };
  }
  if (
    c.includes("shared") ||
    c.includes("group") ||
    c.includes("share") ||
    c.includes("dues") ||
    c.includes("ambag") ||
    c.includes("pool") ||
    c.includes("contribution")
  ) {
    return {
      icon: <Users className="h-3 w-3" />,
      pillClass:
        "bg-periwinkle/15 text-periwinkle ring-1 ring-inset ring-periwinkle/30",
    };
  }
  if (c.includes("suppl")) {
    return {
      icon: <ShoppingBag className="h-3 w-3" />,
      pillClass:
        "bg-emerald-500/12 text-emerald-500 ring-1 ring-inset ring-emerald-500/25",
    };
  }
  if (c.includes("fee") || c.includes("ticket")) {
    return {
      icon: <Ticket className="h-3 w-3" />,
      pillClass:
        "bg-rose-500/12 text-rose-500 ring-1 ring-inset ring-rose-500/25",
    };
  }
  if (c.includes("personal")) {
    return {
      icon: <Sparkles className="h-3 w-3" />,
      pillClass:
        "bg-slate-500/14 text-muted ring-1 ring-inset ring-line",
    };
  }

  return {
    icon: <Tag className="h-3 w-3" />,
    pillClass: "bg-elevated text-muted ring-1 ring-inset ring-line",
  };
}

export function CategoryBadge({ category }: { category: string }) {
  const { icon, pillClass } = getCategoryVisual(category);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${pillClass}`}
    >
      {icon}
      <span className="truncate">{category}</span>
    </span>
  );
}

export function StatusBadge({
  variant,
  label,
}: {
  variant: "verified" | "pending" | "settled" | "due" | "treasurer" | "member" | "purchased";
  label?: string;
}) {
  switch (variant) {
    case "pending":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-tangerine/14 px-2.5 py-0.5 text-[11px] font-bold text-tangerine ring-1 ring-inset ring-tangerine/30">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-tangerine" />
          {label || "Pending"}
        </span>
      );
    case "verified":
    case "settled":
    case "purchased":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/14 px-2.5 py-0.5 text-[11px] font-bold text-emerald-500 ring-1 ring-inset ring-emerald-500/25">
          <CheckCircle2 className="h-3 w-3" />
          {label ||
            (variant === "settled"
              ? "Settled"
              : variant === "purchased"
                ? "Bought"
                : "Verified")}
        </span>
      );
    case "due":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-tangerine/14 px-2.5 py-0.5 text-[11px] font-bold text-tangerine ring-1 ring-inset ring-tangerine/30">
          <Clock className="h-3 w-3" />
          {label || "Due"}
        </span>
      );
    case "treasurer":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-periwinkle/15 px-2.5 py-0.5 text-[11px] font-bold text-periwinkle ring-1 ring-inset ring-periwinkle/30">
          <ShieldCheck className="h-3 w-3" />
          {label || "Treasurer"}
        </span>
      );
    case "member":
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-inset ring-line">
          <Wallet className="h-3 w-3" />
          {label || "Member"}
        </span>
      );
  }
}

import React from "react";

type BadgeVariant = "success" | "warning" | "danger" | "dispute" | "neutral" | "primary";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
  dispute: "bg-violet-50 text-violet-700 border-violet-200",
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  primary: "bg-teal-50 text-teal-900 border-teal-200",
};

export function StatusBadge({
  label,
  variant = "neutral",
}: {
  label: string;
  variant?: BadgeVariant;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${VARIANT_CLASSES[variant]}`}
    >
      {label}
    </span>
  );
}

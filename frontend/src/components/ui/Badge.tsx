import React from "react";

type Tone = "blue" | "cyan" | "violet" | "success" | "warning" | "danger" | "neutral";

const TONE_CLASSES: Record<Tone, string> = {
  blue: "bg-blue-50 text-[#2563EB] border-blue-200/80",
  cyan: "bg-cyan-50 text-cyan-700 border-cyan-200/80",
  violet: "bg-violet-50 text-[#7C3AED] border-violet-200/80",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  warning: "bg-amber-50 text-amber-700 border-amber-200/80",
  danger: "bg-red-50 text-[#EF4444] border-red-200/80",
  neutral: "bg-slate-100 text-[#667085] border-slate-200",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function severityTone(severity: string): Tone {
  if (severity === "review_needed") return "danger";
  if (severity === "watch") return "warning";
  return "cyan";
}

export function statusTone(status: string): Tone {
  if (status === "completed" || status === "active" || status === "confirmed_legit")
    return "success";
  if (status === "pending" || status === "follow_up" || status === "open" || status === "paused")
    return "warning";
  if (status === "cancelled" || status === "suspended") return "danger";
  return "neutral";
}

import React from "react";

export function BudgetLensLogo({
  theme = "dark",
  compact = false,
}: {
  theme?: "dark" | "light";
  compact?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] via-[#06B6D4] to-[#7C3AED] shadow-md shadow-blue-600/25">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-white"
        >
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2.2" />
          <path
            d="M11 7.5V14.5M8.5 11H13.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M16 16L20.5 20.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={`text-lg font-bold tracking-tight ${
              theme === "light" ? "text-white" : "text-[#101828]"
            }`}
          >
            Budget<span className="text-[#06B6D4]">Lens</span>
          </span>
          <span
            className={`text-[10px] font-medium tracking-wider uppercase mt-0.5 ${
              theme === "light" ? "text-slate-400" : "text-[#667085]"
            }`}
          >
            Shared Finance AI
          </span>
        </div>
      )}
    </div>
  );
}

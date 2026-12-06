import React from "react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-[#D0D5DD] bg-white/80 px-6 py-12">
      <svg
        width="88"
        height="88"
        viewBox="0 0 96 96"
        fill="none"
        aria-hidden="true"
        className="mb-4"
      >
        <circle cx="48" cy="48" r="40" fill="#EFF6FF" />
        <rect
          x="26"
          y="30"
          width="44"
          height="36"
          rx="8"
          fill="#FFFFFF"
          stroke="#2563EB"
          strokeWidth="2"
        />
        <path
          d="M34 42H62M34 50H52"
          stroke="#94A3B8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="64" cy="58" r="10" fill="#06B6D4" />
        <path
          d="M64 54V62M60 58H68"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <h3 className="text-base font-semibold text-[#101828]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-[#667085]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

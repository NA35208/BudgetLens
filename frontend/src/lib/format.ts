export function formatCurrency(amount: number, currency = "MAD"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export function formatShortDate(dateInput: string | Date): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatRelativeTime(dateInput: string | Date): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(d);
}

export function getInitials(name: string): string {
  const parts = (name || "BL").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

const AVATAR_COLORS = [
  "bg-[#2563EB] text-white",
  "bg-[#7C3AED] text-white",
  "bg-[#06B6D4] text-white",
  "bg-[#10B981] text-white",
  "bg-[#F59E0B] text-white",
  "bg-[#101828] text-white",
];

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export const CATEGORY_COLORS: Record<string, string> = {
  "Rent & Housing": "#2563EB",
  Groceries: "#10B981",
  Utilities: "#06B6D4",
  Dining: "#7C3AED",
  Travel: "#F59E0B",
  Transport: "#3B82F6",
  Entertainment: "#EC4899",
  Health: "#14B8A6",
  Shopping: "#6366F1",
  Other: "#667085",
};

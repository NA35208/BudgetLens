const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ;

export class ApiClientError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("budgetlens_token");
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem("budgetlens_token", token);
  } else {
    localStorage.removeItem("budgetlens_token");
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  let json: { success?: boolean; message?: string; data?: T; details?: unknown };
  try {
    json = await res.json();
  } catch {
    throw new ApiClientError("Unexpected server response", res.status);
  }

  if (!res.ok || json.success === false) {
    throw new ApiClientError(
      json.message || "Request failed",
      res.status,
      json.details
    );
  }

  return json.data as T;
}

export interface UserPreferences {
  currency: string;
  notificationsEnabled: boolean;
  monthlyDigestEnabled: boolean;
  language: string;
}

export interface UserProfile {
  id: string;
  _id?: string;
  name: string;
  email: string;
  avatar?: string;
  role: "member" | "admin";
  status: "active" | "suspended";
  preferences: UserPreferences;
  createdAt?: string;
}

export interface GroupMember {
  user: {
    _id: string;
    name: string;
    email: string;
    avatar?: string;
    role?: string;
  };
  role: "admin" | "member" | "viewer";
  joinedAt: string;
}

export interface GroupItem {
  _id: string;
  name: string;
  description: string;
  type: "household" | "family" | "travel" | "other";
  createdBy: { _id: string; name: string; email: string };
  members: GroupMember[];
  defaultSplitRule: "equal" | "percentage" | "exact" | "custom";
  currency: string;
  categories: string[];
  status: "active" | "paused" | "archived";
  totalSpending?: number;
  expenseCount?: number;
  myNetBalance?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseShare {
  user: { _id: string; name: string; email: string; avatar?: string };
  amount: number;
  percentage?: number;
}

export interface ExpenseItem {
  _id: string;
  title: string;
  description: string;
  amount: number;
  currency: string;
  category: string;
  paidBy: { _id: string; name: string; email: string; avatar?: string };
  group: { _id: string; name: string; currency: string; type?: string };
  splitBetween: string[];
  excludedMembers: { _id: string; name: string; email: string }[];
  shares: ExpenseShare[];
  expenseDate: string;
  notes: string;
  splitMethod: "equal" | "percentage" | "exact" | "custom" | "excluded";
  aiSuggested: boolean;
  alert?: {
    _id: string;
    severity: "info" | "watch" | "review_needed";
    reviewStatus: string;
    category: string;
    reason: string;
  } | null;
  createdAt: string;
}

export interface SettlementItem {
  _id: string;
  group: { _id: string; name: string; currency: string };
  paidBy: { _id: string; name: string; email: string; avatar?: string };
  receivedBy: { _id: string; name: string; email: string; avatar?: string };
  amount: number;
  currency: string;
  status: "pending" | "completed" | "cancelled";
  paymentDate: string;
  paymentMethod: "bank_transfer" | "cash" | "card" | "mobile_pay" | "other";
  notes: string;
  confirmedBy?: { _id: string; name: string; email: string };
  confirmedAt?: string;
  createdAt: string;
}

export interface MemberBalance {
  userId: string;
  name: string;
  email: string;
  avatar?: string;
  role: string;
  totalPaid: number;
  totalOwedShare: number;
  settlementsPaid: number;
  settlementsReceived: number;
  netBalance: number;
}

export interface SimplifiedTransfer {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amount: number;
}

export interface BalanceHistoryEntry {
  id: string;
  type: "expense" | "settlement";
  title: string;
  date: string;
  amount: number;
  actorName: string;
  impactDescription: string;
}

export interface GroupBalanceReport {
  groupId: string;
  groupName: string;
  currency: string;
  totalExpenses: number;
  totalCompletedSettlements: number;
  memberBalances: MemberBalance[];
  transfers: SimplifiedTransfer[];
  history: BalanceHistoryEntry[];
}

export interface AlertItem {
  _id: string;
  group: { _id: string; name: string; currency: string };
  expense: {
    _id: string;
    title: string;
    amount: number;
    currency: string;
    category: string;
    expenseDate: string;
    notes: string;
    paidBy?: { _id: string; name: string; email: string };
  };
  severity: "info" | "watch" | "review_needed";
  category:
    | "high_amount"
    | "potential_duplicate"
    | "category_spike"
    | "unusual_note"
    | "split_inconsistency";
  reason: string;
  confidence: number;
  reviewStatus: "open" | "confirmed_legit" | "follow_up";
  reviewNotes: string;
  reviewedBy?: { _id: string; name: string; email: string };
  reviewedAt?: string;
  createdAt: string;
}

export interface MonthlyDigestItem {
  _id: string;
  group?: string | null;
  month: string;
  currency: string;
  totalSpending: number;
  previousMonthSpending: number;
  changePercentage: number;
  categoryBreakdown: {
    category: string;
    amount: number;
    percentage: number;
    count: number;
  }[];
  topContributors: {
    user: string;
    name: string;
    totalPaid: number;
    expenseCount: number;
  }[];
  outstandingBalances: {
    fromUser: string;
    fromName: string;
    toUser: string;
    toName: string;
    amount: number;
  }[];
  unusualExpenses: {
    expenseId: string;
    title: string;
    amount: number;
    severity: string;
    reason: string;
  }[];
  insights: string[];
  recommendations: string[];
  source: "ai" | "fallback";
  updatedAt: string;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  group?: { _id: string; name: string };
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface SplitSuggestion {
  suggestedTitle: string;
  suggestedCategory: string;
  suggestedAmount?: number | null;
  splitMethod: "equal" | "percentage" | "exact" | "custom" | "excluded";
  participantIds: string[];
  excludedMemberIds: string[];
  suggestedShares?: {
    userId: string;
    name: string;
    amount: number;
    percentage: number;
  }[];
  explanation: string;
  confidence: number;
  source: "ai" | "fallback";
}

export interface MemberDashboardData {
  kpis: {
    totalActiveGroups: number;
    totalMonthlyExpenses: number;
    amountIOwe: number;
    amountOwedToMe: number;
    openAlertsCount: number;
    unreadNotificationsCount: number;
    currency: string;
  };
  recentTransactions: ExpenseItem[];
  spendingByCategory: { category: string; amount: number }[];
  monthlySpendingChart: { month: string; label: string; amount: number }[];
  groupBalances: {
    groupId: string;
    groupName: string;
    type: string;
    currency: string;
    totalExpenses: number;
    memberCount: number;
    myNetBalance: number;
  }[];
  pendingSettlements: SettlementItem[];
  recentNotifications: NotificationItem[];
}

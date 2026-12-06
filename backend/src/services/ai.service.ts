import { env } from "../config/env";
import {
  aiDetectAnomalyResponseSchema,
  aiMonthlyDigestResponseSchema,
  aiSuggestSplitResponseSchema,
} from "../validators/ai.validator";
import { calculateExpenseShares } from "./finance.service";

interface GroupMemberLite {
  id: string;
  name: string;
  email: string;
}

export async function requestSplitSuggestion(params: {
  note: string;
  amount?: number;
  title?: string;
  currency: string;
  members: GroupMemberLite[];
  categories: string[];
}) {
  const { note, amount, title, currency, members, categories } = params;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(`${env.AI_SERVICE_URL}/ai/suggest-split`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note, amount, title, currency, members, categories }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = await response.json();
      const parsed = aiSuggestSplitResponseSchema.safeParse(data);
      if (parsed.success) {
        const effectiveAmount = amount ?? parsed.data.suggestedAmount ?? 0;
        if (effectiveAmount > 0 && parsed.data.participantIds.length > 0) {
          const validIds = new Set(members.map((m) => m.id));
          const safeParticipants = parsed.data.participantIds.filter((id) => validIds.has(id));
          const safeExcluded = parsed.data.excludedMemberIds.filter((id) => validIds.has(id));
          const finalParticipants =
            safeParticipants.length > 0 ? safeParticipants : members.map((m) => m.id);

          const rawShares = parsed.data.suggestedShares?.map((s) => ({
            userId: s.userId,
            amount: s.amount,
            percentage: s.percentage,
          }));

          const calc = calculateExpenseShares({
            totalAmount: effectiveAmount,
            splitMethod: parsed.data.splitMethod,
            participantIds: finalParticipants,
            excludedMemberIds: safeExcluded,
            rawShares,
          });

          const nameMap = new Map(members.map((m) => [m.id, m.name]));
          return {
            ...parsed.data,
            participantIds: calc.splitBetween.map((id) => id.toString()),
            excludedMemberIds: calc.excludedMembers.map((id) => id.toString()),
            suggestedShares: calc.shares.map((s) => ({
              userId: s.user.toString(),
              name: nameMap.get(s.user.toString()) ?? "Member",
              amount: s.amount,
              percentage: s.percentage ?? 0,
            })),
          };
        }
        return parsed.data;
      }
    }
  } catch (err) {
    console.warn("AI suggest-split service unavailable, using Express fallback:", err);
  }

  return fallbackSuggestSplit(params);
}

function fallbackSuggestSplit(params: {
  note: string;
  amount?: number;
  title?: string;
  currency: string;
  members: GroupMemberLite[];
  categories: string[];
}) {
  const { note, amount, title, members, categories } = params;
  const lower = note.toLowerCase();

  let parsedAmount = amount ?? 0;
  if (!parsedAmount) {
    const match = note.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:mad|dh|eur|usd|\$|€)?/i);
    if (match) parsedAmount = parseFloat(match[1].replace(",", "."));
  }
  if (!parsedAmount || parsedAmount <= 0) parsedAmount = 100;

  const excluded: string[] = [];
  const explicitlyIncluded: string[] = [];

  for (const m of members) {
    const firstName = m.name.split(" ")[0].toLowerCase();
    const fullLower = m.name.toLowerCase();
    if (!lower.includes(firstName) && !lower.includes(fullLower)) continue;

    const absentRegex = new RegExp(
      `(?:without|absent|except|excluding|not|sans|hors)\\s+${firstName}|${firstName}\\s+(?:was\\s+absent|absent|away|excluded|didn't|did not|n'était pas)`,
      "i"
    );
    if (absentRegex.test(lower)) excluded.push(m.id);
    else explicitlyIncluded.push(m.id);
  }

  let participants = members.filter((m) => !excluded.includes(m.id)).map((m) => m.id);
  if (explicitlyIncluded.length > 0 && excluded.length === 0 && /(?:just|only|between|with)\s+/i.test(lower)) {
    const set = new Set(explicitlyIncluded);
    if (set.size === 1 && members.length > 1) set.add(members[0].id);
    participants = Array.from(set);
  }
  if (participants.length === 0) participants = members.map((m) => m.id);

  const splitMethod = excluded.length > 0 ? "excluded" : "equal";
  const calc = calculateExpenseShares({
    totalAmount: parsedAmount,
    splitMethod,
    participantIds: participants,
    excludedMemberIds: excluded,
  });

  let suggestedCategory = categories[0] || "Other";
  const catKeywords: Record<string, string[]> = {
    Groceries: ["grocery", "groceries", "supermarket", "carrefour", "marjane", "food", "market"],
    Dining: ["dinner", "lunch", "restaurant", "cafe", "coffee", "pizza", "sushi", "breakfast"],
    Utilities: ["electricity", "water", "internet", "wifi", "bill", "utility", "lydec", "gas"],
    "Rent & Housing": ["rent", "apartment", "lease", "loyer", "maintenance"],
    Transport: ["uber", "taxi", "train", "fuel", "gasoline", "careem", "bus", "parking"],
    Travel: ["hotel", "flight", "airbnb", "trip", "booking", "ticket"],
    Entertainment: ["movie", "cinema", "netflix", "concert", "game"],
    Health: ["pharmacy", "doctor", "medicine", "clinic"],
  };
  for (const [cat, words] of Object.entries(catKeywords)) {
    if (words.some((w) => lower.includes(w))) {
      const matched = categories.find((c) => c.toLowerCase().includes(cat.toLowerCase().split(" ")[0]));
      suggestedCategory = matched ?? cat;
      break;
    }
  }

  const nameMap = new Map(members.map((m) => [m.id, m.name]));
  const excludedNames = excluded.map((id) => nameMap.get(id)).filter(Boolean);
  const explanation =
    excludedNames.length > 0
      ? `Detected ${excludedNames.join(", ")} marked as absent/excluded. Splitting equally across the remaining ${calc.shares.length} participant(s).`
      : `Splitting ${parsedAmount.toFixed(2)} equally among ${calc.shares.length} participant(s) based on your expense note.`;

  return {
    suggestedTitle: title || note.slice(0, 48).trim(),
    suggestedCategory,
    suggestedAmount: parsedAmount,
    splitMethod: splitMethod as "equal" | "excluded",
    participantIds: calc.splitBetween.map((id) => id.toString()),
    excludedMemberIds: calc.excludedMembers.map((id) => id.toString()),
    suggestedShares: calc.shares.map((s) => ({
      userId: s.user.toString(),
      name: nameMap.get(s.user.toString()) ?? "Member",
      amount: s.amount,
      percentage: s.percentage ?? 0,
    })),
    explanation,
    confidence: 0.78,
    source: "fallback" as const,
  };
}

export async function detectExpenseAnomaly(params: {
  expense: {
    id: string;
    title: string;
    amount: number;
    category: string;
    notes: string;
    expenseDate: string;
    splitMethod: string;
    participantCount: number;
    groupMemberCount: number;
  };
  history: {
    id: string;
    title: string;
    amount: number;
    category: string;
    expenseDate: string;
  }[];
  currency: string;
}) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    const response = await fetch(`${env.AI_SERVICE_URL}/ai/detect-anomaly`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = await response.json();
      const parsed = aiDetectAnomalyResponseSchema.safeParse(data);
      if (parsed.success) return parsed.data;
    }
  } catch (err) {
    console.warn("AI detect-anomaly service unavailable, using Express fallback:", err);
  }

  return fallbackDetectAnomaly(params);
}

function fallbackDetectAnomaly(params: {
  expense: {
    title: string;
    amount: number;
    category: string;
    notes: string;
    expenseDate: string;
    splitMethod: string;
    participantCount: number;
    groupMemberCount: number;
  };
  history: {
    title: string;
    amount: number;
    category: string;
    expenseDate: string;
  }[];
  currency: string;
}) {
  const { expense, history, currency } = params;
  const expTime = new Date(expense.expenseDate).getTime();
  const duplicate = history.find((h) => {
    const timeDiffHours = Math.abs(expTime - new Date(h.expenseDate).getTime()) / 36e5;
    const sameAmount = Math.abs(h.amount - expense.amount) < 0.01;
    const similarTitle =
      h.title.toLowerCase().trim() === expense.title.toLowerCase().trim() ||
      h.category === expense.category;
    return timeDiffHours <= 48 && sameAmount && similarTitle;
  });

  if (duplicate) {
    return {
      isAnomaly: true,
      severity: "review_needed" as const,
      category: "potential_duplicate" as const,
      reason: `Potential duplicate charge: matches "${duplicate.title}" (${duplicate.amount.toFixed(2)} ${currency}) recorded within 48 hours.`,
      confidence: 0.9,
      source: "fallback" as const,
    };
  }

  if (history.length >= 3) {
    const avg = history.reduce((sum, h) => sum + h.amount, 0) / history.length;
    if (avg > 0 && expense.amount > avg * 2.5 && expense.amount > 200) {
      return {
        isAnomaly: true,
        severity: expense.amount > avg * 4 ? ("review_needed" as const) : ("watch" as const),
        category: "high_amount" as const,
        reason: `Expense of ${expense.amount.toFixed(2)} ${currency} is ${(expense.amount / avg).toFixed(1)}x higher than the group's recent average (${avg.toFixed(2)} ${currency}).`,
        confidence: 0.85,
        source: "fallback" as const,
      };
    }

    const catHistory = history.filter((h) => h.category === expense.category);
    if (catHistory.length >= 2) {
      const catAvg = catHistory.reduce((s, h) => s + h.amount, 0) / catHistory.length;
      if (catAvg > 0 && expense.amount > catAvg * 2.2) {
        return {
          isAnomaly: true,
          severity: "watch" as const,
          category: "category_spike" as const,
          reason: `${expense.category} spend (${expense.amount.toFixed(2)} ${currency}) significantly exceeds the typical ${expense.category} average (${catAvg.toFixed(2)} ${currency}).`,
          confidence: 0.8,
          source: "fallback" as const,
        };
      }
    }
  }

  if (/(urgent|error|mistake|refund|dispute|double|unknown|verify|check)/i.test(expense.notes.toLowerCase())) {
    return {
      isAnomaly: true,
      severity: "info" as const,
      category: "unusual_note" as const,
      reason: `Expense note contains a verification keyword ("${expense.notes.slice(0, 60)}").`,
      confidence: 0.72,
      source: "fallback" as const,
    };
  }

  if (expense.groupMemberCount >= 3 && expense.participantCount === 1) {
    return {
      isAnomaly: true,
      severity: "info" as const,
      category: "split_inconsistency" as const,
      reason: `Expense is assigned to only 1 member in a ${expense.groupMemberCount}-member group.`,
      confidence: 0.74,
      source: "fallback" as const,
    };
  }

  return {
    isAnomaly: false,
    severity: "info" as const,
    category: "high_amount" as const,
    reason: "Within normal group spending patterns.",
    confidence: 0.9,
    source: "fallback" as const,
  };
}

export async function generateMonthlyDigestInsights(params: {
  month: string;
  groupName: string;
  currency: string;
  totalSpending: number;
  previousMonthSpending: number;
  changePercentage: number;
  categoryBreakdown: { category: string; amount: number; percentage: number; count: number }[];
  topContributors: { name: string; totalPaid: number; expenseCount: number }[];
  unusualExpensesCount: number;
  outstandingTotal: number;
}) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(`${env.AI_SERVICE_URL}/ai/monthly-digest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = await response.json();
      const parsed = aiMonthlyDigestResponseSchema.safeParse(data);
      if (parsed.success) return parsed.data;
    }
  } catch (err) {
    console.warn("AI monthly-digest service unavailable, using Express fallback:", err);
  }

  const topCat = params.categoryBreakdown[0];
  const topPayer = params.topContributors[0];
  const trendText =
    params.previousMonthSpending > 0
      ? `Total spending ${params.changePercentage >= 0 ? "increased" : "decreased"} by ${Math.abs(params.changePercentage).toFixed(1)}% compared to the previous month (${params.previousMonthSpending.toFixed(2)} ${params.currency}).`
      : `Recorded ${params.totalSpending.toFixed(2)} ${params.currency} in shared expenses for ${params.month}.`;

  const insights = [
    trendText,
    topCat
      ? `${topCat.category} was the largest category at ${topCat.amount.toFixed(2)} ${params.currency} (${topCat.percentage.toFixed(1)}% of total spend).`
      : "No category concentration detected yet for this period.",
    topPayer
      ? `${topPayer.name} covered the highest share upfront with ${topPayer.totalPaid.toFixed(2)} ${params.currency} across ${topPayer.expenseCount} expense(s).`
      : "No contributor activity recorded in this period.",
  ];

  const recommendations = [
    params.outstandingTotal > 0
      ? `Settle ${params.outstandingTotal.toFixed(2)} ${params.currency} in open member balances to keep group accounts balanced before next month.`
      : "All member balances are currently settled — great group discipline.",
    params.unusualExpensesCount > 0
      ? `Review the ${params.unusualExpensesCount} flagged expense alert(s) in the AI Alerts workspace.`
      : "No unusual expense anomalies require manual review this month.",
  ];

  return { insights, recommendations, source: "fallback" as const };
}

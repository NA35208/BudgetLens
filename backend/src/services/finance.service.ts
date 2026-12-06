import { Types } from "mongoose";
import { ApiError } from "../utils/ApiError";
import { SplitMethod } from "../models/Group";

export interface ShareInput {
  userId: string;
  amount?: number;
  percentage?: number;
}

export interface ComputedShare {
  user: Types.ObjectId;
  amount: number;
  percentage?: number;
}

export const toCents = (value: number): number => Math.round(value * 100);
export const fromCents = (cents: number): number => Math.round(cents) / 100;

export function calculateExpenseShares(params: {
  totalAmount: number;
  splitMethod: SplitMethod;
  participantIds: string[];
  excludedMemberIds?: string[];
  rawShares?: ShareInput[];
}): {
  splitBetween: Types.ObjectId[];
  excludedMembers: Types.ObjectId[];
  shares: ComputedShare[];
} {
  const { totalAmount, splitMethod, participantIds, excludedMemberIds = [], rawShares = [] } = params;

  const totalCents = toCents(totalAmount);
  if (totalCents <= 0) {
    throw new ApiError(400, "Expense amount must be at least 0.01");
  }

  const excludedSet = new Set(excludedMemberIds.map((id) => id.toString()));
  const uniqueParticipants = Array.from(
    new Set(participantIds.map((id) => id.toString()))
  ).filter((id) => !excludedSet.has(id));

  if (uniqueParticipants.length === 0) {
    throw new ApiError(400, "At least one active participant is required after exclusions");
  }

  const computed: ComputedShare[] = [];

  if (splitMethod === "equal" || splitMethod === "excluded") {
    const count = uniqueParticipants.length;
    const baseCents = Math.floor(totalCents / count);
    const remainder = totalCents - baseCents * count;

    uniqueParticipants.forEach((uid, index) => {
      const shareCents = baseCents + (index < remainder ? 1 : 0);
      computed.push({
        user: new Types.ObjectId(uid),
        amount: fromCents(shareCents),
        percentage: Number(((shareCents / totalCents) * 100).toFixed(2)),
      });
    });
  } else if (splitMethod === "percentage") {
    const pctMap = new Map<string, number>();
    for (const item of rawShares) {
      if (uniqueParticipants.includes(item.userId.toString())) {
        pctMap.set(item.userId.toString(), Number(item.percentage ?? 0));
      }
    }

    const totalPct = uniqueParticipants.reduce((sum, uid) => sum + (pctMap.get(uid) ?? 0), 0);
    if (Math.abs(totalPct - 100) > 0.05) {
      throw new ApiError(400, `Percentages must sum to 100% (currently ${totalPct.toFixed(2)}%)`);
    }

    const rawCentsList = uniqueParticipants.map((uid) => {
      const pct = pctMap.get(uid) ?? 0;
      if (pct < 0) {
        throw new ApiError(400, "Share percentage cannot be negative");
      }
      const exact = (totalCents * pct) / 100;
      return { uid, pct, floorCents: Math.floor(exact), fraction: exact - Math.floor(exact) };
    });

    const allocated = rawCentsList.reduce((acc, item) => acc + item.floorCents, 0);
    let diff = totalCents - allocated;

    const sortedByFraction = [...rawCentsList].sort((a, b) => b.fraction - a.fraction);
    const bonusMap = new Map<string, number>();
    for (let i = 0; i < sortedByFraction.length && diff > 0; i++) {
      bonusMap.set(sortedByFraction[i].uid, 1);
      diff -= 1;
    }

    for (const item of rawCentsList) {
      const finalCents = item.floorCents + (bonusMap.get(item.uid) ?? 0);
      computed.push({
        user: new Types.ObjectId(item.uid),
        amount: fromCents(finalCents),
        percentage: Number(item.pct.toFixed(2)),
      });
    }
  } else if (splitMethod === "exact" || splitMethod === "custom") {
    const amtMap = new Map<string, number>();
    for (const item of rawShares) {
      if (uniqueParticipants.includes(item.userId.toString())) {
        amtMap.set(item.userId.toString(), Number(item.amount ?? 0));
      }
    }

    const centsList = uniqueParticipants.map((uid) => {
      const amt = amtMap.get(uid) ?? 0;
      if (amt < 0) {
        throw new ApiError(400, "Share amount cannot be negative");
      }
      return { uid, cents: toCents(amt) };
    });

    const sumCents = centsList.reduce((acc, item) => acc + item.cents, 0);
    if (Math.abs(sumCents - totalCents) > 1) {
      throw new ApiError(
        400,
        `Sum of participant shares (${fromCents(sumCents).toFixed(2)}) must equal total expense amount (${fromCents(totalCents).toFixed(2)})`
      );
    }

    const drift = totalCents - sumCents;
    if (drift !== 0 && centsList.length > 0) {
      let maxIdx = 0;
      for (let i = 1; i < centsList.length; i++) {
        if (centsList[i].cents > centsList[maxIdx].cents) maxIdx = i;
      }
      centsList[maxIdx].cents += drift;
    }

    for (const item of centsList) {
      computed.push({
        user: new Types.ObjectId(item.uid),
        amount: fromCents(item.cents),
        percentage: Number(((item.cents / totalCents) * 100).toFixed(2)),
      });
    }
  } else {
    throw new ApiError(400, `Unsupported split method: ${splitMethod}`);
  }

  const finalSumCents = computed.reduce((sum, s) => sum + toCents(s.amount), 0);
  if (finalSumCents !== totalCents) {
    throw new ApiError(500, `Share conservation invariant failed: expected ${totalCents} cents, got ${finalSumCents}`);
  }

  return {
    splitBetween: uniqueParticipants.map((id) => new Types.ObjectId(id)),
    excludedMembers: Array.from(excludedSet).map((id) => new Types.ObjectId(id)),
    shares: computed,
  };
}

export interface MemberBalanceSummary {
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
  date: Date;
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
  memberBalances: MemberBalanceSummary[];
  transfers: SimplifiedTransfer[];
  history: BalanceHistoryEntry[];
}

interface PopulatedUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  avatar?: string;
}

interface ExpenseLike {
  _id: Types.ObjectId;
  title: string;
  amount: number;
  paidBy: PopulatedUser | Types.ObjectId;
  shares: { user: PopulatedUser | Types.ObjectId; amount: number }[];
  expenseDate: Date;
}

interface SettlementLike {
  _id: Types.ObjectId;
  paidBy: PopulatedUser | Types.ObjectId;
  receivedBy: PopulatedUser | Types.ObjectId;
  amount: number;
  status: string;
  paymentDate: Date;
  paymentMethod: string;
}

const extractId = (ref: PopulatedUser | Types.ObjectId): string => {
  if (ref instanceof Types.ObjectId) return ref.toString();
  if (typeof ref === "object" && ref !== null && "_id" in ref) {
    return (ref as PopulatedUser)._id.toString();
  }
  return String(ref);
};

const extractName = (ref: PopulatedUser | Types.ObjectId, fallbackMap: Map<string, string>): string => {
  if (typeof ref === "object" && "name" in ref && ref.name) return ref.name;
  return fallbackMap.get(extractId(ref)) ?? "Member";
};

export function computeGroupBalances(params: {
  groupId: string;
  groupName: string;
  currency: string;
  members: { user: PopulatedUser; role: string }[];
  expenses: ExpenseLike[];
  settlements: SettlementLike[];
}): GroupBalanceReport {
  const { groupId, groupName, currency, members, expenses, settlements } = params;

  const memberMap = new Map<
    string,
    {
      userId: string;
      name: string;
      email: string;
      avatar?: string;
      role: string;
      paidCents: number;
      shareCents: number;
      settledOutCents: number;
      settledInCents: number;
    }
  >();
  const nameMap = new Map<string, string>();

  for (const m of members) {
    if (!m.user || !m.user._id) continue;
    const id = m.user._id.toString();
    nameMap.set(id, m.user.name);
    memberMap.set(id, {
      userId: id,
      name: m.user.name,
      email: m.user.email,
      avatar: m.user.avatar,
      role: m.role,
      paidCents: 0,
      shareCents: 0,
      settledOutCents: 0,
      settledInCents: 0,
    });
  }

  const ensureMember = (ref: PopulatedUser | Types.ObjectId) => {
    const id = extractId(ref);
    if (!memberMap.has(id)) {
      const name = typeof ref === "object" && "name" in ref ? ref.name : "Former Member";
      const email = typeof ref === "object" && "email" in ref ? ref.email : "";
      nameMap.set(id, name);
      memberMap.set(id, {
        userId: id,
        name,
        email,
        role: "member",
        paidCents: 0,
        shareCents: 0,
        settledOutCents: 0,
        settledInCents: 0,
      });
    }
    return memberMap.get(id)!;
  };

  let totalExpenseCents = 0;
  let totalSettlementCents = 0;
  const history: BalanceHistoryEntry[] = [];

  for (const exp of expenses) {
    const payer = ensureMember(exp.paidBy);
    const expCents = toCents(exp.amount);
    totalExpenseCents += expCents;
    payer.paidCents += expCents;

    for (const share of exp.shares) {
      const participant = ensureMember(share.user);
      participant.shareCents += toCents(share.amount);
    }

    history.push({
      id: exp._id.toString(),
      type: "expense",
      title: exp.title,
      date: exp.expenseDate,
      amount: fromCents(expCents),
      actorName: extractName(exp.paidBy, nameMap),
      impactDescription: `${extractName(exp.paidBy, nameMap)} paid ${fromCents(expCents).toFixed(2)} ${currency} split across ${exp.shares.length} member(s)`,
    });
  }

  for (const stl of settlements) {
    if (stl.status !== "completed") continue;
    const payer = ensureMember(stl.paidBy);
    const receiver = ensureMember(stl.receivedBy);
    const stlCents = toCents(stl.amount);
    totalSettlementCents += stlCents;

    payer.settledOutCents += stlCents;
    receiver.settledInCents += stlCents;

    history.push({
      id: stl._id.toString(),
      type: "settlement",
      title: `Settlement (${stl.paymentMethod.replace("_", " ")})`,
      date: stl.paymentDate,
      amount: fromCents(stlCents),
      actorName: extractName(stl.paidBy, nameMap),
      impactDescription: `${extractName(stl.paidBy, nameMap)} paid ${extractName(stl.receivedBy, nameMap)} ${fromCents(stlCents).toFixed(2)} ${currency}`,
    });
  }

  history.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const memberBalances: MemberBalanceSummary[] = [];
  const debtors: { userId: string; name: string; cents: number }[] = [];
  const creditors: { userId: string; name: string; cents: number }[] = [];

  for (const m of memberMap.values()) {
    const netCents = m.paidCents - m.shareCents + m.settledOutCents - m.settledInCents;

    memberBalances.push({
      userId: m.userId,
      name: m.name,
      email: m.email,
      avatar: m.avatar,
      role: m.role,
      totalPaid: fromCents(m.paidCents),
      totalOwedShare: fromCents(m.shareCents),
      settlementsPaid: fromCents(m.settledOutCents),
      settlementsReceived: fromCents(m.settledInCents),
      netBalance: fromCents(netCents),
    });

    if (netCents < 0) debtors.push({ userId: m.userId, name: m.name, cents: Math.abs(netCents) });
    else if (netCents > 0) creditors.push({ userId: m.userId, name: m.name, cents: netCents });
  }

  debtors.sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));
  creditors.sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));

  const transfers: SimplifiedTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const transferCents = Math.min(d.cents, c.cents);

    if (transferCents > 0) {
      transfers.push({
        fromUserId: d.userId,
        fromName: d.name,
        toUserId: c.userId,
        toName: c.name,
        amount: fromCents(transferCents),
      });
    }

    d.cents -= transferCents;
    c.cents -= transferCents;
    if (d.cents === 0) i++;
    if (c.cents === 0) j++;
  }

  memberBalances.sort((a, b) => b.netBalance - a.netBalance);

  return {
    groupId,
    groupName,
    currency,
    totalExpenses: fromCents(totalExpenseCents),
    totalCompletedSettlements: fromCents(totalSettlementCents),
    memberBalances,
    transfers,
    history,
  };
}

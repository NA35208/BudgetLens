import { Response } from "express";
import { Types } from "mongoose";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Alert } from "../models/Alert";
import { Expense } from "../models/Expense";
import { Group } from "../models/Group";
import { Notification } from "../models/Notification";
import { Settlement } from "../models/Settlement";
import { computeGroupBalances } from "../services/finance.service";
import { asyncHandler } from "../utils/asyncHandler";

export const getMemberDashboard = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id;
  const now = new Date();
  const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

  const activeGroups = await Group.find({ "members.user": userId, status: "active" }).populate(
    "members.user",
    "name email avatar role"
  );
  const groupIds = activeGroups.map((g) => g._id);

  const [allExpenses, allSettlements, pendingSettlements, notifications, openAlerts] = await Promise.all([
    Expense.find({ group: { $in: groupIds } })
      .populate("group", "name currency type")
      .populate("paidBy", "name email avatar")
      .populate("shares.user", "name email avatar")
      .sort({ expenseDate: -1, createdAt: -1 }),
    Settlement.find({ group: { $in: groupIds } })
      .populate("paidBy", "name email avatar")
      .populate("receivedBy", "name email avatar"),
    Settlement.find({ group: { $in: groupIds }, status: "pending" })
      .populate("group", "name currency")
      .populate("paidBy", "name email avatar")
      .populate("receivedBy", "name email avatar")
      .sort({ paymentDate: -1 })
      .limit(8),
    Notification.find({ user: userId }).sort({ createdAt: -1 }).limit(8),
    Alert.countDocuments({ group: { $in: groupIds }, reviewStatus: "open" }),
  ]);

  let amountIOwe = 0;
  let amountOwedToMe = 0;

  const groupBalances = activeGroups.map((group) => {
    const gId = group._id.toString();
    const report = computeGroupBalances({
      groupId: gId,
      groupName: group.name,
      currency: group.currency,
      members: group.members as unknown as {
        user: { _id: Types.ObjectId; name: string; email: string; avatar?: string };
        role: string;
      }[],
      expenses: allExpenses.filter((e) => e.group._id.toString() === gId) as never,
      settlements: allSettlements.filter((s) => s.group.toString() === gId) as never,
    });

    const me = report.memberBalances.find((m) => m.userId === userId.toString());
    const myNetBalance = me?.netBalance ?? 0;
    if (myNetBalance < 0) amountIOwe += Math.abs(myNetBalance);
    else if (myNetBalance > 0) amountOwedToMe += myNetBalance;

    return {
      groupId: gId,
      groupName: group.name,
      type: group.type,
      currency: group.currency,
      totalExpenses: report.totalExpenses,
      memberCount: group.members.length,
      myNetBalance,
    };
  });

  const monthlyExpensesList = allExpenses.filter((e) => new Date(e.expenseDate) >= currentMonthStart);
  const totalMonthlyExpenses = monthlyExpensesList.reduce((sum, e) => sum + e.amount, 0);

  const categoryMap = new Map<string, number>();
  for (const exp of allExpenses) categoryMap.set(exp.category, (categoryMap.get(exp.category) ?? 0) + exp.amount);

  const spendingByCategory = Array.from(categoryMap.entries())
    .map(([category, amount]) => ({ category, amount: Number(amount.toFixed(2)) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 7);

  const monthBuckets = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthBuckets.set(key, 0);
  }
  for (const exp of allExpenses) {
    const d = new Date(exp.expenseDate);
    if (d >= sixMonthsAgo) {
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      if (monthBuckets.has(key)) monthBuckets.set(key, (monthBuckets.get(key) ?? 0) + exp.amount);
    }
  }

  const monthlySpendingChart = Array.from(monthBuckets.entries()).map(([month, amount]) => {
    const [y, m] = month.split("-").map(Number);
    const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    return { month, label, amount: Number(amount.toFixed(2)) };
  });

  res.status(200).json({
    success: true,
    data: {
      kpis: {
        totalActiveGroups: activeGroups.length,
        totalMonthlyExpenses: Number(totalMonthlyExpenses.toFixed(2)),
        amountIOwe: Number(amountIOwe.toFixed(2)),
        amountOwedToMe: Number(amountOwedToMe.toFixed(2)),
        openAlertsCount: openAlerts,
        unreadNotificationsCount: notifications.filter((n) => !n.isRead).length,
        currency: req.user!.preferences?.currency || "MAD",
      },
      recentTransactions: allExpenses.slice(0, 8),
      spendingByCategory,
      monthlySpendingChart,
      groupBalances,
      pendingSettlements,
      recentNotifications: notifications,
    },
  });
});

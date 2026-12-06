import { Response } from "express";
import { Types } from "mongoose";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Alert } from "../models/Alert";
import { Expense } from "../models/Expense";
import { Group } from "../models/Group";
import { detectExpenseAnomaly } from "../services/ai.service";
import { createNotifications, recordAuditLog } from "../services/audit.service";
import { calculateExpenseShares } from "../services/finance.service";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

export const listExpenses = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id;
  const { groupId, category, search, splitMethod } = req.query;

  let allowedGroupIds: Types.ObjectId[] = [];
  if (req.user!.role === "admin" && req.query.scope === "all") {
    const allGroups = await Group.find({}, "_id");
    allowedGroupIds = allGroups.map((g) => g._id);
  } else {
    const myGroups = await Group.find({ "members.user": userId }, "_id");
    allowedGroupIds = myGroups.map((g) => g._id);
  }

  const query: Record<string, unknown> = { group: { $in: allowedGroupIds } };

  if (groupId && typeof groupId === "string" && groupId !== "all") {
    const isAllowed = allowedGroupIds.some((id) => id.toString() === groupId);
    if (!isAllowed) throw new ApiError(403, "You do not have access to this group's expenses");
    query.group = new Types.ObjectId(groupId);
  }
  if (category && typeof category === "string" && category !== "all") query.category = category;
  if (splitMethod && typeof splitMethod === "string" && splitMethod !== "all") query.splitMethod = splitMethod;
  if (search && typeof search === "string" && search.trim()) {
    const regex = new RegExp(search.trim(), "i");
    query.$or = [{ title: regex }, { description: regex }, { notes: regex }];
  }

  const expenses = await Expense.find(query)
    .populate("group", "name currency type")
    .populate("paidBy", "name email avatar")
    .populate("shares.user", "name email avatar")
    .populate("excludedMembers", "name email")
    .sort({ expenseDate: -1, createdAt: -1 });

  res.status(200).json({ success: true, data: { expenses } });
});

export const createExpense = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const {
    groupId, title, description, amount, currency, category,
    paidBy, splitMethod, splitBetween, excludedMembers, shares: rawShares,
    expenseDate, notes, aiSuggested,
  } = req.body;

  const group = await Group.findById(groupId);
  if (!group) throw new ApiError(404, "Group not found");

  const isMember = group.members.some((m) => m.user.toString() === user._id.toString()) || user.role === "admin";
  if (!isMember) throw new ApiError(403, "You are not a member of this group");

  const memberIds = new Set(group.members.map((m) => m.user.toString()));
  if (!memberIds.has(paidBy)) throw new ApiError(400, "Payer must be a member of the group");
  for (const pid of splitBetween as string[]) {
    if (!memberIds.has(pid)) throw new ApiError(400, "All split participants must belong to the group");
  }

  const calculated = calculateExpenseShares({
    totalAmount: amount,
    splitMethod,
    participantIds: splitBetween,
    excludedMemberIds: excludedMembers,
    rawShares,
  });

  const parsedDate = expenseDate ? new Date(expenseDate) : new Date();
  const historyExpenses = await Expense.find({ group: group._id }).sort({ expenseDate: -1 }).limit(30).lean();

  const expense = await Expense.create({
    title,
    description,
    amount,
    currency: currency || group.currency,
    category,
    paidBy: new Types.ObjectId(paidBy),
    group: group._id,
    splitBetween: calculated.splitBetween,
    excludedMembers: calculated.excludedMembers,
    shares: calculated.shares,
    expenseDate: parsedDate,
    notes,
    splitMethod,
    aiSuggested: Boolean(aiSuggested),
    createdBy: user._id,
  });

  const populated = await Expense.findById(expense._id)
    .populate("group", "name currency type")
    .populate("paidBy", "name email avatar")
    .populate("shares.user", "name email avatar")
    .populate("excludedMembers", "name email");

  const otherMembers = group.members.filter((m) => m.user.toString() !== user._id.toString());
  await createNotifications(
    otherMembers.map((m) => ({
      userId: m.user,
      groupId: group._id,
      type: "expense_added",
      title: `New expense in ${group.name}`,
      message: `${user.name} logged "${expense.title}" (${expense.amount.toFixed(2)} ${expense.currency}).`,
      relatedId: expense._id.toString(),
      link: `/expenses`,
    }))
  );

  let createdAlert = null;
  try {
    const anomaly = await detectExpenseAnomaly({
      expense: {
        id: expense._id.toString(),
        title: expense.title,
        amount: expense.amount,
        category: expense.category,
        notes: expense.notes,
        expenseDate: expense.expenseDate.toISOString(),
        splitMethod: expense.splitMethod,
        participantCount: calculated.shares.length,
        groupMemberCount: group.members.length,
      },
      history: historyExpenses.map((h) => ({
        id: h._id.toString(),
        title: h.title,
        amount: h.amount,
        category: h.category,
        expenseDate: new Date(h.expenseDate).toISOString(),
      })),
      currency: expense.currency,
    });

    if (anomaly.isAnomaly) {
      createdAlert = await Alert.create({
        group: group._id,
        expense: expense._id,
        severity: anomaly.severity,
        category: anomaly.category,
        reason: anomaly.reason,
        confidence: anomaly.confidence,
        reviewStatus: "open",
      });

      await createNotifications(
        group.members.map((m) => ({
          userId: m.user,
          groupId: group._id,
          type: "unusual_alert",
          title: `Unusual expense alert (${anomaly.severity.replace("_", " ")})`,
          message: `${expense.title}: ${anomaly.reason}`,
          relatedId: createdAlert!._id.toString(),
          link: `/alerts`,
        }))
      );
    }
  } catch (err) {
    console.error("Anomaly detection check failed:", err);
  }

  await recordAuditLog({
    actorId: user._id,
    actorName: user.name,
    groupId: group._id,
    action: "EXPENSE_CREATED",
    entityType: "expense",
    entityId: expense._id.toString(),
    details: { title: expense.title, amount: expense.amount, currency: expense.currency, splitMethod: expense.splitMethod },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: "Expense recorded successfully",
    data: { expense: populated, alert: createdAlert },
  });
});

export const updateExpense = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const expense = await Expense.findById(req.params.expenseId);
  if (!expense) throw new ApiError(404, "Expense not found");

  const group = await Group.findById(expense.group);
  if (!group) throw new ApiError(404, "Associated group not found");

  const member = group.members.find((m) => m.user.toString() === user._id.toString());
  if (!member && user.role !== "admin") throw new ApiError(403, "You do not have permission to edit this expense");

  const {
    title, description, amount, currency, category,
    paidBy, splitMethod, splitBetween, excludedMembers, shares: rawShares,
    expenseDate, notes,
  } = req.body;

  const nextAmount = amount ?? expense.amount;
  const nextSplitMethod = splitMethod ?? expense.splitMethod;
  const nextParticipants = splitBetween ?? expense.splitBetween.map((id) => id.toString());
  const nextExcluded = excludedMembers ?? expense.excludedMembers.map((id) => id.toString());

  const calculated = calculateExpenseShares({
    totalAmount: nextAmount,
    splitMethod: nextSplitMethod,
    participantIds: nextParticipants,
    excludedMemberIds: nextExcluded,
    rawShares:
      rawShares ??
      expense.shares.map((s) => ({
        userId: s.user.toString(),
        amount: s.amount,
        percentage: s.percentage,
      })),
  });

  if (title !== undefined) expense.title = title;
  if (description !== undefined) expense.description = description;
  if (amount !== undefined) expense.amount = amount;
  if (currency !== undefined) expense.currency = currency;
  if (category !== undefined) expense.category = category;
  if (paidBy !== undefined) expense.paidBy = new Types.ObjectId(paidBy);
  if (expenseDate !== undefined) expense.expenseDate = new Date(expenseDate);
  if (notes !== undefined) expense.notes = notes;
  expense.splitMethod = nextSplitMethod;
  expense.splitBetween = calculated.splitBetween;
  expense.excludedMembers = calculated.excludedMembers;
  expense.shares = calculated.shares;

  await expense.save();

  const populated = await Expense.findById(expense._id)
    .populate("group", "name currency type")
    .populate("paidBy", "name email avatar")
    .populate("shares.user", "name email avatar")
    .populate("excludedMembers", "name email");

  await recordAuditLog({
    actorId: user._id,
    actorName: user.name,
    groupId: group._id,
    action: "EXPENSE_UPDATED",
    entityType: "expense",
    entityId: expense._id.toString(),
    details: { title: expense.title, amount: expense.amount },
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, message: "Expense updated successfully", data: { expense: populated } });
});

export const deleteExpense = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const expense = await Expense.findById(req.params.expenseId);
  if (!expense) throw new ApiError(404, "Expense not found");

  const group = await Group.findById(expense.group);
  if (!group) throw new ApiError(404, "Group not found");

  const member = group.members.find((m) => m.user.toString() === user._id.toString());
  const canDelete =
    user.role === "admin" ||
    member?.role === "admin" ||
    expense.createdBy.toString() === user._id.toString() ||
    expense.paidBy.toString() === user._id.toString();

  if (!canDelete) throw new ApiError(403, "Only the payer, creator, or a group admin can delete this expense");

  await Promise.all([Alert.deleteMany({ expense: expense._id }), Expense.deleteOne({ _id: expense._id })]);

  await recordAuditLog({
    actorId: user._id,
    actorName: user.name,
    groupId: group._id,
    action: "EXPENSE_DELETED",
    entityType: "expense",
    entityId: expense._id.toString(),
    details: { title: expense.title, amount: expense.amount },
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, message: "Expense deleted successfully" });
});

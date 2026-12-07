import bcrypt from "bcryptjs";
import { Response } from "express";
import { Types } from "mongoose";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { AuditLog } from "../models/AuditLog";
import { Expense } from "../models/Expense";
import { DEFAULT_GROUP_CATEGORIES, Group } from "../models/Group";
import { Settlement } from "../models/Settlement";
import { User } from "../models/User";
import { createNotifications, recordAuditLog } from "../services/audit.service";
import { computeGroupBalances } from "../services/finance.service";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

export const listMyGroups = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id;
  const statusFilter = (req.query.status as string) || "all";

  const query: Record<string, unknown> =
    req.user!.role === "admin" && req.query.scope === "all" ? {} : { "members.user": userId };
  if (statusFilter !== "all") query.status = statusFilter;

  const groups = await Group.find(query)
    .populate("members.user", "name email avatar role")
    .populate("createdBy", "name email")
    .sort({ updatedAt: -1 });

  const groupIds = groups.map((g) => g._id);
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: { $in: groupIds } })
      .populate("paidBy", "name email avatar")
      .populate("shares.user", "name email avatar"),
    Settlement.find({ group: { $in: groupIds }, status: "completed" })
      .populate("paidBy", "name email avatar")
      .populate("receivedBy", "name email avatar"),
  ]);

  const enriched = groups.map((group) => {
    const gId = group._id.toString();
    const gExpenses = expenses.filter((e) => e.group.toString() === gId);
    const gSettlements = settlements.filter((s) => s.group.toString() === gId);

    const balances = computeGroupBalances({
      groupId: gId,
      groupName: group.name,
      currency: group.currency,
      members: group.members as unknown as {
        user: { _id: Types.ObjectId; name: string; email: string; avatar?: string };
        role: string;
      }[],
      expenses: gExpenses as never,
      settlements: gSettlements as never,
    });

    const myBalance = balances.memberBalances.find((m) => m.userId === userId.toString())?.netBalance ?? 0;

    return {
      ...group.toObject(),
      totalSpending: balances.totalExpenses,
      expenseCount: gExpenses.length,
      myNetBalance: myBalance,
    };
  });

  res.status(200).json({ success: true, data: { groups: enriched } });
});

export const createGroup = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const { name, description, type, defaultSplitRule, currency, categories, memberEmails } = req.body;

  const members: { user: Types.ObjectId; role: "admin" | "member" | "viewer"; joinedAt: Date }[] = [
    { user: user._id, role: "admin", joinedAt: new Date() },
  ];
  const addedEmails = new Set<string>([user.email.toLowerCase()]);

  if (Array.isArray(memberEmails) && memberEmails.length > 0) {
    const invitedUsers = await User.find({
      email: { $in: memberEmails.map((e: string) => e.toLowerCase()) },
    });
    for (const invited of invitedUsers) {
      if (!addedEmails.has(invited.email.toLowerCase())) {
        members.push({ user: invited._id, role: "member", joinedAt: new Date() });
        addedEmails.add(invited.email.toLowerCase());
      }
    }
  }

  const group = await Group.create({
    name,
    description,
    type,
    createdBy: user._id,
    members,
    defaultSplitRule,
    currency,
    categories: categories && categories.length > 0 ? categories : [...DEFAULT_GROUP_CATEGORIES],
  });

  const populated = await Group.findById(group._id)
    .populate("members.user", "name email avatar role")
    .populate("createdBy", "name email");

  await recordAuditLog({
    actorId: user._id,
    actorName: user.name,
    groupId: group._id,
    action: "GROUP_CREATED",
    entityType: "group",
    entityId: group._id.toString(),
    details: { name: group.name, currency: group.currency, type: group.type },
    ipAddress: req.ip,
  });

  const invitedNotifications = members
    .filter((m) => m.user.toString() !== user._id.toString())
    .map((m) => ({
      userId: m.user,
      groupId: group._id,
      type: "group_member_added" as const,
      title: `Added to ${group.name}`,
      message: `${user.name} added you to the "${group.name}" expense group.`,
      relatedId: group._id.toString(),
      link: `/groups/${group._id.toString()}`,
    }));
  await createNotifications(invitedNotifications);

  res.status(201).json({ success: true, message: "Group created successfully", data: { group: populated } });
});

export const getGroupDetails = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const groupId = req.params.groupId;
  const group = await Group.findById(groupId)
    .populate("members.user", "name email avatar role")
    .populate("createdBy", "name email");

  if (!group) throw new ApiError(404, "Group not found");

  const [expenses, settlements, activities] = await Promise.all([
    Expense.find({ group: group._id })
      .populate("paidBy", "name email avatar")
      .populate("shares.user", "name email avatar")
      .populate("excludedMembers", "name email")
      .sort({ expenseDate: -1, createdAt: -1 }),
    Settlement.find({ group: group._id })
      .populate("paidBy", "name email avatar")
      .populate("receivedBy", "name email avatar")
      .populate("confirmedBy", "name email")
      .sort({ paymentDate: -1, createdAt: -1 }),
    AuditLog.find({ group: group._id }).sort({ createdAt: -1 }).limit(30),
  ]);

  const balances = computeGroupBalances({
    groupId: group._id.toString(),
    groupName: group.name,
    currency: group.currency,
    members: group.members as unknown as {
      user: { _id: Types.ObjectId; name: string; email: string; avatar?: string };
      role: string;
    }[],
    expenses: expenses as never,
    settlements: settlements as never,
  });

  const categoryTotals = new Map<string, number>();
  const monthlyTotals = new Map<string, number>();

  for (const exp of expenses) {
    categoryTotals.set(exp.category, (categoryTotals.get(exp.category) ?? 0) + exp.amount);
    const d = new Date(exp.expenseDate);
    const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    monthlyTotals.set(monthKey, (monthlyTotals.get(monthKey) ?? 0) + exp.amount);
  }

  const categoryBreakdown = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({ category, amount: Number(amount.toFixed(2)) }))
    .sort((a, b) => b.amount - a.amount);

  const monthlySeries = Array.from(monthlyTotals.entries())
    .map(([month, amount]) => ({ month, amount: Number(amount.toFixed(2)) }))
    .sort((a, b) => a.month.localeCompare(b.month));

  res.status(200).json({
    success: true,
    data: {
      group,
      myGroupRole: req.groupRole,
      balances,
      expenses,
      settlements,
      activities,
      analytics: { categoryBreakdown, monthlySeries },
    },
  });
});

export const updateGroup = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const group = req.group!;
  const { name, description, type, defaultSplitRule, currency, categories, status } = req.body;

  if (name !== undefined) group.name = name;
  if (description !== undefined) group.description = description;
  if (type !== undefined) group.type = type;
  if (defaultSplitRule !== undefined) group.defaultSplitRule = defaultSplitRule;
  if (currency !== undefined) group.currency = currency;
  if (categories !== undefined) group.categories = categories;
  if (status !== undefined) group.status = status;

  await group.save();
  const populated = await Group.findById(group._id)
    .populate("members.user", "name email avatar role")
    .populate("createdBy", "name email");

  await recordAuditLog({
    actorId: req.user!._id,
    actorName: req.user!.name,
    groupId: group._id,
    action: "GROUP_UPDATED",
    entityType: "group",
    entityId: group._id.toString(),
    details: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, message: "Group updated successfully", data: { group: populated } });
});

export const deleteOrArchiveGroup = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const group = req.group!;
  const mode = req.query.mode === "hard" ? "hard" : "archive";

  if (mode === "hard") {
    await Promise.all([
      Expense.deleteMany({ group: group._id }),
      Settlement.deleteMany({ group: group._id }),
      Group.deleteOne({ _id: group._id }),
    ]);
    await recordAuditLog({
      actorId: req.user!._id,
      actorName: req.user!.name,
      action: "GROUP_DELETED",
      entityType: "group",
      entityId: group._id.toString(),
      details: { name: group.name },
      ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Group permanently deleted" });
    return;
  }

  group.status = "archived";
  await group.save();
  await recordAuditLog({
    actorId: req.user!._id,
    actorName: req.user!.name,
    groupId: group._id,
    action: "GROUP_ARCHIVED",
    entityType: "group",
    entityId: group._id.toString(),
    ipAddress: req.ip,
  });
  res.status(200).json({ success: true, message: "Group archived successfully", data: { group } });
});

export const addGroupMember = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const group = req.group!;
  const { email, name, role } = req.body;

  let userToAdd = await User.findOne({ email: email.toLowerCase() });
  let tempPasswordCreated = false;

  if (!userToAdd) {
    if (!name) {
      throw new ApiError(404, "No user found with this email. Provide a full name to invite and create a member profile.");
    }
    const passwordHash = await bcrypt.hash("BudgetLens2026!", 12);
    userToAdd = await User.create({ name, email: email.toLowerCase(), passwordHash, role: "member" });
    tempPasswordCreated = true;
  }

  const alreadyMember = group.members.some((m) => m.user.toString() === userToAdd!._id.toString());
  if (alreadyMember) throw new ApiError(409, `${userToAdd.name} is already a member of this group`);

  group.members.push({ user: userToAdd._id, role: role || "member", joinedAt: new Date() });
  await group.save();

  const populated = await Group.findById(group._id)
    .populate("members.user", "name email avatar role")
    .populate("createdBy", "name email");

  await recordAuditLog({
    actorId: req.user!._id,
    actorName: req.user!.name,
    groupId: group._id,
    action: "MEMBER_ADDED",
    entityType: "group",
    entityId: group._id.toString(),
    details: { addedUserId: userToAdd._id.toString(), email: userToAdd.email, role },
    ipAddress: req.ip,
  });

  await createNotifications([
    {
      userId: userToAdd._id,
      groupId: group._id,
      type: "group_member_added",
      title: `Added to ${group.name}`,
      message: `${req.user!.name} added you to ${group.name} as ${role || "member"}.`,
      relatedId: group._id.toString(),
      link: `/groups/${group._id.toString()}`,
    },
  ]);

  res.status(200).json({
    success: true,
    message: tempPasswordCreated
      ? `${userToAdd.name} was provisioned and added to the group`
      : `${userToAdd.name} added to the group`,
    data: { group: populated },
  });
});

export const updateGroupMemberRole = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const group = req.group!;
  const targetUserId = req.params.userId;
  const { role } = req.body;

  const member = group.members.find((m) => m.user.toString() === targetUserId);
  if (!member) throw new ApiError(404, "Member not found in this group");

  const adminCount = group.members.filter((m) => m.role === "admin").length;
  if (member.role === "admin" && role !== "admin" && adminCount <= 1) {
    throw new ApiError(400, "Group must have at least one administrator");
  }

  member.role = role;
  await group.save();
  const populated = await Group.findById(group._id)
    .populate("members.user", "name email avatar role")
    .populate("createdBy", "name email");

  await recordAuditLog({
    actorId: req.user!._id,
    actorName: req.user!.name,
    groupId: group._id,
    action: "MEMBER_ROLE_UPDATED",
    entityType: "group",
    entityId: group._id.toString(),
    details: { targetUserId, role },
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, message: "Member role updated", data: { group: populated } });
});

export const removeGroupMember = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const group = req.group!;
  const targetUserId = req.params.userId;

  const memberIndex = group.members.findIndex((m) => m.user.toString() === targetUserId);
  if (memberIndex === -1) throw new ApiError(404, "Member not found in this group");

  const member = group.members[memberIndex];
  const adminCount = group.members.filter((m) => m.role === "admin").length;
  if (member.role === "admin" && adminCount <= 1) {
    throw new ApiError(400, "Cannot remove the only administrator of the group");
  }

  group.members.splice(memberIndex, 1);
  await group.save();
  const populated = await Group.findById(group._id)
    .populate("members.user", "name email avatar role")
    .populate("createdBy", "name email");

  await recordAuditLog({
    actorId: req.user!._id,
    actorName: req.user!.name,
    groupId: group._id,
    action: "MEMBER_REMOVED",
    entityType: "group",
    entityId: group._id.toString(),
    details: { removedUserId: targetUserId },
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, message: "Member removed from group", data: { group: populated } });
});

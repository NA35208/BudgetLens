import { Response } from "express";
import { Types } from "mongoose";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Alert } from "../models/Alert";
import { AuditLog } from "../models/AuditLog";
import { Expense } from "../models/Expense";
import { Group } from "../models/Group";
import { Settlement } from "../models/Settlement";
import { User } from "../models/User";
import { recordAuditLog } from "../services/audit.service";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

async function resolveAdminScope(user: NonNullable<AuthenticatedRequest["user"]>) {
  if (user.role === "admin") {
    const groups = await Group.find({}).select("_id");
    return { isPlatformAdmin: true, adminGroupIds: groups.map((g) => g._id) };
  }

  const adminGroups = await Group.find({
    members: { $elemMatch: { user: user._id, role: "admin" } },
  }).select("_id");

  if (adminGroups.length === 0) {
    throw new ApiError(403, "Administrator privileges (platform or group admin) are required");
  }

  return { isPlatformAdmin: false, adminGroupIds: adminGroups.map((g) => g._id) };
}

export const getAdminOverview = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const scope = await resolveAdminScope(req.user!);
  const groupFilter = { group: { $in: scope.adminGroupIds } };

  const [groups, usersCount, expenses, settlements, alerts, auditLogs] = await Promise.all([
    Group.find({ _id: { $in: scope.adminGroupIds } })
      .populate("members.user", "name email avatar role status")
      .populate("createdBy", "name email")
      .sort({ updatedAt: -1 }),
    scope.isPlatformAdmin ? User.countDocuments() : Promise.resolve(0),
    Expense.find(groupFilter).populate("group", "name currency").populate("paidBy", "name email").sort({ expenseDate: -1 }).limit(50),
    Settlement.find(groupFilter).populate("group", "name currency").populate("paidBy", "name email").populate("receivedBy", "name email").sort({ paymentDate: -1 }).limit(50),
    Alert.find(groupFilter).populate("group", "name currency").populate({ path: "expense", populate: { path: "paidBy", select: "name email" } }).sort({ createdAt: -1 }).limit(50),
    AuditLog.find(scope.isPlatformAdmin ? {} : { group: { $in: scope.adminGroupIds } }).populate("actor", "name email").populate("group", "name").sort({ createdAt: -1 }).limit(80),
  ]);

  const uniqueMemberIds = new Set<string>();
  for (const g of groups) {
    for (const m of g.members) {
      const u = m.user as unknown as { _id: Types.ObjectId } | null;
      if (u?._id) uniqueMemberIds.add(u._id.toString());
    }
  }

  const members = scope.isPlatformAdmin
    ? await User.find({}).select("-passwordHash").sort({ createdAt: -1 })
    : await User.find({ _id: { $in: Array.from(uniqueMemberIds).map((id) => new Types.ObjectId(id)) } })
        .select("-passwordHash")
        .sort({ createdAt: -1 });

  const totalExpenseVolume = expenses.reduce((s, e) => s + e.amount, 0);
  const openAlertsCount = alerts.filter((a) => a.reviewStatus === "open").length;
  const pendingSettlementsCount = settlements.filter((s) => s.status === "pending").length;

  const groupAnalytics = groups.map((g) => {
    const gExps = expenses.filter((e) => (e.group as unknown as { _id: Types.ObjectId })._id.toString() === g._id.toString());
    const total = gExps.reduce((s, e) => s + e.amount, 0);
    return {
      groupId: g._id.toString(),
      name: g.name,
      type: g.type,
      currency: g.currency,
      memberCount: g.members.length,
      expenseCount: gExps.length,
      totalSpending: Number(total.toFixed(2)),
      status: g.status,
    };
  });

  res.status(200).json({
    success: true,
    data: {
      isPlatformAdmin: scope.isPlatformAdmin,
      stats: {
        totalGroups: groups.length,
        totalMembers: scope.isPlatformAdmin ? usersCount : uniqueMemberIds.size,
        totalExpenseVolume: Number(totalExpenseVolume.toFixed(2)),
        openAlertsCount,
        pendingSettlementsCount,
      },
      groups,
      members,
      expenses,
      settlements,
      alerts,
      auditLogs,
      groupAnalytics,
    },
  });
});

export const adminUpdateGroupConfig = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const scope = await resolveAdminScope(req.user!);
  const { groupId } = req.params;

  const allowed = scope.adminGroupIds.some((id) => id.toString() === groupId);
  if (!allowed) throw new ApiError(403, "You do not have admin access to this group");

  const group = await Group.findById(groupId);
  if (!group) throw new ApiError(404, "Group not found");

  const { defaultSplitRule, categories, status, currency } = req.body;
  if (defaultSplitRule) group.defaultSplitRule = defaultSplitRule;
  if (Array.isArray(categories) && categories.length > 0) group.categories = categories;
  if (status) group.status = status;
  if (currency) group.currency = currency;

  await group.save();
  await recordAuditLog({
    actorId: req.user!._id,
    actorName: req.user!.name,
    groupId: group._id,
    action: "ADMIN_GROUP_CONFIG_UPDATED",
    entityType: "group",
    entityId: group._id.toString(),
    details: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({ success: true, message: "Group configuration updated", data: { group } });
});

export const adminUpdateUser = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (req.user!.role !== "admin") throw new ApiError(403, "Only platform administrators can modify global user accounts");

  const target = await User.findById(req.params.userId);
  if (!target) throw new ApiError(404, "User not found");

  const { role, status } = req.body;
  if (role && ["member", "admin"].includes(role)) target.role = role;
  if (status && ["active", "suspended"].includes(status)) target.status = status;

  await target.save();
  await recordAuditLog({
    actorId: req.user!._id,
    actorName: req.user!.name,
    action: "ADMIN_USER_UPDATED",
    entityType: "user",
    entityId: target._id.toString(),
    details: { role: target.role, status: target.status },
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: "User updated",
    data: {
      user: { id: target._id.toString(), name: target.name, email: target.email, role: target.role, status: target.status },
    },
  });
});

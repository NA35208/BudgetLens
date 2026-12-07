"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminUpdateUser = exports.adminUpdateGroupConfig = exports.getAdminOverview = void 0;
const mongoose_1 = require("mongoose");
const Alert_1 = require("../models/Alert");
const AuditLog_1 = require("../models/AuditLog");
const Expense_1 = require("../models/Expense");
const Group_1 = require("../models/Group");
const Settlement_1 = require("../models/Settlement");
const User_1 = require("../models/User");
const audit_service_1 = require("../services/audit.service");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
async function resolveAdminScope(user) {
    if (user.role === "admin") {
        const groups = await Group_1.Group.find({}).select("_id");
        return { isPlatformAdmin: true, adminGroupIds: groups.map((g) => g._id) };
    }
    const adminGroups = await Group_1.Group.find({
        members: { $elemMatch: { user: user._id, role: "admin" } },
    }).select("_id");
    if (adminGroups.length === 0) {
        throw new ApiError_1.ApiError(403, "Administrator privileges (platform or group admin) are required");
    }
    return { isPlatformAdmin: false, adminGroupIds: adminGroups.map((g) => g._id) };
}
exports.getAdminOverview = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const scope = await resolveAdminScope(req.user);
    const groupFilter = { group: { $in: scope.adminGroupIds } };
    const [groups, usersCount, expenses, settlements, alerts, auditLogs] = await Promise.all([
        Group_1.Group.find({ _id: { $in: scope.adminGroupIds } })
            .populate("members.user", "name email avatar role status")
            .populate("createdBy", "name email")
            .sort({ updatedAt: -1 }),
        scope.isPlatformAdmin ? User_1.User.countDocuments() : Promise.resolve(0),
        Expense_1.Expense.find(groupFilter).populate("group", "name currency").populate("paidBy", "name email").sort({ expenseDate: -1 }).limit(50),
        Settlement_1.Settlement.find(groupFilter).populate("group", "name currency").populate("paidBy", "name email").populate("receivedBy", "name email").sort({ paymentDate: -1 }).limit(50),
        Alert_1.Alert.find(groupFilter).populate("group", "name currency").populate({ path: "expense", populate: { path: "paidBy", select: "name email" } }).sort({ createdAt: -1 }).limit(50),
        AuditLog_1.AuditLog.find(scope.isPlatformAdmin ? {} : { group: { $in: scope.adminGroupIds } }).populate("actor", "name email").populate("group", "name").sort({ createdAt: -1 }).limit(80),
    ]);
    const uniqueMemberIds = new Set();
    for (const g of groups) {
        for (const m of g.members) {
            const u = m.user;
            if (u?._id)
                uniqueMemberIds.add(u._id.toString());
        }
    }
    const members = scope.isPlatformAdmin
        ? await User_1.User.find({}).select("-passwordHash").sort({ createdAt: -1 })
        : await User_1.User.find({ _id: { $in: Array.from(uniqueMemberIds).map((id) => new mongoose_1.Types.ObjectId(id)) } })
            .select("-passwordHash")
            .sort({ createdAt: -1 });
    const totalExpenseVolume = expenses.reduce((s, e) => s + e.amount, 0);
    const openAlertsCount = alerts.filter((a) => a.reviewStatus === "open").length;
    const pendingSettlementsCount = settlements.filter((s) => s.status === "pending").length;
    const groupAnalytics = groups.map((g) => {
        const gExps = expenses.filter((e) => e.group._id.toString() === g._id.toString());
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
exports.adminUpdateGroupConfig = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const scope = await resolveAdminScope(req.user);
    const { groupId } = req.params;
    const allowed = scope.adminGroupIds.some((id) => id.toString() === groupId);
    if (!allowed)
        throw new ApiError_1.ApiError(403, "You do not have admin access to this group");
    const group = await Group_1.Group.findById(groupId);
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const { defaultSplitRule, categories, status, currency } = req.body;
    if (defaultSplitRule)
        group.defaultSplitRule = defaultSplitRule;
    if (Array.isArray(categories) && categories.length > 0)
        group.categories = categories;
    if (status)
        group.status = status;
    if (currency)
        group.currency = currency;
    await group.save();
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
        groupId: group._id,
        action: "ADMIN_GROUP_CONFIG_UPDATED",
        entityType: "group",
        entityId: group._id.toString(),
        details: req.body,
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Group configuration updated", data: { group } });
});
exports.adminUpdateUser = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    if (req.user.role !== "admin")
        throw new ApiError_1.ApiError(403, "Only platform administrators can modify global user accounts");
    const target = await User_1.User.findById(req.params.userId);
    if (!target)
        throw new ApiError_1.ApiError(404, "User not found");
    const { role, status } = req.body;
    if (role && ["member", "admin"].includes(role))
        target.role = role;
    if (status && ["active", "suspended"].includes(status))
        target.status = status;
    await target.save();
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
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

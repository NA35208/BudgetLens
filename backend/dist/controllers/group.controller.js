"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeGroupMember = exports.updateGroupMemberRole = exports.addGroupMember = exports.deleteOrArchiveGroup = exports.updateGroup = exports.getGroupDetails = exports.createGroup = exports.listMyGroups = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const AuditLog_1 = require("../models/AuditLog");
const Expense_1 = require("../models/Expense");
const Group_1 = require("../models/Group");
const Settlement_1 = require("../models/Settlement");
const User_1 = require("../models/User");
const audit_service_1 = require("../services/audit.service");
const finance_service_1 = require("../services/finance.service");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
exports.listMyGroups = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user._id;
    const statusFilter = req.query.status || "all";
    const query = req.user.role === "admin" && req.query.scope === "all" ? {} : { "members.user": userId };
    if (statusFilter !== "all")
        query.status = statusFilter;
    const groups = await Group_1.Group.find(query)
        .populate("members.user", "name email avatar role")
        .populate("createdBy", "name email")
        .sort({ updatedAt: -1 });
    const groupIds = groups.map((g) => g._id);
    const [expenses, settlements] = await Promise.all([
        Expense_1.Expense.find({ group: { $in: groupIds } })
            .populate("paidBy", "name email avatar")
            .populate("shares.user", "name email avatar"),
        Settlement_1.Settlement.find({ group: { $in: groupIds }, status: "completed" })
            .populate("paidBy", "name email avatar")
            .populate("receivedBy", "name email avatar"),
    ]);
    const enriched = groups.map((group) => {
        const gId = group._id.toString();
        const gExpenses = expenses.filter((e) => e.group.toString() === gId);
        const gSettlements = settlements.filter((s) => s.group.toString() === gId);
        const balances = (0, finance_service_1.computeGroupBalances)({
            groupId: gId,
            groupName: group.name,
            currency: group.currency,
            members: group.members,
            expenses: gExpenses,
            settlements: gSettlements,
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
exports.createGroup = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const user = req.user;
    const { name, description, type, defaultSplitRule, currency, categories, memberEmails } = req.body;
    const members = [
        { user: user._id, role: "admin", joinedAt: new Date() },
    ];
    const addedEmails = new Set([user.email.toLowerCase()]);
    if (Array.isArray(memberEmails) && memberEmails.length > 0) {
        const invitedUsers = await User_1.User.find({
            email: { $in: memberEmails.map((e) => e.toLowerCase()) },
        });
        for (const invited of invitedUsers) {
            if (!addedEmails.has(invited.email.toLowerCase())) {
                members.push({ user: invited._id, role: "member", joinedAt: new Date() });
                addedEmails.add(invited.email.toLowerCase());
            }
        }
    }
    const group = await Group_1.Group.create({
        name,
        description,
        type,
        createdBy: user._id,
        members,
        defaultSplitRule,
        currency,
        categories: categories && categories.length > 0 ? categories : [...Group_1.DEFAULT_GROUP_CATEGORIES],
    });
    const populated = await Group_1.Group.findById(group._id)
        .populate("members.user", "name email avatar role")
        .populate("createdBy", "name email");
    await (0, audit_service_1.recordAuditLog)({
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
        type: "group_member_added",
        title: `Added to ${group.name}`,
        message: `${user.name} added you to the "${group.name}" expense group.`,
        relatedId: group._id.toString(),
        link: `/groups/${group._id.toString()}`,
    }));
    await (0, audit_service_1.createNotifications)(invitedNotifications);
    res.status(201).json({ success: true, message: "Group created successfully", data: { group: populated } });
});
exports.getGroupDetails = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const groupId = req.params.groupId;
    const group = await Group_1.Group.findById(groupId)
        .populate("members.user", "name email avatar role")
        .populate("createdBy", "name email");
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const [expenses, settlements, activities] = await Promise.all([
        Expense_1.Expense.find({ group: group._id })
            .populate("paidBy", "name email avatar")
            .populate("shares.user", "name email avatar")
            .populate("excludedMembers", "name email")
            .sort({ expenseDate: -1, createdAt: -1 }),
        Settlement_1.Settlement.find({ group: group._id })
            .populate("paidBy", "name email avatar")
            .populate("receivedBy", "name email avatar")
            .populate("confirmedBy", "name email")
            .sort({ paymentDate: -1, createdAt: -1 }),
        AuditLog_1.AuditLog.find({ group: group._id }).sort({ createdAt: -1 }).limit(30),
    ]);
    const balances = (0, finance_service_1.computeGroupBalances)({
        groupId: group._id.toString(),
        groupName: group.name,
        currency: group.currency,
        members: group.members,
        expenses: expenses,
        settlements: settlements,
    });
    const categoryTotals = new Map();
    const monthlyTotals = new Map();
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
exports.updateGroup = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const group = req.group;
    const { name, description, type, defaultSplitRule, currency, categories, status } = req.body;
    if (name !== undefined)
        group.name = name;
    if (description !== undefined)
        group.description = description;
    if (type !== undefined)
        group.type = type;
    if (defaultSplitRule !== undefined)
        group.defaultSplitRule = defaultSplitRule;
    if (currency !== undefined)
        group.currency = currency;
    if (categories !== undefined)
        group.categories = categories;
    if (status !== undefined)
        group.status = status;
    await group.save();
    const populated = await Group_1.Group.findById(group._id)
        .populate("members.user", "name email avatar role")
        .populate("createdBy", "name email");
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
        groupId: group._id,
        action: "GROUP_UPDATED",
        entityType: "group",
        entityId: group._id.toString(),
        details: req.body,
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Group updated successfully", data: { group: populated } });
});
exports.deleteOrArchiveGroup = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const group = req.group;
    const mode = req.query.mode === "hard" ? "hard" : "archive";
    if (mode === "hard") {
        await Promise.all([
            Expense_1.Expense.deleteMany({ group: group._id }),
            Settlement_1.Settlement.deleteMany({ group: group._id }),
            Group_1.Group.deleteOne({ _id: group._id }),
        ]);
        await (0, audit_service_1.recordAuditLog)({
            actorId: req.user._id,
            actorName: req.user.name,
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
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
        groupId: group._id,
        action: "GROUP_ARCHIVED",
        entityType: "group",
        entityId: group._id.toString(),
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Group archived successfully", data: { group } });
});
exports.addGroupMember = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const group = req.group;
    const { email, name, role } = req.body;
    let userToAdd = await User_1.User.findOne({ email: email.toLowerCase() });
    let tempPasswordCreated = false;
    if (!userToAdd) {
        if (!name) {
            throw new ApiError_1.ApiError(404, "No user found with this email. Provide a full name to invite and create a member profile.");
        }
        const passwordHash = await bcryptjs_1.default.hash("BudgetLens2026!", 12);
        userToAdd = await User_1.User.create({ name, email: email.toLowerCase(), passwordHash, role: "member" });
        tempPasswordCreated = true;
    }
    const alreadyMember = group.members.some((m) => m.user.toString() === userToAdd._id.toString());
    if (alreadyMember)
        throw new ApiError_1.ApiError(409, `${userToAdd.name} is already a member of this group`);
    group.members.push({ user: userToAdd._id, role: role || "member", joinedAt: new Date() });
    await group.save();
    const populated = await Group_1.Group.findById(group._id)
        .populate("members.user", "name email avatar role")
        .populate("createdBy", "name email");
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
        groupId: group._id,
        action: "MEMBER_ADDED",
        entityType: "group",
        entityId: group._id.toString(),
        details: { addedUserId: userToAdd._id.toString(), email: userToAdd.email, role },
        ipAddress: req.ip,
    });
    await (0, audit_service_1.createNotifications)([
        {
            userId: userToAdd._id,
            groupId: group._id,
            type: "group_member_added",
            title: `Added to ${group.name}`,
            message: `${req.user.name} added you to ${group.name} as ${role || "member"}.`,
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
exports.updateGroupMemberRole = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const group = req.group;
    const targetUserId = req.params.userId;
    const { role } = req.body;
    const member = group.members.find((m) => m.user.toString() === targetUserId);
    if (!member)
        throw new ApiError_1.ApiError(404, "Member not found in this group");
    const adminCount = group.members.filter((m) => m.role === "admin").length;
    if (member.role === "admin" && role === "member" && adminCount <= 1) {
        throw new ApiError_1.ApiError(400, "Group must have at least one administrator");
    }
    member.role = role;
    await group.save();
    const populated = await Group_1.Group.findById(group._id)
        .populate("members.user", "name email avatar role")
        .populate("createdBy", "name email");
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
        groupId: group._id,
        action: "MEMBER_ROLE_UPDATED",
        entityType: "group",
        entityId: group._id.toString(),
        details: { targetUserId, role },
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Member role updated", data: { group: populated } });
});
exports.removeGroupMember = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const group = req.group;
    const targetUserId = req.params.userId;
    const memberIndex = group.members.findIndex((m) => m.user.toString() === targetUserId);
    if (memberIndex === -1)
        throw new ApiError_1.ApiError(404, "Member not found in this group");
    const member = group.members[memberIndex];
    const adminCount = group.members.filter((m) => m.role === "admin").length;
    if (member.role === "admin" && adminCount <= 1) {
        throw new ApiError_1.ApiError(400, "Cannot remove the only administrator of the group");
    }
    group.members.splice(memberIndex, 1);
    await group.save();
    const populated = await Group_1.Group.findById(group._id)
        .populate("members.user", "name email avatar role")
        .populate("createdBy", "name email");
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
        groupId: group._id,
        action: "MEMBER_REMOVED",
        entityType: "group",
        entityId: group._id.toString(),
        details: { removedUserId: targetUserId },
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Member removed from group", data: { group: populated } });
});

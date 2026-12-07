"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteExpense = exports.updateExpense = exports.createExpense = exports.listExpenses = void 0;
const mongoose_1 = require("mongoose");
const Alert_1 = require("../models/Alert");
const Expense_1 = require("../models/Expense");
const Group_1 = require("../models/Group");
const ai_service_1 = require("../services/ai.service");
const audit_service_1 = require("../services/audit.service");
const finance_service_1 = require("../services/finance.service");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
async function evaluateAndRecordExpenseAnomaly(params) {
    const { expense, group, participantCount, isUpdate = false } = params;
    try {
        const historyExpenses = await Expense_1.Expense.find({
            group: group._id,
            _id: { $ne: expense._id },
        })
            .sort({ expenseDate: -1 })
            .limit(30)
            .lean();
        const anomaly = await (0, ai_service_1.detectExpenseAnomaly)({
            expense: {
                id: expense._id.toString(),
                title: expense.title,
                amount: expense.amount,
                category: expense.category,
                notes: expense.notes,
                expenseDate: expense.expenseDate.toISOString(),
                splitMethod: expense.splitMethod,
                participantCount,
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
        if (!anomaly.isAnomaly) {
            return null;
        }
        if (isUpdate) {
            const existingOpen = await Alert_1.Alert.findOne({ expense: expense._id, reviewStatus: "open" });
            if (existingOpen) {
                existingOpen.severity = anomaly.severity;
                existingOpen.category = anomaly.category;
                existingOpen.reason = anomaly.reason;
                existingOpen.confidence = anomaly.confidence;
                await existingOpen.save();
                return existingOpen;
            }
        }
        const createdAlert = await Alert_1.Alert.create({
            group: group._id,
            expense: expense._id,
            severity: anomaly.severity,
            category: anomaly.category,
            reason: anomaly.reason,
            confidence: anomaly.confidence,
            reviewStatus: "open",
        });
        await (0, audit_service_1.createNotifications)(group.members.map((m) => ({
            userId: m.user,
            groupId: group._id,
            type: "unusual_alert",
            title: `Unusual expense alert (${anomaly.severity.replace("_", " ")})`,
            message: `${expense.title}: ${anomaly.reason}`,
            relatedId: createdAlert._id.toString(),
            link: `/alerts`,
        })));
        return createdAlert;
    }
    catch (err) {
        console.error("Anomaly detection check failed:", err);
        return null;
    }
}
exports.listExpenses = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user._id;
    const { groupId, category, search, splitMethod, paidBy, dateFrom, dateTo, alertFlag } = req.query;
    let allowedGroupIds = [];
    if (req.user.role === "admin" && req.query.scope === "all") {
        const allGroups = await Group_1.Group.find({}, "_id");
        allowedGroupIds = allGroups.map((g) => g._id);
    }
    else {
        const myGroups = await Group_1.Group.find({ "members.user": userId }, "_id");
        allowedGroupIds = myGroups.map((g) => g._id);
    }
    const query = { group: { $in: allowedGroupIds } };
    if (groupId && typeof groupId === "string" && groupId !== "all") {
        const isAllowed = allowedGroupIds.some((id) => id.toString() === groupId);
        if (!isAllowed)
            throw new ApiError_1.ApiError(403, "You do not have access to this group's expenses");
        query.group = new mongoose_1.Types.ObjectId(groupId);
    }
    if (category && typeof category === "string" && category !== "all")
        query.category = category;
    if (splitMethod && typeof splitMethod === "string" && splitMethod !== "all")
        query.splitMethod = splitMethod;
    if (paidBy && typeof paidBy === "string" && paidBy !== "all" && mongoose_1.Types.ObjectId.isValid(paidBy)) {
        query.paidBy = new mongoose_1.Types.ObjectId(paidBy);
    }
    if ((dateFrom && typeof dateFrom === "string") || (dateTo && typeof dateTo === "string")) {
        const dateFilter = {};
        if (dateFrom && typeof dateFrom === "string") {
            const d = new Date(dateFrom);
            if (!Number.isNaN(d.getTime()))
                dateFilter.$gte = d;
        }
        if (dateTo && typeof dateTo === "string") {
            const d = new Date(dateTo);
            if (!Number.isNaN(d.getTime())) {
                d.setUTCHours(23, 59, 59, 999);
                dateFilter.$lte = d;
            }
        }
        if (Object.keys(dateFilter).length > 0)
            query.expenseDate = dateFilter;
    }
    if (search && typeof search === "string" && search.trim()) {
        const regex = new RegExp(search.trim(), "i");
        query.$or = [{ title: regex }, { description: regex }, { notes: regex }];
    }
    const expenses = await Expense_1.Expense.find(query)
        .populate("group", "name currency type")
        .populate("paidBy", "name email avatar")
        .populate("shares.user", "name email avatar")
        .populate("excludedMembers", "name email")
        .sort({ expenseDate: -1, createdAt: -1 });
    const expenseIds = expenses.map((e) => e._id);
    const alerts = await Alert_1.Alert.find({ expense: { $in: expenseIds } })
        .select("expense severity reviewStatus category reason")
        .sort({ createdAt: -1 })
        .lean();
    const alertMap = new Map();
    for (const al of alerts) {
        const key = al.expense.toString();
        if (!alertMap.has(key)) {
            alertMap.set(key, {
                _id: al._id.toString(),
                severity: al.severity,
                reviewStatus: al.reviewStatus,
                category: al.category,
                reason: al.reason,
            });
        }
    }
    let enriched = expenses.map((e) => ({
        ...e.toObject(),
        alert: alertMap.get(e._id.toString()) ?? null,
    }));
    if (alertFlag === "flagged") {
        enriched = enriched.filter((e) => e.alert !== null);
    }
    else if (alertFlag === "normal") {
        enriched = enriched.filter((e) => e.alert === null);
    }
    res.status(200).json({ success: true, data: { expenses: enriched } });
});
exports.createExpense = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const user = req.user;
    const { groupId, title, description, amount, currency, category, paidBy, splitMethod, splitBetween, excludedMembers, shares: rawShares, expenseDate, notes, aiSuggested, } = req.body;
    const group = await Group_1.Group.findById(groupId);
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const memberEntry = group.members.find((m) => m.user.toString() === user._id.toString());
    if (!memberEntry && user.role !== "admin")
        throw new ApiError_1.ApiError(403, "You are not a member of this group");
    if (memberEntry?.role === "viewer" && user.role !== "admin") {
        throw new ApiError_1.ApiError(403, "Viewers have read-only access and cannot log expenses");
    }
    const memberIds = new Set(group.members.map((m) => m.user.toString()));
    if (!memberIds.has(paidBy))
        throw new ApiError_1.ApiError(400, "Payer must be a member of the group");
    for (const pid of splitBetween) {
        if (!memberIds.has(pid))
            throw new ApiError_1.ApiError(400, "All split participants must belong to the group");
    }
    const calculated = (0, finance_service_1.calculateExpenseShares)({
        totalAmount: amount,
        splitMethod,
        participantIds: splitBetween,
        excludedMemberIds: excludedMembers,
        rawShares,
    });
    const parsedDate = expenseDate ? new Date(expenseDate) : new Date();
    const expense = await Expense_1.Expense.create({
        title,
        description,
        amount,
        currency: currency || group.currency,
        category,
        paidBy: new mongoose_1.Types.ObjectId(paidBy),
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
    const populated = await Expense_1.Expense.findById(expense._id)
        .populate("group", "name currency type")
        .populate("paidBy", "name email avatar")
        .populate("shares.user", "name email avatar")
        .populate("excludedMembers", "name email");
    const otherMembers = group.members.filter((m) => m.user.toString() !== user._id.toString());
    await (0, audit_service_1.createNotifications)(otherMembers.map((m) => ({
        userId: m.user,
        groupId: group._id,
        type: "expense_added",
        title: `New expense in ${group.name}`,
        message: `${user.name} logged "${expense.title}" (${expense.amount.toFixed(2)} ${expense.currency}).`,
        relatedId: expense._id.toString(),
        link: `/expenses`,
    })));
    const createdAlert = await evaluateAndRecordExpenseAnomaly({
        expense,
        group,
        participantCount: calculated.shares.length,
        isUpdate: false,
    });
    await (0, audit_service_1.recordAuditLog)({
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
exports.updateExpense = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const user = req.user;
    const expense = await Expense_1.Expense.findById(req.params.expenseId);
    if (!expense)
        throw new ApiError_1.ApiError(404, "Expense not found");
    const group = await Group_1.Group.findById(expense.group);
    if (!group)
        throw new ApiError_1.ApiError(404, "Associated group not found");
    const member = group.members.find((m) => m.user.toString() === user._id.toString());
    if (!member && user.role !== "admin")
        throw new ApiError_1.ApiError(403, "You do not have permission to edit this expense");
    if (member?.role === "viewer" && user.role !== "admin") {
        throw new ApiError_1.ApiError(403, "Viewers have read-only access and cannot edit expenses");
    }
    const { title, description, amount, currency, category, paidBy, splitMethod, splitBetween, excludedMembers, shares: rawShares, expenseDate, notes, } = req.body;
    const memberIds = new Set(group.members.map((m) => m.user.toString()));
    if (paidBy !== undefined && !memberIds.has(paidBy)) {
        throw new ApiError_1.ApiError(400, "Payer must be a member of the group");
    }
    if (Array.isArray(splitBetween)) {
        for (const pid of splitBetween) {
            if (!memberIds.has(pid))
                throw new ApiError_1.ApiError(400, "All split participants must belong to the group");
        }
    }
    const nextAmount = amount ?? expense.amount;
    const nextSplitMethod = splitMethod ?? expense.splitMethod;
    const nextParticipants = splitBetween ?? expense.splitBetween.map((id) => id.toString());
    const nextExcluded = excludedMembers ?? expense.excludedMembers.map((id) => id.toString());
    const calculated = (0, finance_service_1.calculateExpenseShares)({
        totalAmount: nextAmount,
        splitMethod: nextSplitMethod,
        participantIds: nextParticipants,
        excludedMemberIds: nextExcluded,
        rawShares: rawShares ??
            expense.shares.map((s) => ({
                userId: s.user.toString(),
                amount: s.amount,
                percentage: s.percentage,
            })),
    });
    if (title !== undefined)
        expense.title = title;
    if (description !== undefined)
        expense.description = description;
    if (amount !== undefined)
        expense.amount = amount;
    if (currency !== undefined)
        expense.currency = currency;
    if (category !== undefined)
        expense.category = category;
    if (paidBy !== undefined)
        expense.paidBy = new mongoose_1.Types.ObjectId(paidBy);
    if (expenseDate !== undefined)
        expense.expenseDate = new Date(expenseDate);
    if (notes !== undefined)
        expense.notes = notes;
    expense.splitMethod = nextSplitMethod;
    expense.splitBetween = calculated.splitBetween;
    expense.excludedMembers = calculated.excludedMembers;
    expense.shares = calculated.shares;
    await expense.save();
    const populated = await Expense_1.Expense.findById(expense._id)
        .populate("group", "name currency type")
        .populate("paidBy", "name email avatar")
        .populate("shares.user", "name email avatar")
        .populate("excludedMembers", "name email");
    const updatedAlert = await evaluateAndRecordExpenseAnomaly({
        expense,
        group,
        participantCount: calculated.shares.length,
        isUpdate: true,
    });
    await (0, audit_service_1.recordAuditLog)({
        actorId: user._id,
        actorName: user.name,
        groupId: group._id,
        action: "EXPENSE_UPDATED",
        entityType: "expense",
        entityId: expense._id.toString(),
        details: { title: expense.title, amount: expense.amount },
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Expense updated successfully", data: { expense: populated, alert: updatedAlert } });
});
exports.deleteExpense = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const user = req.user;
    const expense = await Expense_1.Expense.findById(req.params.expenseId);
    if (!expense)
        throw new ApiError_1.ApiError(404, "Expense not found");
    const group = await Group_1.Group.findById(expense.group);
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const member = group.members.find((m) => m.user.toString() === user._id.toString());
    const canDelete = user.role === "admin" ||
        member?.role === "admin" ||
        (member?.role !== "viewer" &&
            (expense.createdBy.toString() === user._id.toString() ||
                expense.paidBy.toString() === user._id.toString()));
    if (!canDelete)
        throw new ApiError_1.ApiError(403, "Only the payer, creator, or a group admin can delete this expense");
    await Promise.all([Alert_1.Alert.deleteMany({ expense: expense._id }), Expense_1.Expense.deleteOne({ _id: expense._id })]);
    await (0, audit_service_1.recordAuditLog)({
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

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOrGenerateMonthlyDigest = exports.reviewAlert = exports.listAlerts = exports.suggestExpenseSplit = void 0;
const mongoose_1 = require("mongoose");
const Alert_1 = require("../models/Alert");
const Expense_1 = require("../models/Expense");
const Group_1 = require("../models/Group");
const MonthlyDigest_1 = require("../models/MonthlyDigest");
const Settlement_1 = require("../models/Settlement");
const ai_service_1 = require("../services/ai.service");
const audit_service_1 = require("../services/audit.service");
const finance_service_1 = require("../services/finance.service");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
exports.suggestExpenseSplit = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const { groupId, note, amount, title } = req.body;
    const group = await Group_1.Group.findById(groupId).populate("members.user", "name email");
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const isMember = group.members.some((m) => m.user._id.toString() === req.user._id.toString()) ||
        req.user.role === "admin";
    if (!isMember)
        throw new ApiError_1.ApiError(403, "You are not a member of this group");
    const members = group.members.map((m) => {
        const u = m.user;
        return { id: u._id.toString(), name: u.name, email: u.email };
    });
    const suggestion = await (0, ai_service_1.requestSplitSuggestion)({
        note,
        amount,
        title,
        currency: group.currency,
        members,
        categories: group.categories,
    });
    res.status(200).json({ success: true, data: { suggestion } });
});
exports.listAlerts = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user._id;
    const { groupId, severity, reviewStatus } = req.query;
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
        if (!isAllowed) {
            throw new ApiError_1.ApiError(403, "You do not have access to this group's alerts");
        }
        query.group = new mongoose_1.Types.ObjectId(groupId);
    }
    if (severity && typeof severity === "string" && severity !== "all")
        query.severity = severity;
    if (reviewStatus && typeof reviewStatus === "string" && reviewStatus !== "all")
        query.reviewStatus = reviewStatus;
    const alerts = await Alert_1.Alert.find(query)
        .populate("group", "name currency")
        .populate({ path: "expense", populate: { path: "paidBy", select: "name email avatar" } })
        .populate("reviewedBy", "name email")
        .sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: { alerts } });
});
exports.reviewAlert = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const alert = await Alert_1.Alert.findById(req.params.alertId);
    if (!alert)
        throw new ApiError_1.ApiError(404, "Alert not found");
    const group = await Group_1.Group.findById(alert.group);
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const memberEntry = group.members.find((m) => m.user.toString() === req.user._id.toString());
    if (!memberEntry && req.user.role !== "admin") {
        throw new ApiError_1.ApiError(403, "You do not have access to review this alert");
    }
    if (memberEntry?.role === "viewer" && req.user.role !== "admin") {
        throw new ApiError_1.ApiError(403, "Viewers have read-only access and cannot modify alert status");
    }
    const { reviewStatus, reviewNotes } = req.body;
    alert.reviewStatus = reviewStatus;
    alert.reviewNotes = reviewNotes ?? alert.reviewNotes;
    alert.reviewedBy = req.user._id;
    alert.reviewedAt = new Date();
    await alert.save();
    const populated = await Alert_1.Alert.findById(alert._id)
        .populate("group", "name currency")
        .populate({ path: "expense", populate: { path: "paidBy", select: "name email avatar" } })
        .populate("reviewedBy", "name email");
    await (0, audit_service_1.recordAuditLog)({
        actorId: req.user._id,
        actorName: req.user.name,
        groupId: group._id,
        action: "ALERT_REVIEWED",
        entityType: "alert",
        entityId: alert._id.toString(),
        details: { reviewStatus, reviewNotes },
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: "Alert review updated", data: { alert: populated } });
});
exports.getOrGenerateMonthlyDigest = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user._id;
    const now = new Date();
    const defaultMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const month = typeof req.query.month === "string" && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : typeof req.body?.month === "string" && /^\d{4}-\d{2}$/.test(req.body.month)
            ? req.body.month
            : defaultMonth;
    const groupId = typeof req.query.groupId === "string"
        ? req.query.groupId
        : typeof req.body?.groupId === "string"
            ? req.body.groupId
            : "all";
    const forceRegenerate = req.method === "POST" || req.query.refresh === "true";
    let targetGroups;
    if (groupId && groupId !== "all") {
        const requestedGroup = await Group_1.Group.findById(groupId).populate("members.user", "name email avatar role");
        if (!requestedGroup) {
            throw new ApiError_1.ApiError(404, "Group not found");
        }
        const hasAccess = req.user.role === "admin" ||
            requestedGroup.members.some((m) => m.user._id.toString() === userId.toString());
        if (!hasAccess) {
            throw new ApiError_1.ApiError(403, "Group not found or access denied");
        }
        targetGroups = [requestedGroup];
    }
    else {
        targetGroups = await Group_1.Group.find({ "members.user": userId }).populate("members.user", "name email avatar role");
    }
    const digestGroupObjId = groupId && groupId !== "all" ? new mongoose_1.Types.ObjectId(groupId) : undefined;
    const cacheFilter = digestGroupObjId
        ? { month, group: digestGroupObjId }
        : { month, group: null, generatedBy: req.user._id };
    if (!forceRegenerate) {
        const existing = await MonthlyDigest_1.MonthlyDigest.findOne(cacheFilter).sort({ updatedAt: -1 });
        if (existing) {
            res.status(200).json({ success: true, data: { digest: existing } });
            return;
        }
    }
    const [year, mon] = month.split("-").map(Number);
    const monthStart = new Date(Date.UTC(year, mon - 1, 1));
    const monthEnd = new Date(Date.UTC(year, mon, 1));
    const prevStart = new Date(Date.UTC(year, mon - 2, 1));
    const targetGroupIds = targetGroups.map((g) => g._id);
    const [currExpenses, prevExpenses, allGroupExpenses, allGroupSettlements, monthAlerts] = await Promise.all([
        Expense_1.Expense.find({ group: { $in: targetGroupIds }, expenseDate: { $gte: monthStart, $lt: monthEnd } }).populate("paidBy", "name email"),
        Expense_1.Expense.find({ group: { $in: targetGroupIds }, expenseDate: { $gte: prevStart, $lt: monthStart } }),
        Expense_1.Expense.find({ group: { $in: targetGroupIds } }).populate("paidBy", "name email avatar").populate("shares.user", "name email avatar"),
        Settlement_1.Settlement.find({ group: { $in: targetGroupIds } }).populate("paidBy", "name email avatar").populate("receivedBy", "name email avatar"),
        Alert_1.Alert.find({ group: { $in: targetGroupIds }, createdAt: { $gte: monthStart, $lt: monthEnd } }).populate("expense", "title amount"),
    ]);
    const totalSpending = currExpenses.reduce((sum, e) => sum + e.amount, 0);
    const previousMonthSpending = prevExpenses.reduce((sum, e) => sum + e.amount, 0);
    const changePercentage = previousMonthSpending > 0 ? ((totalSpending - previousMonthSpending) / previousMonthSpending) * 100 : 0;
    const catMap = new Map();
    const contributorMap = new Map();
    for (const exp of currExpenses) {
        const prevCat = catMap.get(exp.category) ?? { amount: 0, count: 0 };
        catMap.set(exp.category, { amount: prevCat.amount + exp.amount, count: prevCat.count + 1 });
        const payer = exp.paidBy;
        const pid = payer._id.toString();
        const prevContrib = contributorMap.get(pid) ?? { user: payer._id, name: payer.name, totalPaid: 0, expenseCount: 0 };
        contributorMap.set(pid, {
            ...prevContrib,
            totalPaid: prevContrib.totalPaid + exp.amount,
            expenseCount: prevContrib.expenseCount + 1,
        });
    }
    const categoryBreakdown = Array.from(catMap.entries())
        .map(([category, v]) => ({
        category,
        amount: Number(v.amount.toFixed(2)),
        percentage: totalSpending > 0 ? Number(((v.amount / totalSpending) * 100).toFixed(1)) : 0,
        count: v.count,
    }))
        .sort((a, b) => b.amount - a.amount);
    const topContributors = Array.from(contributorMap.values())
        .map((c) => ({ ...c, totalPaid: Number(c.totalPaid.toFixed(2)) }))
        .sort((a, b) => b.totalPaid - a.totalPaid);
    const outstandingBalances = [];
    for (const g of targetGroups) {
        const gId = g._id.toString();
        const report = (0, finance_service_1.computeGroupBalances)({
            groupId: gId,
            groupName: g.name,
            currency: g.currency,
            members: g.members,
            expenses: allGroupExpenses.filter((e) => e.group.toString() === gId),
            settlements: allGroupSettlements.filter((s) => s.group.toString() === gId),
        });
        for (const t of report.transfers) {
            outstandingBalances.push({ fromUser: t.fromUserId, fromName: t.fromName, toUser: t.toUserId, toName: t.toName, amount: t.amount });
        }
    }
    const unusualExpenses = monthAlerts.map((a) => {
        const exp = a.expense;
        return {
            expenseId: exp?._id?.toString() ?? "",
            title: exp?.title ?? "Flagged expense",
            amount: exp?.amount ?? 0,
            severity: a.severity,
            reason: a.reason,
        };
    });
    const currency = targetGroups[0]?.currency || req.user.preferences?.currency || "MAD";
    const groupName = targetGroups.length === 1 ? targetGroups[0].name : "All Active Groups";
    const outstandingTotal = outstandingBalances.reduce((s, b) => s + b.amount, 0);
    const aiDigest = await (0, ai_service_1.generateMonthlyDigestInsights)({
        month,
        groupName,
        currency,
        totalSpending: Number(totalSpending.toFixed(2)),
        previousMonthSpending: Number(previousMonthSpending.toFixed(2)),
        changePercentage: Number(changePercentage.toFixed(1)),
        categoryBreakdown,
        topContributors: topContributors.map((c) => ({ name: c.name, totalPaid: c.totalPaid, expenseCount: c.expenseCount })),
        unusualExpensesCount: unusualExpenses.length,
        outstandingTotal: Number(outstandingTotal.toFixed(2)),
    });
    const digest = await MonthlyDigest_1.MonthlyDigest.findOneAndUpdate(cacheFilter, {
        month,
        group: digestGroupObjId ?? null,
        generatedBy: req.user._id,
        currency,
        totalSpending: Number(totalSpending.toFixed(2)),
        previousMonthSpending: Number(previousMonthSpending.toFixed(2)),
        changePercentage: Number(changePercentage.toFixed(1)),
        categoryBreakdown,
        topContributors,
        outstandingBalances,
        unusualExpenses,
        insights: aiDigest.insights,
        recommendations: aiDigest.recommendations,
        source: aiDigest.source,
    }, { upsert: true, new: true });
    if (forceRegenerate) {
        await (0, audit_service_1.createNotifications)([
            {
                userId: req.user._id,
                groupId: digestGroupObjId,
                type: "monthly_digest",
                title: `Monthly Digest Ready (${month})`,
                message: `Your AI financial digest for ${groupName} (${month}) has been generated.`,
                relatedId: digest._id.toString(),
                link: "/digest",
            },
        ]);
    }
    res.status(200).json({ success: true, data: { digest } });
});

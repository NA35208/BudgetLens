"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBalancesOverview = exports.updateSettlementStatus = exports.createSettlement = exports.listSettlements = void 0;
const mongoose_1 = require("mongoose");
const Expense_1 = require("../models/Expense");
const Group_1 = require("../models/Group");
const Settlement_1 = require("../models/Settlement");
const audit_service_1 = require("../services/audit.service");
const finance_service_1 = require("../services/finance.service");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
exports.listSettlements = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user._id;
    const { groupId, status, dateFrom, dateTo } = req.query;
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
            throw new ApiError_1.ApiError(403, "You do not have access to this group's settlements");
        }
        query.group = new mongoose_1.Types.ObjectId(groupId);
    }
    if (status && typeof status === "string" && status !== "all")
        query.status = status;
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
            query.paymentDate = dateFilter;
    }
    const settlements = await Settlement_1.Settlement.find(query)
        .populate("group", "name currency")
        .populate("paidBy", "name email avatar")
        .populate("receivedBy", "name email avatar")
        .populate("confirmedBy", "name email")
        .sort({ paymentDate: -1, createdAt: -1 });
    res.status(200).json({ success: true, data: { settlements } });
});
exports.createSettlement = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const user = req.user;
    const { groupId, paidBy, receivedBy, amount, currency, paymentDate, paymentMethod, notes, status } = req.body;
    if (paidBy === receivedBy)
        throw new ApiError_1.ApiError(400, "Payer and receiver cannot be the same member");
    const group = await Group_1.Group.findById(groupId);
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const memberEntry = group.members.find((m) => m.user.toString() === user._id.toString());
    if (!memberEntry && user.role !== "admin")
        throw new ApiError_1.ApiError(403, "You are not a member of this group");
    if (memberEntry?.role === "viewer" &&
        user.role !== "admin" &&
        paidBy !== user._id.toString() &&
        receivedBy !== user._id.toString()) {
        throw new ApiError_1.ApiError(403, "Viewers can only record settlements involving themselves");
    }
    const memberIds = new Set(group.members.map((m) => m.user.toString()));
    if (!memberIds.has(paidBy) || !memberIds.has(receivedBy)) {
        throw new ApiError_1.ApiError(400, "Both payer and receiver must be members of the group");
    }
    const finalStatus = status || "pending";
    const settlement = await Settlement_1.Settlement.create({
        group: group._id,
        paidBy: new mongoose_1.Types.ObjectId(paidBy),
        receivedBy: new mongoose_1.Types.ObjectId(receivedBy),
        amount,
        currency: currency || group.currency,
        status: finalStatus,
        paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
        paymentMethod,
        notes,
        createdBy: user._id,
        confirmedBy: finalStatus === "completed" ? user._id : undefined,
        confirmedAt: finalStatus === "completed" ? new Date() : undefined,
    });
    const populated = await Settlement_1.Settlement.findById(settlement._id)
        .populate("group", "name currency")
        .populate("paidBy", "name email avatar")
        .populate("receivedBy", "name email avatar")
        .populate("confirmedBy", "name email");
    const targetId = paidBy === user._id.toString() ? receivedBy : paidBy;
    await (0, audit_service_1.createNotifications)([
        {
            userId: targetId,
            groupId: group._id,
            type: finalStatus === "completed" ? "settlement_confirmed" : "settlement_proposed",
            title: finalStatus === "completed" ? `Settlement completed in ${group.name}` : `Settlement proposed in ${group.name}`,
            message: `${user.name} recorded a ${finalStatus} settlement of ${amount.toFixed(2)} ${settlement.currency}.`,
            relatedId: settlement._id.toString(),
            link: "/settlements",
        },
    ]);
    await (0, audit_service_1.recordAuditLog)({
        actorId: user._id,
        actorName: user.name,
        groupId: group._id,
        action: "SETTLEMENT_CREATED",
        entityType: "settlement",
        entityId: settlement._id.toString(),
        details: { amount, currency: settlement.currency, status: finalStatus },
        ipAddress: req.ip,
    });
    res.status(201).json({ success: true, message: "Settlement recorded successfully", data: { settlement: populated } });
});
exports.updateSettlementStatus = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const user = req.user;
    const settlement = await Settlement_1.Settlement.findById(req.params.settlementId);
    if (!settlement)
        throw new ApiError_1.ApiError(404, "Settlement not found");
    const group = await Group_1.Group.findById(settlement.group);
    if (!group)
        throw new ApiError_1.ApiError(404, "Group not found");
    const member = group.members.find((m) => m.user.toString() === user._id.toString());
    const isParty = settlement.paidBy.toString() === user._id.toString() ||
        settlement.receivedBy.toString() === user._id.toString() ||
        member?.role === "admin" ||
        user.role === "admin";
    if (!isParty)
        throw new ApiError_1.ApiError(403, "You are not authorized to update this settlement");
    const { status, notes } = req.body;
    settlement.status = status;
    if (notes !== undefined)
        settlement.notes = notes;
    if (status === "completed") {
        settlement.confirmedBy = user._id;
        settlement.confirmedAt = new Date();
    }
    await settlement.save();
    const populated = await Settlement_1.Settlement.findById(settlement._id)
        .populate("group", "name currency")
        .populate("paidBy", "name email avatar")
        .populate("receivedBy", "name email avatar")
        .populate("confirmedBy", "name email");
    const otherPartyId = settlement.paidBy.toString() === user._id.toString() ? settlement.receivedBy : settlement.paidBy;
    await (0, audit_service_1.createNotifications)([
        {
            userId: otherPartyId,
            groupId: group._id,
            type: status === "cancelled" ? "settlement_cancelled" : "settlement_confirmed",
            title: `Settlement ${status} in ${group.name}`,
            message: `${user.name} marked settlement of ${settlement.amount.toFixed(2)} ${settlement.currency} as ${status}.`,
            relatedId: settlement._id.toString(),
            link: "/settlements",
        },
    ]);
    await (0, audit_service_1.recordAuditLog)({
        actorId: user._id,
        actorName: user.name,
        groupId: group._id,
        action: `SETTLEMENT_${status.toUpperCase()}`,
        entityType: "settlement",
        entityId: settlement._id.toString(),
        details: { amount: settlement.amount, status },
        ipAddress: req.ip,
    });
    res.status(200).json({ success: true, message: `Settlement marked as ${status}`, data: { settlement: populated } });
});
exports.getBalancesOverview = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user._id;
    const { groupId } = req.query;
    const groupQuery = { "members.user": userId };
    if (groupId && typeof groupId === "string" && groupId !== "all") {
        const targetGroup = await Group_1.Group.findById(groupId);
        if (!targetGroup)
            throw new ApiError_1.ApiError(404, "Group not found");
        const hasAccess = req.user.role === "admin" ||
            targetGroup.members.some((m) => m.user.toString() === userId.toString());
        if (!hasAccess)
            throw new ApiError_1.ApiError(403, "You do not have access to this group's balances");
        groupQuery._id = targetGroup._id;
        if (req.user.role === "admin")
            delete groupQuery["members.user"];
    }
    const groups = await Group_1.Group.find(groupQuery).populate("members.user", "name email avatar role");
    const groupIds = groups.map((g) => g._id);
    const [expenses, settlements] = await Promise.all([
        Expense_1.Expense.find({ group: { $in: groupIds } })
            .populate("paidBy", "name email avatar")
            .populate("shares.user", "name email avatar"),
        Settlement_1.Settlement.find({ group: { $in: groupIds } })
            .populate("paidBy", "name email avatar")
            .populate("receivedBy", "name email avatar"),
    ]);
    const reports = groups.map((group) => {
        const gId = group._id.toString();
        return (0, finance_service_1.computeGroupBalances)({
            groupId: gId,
            groupName: group.name,
            currency: group.currency,
            members: group.members,
            expenses: expenses.filter((e) => e.group.toString() === gId),
            settlements: settlements.filter((s) => s.group.toString() === gId),
        });
    });
    let amountIOwe = 0;
    let amountOwedToMe = 0;
    for (const r of reports) {
        const me = r.memberBalances.find((m) => m.userId === userId.toString());
        if (me) {
            if (me.netBalance < 0)
                amountIOwe += Math.abs(me.netBalance);
            else if (me.netBalance > 0)
                amountOwedToMe += me.netBalance;
        }
    }
    res.status(200).json({
        success: true,
        data: {
            summary: {
                amountIOwe: Number(amountIOwe.toFixed(2)),
                amountOwedToMe: Number(amountOwedToMe.toFixed(2)),
                netBalance: Number((amountOwedToMe - amountIOwe).toFixed(2)),
            },
            groupReports: reports,
        },
    });
});

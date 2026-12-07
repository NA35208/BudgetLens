"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fromCents = exports.toCents = void 0;
exports.calculateExpenseShares = calculateExpenseShares;
exports.computeGroupBalances = computeGroupBalances;
const mongoose_1 = require("mongoose");
const ApiError_1 = require("../utils/ApiError");
const toCents = (value) => Math.round(value * 100);
exports.toCents = toCents;
const fromCents = (cents) => Math.round(cents) / 100;
exports.fromCents = fromCents;
function calculateExpenseShares(params) {
    const { totalAmount, splitMethod, participantIds, excludedMemberIds = [], rawShares = [] } = params;
    const totalCents = (0, exports.toCents)(totalAmount);
    if (totalCents <= 0) {
        throw new ApiError_1.ApiError(400, "Expense amount must be at least 0.01");
    }
    const excludedSet = new Set(excludedMemberIds.map((id) => id.toString()));
    const uniqueParticipants = Array.from(new Set(participantIds.map((id) => id.toString()))).filter((id) => !excludedSet.has(id));
    if (uniqueParticipants.length === 0) {
        throw new ApiError_1.ApiError(400, "At least one active participant is required after exclusions");
    }
    const computed = [];
    if (splitMethod === "equal" || splitMethod === "excluded") {
        const count = uniqueParticipants.length;
        const baseCents = Math.floor(totalCents / count);
        const remainder = totalCents - baseCents * count;
        uniqueParticipants.forEach((uid, index) => {
            const shareCents = baseCents + (index < remainder ? 1 : 0);
            computed.push({
                user: new mongoose_1.Types.ObjectId(uid),
                amount: (0, exports.fromCents)(shareCents),
                percentage: Number(((shareCents / totalCents) * 100).toFixed(2)),
            });
        });
    }
    else if (splitMethod === "percentage") {
        const pctMap = new Map();
        for (const item of rawShares) {
            if (uniqueParticipants.includes(item.userId.toString())) {
                pctMap.set(item.userId.toString(), Number(item.percentage ?? 0));
            }
        }
        const totalPct = uniqueParticipants.reduce((sum, uid) => sum + (pctMap.get(uid) ?? 0), 0);
        if (Math.abs(totalPct - 100) > 0.05) {
            throw new ApiError_1.ApiError(400, `Percentages must sum to 100% (currently ${totalPct.toFixed(2)}%)`);
        }
        const rawCentsList = uniqueParticipants.map((uid) => {
            const pct = pctMap.get(uid) ?? 0;
            if (pct < 0) {
                throw new ApiError_1.ApiError(400, "Share percentage cannot be negative");
            }
            const exact = (totalCents * pct) / 100;
            return { uid, pct, floorCents: Math.floor(exact), fraction: exact - Math.floor(exact) };
        });
        const allocated = rawCentsList.reduce((acc, item) => acc + item.floorCents, 0);
        let diff = totalCents - allocated;
        const sortedByFraction = [...rawCentsList].sort((a, b) => b.fraction - a.fraction);
        const bonusMap = new Map();
        for (let i = 0; i < sortedByFraction.length && diff > 0; i++) {
            bonusMap.set(sortedByFraction[i].uid, 1);
            diff -= 1;
        }
        for (const item of rawCentsList) {
            const finalCents = item.floorCents + (bonusMap.get(item.uid) ?? 0);
            computed.push({
                user: new mongoose_1.Types.ObjectId(item.uid),
                amount: (0, exports.fromCents)(finalCents),
                percentage: Number(item.pct.toFixed(2)),
            });
        }
    }
    else if (splitMethod === "exact" || splitMethod === "custom") {
        const amtMap = new Map();
        for (const item of rawShares) {
            if (uniqueParticipants.includes(item.userId.toString())) {
                amtMap.set(item.userId.toString(), Number(item.amount ?? 0));
            }
        }
        const centsList = uniqueParticipants.map((uid) => {
            const amt = amtMap.get(uid) ?? 0;
            if (amt < 0) {
                throw new ApiError_1.ApiError(400, "Share amount cannot be negative");
            }
            return { uid, cents: (0, exports.toCents)(amt) };
        });
        const sumCents = centsList.reduce((acc, item) => acc + item.cents, 0);
        if (Math.abs(sumCents - totalCents) > 1) {
            throw new ApiError_1.ApiError(400, `Sum of participant shares (${(0, exports.fromCents)(sumCents).toFixed(2)}) must equal total expense amount (${(0, exports.fromCents)(totalCents).toFixed(2)})`);
        }
        const drift = totalCents - sumCents;
        if (drift !== 0 && centsList.length > 0) {
            let maxIdx = 0;
            for (let i = 1; i < centsList.length; i++) {
                if (centsList[i].cents > centsList[maxIdx].cents)
                    maxIdx = i;
            }
            centsList[maxIdx].cents += drift;
        }
        for (const item of centsList) {
            computed.push({
                user: new mongoose_1.Types.ObjectId(item.uid),
                amount: (0, exports.fromCents)(item.cents),
                percentage: Number(((item.cents / totalCents) * 100).toFixed(2)),
            });
        }
    }
    else {
        throw new ApiError_1.ApiError(400, `Unsupported split method: ${splitMethod}`);
    }
    const finalSumCents = computed.reduce((sum, s) => sum + (0, exports.toCents)(s.amount), 0);
    if (finalSumCents !== totalCents) {
        throw new ApiError_1.ApiError(500, `Share conservation invariant failed: expected ${totalCents} cents, got ${finalSumCents}`);
    }
    return {
        splitBetween: uniqueParticipants.map((id) => new mongoose_1.Types.ObjectId(id)),
        excludedMembers: Array.from(excludedSet).map((id) => new mongoose_1.Types.ObjectId(id)),
        shares: computed,
    };
}
const extractId = (ref) => {
    if (ref instanceof mongoose_1.Types.ObjectId)
        return ref.toString();
    if (typeof ref === "object" && ref !== null && "_id" in ref) {
        return ref._id.toString();
    }
    return String(ref);
};
const extractName = (ref, fallbackMap) => {
    if (typeof ref === "object" && "name" in ref && ref.name)
        return ref.name;
    return fallbackMap.get(extractId(ref)) ?? "Member";
};
function computeGroupBalances(params) {
    const { groupId, groupName, currency, members, expenses, settlements } = params;
    const memberMap = new Map();
    const nameMap = new Map();
    for (const m of members) {
        if (!m.user || !m.user._id)
            continue;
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
    const ensureMember = (ref) => {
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
        return memberMap.get(id);
    };
    let totalExpenseCents = 0;
    let totalSettlementCents = 0;
    const history = [];
    for (const exp of expenses) {
        const payer = ensureMember(exp.paidBy);
        const expCents = (0, exports.toCents)(exp.amount);
        totalExpenseCents += expCents;
        payer.paidCents += expCents;
        for (const share of exp.shares) {
            const participant = ensureMember(share.user);
            participant.shareCents += (0, exports.toCents)(share.amount);
        }
        history.push({
            id: exp._id.toString(),
            type: "expense",
            title: exp.title,
            date: exp.expenseDate,
            amount: (0, exports.fromCents)(expCents),
            actorName: extractName(exp.paidBy, nameMap),
            impactDescription: `${extractName(exp.paidBy, nameMap)} paid ${(0, exports.fromCents)(expCents).toFixed(2)} ${currency} split across ${exp.shares.length} member(s)`,
        });
    }
    for (const stl of settlements) {
        if (stl.status !== "completed")
            continue;
        const payer = ensureMember(stl.paidBy);
        const receiver = ensureMember(stl.receivedBy);
        const stlCents = (0, exports.toCents)(stl.amount);
        totalSettlementCents += stlCents;
        payer.settledOutCents += stlCents;
        receiver.settledInCents += stlCents;
        history.push({
            id: stl._id.toString(),
            type: "settlement",
            title: `Settlement (${stl.paymentMethod.replace("_", " ")})`,
            date: stl.paymentDate,
            amount: (0, exports.fromCents)(stlCents),
            actorName: extractName(stl.paidBy, nameMap),
            impactDescription: `${extractName(stl.paidBy, nameMap)} paid ${extractName(stl.receivedBy, nameMap)} ${(0, exports.fromCents)(stlCents).toFixed(2)} ${currency}`,
        });
    }
    history.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const memberBalances = [];
    const debtors = [];
    const creditors = [];
    for (const m of memberMap.values()) {
        const netCents = m.paidCents - m.shareCents + m.settledOutCents - m.settledInCents;
        memberBalances.push({
            userId: m.userId,
            name: m.name,
            email: m.email,
            avatar: m.avatar,
            role: m.role,
            totalPaid: (0, exports.fromCents)(m.paidCents),
            totalOwedShare: (0, exports.fromCents)(m.shareCents),
            settlementsPaid: (0, exports.fromCents)(m.settledOutCents),
            settlementsReceived: (0, exports.fromCents)(m.settledInCents),
            netBalance: (0, exports.fromCents)(netCents),
        });
        if (netCents < 0)
            debtors.push({ userId: m.userId, name: m.name, cents: Math.abs(netCents) });
        else if (netCents > 0)
            creditors.push({ userId: m.userId, name: m.name, cents: netCents });
    }
    debtors.sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));
    creditors.sort((a, b) => b.cents - a.cents || a.userId.localeCompare(b.userId));
    const transfers = [];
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
                amount: (0, exports.fromCents)(transferCents),
            });
        }
        d.cents -= transferCents;
        c.cents -= transferCents;
        if (d.cents === 0)
            i++;
        if (c.cents === 0)
            j++;
    }
    memberBalances.sort((a, b) => b.netBalance - a.netBalance);
    return {
        groupId,
        groupName,
        currency,
        totalExpenses: (0, exports.fromCents)(totalExpenseCents),
        totalCompletedSettlements: (0, exports.fromCents)(totalSettlementCents),
        memberBalances,
        transfers,
        history,
    };
}

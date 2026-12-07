"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reviewAlertSchema = exports.aiMonthlyDigestResponseSchema = exports.aiDetectAnomalyResponseSchema = exports.aiSuggestSplitResponseSchema = exports.suggestSplitRequestSchema = void 0;
const zod_1 = require("zod");
exports.suggestSplitRequestSchema = zod_1.z.object({
    groupId: zod_1.z.string().min(1),
    note: zod_1.z.string().trim().min(3, "Please enter a natural-language expense note").max(1000),
    amount: zod_1.z.coerce.number().positive().optional(),
    title: zod_1.z.string().trim().max(160).optional(),
    paidBy: zod_1.z.string().optional(),
});
exports.aiSuggestSplitResponseSchema = zod_1.z.object({
    suggestedTitle: zod_1.z.string().min(1),
    suggestedCategory: zod_1.z.string().min(1),
    suggestedAmount: zod_1.z.number().positive().nullable().optional(),
    splitMethod: zod_1.z.enum(["equal", "percentage", "exact", "custom", "excluded"]),
    participantIds: zod_1.z.array(zod_1.z.string().min(1)).min(1),
    excludedMemberIds: zod_1.z.array(zod_1.z.string()).default([]),
    suggestedShares: zod_1.z
        .array(zod_1.z.object({
        userId: zod_1.z.string().min(1),
        name: zod_1.z.string(),
        amount: zod_1.z.number().min(0),
        percentage: zod_1.z.number().min(0).max(100),
    }))
        .optional(),
    explanation: zod_1.z.string().min(1),
    confidence: zod_1.z.number().min(0).max(1),
    source: zod_1.z.enum(["ai", "fallback"]).default("ai"),
});
exports.aiDetectAnomalyResponseSchema = zod_1.z.object({
    isAnomaly: zod_1.z.boolean(),
    severity: zod_1.z.enum(["info", "watch", "review_needed"]),
    category: zod_1.z.enum([
        "high_amount",
        "potential_duplicate",
        "category_spike",
        "unusual_note",
        "split_inconsistency",
    ]),
    reason: zod_1.z.string().min(1),
    confidence: zod_1.z.number().min(0).max(1),
    source: zod_1.z.enum(["ai", "fallback"]).default("ai"),
});
exports.aiMonthlyDigestResponseSchema = zod_1.z.object({
    insights: zod_1.z.array(zod_1.z.string().min(1)).min(1),
    recommendations: zod_1.z.array(zod_1.z.string().min(1)).min(1),
    source: zod_1.z.enum(["ai", "fallback"]).default("ai"),
});
exports.reviewAlertSchema = zod_1.z.object({
    reviewStatus: zod_1.z.enum(["open", "confirmed_legit", "follow_up"]),
    reviewNotes: zod_1.z.string().trim().max(500).optional().default(""),
});

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateExpenseSchema = exports.createExpenseSchema = void 0;
const zod_1 = require("zod");
const shareInputSchema = zod_1.z.object({
    userId: zod_1.z.string().min(1),
    amount: zod_1.z.coerce.number().min(0).optional(),
    percentage: zod_1.z.coerce.number().min(0).max(100).optional(),
});
exports.createExpenseSchema = zod_1.z.object({
    groupId: zod_1.z.string().min(1, "Group is required"),
    title: zod_1.z.string().trim().min(2, "Title must be at least 2 characters").max(160),
    description: zod_1.z.string().trim().max(500).optional().default(""),
    amount: zod_1.z.coerce.number().positive("Amount must be greater than 0"),
    currency: zod_1.z.string().trim().min(3).max(5).toUpperCase().optional(),
    category: zod_1.z.string().trim().min(1).max(60).default("Other"),
    paidBy: zod_1.z.string().min(1, "Payer is required"),
    splitMethod: zod_1.z.enum(["equal", "percentage", "exact", "custom", "excluded"]).default("equal"),
    splitBetween: zod_1.z.array(zod_1.z.string().min(1)).min(1, "Select at least one participant"),
    excludedMembers: zod_1.z.array(zod_1.z.string()).optional().default([]),
    shares: zod_1.z.array(shareInputSchema).optional().default([]),
    expenseDate: zod_1.z.string().optional(),
    notes: zod_1.z.string().trim().max(1000).optional().default(""),
    aiSuggested: zod_1.z.boolean().optional().default(false),
});
exports.updateExpenseSchema = exports.createExpenseSchema.partial().omit({ groupId: true });

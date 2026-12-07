"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSettlementStatusSchema = exports.createSettlementSchema = void 0;
const zod_1 = require("zod");
exports.createSettlementSchema = zod_1.z.object({
    groupId: zod_1.z.string().min(1, "Group is required"),
    paidBy: zod_1.z.string().min(1, "Payer is required"),
    receivedBy: zod_1.z.string().min(1, "Receiver is required"),
    amount: zod_1.z.coerce.number().positive("Amount must be greater than 0"),
    currency: zod_1.z.string().trim().min(3).max(5).toUpperCase().optional(),
    paymentDate: zod_1.z.string().optional(),
    paymentMethod: zod_1.z
        .enum(["bank_transfer", "cash", "card", "mobile_pay", "other"])
        .default("bank_transfer"),
    notes: zod_1.z.string().trim().max(500).optional().default(""),
    status: zod_1.z.enum(["pending", "completed", "cancelled"]).optional().default("pending"),
});
exports.updateSettlementStatusSchema = zod_1.z.object({
    status: zod_1.z.enum(["pending", "completed", "cancelled"]),
    notes: zod_1.z.string().trim().max(500).optional(),
});

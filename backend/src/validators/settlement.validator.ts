import { z } from "zod";

export const createSettlementSchema = z.object({
  groupId: z.string().min(1, "Group is required"),
  paidBy: z.string().min(1, "Payer is required"),
  receivedBy: z.string().min(1, "Receiver is required"),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  currency: z.string().trim().min(3).max(5).toUpperCase().optional(),
  paymentDate: z.string().optional(),
  paymentMethod: z
    .enum(["bank_transfer", "cash", "card", "mobile_pay", "other"])
    .default("bank_transfer"),
  notes: z.string().trim().max(500).optional().default(""),
  status: z.enum(["pending", "completed", "cancelled"]).optional().default("pending"),
});

export const updateSettlementStatusSchema = z.object({
  status: z.enum(["pending", "completed", "cancelled"]),
  notes: z.string().trim().max(500).optional(),
});

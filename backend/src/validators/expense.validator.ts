import { z } from "zod";

const shareInputSchema = z.object({
  userId: z.string().min(1),
  amount: z.coerce.number().min(0).optional(),
  percentage: z.coerce.number().min(0).max(100).optional(),
});

export const createExpenseSchema = z.object({
  groupId: z.string().min(1, "Group is required"),
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160),
  description: z.string().trim().max(500).optional().default(""),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  currency: z.string().trim().min(3).max(5).toUpperCase().optional(),
  category: z.string().trim().min(1).max(60).default("Other"),
  paidBy: z.string().min(1, "Payer is required"),
  splitMethod: z.enum(["equal", "percentage", "exact", "custom", "excluded"]).default("equal"),
  splitBetween: z.array(z.string().min(1)).min(1, "Select at least one participant"),
  excludedMembers: z.array(z.string()).optional().default([]),
  shares: z.array(shareInputSchema).optional().default([]),
  expenseDate: z.string().optional(),
  notes: z.string().trim().max(1000).optional().default(""),
  aiSuggested: z.boolean().optional().default(false),
});

export const updateExpenseSchema = createExpenseSchema.partial().omit({ groupId: true });

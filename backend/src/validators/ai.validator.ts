import { z } from "zod";

export const suggestSplitRequestSchema = z.object({
  groupId: z.string().min(1),
  note: z.string().trim().min(3, "Please enter a natural-language expense note").max(1000),
  amount: z.coerce.number().positive().optional(),
  title: z.string().trim().max(160).optional(),
  paidBy: z.string().optional(),
});

export const aiSuggestSplitResponseSchema = z.object({
  suggestedTitle: z.string().min(1),
  suggestedCategory: z.string().min(1),
  suggestedAmount: z.number().positive().nullable().optional(),
  splitMethod: z.enum(["equal", "percentage", "exact", "custom", "excluded"]),
  participantIds: z.array(z.string().min(1)).min(1),
  excludedMemberIds: z.array(z.string()).default([]),
  suggestedShares: z
    .array(
      z.object({
        userId: z.string().min(1),
        name: z.string(),
        amount: z.number().min(0),
        percentage: z.number().min(0).max(100),
      })
    )
    .optional(),
  explanation: z.string().min(1),
  confidence: z.number().min(0).max(1),
  source: z.enum(["ai", "fallback"]).default("ai"),
});

export const aiDetectAnomalyResponseSchema = z.object({
  isAnomaly: z.boolean(),
  severity: z.enum(["info", "watch", "review_needed"]),
  category: z.enum([
    "high_amount",
    "potential_duplicate",
    "category_spike",
    "unusual_note",
    "split_inconsistency",
  ]),
  reason: z.string().min(1),
  confidence: z.number().min(0).max(1),
  source: z.enum(["ai", "fallback"]).default("ai"),
});

export const aiMonthlyDigestResponseSchema = z.object({
  insights: z.array(z.string().min(1)).min(1),
  recommendations: z.array(z.string().min(1)).min(1),
  source: z.enum(["ai", "fallback"]).default("ai"),
});

export const reviewAlertSchema = z.object({
  reviewStatus: z.enum(["open", "confirmed_legit", "follow_up"]),
  reviewNotes: z.string().trim().max(500).optional().default(""),
});

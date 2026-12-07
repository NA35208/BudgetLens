import { z } from "zod";

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name must be at least 2 characters").max(120),
  description: z.string().trim().max(500).optional().default(""),
  type: z.enum(["household", "family", "travel", "other"]).default("household"),
  defaultSplitRule: z.enum(["equal", "percentage", "exact", "custom"]).default("equal"),
  currency: z.string().trim().min(3).max(5).toUpperCase().default("MAD"),
  categories: z.array(z.string().trim().min(1).max(50)).optional(),
  memberEmails: z.array(z.string().trim().email().toLowerCase()).optional().default([]),
});

export const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  type: z.enum(["household", "family", "travel", "other"]).optional(),
  defaultSplitRule: z.enum(["equal", "percentage", "exact", "custom"]).optional(),
  currency: z.string().trim().min(3).max(5).toUpperCase().optional(),
  categories: z.array(z.string().trim().min(1).max(50)).optional(),
  status: z.enum(["active", "paused", "archived"]).optional(),
});

export const addMemberSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(["admin", "member", "viewer"]).default("member"),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["admin", "member", "viewer"]),
});

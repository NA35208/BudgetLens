import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please provide a valid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  avatar: z.string().trim().max(500).optional(),
  preferences: z
    .object({
      currency: z.string().trim().min(3).max(5).toUpperCase().optional(),
      notificationsEnabled: z.boolean().optional(),
      monthlyDigestEnabled: z.boolean().optional(),
      language: z.string().trim().min(2).max(10).optional(),
    })
    .optional(),
});

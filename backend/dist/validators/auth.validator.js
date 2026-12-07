"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateProfileSchema = exports.loginSchema = exports.registerSchema = void 0;
const zod_1 = require("zod");
exports.registerSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
    email: zod_1.z.string().trim().email("Please provide a valid email address").toLowerCase(),
    password: zod_1.z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(128, "Password is too long"),
});
exports.loginSchema = zod_1.z.object({
    email: zod_1.z.string().trim().email("Please provide a valid email address").toLowerCase(),
    password: zod_1.z.string().min(1, "Password is required"),
});
exports.updateProfileSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2).max(100).optional(),
    avatar: zod_1.z.string().trim().max(500).optional(),
    preferences: zod_1.z
        .object({
        currency: zod_1.z.string().trim().min(3).max(5).toUpperCase().optional(),
        notificationsEnabled: zod_1.z.boolean().optional(),
        monthlyDigestEnabled: zod_1.z.boolean().optional(),
        language: zod_1.z.string().trim().min(2).max(10).optional(),
    })
        .optional(),
});

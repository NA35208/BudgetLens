"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateMemberRoleSchema = exports.addMemberSchema = exports.updateGroupSchema = exports.createGroupSchema = void 0;
const zod_1 = require("zod");
exports.createGroupSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2, "Group name must be at least 2 characters").max(120),
    description: zod_1.z.string().trim().max(500).optional().default(""),
    type: zod_1.z.enum(["household", "family", "travel", "other"]).default("household"),
    defaultSplitRule: zod_1.z.enum(["equal", "percentage", "exact", "custom"]).default("equal"),
    currency: zod_1.z.string().trim().min(3).max(5).toUpperCase().default("MAD"),
    categories: zod_1.z.array(zod_1.z.string().trim().min(1).max(50)).optional(),
    memberEmails: zod_1.z.array(zod_1.z.string().trim().email().toLowerCase()).optional().default([]),
});
exports.updateGroupSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2).max(120).optional(),
    description: zod_1.z.string().trim().max(500).optional(),
    type: zod_1.z.enum(["household", "family", "travel", "other"]).optional(),
    defaultSplitRule: zod_1.z.enum(["equal", "percentage", "exact", "custom"]).optional(),
    currency: zod_1.z.string().trim().min(3).max(5).toUpperCase().optional(),
    categories: zod_1.z.array(zod_1.z.string().trim().min(1).max(50)).optional(),
    status: zod_1.z.enum(["active", "paused", "archived"]).optional(),
});
exports.addMemberSchema = zod_1.z.object({
    email: zod_1.z.string().trim().email("Valid email is required").toLowerCase(),
    name: zod_1.z.string().trim().min(2).max(100).optional(),
    role: zod_1.z.enum(["admin", "member", "viewer"]).default("member"),
});
exports.updateMemberRoleSchema = zod_1.z.object({
    role: zod_1.z.enum(["admin", "member", "viewer"]),
});

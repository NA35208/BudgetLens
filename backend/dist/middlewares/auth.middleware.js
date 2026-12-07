"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireGroupAdmin = exports.requireGroupMember = exports.requirePlatformAdmin = exports.authenticate = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const User_1 = require("../models/User");
const Group_1 = require("../models/Group");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
exports.authenticate = (0, asyncHandler_1.asyncHandler)(async (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        throw new ApiError_1.ApiError(401, "Authentication token is required");
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
        throw new ApiError_1.ApiError(401, "Invalid authentication token");
    }
    let decoded;
    try {
        decoded = jsonwebtoken_1.default.verify(token, env_1.env.JWT_SECRET);
    }
    catch {
        throw new ApiError_1.ApiError(401, "Invalid or expired authentication token");
    }
    const user = await User_1.User.findById(decoded.sub);
    if (!user) {
        throw new ApiError_1.ApiError(401, "User associated with this token no longer exists");
    }
    if (user.status === "suspended") {
        throw new ApiError_1.ApiError(403, "Your account is suspended. Contact an administrator.");
    }
    req.user = user;
    next();
});
const requirePlatformAdmin = (req, _res, next) => {
    if (!req.user) {
        next(new ApiError_1.ApiError(401, "Authentication required"));
        return;
    }
    if (req.user.role !== "admin") {
        next(new ApiError_1.ApiError(403, "Platform administrator privileges required"));
        return;
    }
    next();
};
exports.requirePlatformAdmin = requirePlatformAdmin;
const requireGroupMember = (groupIdParam = "groupId") => (0, asyncHandler_1.asyncHandler)(async (req, _res, next) => {
    if (!req.user) {
        throw new ApiError_1.ApiError(401, "Authentication required");
    }
    const groupId = req.params[groupIdParam] ||
        (req.body && req.body.groupId) ||
        (req.query && req.query.groupId);
    if (!groupId || typeof groupId !== "string") {
        throw new ApiError_1.ApiError(400, "Group ID is required");
    }
    const group = await Group_1.Group.findById(groupId);
    if (!group) {
        throw new ApiError_1.ApiError(404, "Group not found");
    }
    const memberEntry = group.members.find((m) => m.user.toString() === req.user._id.toString());
    if (!memberEntry && req.user.role !== "admin") {
        throw new ApiError_1.ApiError(403, "You are not a member of this group");
    }
    req.group = group;
    req.groupRole = memberEntry?.role ?? (req.user.role === "admin" ? "admin" : "member");
    next();
});
exports.requireGroupMember = requireGroupMember;
const requireGroupAdmin = (req, _res, next) => {
    if (!req.user) {
        next(new ApiError_1.ApiError(401, "Authentication required"));
        return;
    }
    if (req.user.role === "admin" || req.groupRole === "admin") {
        next();
        return;
    }
    next(new ApiError_1.ApiError(403, "Group administrator privileges required"));
};
exports.requireGroupAdmin = requireGroupAdmin;

"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateProfile = exports.getMe = exports.login = exports.register = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const User_1 = require("../models/User");
const audit_service_1 = require("../services/audit.service");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
function signToken(user) {
    return jsonwebtoken_1.default.sign({ sub: String(user._id), email: user.email, role: user.role }, env_1.env.JWT_SECRET, {
        expiresIn: env_1.env.JWT_EXPIRES_IN,
    });
}
function serializeUser(user) {
    return {
        id: String(user._id),
        name: user.name,
        email: user.email,
        avatar: user.avatar || "",
        role: user.role,
        status: user.status,
        preferences: user.preferences,
        createdAt: user.createdAt,
    };
}
exports.register = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const { name, email, password } = req.body;
    const existing = await User_1.User.findOne({ email });
    if (existing)
        throw new ApiError_1.ApiError(409, "An account with this email already exists");
    const passwordHash = await bcryptjs_1.default.hash(password, 12);
    const user = await User_1.User.create({ name, email, passwordHash, role: "member" });
    const token = signToken(user);
    await (0, audit_service_1.recordAuditLog)({
        actorId: user._id,
        actorName: user.name,
        action: "USER_REGISTERED",
        entityType: "auth",
        entityId: user._id.toString(),
        details: { email: user.email },
        ipAddress: req.ip,
    });
    res.status(201).json({
        success: true,
        message: "Account created successfully",
        data: { token, user: serializeUser(user) },
    });
});
exports.login = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const { email, password } = req.body;
    const user = await User_1.User.findOne({ email }).select("+passwordHash");
    if (!user)
        throw new ApiError_1.ApiError(401, "Invalid email or password");
    if (user.status === "suspended")
        throw new ApiError_1.ApiError(403, "Account is suspended. Please contact an administrator.");
    const isValid = await bcryptjs_1.default.compare(password, user.passwordHash);
    if (!isValid)
        throw new ApiError_1.ApiError(401, "Invalid email or password");
    const token = signToken(user);
    await (0, audit_service_1.recordAuditLog)({
        actorId: user._id,
        actorName: user.name,
        action: "USER_LOGGED_IN",
        entityType: "auth",
        entityId: user._id.toString(),
        ipAddress: req.ip,
    });
    res.status(200).json({
        success: true,
        message: "Signed in successfully",
        data: { token, user: serializeUser(user) },
    });
});
exports.getMe = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    if (!req.user)
        throw new ApiError_1.ApiError(401, "Authentication required");
    res.status(200).json({ success: true, data: { user: serializeUser(req.user) } });
});
exports.updateProfile = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    if (!req.user)
        throw new ApiError_1.ApiError(401, "Authentication required");
    const { name, avatar, preferences } = req.body;
    const user = await User_1.User.findById(req.user._id);
    if (!user)
        throw new ApiError_1.ApiError(404, "User not found");
    if (name !== undefined)
        user.name = name;
    if (avatar !== undefined)
        user.avatar = avatar;
    if (preferences)
        user.preferences = { ...user.preferences, ...preferences };
    await user.save();
    res.status(200).json({ success: true, message: "Profile updated", data: { user: serializeUser(user) } });
});

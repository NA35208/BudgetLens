import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Request, Response } from "express";
import { env } from "../config/env";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { User } from "../models/User";
import { recordAuditLog } from "../services/audit.service";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

function signToken(user: { _id: unknown; email: string; role: "member" | "admin" }): string {
  return jwt.sign({ sub: String(user._id), email: user.email, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

function serializeUser(user: {
  _id: unknown;
  name: string;
  email: string;
  avatar?: string;
  role: "member" | "admin";
  status: string;
  preferences: unknown;
  createdAt: Date;
}) {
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

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password } = req.body;
  const existing = await User.findOne({ email });
  if (existing) throw new ApiError(409, "An account with this email already exists");

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash, role: "member" });
  const token = signToken(user);

  await recordAuditLog({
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

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user) throw new ApiError(401, "Invalid email or password");
  if (user.status === "suspended") throw new ApiError(403, "Account is suspended. Please contact an administrator.");

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) throw new ApiError(401, "Invalid email or password");

  const token = signToken(user);

  await recordAuditLog({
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

export const getMe = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  res.status(200).json({ success: true, data: { user: serializeUser(req.user) } });
});

export const updateProfile = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const { name, avatar, preferences } = req.body;
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, "User not found");

  if (name !== undefined) user.name = name;
  if (avatar !== undefined) user.avatar = avatar;
  if (preferences) user.preferences = { ...user.preferences, ...preferences };
  await user.save();

  res.status(200).json({ success: true, message: "Profile updated", data: { user: serializeUser(user) } });
});

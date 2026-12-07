import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { User, IUser } from "../models/User";
import { Group, IGroup } from "../models/Group";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

export interface AuthenticatedRequest extends Request {
  user?: IUser;
  group?: IGroup;
  groupRole?: "admin" | "member" | "viewer";
}

interface JwtPayload {
  sub: string;
  email: string;
  role: "member" | "admin";
}

export const authenticate = asyncHandler(
  async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new ApiError(401, "Authentication token is required");
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, "Invalid authentication token");
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    } catch {
      throw new ApiError(401, "Invalid or expired authentication token");
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      throw new ApiError(401, "User associated with this token no longer exists");
    }

    if (user.status === "suspended") {
      throw new ApiError(403, "Your account is suspended. Contact an administrator.");
    }

    req.user = user;
    next();
  }
);

export const requirePlatformAdmin = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    next(new ApiError(401, "Authentication required"));
    return;
  }
  if (req.user.role !== "admin") {
    next(new ApiError(403, "Platform administrator privileges required"));
    return;
  }
  next();
};

export const requireGroupMember = (groupIdParam = "groupId") =>
  asyncHandler(
    async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
      if (!req.user) {
        throw new ApiError(401, "Authentication required");
      }

      const groupId =
        req.params[groupIdParam] ||
        (req.body && req.body.groupId) ||
        (req.query && req.query.groupId);

      if (!groupId || typeof groupId !== "string") {
        throw new ApiError(400, "Group ID is required");
      }

      const group = await Group.findById(groupId);
      if (!group) {
        throw new ApiError(404, "Group not found");
      }

      const memberEntry = group.members.find(
        (m) => m.user.toString() === req.user!._id.toString()
      );

      if (!memberEntry && req.user.role !== "admin") {
        throw new ApiError(403, "You are not a member of this group");
      }

      req.group = group;
      req.groupRole = memberEntry?.role ?? (req.user.role === "admin" ? "admin" : "member");
      next();
    }
  );

export const requireGroupAdmin = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    next(new ApiError(401, "Authentication required"));
    return;
  }
  if (req.user.role === "admin" || req.groupRole === "admin") {
    next();
    return;
  }
  next(new ApiError(403, "Group administrator privileges required"));
};

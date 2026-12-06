import { Response } from "express";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Notification } from "../models/Notification";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

export const listNotifications = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { filter } = req.query;
  const query: Record<string, unknown> = { user: req.user!._id };
  if (filter === "unread") query.isRead = false;

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(query).populate("group", "name").sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ user: req.user!._id, isRead: false }),
  ]);

  res.status(200).json({ success: true, data: { notifications, unreadCount } });
});

export const markNotificationRead = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const notification = await Notification.findOne({ _id: req.params.notificationId, user: req.user!._id });
  if (!notification) throw new ApiError(404, "Notification not found");

  notification.isRead = true;
  await notification.save();
  res.status(200).json({ success: true, data: { notification } });
});

export const markAllNotificationsRead = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  await Notification.updateMany({ user: req.user!._id, isRead: false }, { $set: { isRead: true } });
  res.status(200).json({ success: true, message: "All notifications marked as read" });
});

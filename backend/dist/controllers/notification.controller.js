"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markAllNotificationsRead = exports.markNotificationRead = exports.listNotifications = void 0;
const Notification_1 = require("../models/Notification");
const ApiError_1 = require("../utils/ApiError");
const asyncHandler_1 = require("../utils/asyncHandler");
exports.listNotifications = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const { filter } = req.query;
    const query = { user: req.user._id };
    if (filter === "unread")
        query.isRead = false;
    const [notifications, unreadCount] = await Promise.all([
        Notification_1.Notification.find(query).populate("group", "name").sort({ createdAt: -1 }).limit(50),
        Notification_1.Notification.countDocuments({ user: req.user._id, isRead: false }),
    ]);
    res.status(200).json({ success: true, data: { notifications, unreadCount } });
});
exports.markNotificationRead = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    const notification = await Notification_1.Notification.findOne({ _id: req.params.notificationId, user: req.user._id });
    if (!notification)
        throw new ApiError_1.ApiError(404, "Notification not found");
    notification.isRead = true;
    await notification.save();
    res.status(200).json({ success: true, data: { notification } });
});
exports.markAllNotificationsRead = (0, asyncHandler_1.asyncHandler)(async (req, res) => {
    await Notification_1.Notification.updateMany({ user: req.user._id, isRead: false }, { $set: { isRead: true } });
    res.status(200).json({ success: true, message: "All notifications marked as read" });
});

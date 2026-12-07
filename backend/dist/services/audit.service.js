"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordAuditLog = recordAuditLog;
exports.createNotifications = createNotifications;
const mongoose_1 = require("mongoose");
const AuditLog_1 = require("../models/AuditLog");
const Notification_1 = require("../models/Notification");
async function recordAuditLog(params) {
    try {
        await AuditLog_1.AuditLog.create({
            actor: params.actorId ? new mongoose_1.Types.ObjectId(params.actorId.toString()) : undefined,
            actorName: params.actorName || "System",
            group: params.groupId ? new mongoose_1.Types.ObjectId(params.groupId.toString()) : undefined,
            action: params.action,
            entityType: params.entityType,
            entityId: params.entityId,
            details: params.details,
            ipAddress: params.ipAddress,
        });
    }
    catch (error) {
        console.error("Failed to record audit log:", error);
    }
}
async function createNotifications(items) {
    if (items.length === 0)
        return;
    try {
        await Notification_1.Notification.insertMany(items.map((item) => ({
            user: new mongoose_1.Types.ObjectId(item.userId.toString()),
            group: item.groupId ? new mongoose_1.Types.ObjectId(item.groupId.toString()) : undefined,
            type: item.type,
            title: item.title,
            message: item.message,
            relatedId: item.relatedId,
            link: item.link,
        })));
    }
    catch (error) {
        console.error("Failed to create notifications:", error);
    }
}

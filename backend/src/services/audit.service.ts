import { Types } from "mongoose";
import { AuditEntityType, AuditLog } from "../models/AuditLog";
import { Notification, NotificationType } from "../models/Notification";

export async function recordAuditLog(params: {
  actorId?: string | Types.ObjectId;
  actorName?: string;
  groupId?: string | Types.ObjectId;
  action: string;
  entityType: AuditEntityType;
  entityId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await AuditLog.create({
      actor: params.actorId ? new Types.ObjectId(params.actorId.toString()) : undefined,
      actorName: params.actorName || "System",
      group: params.groupId ? new Types.ObjectId(params.groupId.toString()) : undefined,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      details: params.details,
      ipAddress: params.ipAddress,
    });
  } catch (error) {
    console.error("Failed to record audit log:", error);
  }
}

export async function createNotifications(
  items: {
    userId: string | Types.ObjectId;
    groupId?: string | Types.ObjectId;
    type: NotificationType;
    title: string;
    message: string;
    relatedId?: string;
    link?: string;
  }[]
): Promise<void> {
  if (items.length === 0) return;
  try {
    await Notification.insertMany(
      items.map((item) => ({
        user: new Types.ObjectId(item.userId.toString()),
        group: item.groupId ? new Types.ObjectId(item.groupId.toString()) : undefined,
        type: item.type,
        title: item.title,
        message: item.message,
        relatedId: item.relatedId,
        link: item.link,
      }))
    );
  } catch (error) {
    console.error("Failed to create notifications:", error);
  }
}

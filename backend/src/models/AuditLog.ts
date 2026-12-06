import mongoose, { Document, Schema, Types } from "mongoose";

export type AuditEntityType =
  | "auth"
  | "user"
  | "group"
  | "expense"
  | "settlement"
  | "alert"
  | "digest";

export interface IAuditLog extends Document {
  actor?: Types.ObjectId;
  actorName: string;
  group?: Types.ObjectId;
  action: string;
  entityType: AuditEntityType;
  entityId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: Date;
  updatedAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actor: { type: Schema.Types.ObjectId, ref: "User" },
    actorName: { type: String, default: "System" },
    group: { type: Schema.Types.ObjectId, ref: "Group" },
    action: { type: String, required: true },
    entityType: {
      type: String,
      enum: ["auth", "user", "group", "expense", "settlement", "alert", "digest"],
      required: true,
    },
    entityId: { type: String },
    details: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ group: 1, createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);

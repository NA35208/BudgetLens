import mongoose, { Document, Schema, Types } from "mongoose";

export type NotificationType =
  | "expense_added"
  | "settlement_proposed"
  | "settlement_confirmed"
  | "settlement_cancelled"
  | "unusual_alert"
  | "monthly_digest"
  | "group_member_added";

export interface INotification extends Document {
  user: Types.ObjectId;
  group?: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedId?: string;
  link?: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    group: { type: Schema.Types.ObjectId, ref: "Group" },
    type: {
      type: String,
      enum: [
        "expense_added",
        "settlement_proposed",
        "settlement_confirmed",
        "settlement_cancelled",
        "unusual_alert",
        "monthly_digest",
        "group_member_added",
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedId: { type: String },
    link: { type: String },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>("Notification", notificationSchema);

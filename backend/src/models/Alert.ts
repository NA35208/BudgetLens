import mongoose, { Document, Schema, Types } from "mongoose";

export type AlertSeverity = "info" | "watch" | "review_needed";
export type AlertReviewStatus = "open" | "confirmed_legit" | "follow_up";
export type AlertCategory =
  | "high_amount"
  | "potential_duplicate"
  | "category_spike"
  | "unusual_note"
  | "split_inconsistency";

export interface IAlert extends Document {
  group: Types.ObjectId;
  expense: Types.ObjectId;
  severity: AlertSeverity;
  category: AlertCategory;
  reason: string;
  confidence: number;
  reviewStatus: AlertReviewStatus;
  reviewNotes: string;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const alertSchema = new Schema<IAlert>(
  {
    group: { type: Schema.Types.ObjectId, ref: "Group", required: true },
    expense: { type: Schema.Types.ObjectId, ref: "Expense", required: true },
    severity: { type: String, enum: ["info", "watch", "review_needed"], required: true },
    category: {
      type: String,
      enum: [
        "high_amount",
        "potential_duplicate",
        "category_spike",
        "unusual_note",
        "split_inconsistency",
      ],
      default: "high_amount",
    },
    reason: { type: String, required: true, trim: true },
    confidence: { type: Number, default: 0.8, min: 0, max: 1 },
    reviewStatus: { type: String, enum: ["open", "confirmed_legit", "follow_up"], default: "open" },
    reviewNotes: { type: String, default: "", trim: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

alertSchema.index({ group: 1, reviewStatus: 1, createdAt: -1 });

export const Alert = mongoose.model<IAlert>("Alert", alertSchema);

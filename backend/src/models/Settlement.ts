import mongoose, { Document, Schema, Types } from "mongoose";

export type SettlementStatus = "pending" | "completed" | "cancelled";
export type PaymentMethod = "bank_transfer" | "cash" | "card" | "mobile_pay" | "other";

export interface ISettlement extends Document {
  group: Types.ObjectId;
  paidBy: Types.ObjectId;
  receivedBy: Types.ObjectId;
  amount: number;
  currency: string;
  status: SettlementStatus;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  notes: string;
  createdBy: Types.ObjectId;
  confirmedBy?: Types.ObjectId;
  confirmedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const settlementSchema = new Schema<ISettlement>(
  {
    group: { type: Schema.Types.ObjectId, ref: "Group", required: true },
    paidBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receivedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: [true, "Settlement amount is required"], min: [0.01, "Amount must be greater than zero"] },
    currency: { type: String, default: "MAD", uppercase: true, trim: true },
    status: { type: String, enum: ["pending", "completed", "cancelled"], default: "pending" },
    paymentDate: { type: Date, required: true, default: Date.now },
    paymentMethod: { type: String, enum: ["bank_transfer", "cash", "card", "mobile_pay", "other"], default: "bank_transfer" },
    notes: { type: String, trim: true, default: "", maxlength: 500 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    confirmedBy: { type: Schema.Types.ObjectId, ref: "User" },
    confirmedAt: { type: Date },
  },
  { timestamps: true }
);

settlementSchema.index({ group: 1, paymentDate: -1 });
settlementSchema.index({ status: 1 });

export const Settlement = mongoose.model<ISettlement>("Settlement", settlementSchema);

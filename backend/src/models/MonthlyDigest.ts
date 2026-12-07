import mongoose, { Document, Schema, Types } from "mongoose";

export interface IMonthlyDigest extends Document {
  group?: Types.ObjectId;
  generatedBy?: Types.ObjectId;
  month: string;
  currency: string;
  totalSpending: number;
  previousMonthSpending: number;
  changePercentage: number;
  categoryBreakdown: {
    category: string;
    amount: number;
    percentage: number;
    count: number;
  }[];
  topContributors: {
    user: Types.ObjectId;
    name: string;
    totalPaid: number;
    expenseCount: number;
  }[];
  outstandingBalances: {
    fromUser: string;
    fromName: string;
    toUser: string;
    toName: string;
    amount: number;
  }[];
  unusualExpenses: {
    expenseId: string;
    title: string;
    amount: number;
    severity: string;
    reason: string;
  }[];
  insights: string[];
  recommendations: string[];
  source: "ai" | "fallback";
  createdAt: Date;
  updatedAt: Date;
}

const monthlyDigestSchema = new Schema<IMonthlyDigest>(
  {
    group: { type: Schema.Types.ObjectId, ref: "Group" },
    generatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    currency: { type: String, default: "MAD" },
    totalSpending: { type: Number, required: true, default: 0 },
    previousMonthSpending: { type: Number, default: 0 },
    changePercentage: { type: Number, default: 0 },
    categoryBreakdown: [{ category: String, amount: Number, percentage: Number, count: Number }],
    topContributors: [{ user: { type: Schema.Types.ObjectId, ref: "User" }, name: String, totalPaid: Number, expenseCount: Number }],
    outstandingBalances: [{ fromUser: String, fromName: String, toUser: String, toName: String, amount: Number }],
    unusualExpenses: [{ expenseId: String, title: String, amount: Number, severity: String, reason: String }],
    insights: { type: [String], default: [] },
    recommendations: { type: [String], default: [] },
    source: { type: String, enum: ["ai", "fallback"], default: "fallback" },
  },
  { timestamps: true }
);

monthlyDigestSchema.index({ month: 1, group: 1, generatedBy: 1 });

export const MonthlyDigest = mongoose.model<IMonthlyDigest>("MonthlyDigest", monthlyDigestSchema);

import mongoose, { Document, Schema, Types } from "mongoose";
import { SplitMethod } from "./Group";

export interface IExpenseShare {
  user: Types.ObjectId;
  amount: number;
  percentage?: number;
}

export interface IExpense extends Document {
  title: string;
  description: string;
  amount: number;
  currency: string;
  category: string;
  paidBy: Types.ObjectId;
  group: Types.ObjectId;
  splitBetween: Types.ObjectId[];
  excludedMembers: Types.ObjectId[];
  shares: IExpenseShare[];
  expenseDate: Date;
  notes: string;
  splitMethod: SplitMethod;
  aiSuggested: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const expenseShareSchema = new Schema<IExpenseShare>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: true, min: 0 },
    percentage: { type: Number, min: 0, max: 100 },
  },
  { _id: false }
);

const expenseSchema = new Schema<IExpense>(
  {
    title: { type: String, required: [true, "Expense title is required"], trim: true, minlength: 2, maxlength: 160 },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    amount: { type: Number, required: [true, "Amount is required"], min: [0.01, "Amount must be greater than zero"] },
    currency: { type: String, default: "MAD", uppercase: true, trim: true },
    category: { type: String, required: true, trim: true, default: "Other" },
    paidBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    group: { type: Schema.Types.ObjectId, ref: "Group", required: true },
    splitBetween: [{ type: Schema.Types.ObjectId, ref: "User" }],
    excludedMembers: [{ type: Schema.Types.ObjectId, ref: "User" }],
    shares: { type: [expenseShareSchema], default: [] },
    expenseDate: { type: Date, required: true, default: Date.now },
    notes: { type: String, trim: true, default: "", maxlength: 1000 },
    splitMethod: { type: String, enum: ["equal", "percentage", "exact", "custom", "excluded"], default: "equal" },
    aiSuggested: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

expenseSchema.index({ group: 1, expenseDate: -1 });
expenseSchema.index({ paidBy: 1 });
expenseSchema.index({ "shares.user": 1 });

export const Expense = mongoose.model<IExpense>("Expense", expenseSchema);

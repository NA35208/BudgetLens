import mongoose, { Document, Schema, Types } from "mongoose";

export type GroupType = "household" | "family" | "travel" | "other";
export type SplitMethod = "equal" | "percentage" | "exact" | "custom" | "excluded";
export type GroupRole = "admin" | "member" | "viewer";
export type GroupStatus = "active" | "paused" | "archived";

export interface IGroupMember {
  user: Types.ObjectId;
  role: GroupRole;
  joinedAt: Date;
}

export interface IGroup extends Document {
  name: string;
  description: string;
  type: GroupType;
  createdBy: Types.ObjectId;
  members: IGroupMember[];
  defaultSplitRule: Exclude<SplitMethod, "excluded">;
  currency: string;
  categories: string[];
  status: GroupStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_GROUP_CATEGORIES = [
  "Groceries",
  "Rent & Housing",
  "Utilities",
  "Dining",
  "Transport",
  "Travel",
  "Entertainment",
  "Health",
  "Shopping",
  "Other",
];

const groupMemberSchema = new Schema<IGroupMember>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["admin", "member", "viewer"], default: "member" },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const groupSchema = new Schema<IGroup>(
  {
    name: { type: String, required: [true, "Group name is required"], trim: true, minlength: 2, maxlength: 120 },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    type: { type: String, enum: ["household", "family", "travel", "other"], default: "household" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    members: { type: [groupMemberSchema], default: [] },
    defaultSplitRule: { type: String, enum: ["equal", "percentage", "exact", "custom"], default: "equal" },
    currency: { type: String, default: "MAD", uppercase: true, trim: true },
    categories: { type: [String], default: () => [...DEFAULT_GROUP_CATEGORIES] },
    status: { type: String, enum: ["active", "paused", "archived"], default: "active" },
  },
  { timestamps: true }
);

groupSchema.index({ "members.user": 1 });
groupSchema.index({ status: 1 });

export const Group = mongoose.model<IGroup>("Group", groupSchema);

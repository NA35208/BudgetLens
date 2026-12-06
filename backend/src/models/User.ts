import mongoose, { Document, Schema } from "mongoose";

export interface IUserPreferences {
  currency: string;
  notificationsEnabled: boolean;
  monthlyDigestEnabled: boolean;
  language: string;
}

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  avatar?: string;
  role: "member" | "admin";
  status: "active" | "suspended";
  preferences: IUserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [true, "Password hash is required"],
      select: false,
    },
    avatar: { type: String, default: "" },
    role: { type: String, enum: ["member", "admin"], default: "member" },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    preferences: {
      currency: { type: String, default: "MAD" },
      notificationsEnabled: { type: Boolean, default: true },
      monthlyDigestEnabled: { type: Boolean, default: true },
      language: { type: String, default: "en" },
    },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>("User", userSchema);

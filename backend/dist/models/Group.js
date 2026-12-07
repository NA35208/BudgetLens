"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.Group = exports.DEFAULT_GROUP_CATEGORIES = void 0;
const mongoose_1 = __importStar(require("mongoose"));
exports.DEFAULT_GROUP_CATEGORIES = [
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
const groupMemberSchema = new mongoose_1.Schema({
    user: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["admin", "member", "viewer"], default: "member" },
    joinedAt: { type: Date, default: Date.now },
}, { _id: false });
const groupSchema = new mongoose_1.Schema({
    name: { type: String, required: [true, "Group name is required"], trim: true, minlength: 2, maxlength: 120 },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    type: { type: String, enum: ["household", "family", "travel", "other"], default: "household" },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    members: { type: [groupMemberSchema], default: [] },
    defaultSplitRule: { type: String, enum: ["equal", "percentage", "exact", "custom"], default: "equal" },
    currency: { type: String, default: "MAD", uppercase: true, trim: true },
    categories: { type: [String], default: () => [...exports.DEFAULT_GROUP_CATEGORIES] },
    status: { type: String, enum: ["active", "paused", "archived"], default: "active" },
}, { timestamps: true });
groupSchema.index({ "members.user": 1 });
groupSchema.index({ status: 1 });
exports.Group = mongoose_1.default.model("Group", groupSchema);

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
exports.Expense = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const expenseShareSchema = new mongoose_1.Schema({
    user: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: true, min: 0 },
    percentage: { type: Number, min: 0, max: 100 },
}, { _id: false });
const expenseSchema = new mongoose_1.Schema({
    title: { type: String, required: [true, "Expense title is required"], trim: true, minlength: 2, maxlength: 160 },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    amount: { type: Number, required: [true, "Amount is required"], min: [0.01, "Amount must be greater than zero"] },
    currency: { type: String, default: "MAD", uppercase: true, trim: true },
    category: { type: String, required: true, trim: true, default: "Other" },
    paidBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    group: { type: mongoose_1.Schema.Types.ObjectId, ref: "Group", required: true },
    splitBetween: [{ type: mongoose_1.Schema.Types.ObjectId, ref: "User" }],
    excludedMembers: [{ type: mongoose_1.Schema.Types.ObjectId, ref: "User" }],
    shares: { type: [expenseShareSchema], default: [] },
    expenseDate: { type: Date, required: true, default: Date.now },
    notes: { type: String, trim: true, default: "", maxlength: 1000 },
    splitMethod: { type: String, enum: ["equal", "percentage", "exact", "custom", "excluded"], default: "equal" },
    aiSuggested: { type: Boolean, default: false },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });
expenseSchema.index({ group: 1, expenseDate: -1 });
expenseSchema.index({ paidBy: 1 });
expenseSchema.index({ "shares.user": 1 });
exports.Expense = mongoose_1.default.model("Expense", expenseSchema);

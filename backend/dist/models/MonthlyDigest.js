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
exports.MonthlyDigest = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const monthlyDigestSchema = new mongoose_1.Schema({
    group: { type: mongoose_1.Schema.Types.ObjectId, ref: "Group" },
    generatedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    currency: { type: String, default: "MAD" },
    totalSpending: { type: Number, required: true, default: 0 },
    previousMonthSpending: { type: Number, default: 0 },
    changePercentage: { type: Number, default: 0 },
    categoryBreakdown: [{ category: String, amount: Number, percentage: Number, count: Number }],
    topContributors: [{ user: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" }, name: String, totalPaid: Number, expenseCount: Number }],
    outstandingBalances: [{ fromUser: String, fromName: String, toUser: String, toName: String, amount: Number }],
    unusualExpenses: [{ expenseId: String, title: String, amount: Number, severity: String, reason: String }],
    insights: { type: [String], default: [] },
    recommendations: { type: [String], default: [] },
    source: { type: String, enum: ["ai", "fallback"], default: "fallback" },
}, { timestamps: true });
monthlyDigestSchema.index({ month: 1, group: 1, generatedBy: 1 });
exports.MonthlyDigest = mongoose_1.default.model("MonthlyDigest", monthlyDigestSchema);

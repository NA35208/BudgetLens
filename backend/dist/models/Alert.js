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
exports.Alert = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const alertSchema = new mongoose_1.Schema({
    group: { type: mongoose_1.Schema.Types.ObjectId, ref: "Group", required: true },
    expense: { type: mongoose_1.Schema.Types.ObjectId, ref: "Expense", required: true },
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
    reviewedBy: { type: mongoose_1.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
}, { timestamps: true });
alertSchema.index({ group: 1, reviewStatus: 1, createdAt: -1 });
exports.Alert = mongoose_1.default.model("Alert", alertSchema);

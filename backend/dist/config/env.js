"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const zod_1 = require("zod");
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(["development", "production", "test"]).default("development"),
    PORT: zod_1.z.coerce.number().default(5000),
    MONGODB_URI: zod_1.z.string().min(1, "MONGODB_URI is required"),
    JWT_SECRET: zod_1.z.string().min(32, "JWT_SECRET must contain at least 32 characters"),
    JWT_EXPIRES_IN: zod_1.z.string().default("1d"),
    FRONTEND_URL: zod_1.z.string().min(1).default("http://localhost:3000"),
    AI_SERVICE_URL: zod_1.z
        .string()
        .url()
        .default("http://localhost:5001")
        .transform((url) => url.replace(/\/+$/, "")),
    USE_MEMORY_DB: zod_1.z
        .string()
        .default("false")
        .transform((v) => (v.trim().toLowerCase() === "true" ? "true" : "false")),
});
const result = envSchema.safeParse(process.env);
if (!result.success) {
    console.error("Invalid environment variables:", result.error.flatten().fieldErrors);
    throw new Error("Environment configuration failed");
}
exports.env = result.data;

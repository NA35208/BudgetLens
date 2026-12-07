import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must contain at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("1d"),
  FRONTEND_URL: z.string().min(1).default("http://localhost:3000"),
  AI_SERVICE_URL: z
    .string()
    .url()
    .default("http://localhost:5001")
    .transform((url) => url.replace(/\/+$/, "")),
  USE_MEMORY_DB: z
    .string()
    .default("false")
    .transform((v) => (v.trim().toLowerCase() === "true" ? "true" : "false")),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment variables:", result.error.flatten().fieldErrors);
  throw new Error("Environment configuration failed");
}

export const env = result.data;

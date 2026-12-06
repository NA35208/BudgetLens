import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { corsMiddleware } from "./config/cors";
import { connectDatabase, getDatabaseMode } from "./config/database";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";
import adminRoutes from "./routes/admin.routes";
import aiRoutes from "./routes/ai.routes";
import authRoutes from "./routes/auth.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import expenseRoutes from "./routes/expense.routes";
import groupRoutes from "./routes/group.routes";
import notificationRoutes from "./routes/notification.routes";
import settlementRoutes from "./routes/settlement.routes";
import { ensureDemoDataSeeded } from "./services/seed.service";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());
app.use(corsMiddleware);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 500,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

let seedPromise: Promise<void> | null = null;
async function ensureReady(): Promise<void> {
  await connectDatabase();
  if (!seedPromise) {
    seedPromise = ensureDemoDataSeeded().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

app.get("/api/v1/health", async (_req, res) => {
  try {
    await ensureReady();
    res.status(200).json({
      success: true,
      message: "BudgetLens API is running",
      databaseMode: getDatabaseMode(),
      databaseConnected: true,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Database connection failed",
      error: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

// Ensure MongoDB connection & demo seeding for serverless environments (e.g., Vercel)
app.use("/api/v1", async (_req, _res, next) => {
  try {
    await ensureReady();
    next();
  } catch (err) {
    next(err);
  }
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/groups", groupRoutes);
app.use("/api/v1/expenses", expenseRoutes);
app.use("/api/v1/settlements", settlementRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1", aiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;

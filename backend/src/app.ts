
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { corsMiddleware } from "./config/cors";

const app = express();

app.use(helmet());
app.use(corsMiddleware);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "BudgetLens API is running",
    timestamp: new Date().toISOString(),
  });
});

export default app;

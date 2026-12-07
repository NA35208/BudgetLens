"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const cors_1 = require("./config/cors");
const database_1 = require("./config/database");
const error_middleware_1 = require("./middlewares/error.middleware");
const admin_routes_1 = __importDefault(require("./routes/admin.routes"));
const ai_routes_1 = __importDefault(require("./routes/ai.routes"));
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const dashboard_routes_1 = __importDefault(require("./routes/dashboard.routes"));
const expense_routes_1 = __importDefault(require("./routes/expense.routes"));
const group_routes_1 = __importDefault(require("./routes/group.routes"));
const notification_routes_1 = __importDefault(require("./routes/notification.routes"));
const settlement_routes_1 = __importDefault(require("./routes/settlement.routes"));
const seed_service_1 = require("./services/seed.service");
const app = (0, express_1.default)();
app.set("trust proxy", 1);
app.use((0, helmet_1.default)());
app.use(cors_1.corsMiddleware);
app.use(express_1.default.json({ limit: "1mb" }));
app.use(express_1.default.urlencoded({ extended: true }));
app.use((0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    limit: 500,
    standardHeaders: "draft-8",
    legacyHeaders: false,
}));
let seedPromise = null;
async function ensureReady() {
    await (0, database_1.connectDatabase)();
    if (!seedPromise) {
        seedPromise = (0, seed_service_1.ensureDemoDataSeeded)().catch((err) => {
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
            databaseMode: (0, database_1.getDatabaseMode)(),
            databaseConnected: true,
            timestamp: new Date().toISOString(),
        });
    }
    catch (err) {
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
    }
    catch (err) {
        next(err);
    }
});
app.use("/api/v1/auth", auth_routes_1.default);
app.use("/api/v1/dashboard", dashboard_routes_1.default);
app.use("/api/v1/groups", group_routes_1.default);
app.use("/api/v1/expenses", expense_routes_1.default);
app.use("/api/v1/settlements", settlement_routes_1.default);
app.use("/api/v1/notifications", notification_routes_1.default);
app.use("/api/v1/admin", admin_routes_1.default);
app.use("/api/v1", ai_routes_1.default);
app.use(error_middleware_1.notFoundHandler);
app.use(error_middleware_1.errorHandler);
exports.default = app;

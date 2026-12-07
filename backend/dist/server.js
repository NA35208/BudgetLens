"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = __importDefault(require("./app"));
const database_1 = require("./config/database");
const env_1 = require("./config/env");
const seed_service_1 = require("./services/seed.service");
const startServer = async () => {
    try {
        await (0, database_1.connectDatabase)();
        await (0, seed_service_1.ensureDemoDataSeeded)();
        app_1.default.listen(env_1.env.PORT, () => {
            console.log(`BudgetLens API running on http://localhost:${env_1.env.PORT}`);
            console.log(`Environment: ${env_1.env.NODE_ENV}`);
        });
    }
    catch (error) {
        console.error("Unable to start BudgetLens API:", error);
        process.exit(1);
    }
};
void startServer();

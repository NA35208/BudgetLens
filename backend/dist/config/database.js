"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.disconnectDatabase = exports.connectDatabase = void 0;
exports.getDatabaseMode = getDatabaseMode;
const node_dns_1 = __importDefault(require("node:dns"));
const mongoose_1 = __importDefault(require("mongoose"));
const env_1 = require("./env");
// Use public DNS resolvers for MongoDB Atlas SRV lookup
node_dns_1.default.setServers(["1.1.1.1", "8.8.8.8"]);
let memoryServerInstance = null;
let databaseMode = "atlas";
let connectPromise = null;
function getDatabaseMode() {
    return databaseMode;
}
const connectDatabase = async () => {
    if (mongoose_1.default.connection.readyState === 1) {
        return;
    }
    if (connectPromise) {
        return connectPromise;
    }
    connectPromise = (async () => {
        if (env_1.env.USE_MEMORY_DB === "true") {
            const { MongoMemoryServer } = await import("mongodb-memory-server");
            const memServer = await MongoMemoryServer.create({
                instance: { launchTimeout: 60000 },
            });
            memoryServerInstance = memServer;
            databaseMode = "memory";
            await mongoose_1.default.connect(memServer.getUri("budgetlens"));
            console.log("Connected to local MongoMemoryServer (USE_MEMORY_DB=true)");
            return;
        }
        try {
            await mongoose_1.default.connect(env_1.env.MONGODB_URI, {
                serverSelectionTimeoutMS: 5000,
            });
            databaseMode = "atlas";
            console.log("MongoDB connected successfully");
            console.log(`Database: ${mongoose_1.default.connection.name}`);
        }
        catch (error) {
            if (env_1.env.NODE_ENV !== "production") {
                console.warn("Primary MongoDB URI unreachable in development (check Atlas IP whitelist). Falling back to local MongoMemoryServer...");
                try {
                    const { MongoMemoryServer } = await import("mongodb-memory-server");
                    const memServer = await MongoMemoryServer.create({
                        instance: { launchTimeout: 60000 },
                    });
                    memoryServerInstance = memServer;
                    databaseMode = "memory";
                    await mongoose_1.default.connect(memServer.getUri("budgetlens"));
                    console.log("Connected to local MongoMemoryServer fallback");
                    return;
                }
                catch (memErr) {
                    console.error("MongoMemoryServer fallback also failed:", memErr);
                }
            }
            console.error("MongoDB connection failed:", error);
            throw error;
        }
    })();
    try {
        await connectPromise;
    }
    catch (err) {
        connectPromise = null;
        throw err;
    }
};
exports.connectDatabase = connectDatabase;
const disconnectDatabase = async () => {
    await mongoose_1.default.disconnect();
    if (memoryServerInstance) {
        await memoryServerInstance.stop();
        memoryServerInstance = null;
    }
};
exports.disconnectDatabase = disconnectDatabase;

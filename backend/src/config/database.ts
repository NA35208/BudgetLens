import dns from "node:dns";
import mongoose from "mongoose";
import { env } from "./env";

// Use public DNS resolvers for MongoDB Atlas SRV lookup
dns.setServers(["1.1.1.1", "8.8.8.8"]);

let memoryServerInstance: { stop: () => Promise<unknown> } | null = null;
let databaseMode: "atlas" | "memory" = "atlas";
let connectPromise: Promise<void> | null = null;

export function getDatabaseMode(): "atlas" | "memory" {
  return databaseMode;
}

export const connectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    if (env.USE_MEMORY_DB === "true") {
      const { MongoMemoryServer } = await import("mongodb-memory-server");
      const memServer = await MongoMemoryServer.create({
        instance: { launchTimeout: 60000 },
      });
      memoryServerInstance = memServer;
      databaseMode = "memory";
      await mongoose.connect(memServer.getUri("budgetlens"));
      console.log("Connected to local MongoMemoryServer (USE_MEMORY_DB=true)");
      return;
    }

    try {
      await mongoose.connect(env.MONGODB_URI, {
        serverSelectionTimeoutMS: 5000,
      });
      databaseMode = "atlas";
      console.log("MongoDB connected successfully");
      console.log(`Database: ${mongoose.connection.name}`);
    } catch (error) {
      if (env.NODE_ENV !== "production") {
        console.warn(
          "Primary MongoDB URI unreachable in development (check Atlas IP whitelist). Falling back to local MongoMemoryServer..."
        );
        try {
          const { MongoMemoryServer } = await import("mongodb-memory-server");
          const memServer = await MongoMemoryServer.create({
            instance: { launchTimeout: 60000 },
          });
          memoryServerInstance = memServer;
          databaseMode = "memory";
          await mongoose.connect(memServer.getUri("budgetlens"));
          console.log("Connected to local MongoMemoryServer fallback");
          return;
        } catch (memErr) {
          console.error("MongoMemoryServer fallback also failed:", memErr);
        }
      }
      console.error("MongoDB connection failed:", error);
      throw error;
    }
  })();

  try {
    await connectPromise;
  } catch (err) {
    connectPromise = null;
    throw err;
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();
  if (memoryServerInstance) {
    await memoryServerInstance.stop();
    memoryServerInstance = null;
  }
};

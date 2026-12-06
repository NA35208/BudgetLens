
import dns from "node:dns";
import mongoose from "mongoose";
import { env } from "./env";

// Utiliser des DNS publics pour résoudre les enregistrements MongoDB SRV
dns.setServers(["1.1.1.1", "8.8.8.8"]);

export const connectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connect(env.MONGODB_URI);

    console.log("MongoDB connected successfully");
    console.log(`Database: ${mongoose.connection.name}`);
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
};

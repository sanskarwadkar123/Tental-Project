import mongoose from "mongoose";
import { env } from "../config/env";

export async function connectDatabase(): Promise<void> {
  if (!env.mongoUri) {
    console.warn("MONGODB_URI is not configured. Starting API without database connection.");
    return;
  }
  await mongoose.connect(env.mongoUri);
  console.log("MongoDB connected.");
}

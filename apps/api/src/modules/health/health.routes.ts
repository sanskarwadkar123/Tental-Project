import { Router } from "express";
import mongoose from "mongoose";
import { env } from "../../config/env";

import { cloudBackup } from "./cloud";
const router = Router();
router.get("/backup", cloudBackup);
router.post("/backup", cloudBackup);

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Tenant Representation API is running.",
    data: {
      api: "healthy",
      database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      timestamp: new Date().toISOString()
    }
  });
});

// A separate read-only probe avoids running the app's index migrations.
router.get("/database", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const secret = process.env.CRON_SECRET;
  if (!secret || req.get("authorization") !== "Bearer " + secret) {
    res.status(401).json({ success: false });
    return;
  }
  let client: mongoose.mongo.MongoClient | undefined;
  try {
    if (!env.mongoUri) throw new Error("Missing configuration");
    client = new mongoose.mongo.MongoClient(env.mongoUri, {
      serverSelectionTimeoutMS: 12000,
      socketTimeoutMS: 10000,
      maxPoolSize: 1,
    });
    const workspace = await client.db().collection("workspaces").findOne(
      {}, { projection: { _id: 1 }, maxTimeMS: 5000 },
    );
    if (!workspace) throw new Error("Workspace missing");
    console.info("Scheduled database read passed");
    res.json({ success: true });
  } catch {
    console.error("Scheduled database read failed");
    res.status(503).json({ success: false });
  } finally {
    await client?.close().catch(() => undefined);
  }
});

export default router;

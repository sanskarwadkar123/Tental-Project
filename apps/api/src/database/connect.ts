import mongoose from "mongoose";
import { env } from "../config/env";
import Workspace from "../modules/workspaces/workspace.model";
import { LEGACY_WORKSPACE_ID, LEGACY_WORKSPACE_NAME } from "../modules/workspaces/workspace-context";
import Client from "../modules/clients/client.model";

export async function connectDatabase(): Promise<void> {
  if (!env.mongoUri) {
    console.warn("MONGODB_URI is not configured. Starting API without database connection.");
    return;
  }
  await mongoose.connect(env.mongoUri);
  await Workspace.updateOne(
    { _id: LEGACY_WORKSPACE_ID },
    {
      $setOnInsert: {
        name: LEGACY_WORKSPACE_NAME,
        slug: "tenant-workspace",
        status: "Active",
      },
    },
    { upsert: true },
  );
  await Client.collection.createIndex(
    { workspaceId: 1, email: 1 },
    { unique: true, name: "workspaceId_1_email_1" },
  );
  const clientIndexes = await Client.collection.indexes();
  const globalEmailIndex = clientIndexes.find(index =>
    index.unique === true &&
    Object.keys(index.key).length === 1 &&
    index.key.email === 1,
  );
  if (globalEmailIndex?.name) {
    await Client.collection.dropIndex(globalEmailIndex.name);
  }
  console.log("MongoDB connected.");
}

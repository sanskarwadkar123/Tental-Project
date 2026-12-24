import mongoose from "mongoose";
import { env } from "../config/env";
import Workspace from "../modules/workspaces/workspace.model";
import { LEGACY_WORKSPACE_ID, LEGACY_WORKSPACE_NAME } from "../modules/workspaces/workspace-context";
import Client from "../modules/clients/client.model";
import Proposal from "../modules/proposals/proposal.model";
import Negotiation from "../modules/negotiations/negotiation.model";
import Lease from "../modules/leases/lease.model";
import Requirement from "../modules/requirements/requirement.model";
import SiteVisit from "../modules/site-visits/site-visit.model";
import FinancialAnalysis from "../modules/financial-analysis/financial-analysis.model";
import Match from "../modules/matching/match.model";
import DocumentModel from "../modules/documents/document.model";
import Task from "../modules/tasks-activities/task.model";
import Activity from "../modules/tasks-activities/activity.model";

const workspaceIndexedModels = [
  Proposal,
  Negotiation,
  Lease,
  Requirement,
  SiteVisit,
  FinancialAnalysis,
  Match,
  DocumentModel,
  Task,
  Activity,
];

let connectionPromise: Promise<void> | undefined;

async function migrateWorkspaceScopedUniqueIndex(
  collection: mongoose.Collection,
  field: string,
): Promise<void> {
  await collection.createIndex(
    { workspaceId: 1, [field]: 1 },
    { unique: true, name: `workspaceId_1_${field}_1` },
  );
  const indexes = await collection.indexes();
  const legacyGlobalIndex = indexes.find(index =>
    index.unique === true &&
    Object.keys(index.key).length === 1 &&
    index.key[field] === 1,
  );
  if (legacyGlobalIndex?.name) {
    await collection.dropIndex(legacyGlobalIndex.name);
  }
}

async function initializeDatabase(): Promise<void> {
  if (!env.mongoUri) {
    console.warn("MONGODB_URI is not configured. Starting API without database connection.");
    return;
  }
  await mongoose.connect(env.mongoUri,{maxPoolSize:10,minPoolSize:0,maxIdleTimeMS:60000,serverSelectionTimeoutMS:12000});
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
  await Promise.all([
    migrateWorkspaceScopedUniqueIndex(Client.collection, "email"),
    migrateWorkspaceScopedUniqueIndex(Proposal.collection, "proposalNumber"),
    migrateWorkspaceScopedUniqueIndex(Negotiation.collection, "negotiationNumber"),
    migrateWorkspaceScopedUniqueIndex(Lease.collection, "leaseNumber"),
  ]);
  await Promise.all(workspaceIndexedModels.map(model => model.createIndexes()));
  console.log("MongoDB connected.");
}

export function connectDatabase(): Promise<void> {
  if (connectionPromise) return connectionPromise;
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  connectionPromise = initializeDatabase().catch(async error => {
    await mongoose.disconnect().catch(()=>undefined);
    throw error;
  }).finally(()=>{connectionPromise=undefined;});
  return connectionPromise;
}

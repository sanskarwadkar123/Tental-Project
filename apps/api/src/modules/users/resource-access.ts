import type { Request } from "express";

import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Lease from "../leases/lease.model";
import Property from "../properties/property.model";

export type LinkedRecordType = "Client" | "Engagement" | "Property" | "Lease";

const internalReadRoles = ["Super Admin", "Admin", "Manager", "Analyst"];
const taskWriters = ["Super Admin", "Admin", "Manager", "Consultant"];

function clientFilter(req: Request): Record<string, unknown> | null {
  if (!req.user) return null;
  if (internalReadRoles.includes(req.user.role)) return {};
  if (req.user.role === "Consultant") return { assignedConsultant: req.user.id };
  if (req.user.role === "Tenant") return { tenantUser: req.user.id };
  return null;
}

export function canManageTasks(req: Request): boolean {
  return Boolean(req.user && taskWriters.includes(req.user.role));
}

export function canDeleteTasks(req: Request): boolean {
  return Boolean(req.user && ["Super Admin", "Admin", "Manager"].includes(req.user.role));
}

export function canManageActivities(req: Request): boolean {
  return canManageTasks(req);
}

export function canDeleteActivities(req: Request): boolean {
  return Boolean(req.user && ["Super Admin", "Admin"].includes(req.user.role));
}

export async function getLinkedRecordScope(req: Request): Promise<Record<string, unknown> | null> {
  if (!req.user) return null;
  if (internalReadRoles.includes(req.user.role)) return {};

  const filter = clientFilter(req);
  if (!filter) return null;

  const clients = await Client.find(filter).distinct("_id");
  const clientIds = clients.map(String);

  const [engagementIds, leaseIds] = clientIds.length > 0
    ? await Promise.all([
        Engagement.find({ client: { $in: clientIds } }).distinct("_id"),
        Lease.find({ client: { $in: clientIds } }).distinct("_id"),
      ])
    : [[], []];

  let propertyIds: unknown[] = [];
  if (req.user.role === "Consultant") {
    propertyIds = await Property.find({ assignedConsultant: req.user.id }).distinct("_id");
  } else if (req.user.role === "Tenant" && clientIds.length > 0) {
    propertyIds = await Lease.find({ client: { $in: clientIds } }).distinct("property");
  }

  const grouped = new Map<LinkedRecordType, unknown[]>([
    ["Client", clients],
    ["Engagement", engagementIds],
    ["Lease", leaseIds],
    ["Property", propertyIds],
  ]);

  const clauses = Array.from(grouped)
    .filter(([, relatedIds]) => relatedIds.length > 0)
    .map(([relatedTo, relatedIds]) => ({
      relatedTo,
      relatedId: { $in: relatedIds },
    }));

  if (clauses.length === 0) {
    return { _id: { $in: [] } };
  }

  return { $or: clauses };
}

export async function canAccessLinkedRecord(
  req: Request,
  relatedTo: LinkedRecordType,
  relatedId: string
): Promise<boolean> {
  if (!req.user) return false;
  const filter = clientFilter(req);
  if (!filter) return false;

  if (relatedTo === "Client") {
    return Boolean(await Client.exists({ _id: relatedId, ...filter }));
  }
  if (relatedTo === "Engagement") {
    const engagement = await Engagement.findById(relatedId).select("client");
    return Boolean(
      engagement && await Client.exists({ _id: engagement.client, ...filter })
    );
  }
  if (relatedTo === "Lease") {
    const lease = await Lease.findById(relatedId).select("client");
    return Boolean(lease && await Client.exists({ _id: lease.client, ...filter }));
  }

  const property = await Property.findById(relatedId).select("assignedConsultant");
  if (!property) return false;
  if (req.user.role === "Super Admin" || req.user.role === "Admin" || req.user.role === "Manager" || req.user.role === "Analyst") {
    return true;
  }
  if (req.user.role === "Consultant") {
    return String(property.assignedConsultant ?? "") === req.user.id;
  }
  if (req.user.role === "Tenant") {
    const clients = await Client.find(filter).distinct("_id");
    return Boolean(await Lease.exists({ client: { $in: clients }, property: relatedId }));
  }
  return false;
}

export function isInternalReader(req: Request): boolean {
  return Boolean(req.user && internalReadRoles.includes(req.user.role));
}

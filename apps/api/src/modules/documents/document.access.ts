import type { Request } from "express";

import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Lease from "../leases/lease.model";
import Property from "../properties/property.model";
import type { DocumentRelatedTo, IDocument } from "./document.model";

const internalRoles = ["Super Admin", "Admin", "Manager", "Analyst"];
const writers = ["Super Admin", "Admin", "Manager", "Consultant", "Tenant"];

export type DocumentAction = "read" | "write" | "delete";

function clientScope(req: Request) {
  if (!req.user) return null;
  if (internalRoles.includes(req.user.role)) return {};
  if (req.user.role === "Consultant") return { assignedConsultant: req.user.id };
  if (req.user.role === "Tenant") return { tenantUser: req.user.id };
  return null;
}

export function canWriteDocuments(req: Request): boolean {
  return Boolean(req.user && writers.includes(req.user.role) && req.user.role !== "Analyst");
}

export function canDeleteDocuments(req: Request): boolean {
  return Boolean(req.user && ["Super Admin", "Admin", "Manager", "Consultant"].includes(req.user.role));
}

async function userClientIds(req: Request): Promise<string[] | null> {
  const scope = clientScope(req);
  if (!scope) return null;
  if (internalRoles.includes(req.user!.role)) return null;
  const clients = await Client.find(scope).distinct("_id");
  return clients.map(String);
}

async function permittedReferences(req: Request): Promise<Array<{ relatedTo: DocumentRelatedTo; relatedId: unknown }> | null> {
  if (!req.user) return [];
  if (internalRoles.includes(req.user.role)) return null;

  const clientIds = await userClientIds(req) ?? [];
  const [engagements, leases] = clientIds.length
    ? await Promise.all([
        Engagement.find({ client: { $in: clientIds } }).distinct("_id"),
        Lease.find({ client: { $in: clientIds } }).distinct("_id"),
      ])
    : [[], []];

  let propertyIds: unknown[] = [];
  if (req.user.role === "Consultant") {
    propertyIds = await Property.find({ assignedConsultant: req.user.id }).distinct("_id");
  } else if (req.user.role === "Tenant" && clientIds.length) {
    propertyIds = await Lease.find({ client: { $in: clientIds } }).distinct("property");
  }

  const refs: Array<{ relatedTo: DocumentRelatedTo; relatedId: unknown }> = [];
  refs.push(...clientIds.map(relatedId => ({ relatedTo: "Client" as const, relatedId })));
  refs.push(...engagements.map(relatedId => ({ relatedTo: "Engagement" as const, relatedId })));
  refs.push(...leases.map(relatedId => ({ relatedTo: "Lease" as const, relatedId })));
  refs.push(...propertyIds.map(relatedId => ({ relatedTo: "Property" as const, relatedId })));
  return refs;
}

export async function documentScope(req: Request) {
  if (!req.user) return null;
  const refs = await permittedReferences(req);
  if (refs === null) return {};
  if (!refs.length) return { _id: { $in: [] } };

  const byType = new Map<DocumentRelatedTo, unknown[]>();
  for (const ref of refs) {
    const ids = byType.get(ref.relatedTo) ?? [];
    ids.push(ref.relatedId);
    byType.set(ref.relatedTo, ids);
  }

  return {
    $or: Array.from(byType, ([relatedTo, relatedIds]) => ({
      relatedTo,
      relatedId: { $in: relatedIds },
    })),
  };
}

export async function canAccessRelatedRecord(
  req: Request,
  relatedTo: DocumentRelatedTo,
  relatedId: string,
  action: DocumentAction
): Promise<boolean> {
  if (!req.user) return false;
  const role = req.user.role;
  if (action !== "read" && !canWriteDocuments(req)) return false;
  if (action === "delete" && !canDeleteDocuments(req)) return false;
  const scope = clientScope(req);
  if (!scope) return false;

  let ownerClientId: unknown;
  if (relatedTo === "Client") {
    const client = await Client.findById(relatedId).select("_id");
    if (!client) return false;
    if (internalRoles.includes(role)) return true;
    return Boolean(await Client.exists({ _id: relatedId, ...scope }));
  }
  if (relatedTo === "Engagement") {
    const engagement = await Engagement.findById(relatedId).select("client");
    if (!engagement) return false;
    ownerClientId = engagement.client;
  } else if (relatedTo === "Lease") {
    const lease = await Lease.findById(relatedId).select("client");
    if (!lease) return false;
    ownerClientId = lease.client;
  } else if (relatedTo === "Property") {
    const property = await Property.findById(relatedId).select("assignedConsultant");
    if (!property) return false;
    if (internalRoles.includes(role)) return true;
    if (role === "Consultant") {
      return String(property.assignedConsultant ?? "") === req.user.id;
    }
    if (role === "Tenant") {
      // Tenants may access property documents only through a lease linked to their client.
      const clientIds = await Client.find(scope).distinct("_id");
      return Boolean(await Lease.exists({ client: { $in: clientIds }, property: relatedId }));
    }
    return false;
  }

  if (ownerClientId && await Client.exists({ _id: ownerClientId, ...scope })) return true;
  return false;
}

export async function canAccessDocument(
  req: Request,
  document: Pick<IDocument, "relatedTo" | "relatedId">,
  action: DocumentAction
): Promise<boolean> {
  if (!req.user) return false;
  if (action !== "read" && !canWriteDocuments(req)) return false;
  if (action === "delete" && !canDeleteDocuments(req)) return false;
  if (!document.relatedTo || !document.relatedId) return internalRoles.includes(req.user.role);
  return canAccessRelatedRecord(req, document.relatedTo, String(document.relatedId), action);
}

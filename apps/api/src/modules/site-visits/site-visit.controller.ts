
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import SiteVisit from "./site-visit.model";
import Property from "../properties/property.model";
import Requirement from "../requirements/requirement.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";

import {
  createSiteVisitSchema,
  updateSiteVisitSchema,
} from "./site-visit.validation";

async function getSiteVisitScope(
  req: Request
): Promise<Record<string, unknown> | null> {
  if (!req.user) return null;

  switch (req.user.role) {
    case "Super Admin":
    case "Admin":
    case "Manager":
    case "Analyst":
      return {};

    case "Consultant": {
      const engagementIds = await Engagement.distinct("_id", {
        assignedConsultant: req.user.id,
      });

      return { engagement: { $in: engagementIds } };
    }

    case "Tenant": {
      const clientIds = await Client.distinct("_id", {
        tenantUser: req.user.id,
      });

      return { client: { $in: clientIds } };
    }

    default:
      return null;
  }
}

function getSiteVisitProjection(req: Request): string {
  if (req.user?.role === "Tenant") {
    return "-internalNotes -assignedConsultant";
  }

  return "";
}

async function validateRelationships(
  propertyId: string,
  requirementId: string,
  clientId: string,
  engagementId: string
): Promise<string | null> {
  const ids = [propertyId, requirementId, clientId, engagementId];

  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    return "One or more supplied IDs are invalid.";
  }

  const [property, requirement, client, engagement] = await Promise.all([
    Property.exists({ _id: propertyId }),
    Requirement.findById(requirementId).select("client engagement"),
    Client.exists({ _id: clientId }),
    Engagement.findOne({
      _id: engagementId,
      client: clientId,
    }),
  ]);

  if (!property) {
    return "The selected property was not found.";
  }

  if (!requirement) {
    return "The selected requirement was not found.";
  }

  if (!client) {
    return "The selected client was not found.";
  }

  if (!engagement) {
    return "The selected engagement does not belong to this client or was not found.";
  }

  if (requirement.client.toString() !== clientId) {
    return "The selected client does not belong to this requirement.";
  }

  if (requirement.engagement.toString() !== engagementId) {
    return "The selected engagement does not belong to this requirement.";
  }

  return null;
}

const populateSiteVisit = [
  {
    path: "property",
    select: "propertyName propertyType locality city address carpetArea monthlyRent status",
  },
  {
    path: "requirement",
    select: "title propertyType preferredLocation",
  },
  {
    path: "client",
    select: "name company email phone",
  },
  {
    path: "engagement",
    select: "title engagementType status",
  },
];

export async function createSiteVisit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createSiteVisitSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid site visit information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const relationshipError = await validateRelationships(
      parsed.data.property,
      parsed.data.requirement,
      parsed.data.client,
      parsed.data.engagement
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    const siteVisit = await SiteVisit.create(parsed.data);
    await siteVisit.populate(populateSiteVisit);

    res.status(201).json({
      success: true,
      message: "Site visit scheduled successfully.",
      data: siteVisit,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSiteVisits(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const scope = await getSiteVisitScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view site visits.",
      });
      return;
    }

    const siteVisits = await SiteVisit.find(scope)
      .select(getSiteVisitProjection(req))
      .populate(populateSiteVisit)
      .sort({ visitDate: 1, startTime: 1 });

    res.status(200).json({
      success: true,
      count: siteVisits.length,
      data: siteVisits,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSiteVisitById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid site visit ID.",
      });
      return;
    }

    const scope = await getSiteVisitScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view site visits.",
      });
      return;
    }

    const siteVisit = await SiteVisit.findOne({
      _id: req.params.id,
      ...scope,
    })
      .select(getSiteVisitProjection(req))
      .populate(populateSiteVisit);

    if (!siteVisit) {
      res.status(404).json({
        success: false,
        message: "Site visit not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: siteVisit,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSiteVisit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid site visit ID.",
      });
      return;
    }

    const parsed = updateSiteVisitSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid site visit information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const scope = await getSiteVisitScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to update site visits.",
      });
      return;
    }

    const existing = await SiteVisit.findOne({
      _id: req.params.id,
      ...scope,
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Site visit not found.",
      });
      return;
    }

    const relationshipError = await validateRelationships(
      parsed.data.property || existing.property.toString(),
      parsed.data.requirement || existing.requirement.toString(),
      parsed.data.client || existing.client.toString(),
      parsed.data.engagement || existing.engagement.toString()
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    const siteVisit = await SiteVisit.findOneAndUpdate(
      { _id: req.params.id, ...scope },
      parsed.data,
      { returnDocument: "after", runValidators: true }
    )
      .select(getSiteVisitProjection(req))
      .populate(populateSiteVisit);

    res.status(200).json({
      success: true,
      message: "Site visit updated successfully.",
      data: siteVisit,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteSiteVisit(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid site visit ID.",
      });
      return;
    }

    const scope = await getSiteVisitScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to delete site visits.",
      });
      return;
    }

    const siteVisit = await SiteVisit.findOneAndDelete({
      _id: req.params.id,
      ...scope,
    });

    if (!siteVisit) {
      res.status(404).json({
        success: false,
        message: "Site visit not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Site visit deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

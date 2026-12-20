
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import FinancialAnalysis from "./financial-analysis.model";
import {
  createFinancialAnalysisSchema,
  updateFinancialAnalysisSchema,
} from "./financial-analysis.validation";
import { calculateLeaseCost } from "./financial-analysis.calculator";

import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Requirement from "../requirements/requirement.model";
import Property from "../properties/property.model";

type AuthUser = NonNullable<Request["user"]>;

const managementRoles = ["Super Admin", "Admin", "Manager"];
const deleteRoles = ["Super Admin", "Admin"];

function hasRole(user: AuthUser, roles: string[]) {
  return roles.includes(user.role);
}

function canRead(user: AuthUser) {
  return [
    "Super Admin",
    "Admin",
    "Manager",
    "Analyst",
    "Consultant",
    "Tenant",
  ].includes(user.role);
}

function getTenantPropertySelect() {
  return [
    "propertyName",
    "propertyType",
    "address",
    "locality",
    "city",
    "carpetArea",
    "monthlyRent",
    "maintenanceCharges",
    "securityDeposit",
    "status",
  ].join(" ");
}

async function getAnalysisScope(user: AuthUser) {
  if (
    ["Super Admin", "Admin", "Manager", "Analyst"].includes(user.role)
  ) {
    return {};
  }

  if (!mongoose.isValidObjectId(user.id)) {
    return { _id: { $exists: false } };
  }

  const userId = new mongoose.Types.ObjectId(user.id);

  if (user.role === "Consultant") {
    const clientIds = await Client.distinct("_id", {
      assignedConsultant: userId,
    });

    return { client: { $in: clientIds } };
  }

  if (user.role === "Tenant") {
    const clientIds = await Client.distinct("_id", {
      tenantUser: userId,
    });

    return { client: { $in: clientIds } };
  }

  return { _id: { $exists: false } };
}

class ValidationInputError extends Error {}

async function validateRelationships(
  clientId: string,
  engagementId: string,
  requirementId: string,
  propertyIds: string[]
) {
  const ids = [clientId, engagementId, requirementId, ...propertyIds];

  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    throw new ValidationInputError("One or more selected IDs are invalid.");
  }

  const [client, engagement, requirement, properties] = await Promise.all([
    Client.findById(clientId),
    Engagement.findOne({ _id: engagementId, client: clientId }),
    Requirement.findById(requirementId),
    Property.find({ _id: { $in: propertyIds } }),
  ]);

  if (!client) throw new ValidationInputError("Selected client was not found.");

  if (!engagement) {
    throw new ValidationInputError("Engagement does not belong to the selected client.");
  }

  if (!requirement) {
    throw new ValidationInputError("Selected requirement was not found.");
  }

  if (
    String(requirement.client) !== clientId ||
    String(requirement.engagement) !== engagementId
  ) {
    throw new ValidationInputError(
      "Requirement does not belong to the selected client and engagement."
    );
  }

  if (properties.length !== new Set(propertyIds).size) {
    throw new ValidationInputError("One or more selected properties were not found.");
  }

  return { properties };
}

const internalPopulation = [
  { path: "client", select: "name company email phone" },
  { path: "engagement", select: "title engagementType status" },
  { path: "requirement", select: "title propertyType preferredLocation" },
  {
    path: "properties",
    select:
      "propertyName propertyType address locality city carpetArea monthlyRent maintenanceCharges securityDeposit status landlordName landlordPhone landlordEmail notes assignedConsultant",
  },
];

const tenantPopulation = [
  { path: "client", select: "name company" },
  { path: "engagement", select: "title engagementType status" },
  { path: "requirement", select: "title propertyType preferredLocation" },
  {
    path: "properties",
    select: getTenantPropertySelect(),
  },
];

function getPopulation(user: AuthUser) {
  return user.role === "Tenant" ? tenantPopulation : internalPopulation;
}

function buildResults(analysis: any, user: AuthUser) {
  const properties = (analysis.properties || []).map((property: any) => {
    const result = calculateLeaseCost({
      monthlyRent: property.monthlyRent || 0,
      maintenanceCharges: property.maintenanceCharges || 0,
      securityDeposit: property.securityDeposit || 0,
      leaseDurationMonths: analysis.leaseDurationMonths,
      rentFreePeriodMonths: analysis.rentFreePeriodMonths,
      rentEscalationPercentage: analysis.rentEscalationPercentage,
      escalationFrequencyMonths: analysis.escalationFrequencyMonths,
      brokerageFee: analysis.brokerageFee,
      additionalOneTimeCharges: analysis.additionalOneTimeCharges,
    });

    return {
      property,
      financials: result,
    };
  });

  const result = analysis.toObject();

  if (user.role === "Tenant") {
    delete result.notes;
  }

  return {
    ...result,
    propertyComparisons: properties,
  };
}

export async function createFinancialAnalysis(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user || !hasRole(req.user, managementRoles)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to create financial analyses.",
      });
      return;
    }

    const parsed = createFinancialAnalysisSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid financial analysis information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const data = parsed.data;

    await validateRelationships(
      data.client,
      data.engagement,
      data.requirement,
      data.properties
    );

    const analysis = await FinancialAnalysis.create(data);

    const populated = await FinancialAnalysis.findById(analysis._id)
      .populate(getPopulation(req.user));

    if (!populated) {
      res.status(404).json({
        success: false,
        message: "Financial analysis not found.",
      });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Financial analysis created successfully.",
      data: buildResults(populated, req.user),
    });
  } catch (error) {
    if (error instanceof ValidationInputError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
}

export async function getFinancialAnalyses(req: Request, res: Response) {
  try {
    if (!req.user || !canRead(req.user)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view financial analyses.",
      });
      return;
    }

    const scope = await getAnalysisScope(req.user);

    const analyses = await FinancialAnalysis.find(scope)
      .populate(getPopulation(req.user))
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: analyses.length,
      data: analyses.map((analysis) => buildResults(analysis, req.user!)),
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve financial analyses.",
    });
  }
}

export async function getFinancialAnalysisById(
  req: Request,
  res: Response
) {
  try {
    if (!req.user || !canRead(req.user)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view financial analyses.",
      });
      return;
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid analysis ID.",
      });
      return;
    }

    const scope = await getAnalysisScope(req.user);

    const analysis = await FinancialAnalysis.findOne({
      _id: req.params.id,
      ...scope,
    }).populate(getPopulation(req.user));

    if (!analysis) {
      res.status(404).json({
        success: false,
        message: "Financial analysis not found.",
      });
      return;
    }

    res.json({
      success: true,
      data: buildResults(analysis, req.user),
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve financial analysis.",
    });
  }
}

export async function updateFinancialAnalysis(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user || !hasRole(req.user, managementRoles)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to update financial analyses.",
      });
      return;
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid analysis ID.",
      });
      return;
    }

    const parsed = updateFinancialAnalysisSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid financial analysis information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const existing = await FinancialAnalysis.findById(req.params.id);

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Financial analysis not found.",
      });
      return;
    }

    const merged = {
      ...existing.toObject(),
      ...parsed.data,
    };

    if (
      merged.lockInPeriodMonths > merged.leaseDurationMonths ||
      merged.rentFreePeriodMonths > merged.leaseDurationMonths
    ) {
      res.status(400).json({
        success: false,
        message: "Lock-in and rent-free periods cannot exceed lease duration.",
      });
      return;
    }

    await validateRelationships(
      String(merged.client),
      String(merged.engagement),
      String(merged.requirement),
      merged.properties.map((id: any) => String(id))
    );

    await FinancialAnalysis.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { runValidators: true }
    );

    const updated = await FinancialAnalysis.findById(req.params.id)
      .populate(getPopulation(req.user));

    if (!updated) {
      res.status(404).json({
        success: false,
        message: "Financial analysis not found.",
      });
      return;
    }

    res.json({
      success: true,
      message: "Financial analysis updated successfully.",
      data: buildResults(updated, req.user),
    });
  } catch (error) {
    if (error instanceof ValidationInputError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
}

export async function deleteFinancialAnalysis(req: Request, res: Response) {
  try {
    if (!req.user || !hasRole(req.user, deleteRoles)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to delete financial analyses.",
      });
      return;
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid analysis ID.",
      });
      return;
    }

    const analysis = await FinancialAnalysis.findByIdAndDelete(req.params.id);

    if (!analysis) {
      res.status(404).json({
        success: false,
        message: "Financial analysis not found.",
      });
      return;
    }

    res.json({
      success: true,
      message: "Financial analysis deleted successfully.",
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to delete financial analysis.",
    });
  }
}

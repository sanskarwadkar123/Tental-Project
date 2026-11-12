import type { Request, Response } from "express";
import mongoose from "mongoose";

import FinancialAnalysis from "./financial-analysis.model";
import { createFinancialAnalysisSchema, updateFinancialAnalysisSchema } from "./financial-analysis.validation";
import { calculateLeaseCost } from "./financial-analysis.calculator";

import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Requirement from "../requirements/requirement.model";
import Property from "../properties/property.model";

async function validateRelationships(
  clientId: string,
  engagementId: string,
  requirementId: string,
  propertyIds: string[]
) {
  const ids = [clientId, engagementId, requirementId, ...propertyIds];

  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    throw new Error("One or more selected IDs are invalid.");
  }

  const [client, engagement, requirement, properties] = await Promise.all([
    Client.findById(clientId),
    Engagement.findOne({ _id: engagementId, client: clientId }),
    Requirement.findById(requirementId),
    Property.find({ _id: { $in: propertyIds } }),
  ]);

  if (!client) throw new Error("Selected client was not found.");
  if (!engagement) throw new Error("Engagement does not belong to the selected client.");
  if (!requirement) throw new Error("Selected requirement was not found.");

  if (
    String(requirement.client) !== clientId ||
    String(requirement.engagement) !== engagementId
  ) {
    throw new Error("Requirement does not belong to the selected client and engagement.");
  }

  if (properties.length !== new Set(propertyIds).size) {
    throw new Error("One or more selected properties were not found.");
  }

  return { properties };
}

const population = [
  { path: "client", select: "name companyName email phone" },
  { path: "engagement", select: "title engagementType status" },
  { path: "requirement", select: "title propertyType preferredLocation" },
  {
    path: "properties",
    select: "propertyName propertyType address locality city carpetArea monthlyRent maintenanceCharges securityDeposit status",
  },
];

function buildResults(analysis: any) {
  const properties = analysis.properties.map((property: any) => {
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

  return {
    ...analysis.toObject(),
    propertyComparisons: properties,
  };
}

export async function createFinancialAnalysis(req: Request, res: Response) {
  try {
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
      .populate(population);

    res.status(201).json({
      success: true,
      message: "Financial analysis created successfully.",
      data: buildResults(populated),
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : "Unable to create financial analysis.",
    });
  }
}

export async function getFinancialAnalyses(_req: Request, res: Response) {
  try {
    const analyses = await FinancialAnalysis.find()
      .populate(population)
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: analyses.length,
      data: analyses.map(buildResults),
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve financial analyses.",
    });
  }
}

export async function getFinancialAnalysisById(req: Request, res: Response) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ success: false, message: "Invalid analysis ID." });
      return;
    }

    const analysis = await FinancialAnalysis.findById(req.params.id)
      .populate(population);

    if (!analysis) {
      res.status(404).json({ success: false, message: "Financial analysis not found." });
      return;
    }

    res.json({
      success: true,
      data: buildResults(analysis),
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve financial analysis.",
    });
  }
}

export async function updateFinancialAnalysis(req: Request, res: Response) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ success: false, message: "Invalid analysis ID." });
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
      res.status(404).json({ success: false, message: "Financial analysis not found." });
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
      .populate(population);

    res.json({
      success: true,
      message: "Financial analysis updated successfully.",
      data: buildResults(updated),
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : "Unable to update financial analysis.",
    });
  }
}

export async function deleteFinancialAnalysis(req: Request, res: Response) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ success: false, message: "Invalid analysis ID." });
      return;
    }

    const analysis = await FinancialAnalysis.findByIdAndDelete(req.params.id);

    if (!analysis) {
      res.status(404).json({ success: false, message: "Financial analysis not found." });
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

import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Proposal from "./proposal.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Requirement from "../requirements/requirement.model";
import Property from "../properties/property.model";

import {
  createProposalSchema,
  updateProposalSchema,
} from "./proposal.validation";

async function validateRelationships(
  clientId: string,
  engagementId: string,
  requirementId: string,
  propertyId: string
): Promise<string | null> {
  const ids = [clientId, engagementId, requirementId, propertyId];

  if (!ids.every(id => mongoose.isValidObjectId(id))) {
    return "One or more selected record IDs are invalid.";
  }

  const [client, engagement, requirement, property] = await Promise.all([
    Client.exists({ _id: clientId }),
    Engagement.findOne({ _id: engagementId, client: clientId }),
    Requirement.findById(requirementId).select("client engagement"),
    Property.exists({ _id: propertyId }),
  ]);

  if (!client) return "The selected client was not found.";

  if (!engagement) {
    return "The selected engagement does not belong to this client or was not found.";
  }

  if (!requirement) {
    return "The selected requirement was not found.";
  }

  if (
    requirement.client.toString() !== clientId ||
    requirement.engagement.toString() !== engagementId
  ) {
    return "The selected requirement does not belong to this client and engagement.";
  }

  if (!property) return "The selected property was not found.";

  return null;
}

const proposalPopulation = [
  { path: "client", select: "name company email phone" },
  { path: "engagement", select: "title engagementType status" },
  { path: "requirement", select: "title propertyType preferredLocation" },
  {
    path: "property",
    select: "propertyName propertyType address locality city carpetArea monthlyRent status",
  },
];

export async function createProposal(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createProposalSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid proposal information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const relationshipError = await validateRelationships(
      parsed.data.client,
      parsed.data.engagement,
      parsed.data.requirement,
      parsed.data.property
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    const proposal = await Proposal.create(parsed.data);
    await proposal.populate(proposalPopulation);

    res.status(201).json({
      success: true,
      message: "Proposal created successfully.",
      data: proposal,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProposals(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const proposals = await Proposal.find()
      .populate(proposalPopulation)
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: proposals.length,
      data: proposals,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProposalById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid proposal ID.",
      });
      return;
    }

    const proposal = await Proposal.findById(req.params.id)
      .populate(proposalPopulation);

    if (!proposal) {
      res.status(404).json({
        success: false,
        message: "Proposal not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: proposal,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProposal(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid proposal ID.",
      });
      return;
    }

    const parsed = updateProposalSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid proposal information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const existing = await Proposal.findById(req.params.id);

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Proposal not found.",
      });
      return;
    }

    const clientId = parsed.data.client || existing.client.toString();
    const engagementId =
      parsed.data.engagement || existing.engagement.toString();
    const requirementId =
      parsed.data.requirement || existing.requirement.toString();
    const propertyId =
      parsed.data.property || existing.property.toString();

    const relationshipError = await validateRelationships(
      clientId,
      engagementId,
      requirementId,
      propertyId
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    const mergedLeaseTerms = {
      leaseDurationMonths:
        parsed.data.leaseDurationMonths ?? existing.leaseDurationMonths,
      lockInPeriodMonths:
        parsed.data.lockInPeriodMonths ?? existing.lockInPeriodMonths,
      rentFreePeriodMonths:
        parsed.data.rentFreePeriodMonths ?? existing.rentFreePeriodMonths,
    };

    if (
      mergedLeaseTerms.lockInPeriodMonths >
        mergedLeaseTerms.leaseDurationMonths ||
      mergedLeaseTerms.rentFreePeriodMonths >
        mergedLeaseTerms.leaseDurationMonths
    ) {
      res.status(400).json({
        success: false,
        message: "Lock-in and rent-free periods cannot exceed lease duration.",
      });
      return;
    }

    const proposal = await Proposal.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { new: true, runValidators: true }
    ).populate(proposalPopulation);

    res.status(200).json({
      success: true,
      message: "Proposal updated successfully.",
      data: proposal,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteProposal(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid proposal ID.",
      });
      return;
    }

    const proposal = await Proposal.findByIdAndDelete(req.params.id);

    if (!proposal) {
      res.status(404).json({
        success: false,
        message: "Proposal not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Proposal deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

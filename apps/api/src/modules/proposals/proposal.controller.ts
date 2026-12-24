
import type { Request, Response, NextFunction } from "express";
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

type AuthUser = NonNullable<Request["user"]>;

type ProposalFilter = mongoose.QueryFilter<
  mongoose.InferSchemaType<typeof Proposal.schema>
>;

// ============================================
// ROLE-BASED PROPOSAL ACCESS
// ============================================

async function getProposalScope(
  user: AuthUser
): Promise<ProposalFilter> {
  switch (user.role) {
    case "Super Admin":
    case "Admin":
    case "Manager":
    case "Analyst":
      return {};

    case "Consultant": {
      const engagementIds = await Engagement.distinct("_id", {
        assignedConsultant: user.id,
      });

      return {
        engagement: { $in: engagementIds },
      };
    }

    case "Tenant": {
      const tenantObjectId = new mongoose.Types.ObjectId(user.id);

      const clientIds = await Client.distinct("_id", {
        tenantUser: tenantObjectId,
      });

      return {
        client: { $in: clientIds },
      };
    }

    default:
      // Fail closed for unknown roles.
      return {
        _id: { $exists: false },
      };
  }
}

// ============================================
// RELATIONSHIP VALIDATION
// ============================================

async function validateRelationships(
  clientId: string,
  engagementId: string,
  requirementId: string,
  propertyId: string
): Promise<string | null> {
  const ids = [clientId, engagementId, requirementId, propertyId];

  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    return "One or more selected record IDs are invalid.";
  }

  const [client, engagement, requirement, property] =
    await Promise.all([
      Client.exists({ _id: clientId }),
      Engagement.findOne({
        _id: engagementId,
        client: clientId,
      }),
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

// ============================================
// POPULATION
// ============================================

const proposalPopulation = [
  { path: "client", select: "name company email phone" },
  { path: "engagement", select: "title engagementType status" },
  { path: "requirement", select: "title propertyType preferredLocation" },
  {
    path: "property",
    select: "propertyName propertyType address locality city carpetArea monthlyRent status",
  },
];

// ============================================
// CREATE PROPOSAL
// ============================================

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

// ============================================
// GET ALL PROPOSALS
// ============================================

export async function getProposals(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const scope = await getProposalScope(req.user!);

    const query = Proposal.find(scope)
      .populate(proposalPopulation)
      .sort({ createdAt: -1 });

    // Hide internal notes from Tenants.
    if (req.user!.role === "Tenant") {
      query.select("-notes");
    }

    const proposals = await query;

    res.status(200).json({
      success: true,
      count: proposals.length,
      data: proposals,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET PROPOSAL BY ID
// ============================================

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

    const scope = await getProposalScope(req.user!);

    const query = Proposal.findOne({
      _id: req.params.id,
      ...scope,
    }).populate(proposalPopulation);

    // Hide internal notes from Tenants.
    if (req.user!.role === "Tenant") {
      query.select("-notes");
    }

    const proposal = await query;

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

// ============================================
// UPDATE PROPOSAL
// ============================================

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

    const scope = await getProposalScope(req.user!);

    const existing = await Proposal.findOne({
      _id: req.params.id,
      ...scope,
    });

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

    const proposal = await Proposal.findOneAndUpdate(
      {
        _id: req.params.id,
        ...scope,
      },
      parsed.data,
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).populate(proposalPopulation);

    if (!proposal) {
      res.status(404).json({
        success: false,
        message: "Proposal not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Proposal updated successfully.",
      data: proposal,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// DELETE PROPOSAL
// ============================================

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

    const scope = await getProposalScope(req.user!);

    const proposal = await Proposal.findOneAndDelete({
      _id: req.params.id,
      ...scope,
    });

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

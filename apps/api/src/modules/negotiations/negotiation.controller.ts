
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Negotiation from "./negotiation.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Proposal from "../proposals/proposal.model";

import {
  createNegotiationSchema,
  updateNegotiationSchema,
  addNegotiationOfferSchema,
} from "./negotiation.validation";

type AuthUser = NonNullable<Request["user"]>;

const managementRoles = [
  "Super Admin",
  "Admin",
  "Manager",
  "Consultant",
];

const deleteRoles = ["Super Admin", "Admin"];

function hasRole(user: AuthUser, roles: string[]) {
  return roles.includes(user.role);
}

async function getNegotiationScope(user: AuthUser) {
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

async function validateRelationships(
  clientId: string,
  engagementId: string,
  proposalId: string,
  user: AuthUser
): Promise<string | null> {
  const ids = [clientId, engagementId, proposalId];

  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    return "One or more selected record IDs are invalid.";
  }

  const [client, engagement, proposal] = await Promise.all([
    Client.findById(clientId),
    Engagement.findOne({ _id: engagementId, client: clientId }),
    Proposal.findOne({
      _id: proposalId,
      client: clientId,
      engagement: engagementId,
    }),
  ]);

  if (!client) return "The selected client was not found.";

  if (!engagement) {
    return "The selected engagement does not belong to this client or was not found.";
  }

  if (!proposal) {
    return "The selected proposal does not belong to this client and engagement or was not found.";
  }

  if (
    user.role === "Consultant" &&
    String(client.assignedConsultant) !== user.id
  ) {
    return "You can only manage negotiations for clients assigned to you.";
  }

  return null;
}

function getNegotiationPopulation(user: AuthUser) {
  const isTenant = user.role === "Tenant";

  return [
    {
      path: "client",
      select: isTenant ? "name company" : "name company email phone",
    },
    {
      path: "engagement",
      select: "title engagementType status",
    },
    {
      path: "proposal",
      select: "title proposalNumber monthlyRent securityDeposit status property",
      populate: {
        path: "property",
        select: "propertyName locality city",
      },
    },
  ];
}

function sanitizeNegotiationForTenant(negotiation: any, user: AuthUser) {
  const result = negotiation.toObject();

  if (user.role === "Tenant") {
    delete result.notes;
  }

  return result;
}

export async function createNegotiation(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user || !hasRole(req.user, managementRoles)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to create negotiations.",
      });
      return;
    }

    const parsed = createNegotiationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid negotiation information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const relationshipError = await validateRelationships(
      parsed.data.client,
      parsed.data.engagement,
      parsed.data.proposal,
      req.user
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    const negotiation = await Negotiation.create(parsed.data);

    await negotiation.populate(getNegotiationPopulation(req.user));

    res.status(201).json({
      success: true,
      message: "Negotiation created successfully.",
      data: negotiation,
    });
  } catch (error) {
    next(error);
  }
}

export async function getNegotiations(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const scope = await getNegotiationScope(req.user);

    const negotiations = await Negotiation.find(scope)
      .populate(getNegotiationPopulation(req.user))
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: negotiations.length,
      data: negotiations.map((negotiation) =>
        sanitizeNegotiationForTenant(negotiation, req.user!)
      ),
    });
  } catch (error) {
    next(error);
  }
}

export async function getNegotiationById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid negotiation ID.",
      });
      return;
    }

    const scope = await getNegotiationScope(req.user);

    const negotiation = await Negotiation.findOne({
      _id: req.params.id,
      ...scope,
    }).populate(getNegotiationPopulation(req.user));

    if (!negotiation) {
      res.status(404).json({
        success: false,
        message: "Negotiation not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: sanitizeNegotiationForTenant(negotiation, req.user),
    });
  } catch (error) {
    next(error);
  }
}

export async function updateNegotiation(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user || !hasRole(req.user, managementRoles)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to update negotiations.",
      });
      return;
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid negotiation ID.",
      });
      return;
    }

    const parsed = updateNegotiationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid negotiation information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const scope = await getNegotiationScope(req.user);

    const existing = await Negotiation.findOne({
      _id: req.params.id,
      ...scope,
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Negotiation not found.",
      });
      return;
    }

    if (["Accepted", "Rejected", "Withdrawn"].includes(existing.status)) {
      res.status(400).json({
        success: false,
        message: "A finalized negotiation cannot be updated.",
      });
      return;
    }

    const mergedTerms = {
      ...existing.currentTerms.toObject(),
      ...(parsed.data.currentTerms || {}),
    };

    if (
      mergedTerms.lockInPeriodMonths > mergedTerms.leaseDurationMonths ||
      mergedTerms.rentFreePeriodMonths > mergedTerms.leaseDurationMonths
    ) {
      res.status(400).json({
        success: false,
        message: "Lock-in and rent-free periods cannot exceed lease duration.",
      });
      return;
    }

    const negotiation = await Negotiation.findOneAndUpdate(
      { _id: req.params.id, ...scope },
      parsed.data,
      { returnDocument: "after", runValidators: true }
    ).populate(getNegotiationPopulation(req.user));

    if (!negotiation) {
      res.status(404).json({
        success: false,
        message: "Negotiation not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Negotiation updated successfully.",
      data: negotiation,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteNegotiation(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user || !hasRole(req.user, deleteRoles)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to delete negotiations.",
      });
      return;
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid negotiation ID.",
      });
      return;
    }

    const negotiation = await Negotiation.findByIdAndDelete(req.params.id);

    if (!negotiation) {
      res.status(404).json({
        success: false,
        message: "Negotiation not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Negotiation deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

export async function addNegotiationOffer(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const allowedOfferRoles = [
      "Super Admin",
      "Admin",
      "Manager",
      "Consultant",
      "Tenant",
    ];

    if (!hasRole(req.user, allowedOfferRoles)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to submit negotiation offers.",
      });
      return;
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid negotiation ID.",
      });
      return;
    }

    const parsed = addNegotiationOfferSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid offer information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const scope = await getNegotiationScope(req.user);

    const negotiation = await Negotiation.findOne({
      _id: req.params.id,
      ...scope,
    });

    if (!negotiation) {
      res.status(404).json({
        success: false,
        message: "Negotiation not found.",
      });
      return;
    }

    if (["Accepted", "Rejected", "Withdrawn"].includes(negotiation.status)) {
      res.status(400).json({
        success: false,
        message: "Offers cannot be added to a finalized negotiation.",
      });
      return;
    }

    if (req.user.role === "Tenant" && negotiation.status === "Draft") {
      res.status(403).json({
        success: false,
        message: "Offers cannot be submitted on a draft negotiation.",
      });
      return;
    }

    const terms = parsed.data.terms;

    if (
      terms.lockInPeriodMonths > terms.leaseDurationMonths ||
      terms.rentFreePeriodMonths > terms.leaseDurationMonths
    ) {
      res.status(400).json({
        success: false,
        message: "Lock-in and rent-free periods cannot exceed lease duration.",
      });
      return;
    }

    const roundNumber = negotiation.offerHistory.length + 1;

    const submittedBy =
      req.user.role === "Tenant" ? "Tenant" : parsed.data.submittedBy;

    negotiation.offerHistory.push({
      ...parsed.data,
      submittedBy,
      roundNumber,
      submittedAt: new Date(),
    });

    negotiation.currentTerms = terms;

    negotiation.status =
      parsed.data.offerType === "Counteroffer" ? "Countered" : "Submitted";

    await negotiation.save();
    await negotiation.populate(getNegotiationPopulation(req.user));

    res.status(201).json({
      success: true,
      message: "Negotiation offer added successfully.",
      data: sanitizeNegotiationForTenant(negotiation, req.user),
    });
  } catch (error) {
    next(error);
  }
}

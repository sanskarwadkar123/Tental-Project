import { Request, Response, NextFunction } from "express";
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

async function validateRelationships(
  clientId: string,
  engagementId: string,
  proposalId: string
): Promise<string | null> {
  const ids = [clientId, engagementId, proposalId];

  if (!ids.every(id => mongoose.isValidObjectId(id))) {
    return "One or more selected record IDs are invalid.";
  }

  const [client, engagement, proposal] = await Promise.all([
    Client.exists({ _id: clientId }),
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

  return null;
}

const negotiationPopulation = [
  { path: "client", select: "name company email phone" },
  { path: "engagement", select: "title engagementType status" },
  {
    path: "proposal",
    select: "title proposalNumber monthlyRent securityDeposit status property",
    populate: {
      path: "property",
      select: "propertyName locality city",
    },
  },
];

export async function createNegotiation(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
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
      parsed.data.proposal
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    const negotiation = await Negotiation.create(parsed.data);
    await negotiation.populate(negotiationPopulation);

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
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const negotiations = await Negotiation.find()
      .populate(negotiationPopulation)
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: negotiations.length,
      data: negotiations,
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
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid negotiation ID.",
      });
      return;
    }

    const negotiation = await Negotiation.findById(req.params.id)
      .populate(negotiationPopulation);

    if (!negotiation) {
      res.status(404).json({
        success: false,
        message: "Negotiation not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: negotiation,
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

    const existing = await Negotiation.findById(req.params.id);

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

    const negotiation = await Negotiation.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { new: true, runValidators: true }
    ).populate(negotiationPopulation);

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

    const negotiation = await Negotiation.findById(req.params.id);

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

    negotiation.offerHistory.push({
      ...parsed.data,
      roundNumber,
      submittedAt: new Date(),
    });

    negotiation.currentTerms = terms;

    negotiation.status =
      parsed.data.offerType === "Counteroffer" ? "Countered" : "Submitted";

    await negotiation.save();
    await negotiation.populate(negotiationPopulation);

    res.status(201).json({
      success: true,
      message: "Negotiation offer added successfully.",
      data: negotiation,
    });
  } catch (error) {
    next(error);
  }
}

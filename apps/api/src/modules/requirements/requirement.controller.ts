
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Requirement, { type IRequirement } from "./requirement.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";

import {
  createRequirementSchema,
  updateRequirementSchema,
} from "./requirement.validation";

type RequirementScope = {
  client?: {
    $in: mongoose.Types.ObjectId[];
  };
  engagement?: {
    $in: mongoose.Types.ObjectId[];
  };
};

// Determines which requirements a user is allowed to access.
async function getRequirementScope(
  req: Request
): Promise<RequirementScope | null> {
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

      return {
        engagement: { $in: engagementIds },
      };
    }

    case "Tenant": {
      const clientIds = await Client.distinct("_id", {
        tenantUser: req.user.id,
      });

      return {
        client: { $in: clientIds },
      };
    }

    default:
      return null;
  }
}

// Ensures the selected engagement belongs to the selected client.
async function validateRelationship(
  clientId: string,
  engagementId: string
): Promise<string | null> {
  if (!mongoose.isValidObjectId(clientId)) {
    return "Invalid client ID.";
  }

  if (!mongoose.isValidObjectId(engagementId)) {
    return "Invalid engagement ID.";
  }

  const client = await Client.exists({ _id: clientId });

  if (!client) {
    return "The selected client was not found.";
  }

  const engagement = await Engagement.exists({
    _id: engagementId,
    client: clientId,
  });

  if (!engagement) {
    return "The selected engagement does not belong to this client or was not found.";
  }

  return null;
}

export async function createRequirement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createRequirementSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid requirement information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const relationshipError = await validateRelationship(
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

    const requirement = await Requirement.create(parsed.data);

    await requirement.populate([
      { path: "client", select: "name company email" },
      { path: "engagement", select: "title engagementType status" },
    ]);

    res.status(201).json({
      success: true,
      message: "Requirement created successfully.",
      data: requirement,
    });
  } catch (error) {
    next(error);
  }
}

export async function getRequirements(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const scope = await getRequirementScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view requirements.",
      });
      return;
    }

    const requirements = await Requirement.find(scope)
      .populate("client", "name company email")
      .populate("engagement", "title engagementType status")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: requirements.length,
      data: requirements,
    });
  } catch (error) {
    next(error);
  }
}

export async function getRequirementById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid requirement ID.",
      });
      return;
    }

    const scope = await getRequirementScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view requirements.",
      });
      return;
    }

    const requirement = await Requirement.findOne({
      _id: req.params.id,
      ...scope,
    })
      .populate("client", "name company email")
      .populate("engagement", "title engagementType status");

    if (!requirement) {
      res.status(404).json({
        success: false,
        message: "Requirement not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: requirement,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateRequirement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid requirement ID.",
      });
      return;
    }

    const parsed = updateRequirementSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid requirement information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const scope = await getRequirementScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to update requirements.",
      });
      return;
    }

    const existing = await Requirement.findOne({
      _id: req.params.id,
      ...scope,
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Requirement not found.",
      });
      return;
    }

    const clientId =
      parsed.data.client ?? existing.client.toString();

    const engagementId =
      parsed.data.engagement ?? existing.engagement.toString();

    const relationshipError = await validateRelationship(
      clientId,
      engagementId
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    const requirement = await Requirement.findOneAndUpdate(
      {
        _id: req.params.id,
        ...scope,
      },
      parsed.data,
      { returnDocument: "after", runValidators: true }
    )
      .populate("client", "name company email")
      .populate("engagement", "title engagementType status");

    if (!requirement) {
      res.status(404).json({
        success: false,
        message: "Requirement not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Requirement updated successfully.",
      data: requirement,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteRequirement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid requirement ID.",
      });
      return;
    }

    const scope = await getRequirementScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to delete requirements.",
      });
      return;
    }

    const requirement = await Requirement.findOneAndDelete({
      _id: req.params.id,
      ...scope,
    });

    if (!requirement) {
      res.status(404).json({
        success: false,
        message: "Requirement not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Requirement deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

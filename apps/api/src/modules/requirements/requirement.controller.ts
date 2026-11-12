import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Requirement from "./requirement.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";

import {
  createRequirementSchema,
  updateRequirementSchema,
} from "./requirement.validation";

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
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const requirements = await Requirement.find()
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

    const requirement = await Requirement.findById(req.params.id)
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

    const existing = await Requirement.findById(req.params.id);

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Requirement not found.",
      });
      return;
    }

    const clientId = parsed.data.client || existing.client.toString();
    const engagementId =
      parsed.data.engagement || existing.engagement.toString();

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

    const requirement = await Requirement.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { new: true, runValidators: true }
    )
      .populate("client", "name company email")
      .populate("engagement", "title engagementType status");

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

    const requirement = await Requirement.findByIdAndDelete(req.params.id);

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

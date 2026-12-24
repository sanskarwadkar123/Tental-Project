import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Engagement from "./engagement.model";
import Client from "../clients/client.model";
import User from "../users/user.model";

import {
  createEngagementSchema,
  updateEngagementSchema,
} from "./engagement.validation";

// ============================================
// ENGAGEMENT ACCESS SCOPE
// ============================================

async function getEngagementScope(req: Request) {
  if (!req.user) {
    return null;
  }

  switch (req.user.role) {
    case "Super Admin":
    case "Admin":
    case "Manager":
    case "Analyst":
      return {};

    case "Consultant":
      return {
        assignedConsultant: req.user.id,
      };

    case "Tenant": {
      const clientIds = await Client.find({
        tenantUser: req.user.id,
      }).distinct("_id");

      return {
        client: { $in: clientIds },
      };
    }

    default:
      return null;
  }
}

// ============================================
// VALIDATE CONSULTANT
// ============================================

async function validateConsultant(
  consultantId: string | null | undefined
): Promise<boolean> {
  if (consultantId === undefined || consultantId === null) {
    return true;
  }

  if (!mongoose.isValidObjectId(consultantId)) {
    return false;
  }

  const consultant = await User.findOne({
    _id: consultantId,
    role: "Consultant",
    status: "Active",
  });

  return Boolean(consultant);
}

// ============================================
// VALIDATE CLIENT
// ============================================

async function validateClient(clientId: string, scope: Record<string, unknown> = {}) {
  return Client.exists({ _id: clientId, ...scope });
}

export async function getActiveConsultants(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const consultants = await User.find({ role: "Consultant", status: "Active" })
      .select("_id name")
      .sort({ name: 1 });

    res.status(200).json({
      success: true,
      count: consultants.length,
      data: consultants,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// CREATE ENGAGEMENT
// ============================================

export async function createEngagement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createEngagementSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid engagement information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const scope = await getEngagementScope(req);

    if (!scope) {
      res.status(403).json({ success: false, message: "You do not have permission to create engagements." });
      return;
    }

    const clientScope = req.user?.role === "Consultant"
      ? { assignedConsultant: req.user.id }
      : req.user?.role === "Tenant"
        ? { tenantUser: req.user.id }
        : {};
    const clientExists = await validateClient(parsed.data.client, clientScope);

    if (!clientExists) {
      res.status(404).json({
        success: false,
        message: "The selected client was not found.",
      });
      return;
    }

    const consultantValid = await validateConsultant(
      parsed.data.assignedConsultant
    );

    if (!consultantValid) {
      res.status(400).json({
        success: false,
        message: "Assigned consultant must be an active Consultant account.",
      });
      return;
    }

    const engagement = await Engagement.create(parsed.data);

    await engagement.populate("client", "name company email");

    res.status(201).json({
      success: true,
      message: "Engagement created successfully.",
      data: engagement,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET ALL ENGAGEMENTS
// ============================================

export async function getEngagements(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const scope = await getEngagementScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view engagements.",
      });
      return;
    }

    const engagements = await Engagement.find(scope)
      .populate("client", "name company email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: engagements.length,
      data: engagements,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET ENGAGEMENT BY ID
// ============================================

export async function getEngagementById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid engagement ID.",
      });
      return;
    }

    const scope = await getEngagementScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view engagements.",
      });
      return;
    }

    const engagement = await Engagement.findOne({
      _id: req.params.id,
      ...scope,
    }).populate("client", "name company email");

    if (!engagement) {
      res.status(404).json({
        success: false,
        message: "Engagement not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: engagement,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// UPDATE ENGAGEMENT
// ============================================

export async function updateEngagement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid engagement ID.",
      });
      return;
    }

    const parsed = updateEngagementSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid engagement information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const scope = await getEngagementScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to update engagements.",
      });
      return;
    }

    if (parsed.data.client) {
      const clientScope = req.user?.role === "Consultant"
        ? { assignedConsultant: req.user.id }
        : req.user?.role === "Tenant"
          ? { tenantUser: req.user.id }
          : {};
      const clientExists = await validateClient(parsed.data.client, clientScope);

      if (!clientExists) {
        res.status(404).json({
          success: false,
          message: "The selected client was not found.",
        });
        return;
      }
    }

    const consultantValid = await validateConsultant(
      parsed.data.assignedConsultant
    );

    if (!consultantValid) {
      res.status(400).json({
        success: false,
        message: "Assigned consultant must be an active Consultant account.",
      });
      return;
    }

    const engagement = await Engagement.findOneAndUpdate(
      {
        _id: req.params.id,
        ...scope,
      },
      parsed.data,
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).populate("client", "name company email");

    if (!engagement) {
      res.status(404).json({
        success: false,
        message: "Engagement not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Engagement updated successfully.",
      data: engagement,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// DELETE ENGAGEMENT
// ============================================

export async function deleteEngagement(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid engagement ID.",
      });
      return;
    }

    const scope = await getEngagementScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to delete engagements.",
      });
      return;
    }

    const engagement = await Engagement.findOneAndDelete({
      _id: req.params.id,
      ...scope,
    });

    if (!engagement) {
      res.status(404).json({
        success: false,
        message: "Engagement not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Engagement deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

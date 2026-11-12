import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Engagement from "./engagement.model";
import Client from "../clients/client.model";
import {
  createEngagementSchema,
  updateEngagementSchema,
} from "./engagement.validation";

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
        message: "Invalid engagement information",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const clientExists = await Client.exists({
      _id: parsed.data.client,
    });

    if (!clientExists) {
      res.status(404).json({
        success: false,
        message: "The selected client was not found.",
      });
      return;
    }

    const engagement = await Engagement.create(parsed.data);

    await engagement.populate("client", "name company email");

    res.status(201).json({
      success: true,
      message: "Engagement created successfully",
      data: engagement,
    });
  } catch (error) {
    next(error);
  }
}

export async function getEngagements(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const engagements = await Engagement.find()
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

    const engagement = await Engagement.findById(req.params.id)
      .populate("client", "name company email");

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
        message: "Invalid engagement information",
        errors: parsed.error.flatten(),
      });
      return;
    }

    if (parsed.data.client) {
      const clientExists = await Client.exists({
        _id: parsed.data.client,
      });

      if (!clientExists) {
        res.status(404).json({
          success: false,
          message: "The selected client was not found.",
        });
        return;
      }
    }

    const engagement = await Engagement.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { new: true, runValidators: true }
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
      message: "Engagement updated successfully",
      data: engagement,
    });
  } catch (error) {
    next(error);
  }
}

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

    const engagement = await Engagement.findByIdAndDelete(req.params.id);

    if (!engagement) {
      res.status(404).json({
        success: false,
        message: "Engagement not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Engagement deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}

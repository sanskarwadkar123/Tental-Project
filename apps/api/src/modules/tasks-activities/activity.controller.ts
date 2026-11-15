import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Activity from "./activity.model";
import Task from "./task.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Property from "../properties/property.model";
import Lease from "../leases/lease.model";

import {
  createActivitySchema,
  updateActivitySchema,
} from "./task-activity.validation";

async function validateActivityRelationships(
  relatedTo?: string,
  relatedId?: string,
  taskId?: string
): Promise<string | null> {
  if (Boolean(relatedTo) !== Boolean(relatedId)) {
    return "Related record type and ID must be provided together.";
  }

  if (relatedId && !mongoose.isValidObjectId(relatedId)) {
    return "Invalid related record ID.";
  }

  if (relatedTo && relatedId) {
    let exists = false;

    switch (relatedTo) {
      case "Client":
        exists = Boolean(await Client.exists({ _id: relatedId }));
        break;
      case "Engagement":
        exists = Boolean(await Engagement.exists({ _id: relatedId }));
        break;
      case "Property":
        exists = Boolean(await Property.exists({ _id: relatedId }));
        break;
      case "Lease":
        exists = Boolean(await Lease.exists({ _id: relatedId }));
        break;
      default:
        return "Unsupported related record type.";
    }

    if (!exists) {
      return `The selected ${relatedTo.toLowerCase()} was not found.`;
    }
  }

  if (taskId) {
    if (!mongoose.isValidObjectId(taskId)) {
      return "Invalid task ID.";
    }

    if (!(await Task.exists({ _id: taskId }))) {
      return "The linked task was not found.";
    }
  }

  return null;
}

export async function createActivity(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createActivitySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid activity information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const relationshipError = await validateActivityRelationships(
      parsed.data.relatedTo,
      parsed.data.relatedId,
      parsed.data.task
    );

    if (relationshipError) {
      res.status(400).json({ success: false, message: relationshipError });
      return;
    }

    const activity = await Activity.create(parsed.data);

    res.status(201).json({
      success: true,
      message: "Activity created successfully.",
      data: activity,
    });
  } catch (error) {
    next(error);
  }
}

export async function getActivities(req: Request, res: Response, next: NextFunction) {
  try {
    const filter: Record<string, unknown> = {};
    const { type, relatedTo, relatedId, task, search } = req.query;

    if (type) filter.type = type;
    if (relatedTo) filter.relatedTo = relatedTo;

    if (relatedId) {
      if (!mongoose.isValidObjectId(String(relatedId))) {
        res.status(400).json({ success: false, message: "Invalid related record ID." });
        return;
      }
      filter.relatedId = relatedId;
    }

    if (task) {
      if (!mongoose.isValidObjectId(String(task))) {
        res.status(400).json({ success: false, message: "Invalid task ID." });
        return;
      }
      filter.task = task;
    }

    if (search) {
      const searchRegex = { $regex: String(search), $options: "i" };
      filter.$or = [
        { subject: searchRegex },
        { description: searchRegex },
        { performedBy: searchRegex },
      ];
    }

    const activities = await Activity.find(filter)
      .populate("task", "title status priority")
      .sort({ activityDate: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: activities.length,
      data: activities,
    });
  } catch (error) {
    next(error);
  }
}

export async function getActivityById(req: Request, res: Response, next: NextFunction) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ success: false, message: "Invalid activity ID." });
      return;
    }

    const activity = await Activity.findById(req.params.id)
      .populate("task", "title status priority");

    if (!activity) {
      res.status(404).json({ success: false, message: "Activity not found." });
      return;
    }

    res.status(200).json({ success: true, data: activity });
  } catch (error) {
    next(error);
  }
}

export async function updateActivity(req: Request, res: Response, next: NextFunction) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ success: false, message: "Invalid activity ID." });
      return;
    }

    const parsed = updateActivitySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid activity information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const existing = await Activity.findById(req.params.id);

    if (!existing) {
      res.status(404).json({ success: false, message: "Activity not found." });
      return;
    }

    const relationshipError = await validateActivityRelationships(
      parsed.data.relatedTo ?? existing.relatedTo,
      parsed.data.relatedId ?? existing.relatedId?.toString(),
      parsed.data.task ?? existing.task?.toString()
    );

    if (relationshipError) {
      res.status(400).json({ success: false, message: relationshipError });
      return;
    }

    const activity = await Activity.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { new: true, runValidators: true }
    ).populate("task", "title status priority");

    res.status(200).json({
      success: true,
      message: "Activity updated successfully.",
      data: activity,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteActivity(req: Request, res: Response, next: NextFunction) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ success: false, message: "Invalid activity ID." });
      return;
    }

    const activity = await Activity.findByIdAndDelete(req.params.id);

    if (!activity) {
      res.status(404).json({ success: false, message: "Activity not found." });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Activity deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Activity from "./activity.model";
import Task from "./task.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Property from "../properties/property.model";
import Lease from "../leases/lease.model";
import {
  canAccessLinkedRecord,
  canDeleteActivities,
  canManageActivities,
  getLinkedRecordScope,
  isInternalReader,
} from "../users/resource-access";

import {
  createActivitySchema,
  updateActivitySchema,
} from "./task-activity.validation";

async function getActivityScope(req: Request): Promise<Record<string, unknown> | null> {
  const linkedScope = await getLinkedRecordScope(req);
  if (!linkedScope || isInternalReader(req)) return linkedScope;

  const relatedClauses = Array.isArray(linkedScope.$or)
    ? [...(linkedScope.$or as Record<string, unknown>[])]
    : [];
  const taskIds = await Task.find(linkedScope).distinct("_id");
  if (taskIds.length) relatedClauses.push({ task: { $in: taskIds } });
  if (relatedClauses.length === 0) return { _id: { $in: [] } };
  return { $or: relatedClauses };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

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

    if (parsed.data.relatedTo && parsed.data.relatedId) {
      if (!(await canAccessLinkedRecord(req, parsed.data.relatedTo, parsed.data.relatedId))) {
        res.status(404).json({ success: false, message: "Related record not found." });
        return;
      }
    } else if (!parsed.data.task && !isInternalReader(req)) {
      res.status(400).json({ success: false, message: "A linked record or permitted task is required." });
      return;
    }

    if (parsed.data.task) {
      const taskScope = await getLinkedRecordScope(req);
      const task = taskScope
        ? await Task.findOne({ _id: parsed.data.task, ...taskScope })
        : null;
      if (!task) {
        res.status(404).json({ success: false, message: "Task not found." });
        return;
      }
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

    if (typeof type === "string" && type.trim()) filter.type = type.trim();
    if (typeof relatedTo === "string" && relatedTo.trim()) filter.relatedTo = relatedTo.trim();

    if (typeof relatedId === "string" && relatedId.trim()) {
      if (!mongoose.isValidObjectId(relatedId)) {
        res.status(400).json({ success: false, message: "Invalid related record ID." });
        return;
      }
      filter.relatedId = relatedId;
    }

    if (typeof task === "string" && task.trim()) {
      if (!mongoose.isValidObjectId(task)) {
        res.status(400).json({ success: false, message: "Invalid task ID." });
        return;
      }
      filter.task = task;
    }

    if (typeof search === "string" && search.trim()) {
      const searchRegex = { $regex: escapeRegex(search.trim().slice(0, 100)), $options: "i" };
      filter.$or = [
        { subject: searchRegex },
        { description: searchRegex },
        { performedBy: searchRegex },
      ];
    }

    const scope = await getActivityScope(req);
    if (!scope) {
      res.status(403).json({ success: false, message: "You do not have permission to view activities." });
      return;
    }

    const activities = await Activity.find({ $and: [scope, filter] })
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

    const scope = await getActivityScope(req);
    const activity = scope
      ? await Activity.findOne({ _id: req.params.id, ...scope })
          .populate("task", "title status priority")
      : null;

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

    if (!canManageActivities(req)) {
      res.status(403).json({ success: false, message: "You do not have permission to update activities." });
      return;
    }

    const scope = await getActivityScope(req);
    const existing = scope
      ? await Activity.findOne({ _id: req.params.id, ...scope })
      : null;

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

    const relatedTo = parsed.data.relatedTo ?? existing.relatedTo;
    const relatedId = parsed.data.relatedId ?? existing.relatedId?.toString();
    if (relatedTo && relatedId) {
      if (!(await canAccessLinkedRecord(req, relatedTo, relatedId))) {
        res.status(404).json({ success: false, message: "Related record not found." });
        return;
      }
    } else if (!parsed.data.task && !existing.task && !isInternalReader(req)) {
      res.status(400).json({ success: false, message: "A linked record or permitted task is required." });
      return;
    }

    const taskId = parsed.data.task ?? existing.task?.toString();
    if (taskId) {
      const taskScope = await getLinkedRecordScope(req);
      const task = taskScope
        ? await Task.findOne({ _id: taskId, ...taskScope })
        : null;
      if (!task) {
        res.status(404).json({ success: false, message: "Task not found." });
        return;
      }
    }

    const activity = await Activity.findOneAndUpdate(
      { _id: req.params.id, ...scope },
      parsed.data,
      { returnDocument: "after", runValidators: true }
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

    if (!canDeleteActivities(req)) {
      res.status(403).json({ success: false, message: "You do not have permission to delete activities." });
      return;
    }

    const scope = await getActivityScope(req);
    const activity = scope
      ? await Activity.findOneAndDelete({ _id: req.params.id, ...scope })
      : null;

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

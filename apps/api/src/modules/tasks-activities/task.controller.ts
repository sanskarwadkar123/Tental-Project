import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Task from "./task.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Property from "../properties/property.model";
import Lease from "../leases/lease.model";
import {
  canAccessLinkedRecord,
  canDeleteTasks,
  canManageTasks,
  getLinkedRecordScope,
  isInternalReader,
} from "../users/resource-access";

import {
  createTaskSchema,
  updateTaskSchema,
} from "./task-activity.validation";

async function validateRelatedRecord(
  relatedTo?: string,
  relatedId?: string
): Promise<string | null> {
  if (!relatedTo && !relatedId) return null;

  if (!relatedTo || !relatedId) {
    return "Related record type and ID must be provided together.";
  }

  if (!mongoose.isValidObjectId(relatedId)) {
    return "Invalid related record ID.";
  }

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

  return exists ? null : `The selected ${relatedTo.toLowerCase()} was not found.`;
}

export async function createTask(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createTaskSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid task information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const relationshipError = await validateRelatedRecord(
      parsed.data.relatedTo,
      parsed.data.relatedId
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    if (parsed.data.relatedTo && parsed.data.relatedId) {
      if (!(await canAccessLinkedRecord(req, parsed.data.relatedTo, parsed.data.relatedId))) {
        res.status(404).json({ success: false, message: "Related record not found." });
        return;
      }
    } else if (!isInternalReader(req)) {
      res.status(400).json({ success: false, message: "A linked record is required." });
      return;
    }

    const task = await Task.create(parsed.data);

    res.status(201).json({
      success: true,
      message: "Task created successfully.",
      data: task,
    });
  } catch (error) {
    next(error);
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getTasks(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const filter: Record<string, unknown> = {};

    const { status, priority, assignedTo, search, overdue } = req.query;

    if (typeof status === "string" && status.trim()) filter.status = status.trim();
    if (typeof priority === "string" && priority.trim()) filter.priority = priority.trim();

    if (typeof assignedTo === "string" && assignedTo.trim()) {
      filter.assignedTo = {
        $regex: escapeRegex(assignedTo.trim().slice(0, 100)),
        $options: "i",
      };
    }

    if (typeof search === "string" && search.trim()) {
      const searchRegex = {
        $regex: escapeRegex(search.trim().slice(0, 100)),
        $options: "i",
      };

      filter.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { assignedTo: searchRegex },
      ];
    }

    if (overdue === "true") {
      filter.dueDate = { $lt: new Date() };
      filter.status = { $nin: ["Completed", "Cancelled"] };
    }

    const scope = await getLinkedRecordScope(req);
    if (!scope) {
      res.status(403).json({ success: false, message: "You do not have permission to view tasks." });
      return;
    }

    const tasks = await Task.find({ $and: [scope, filter] }).sort({
      dueDate: 1,
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      count: tasks.length,
      data: tasks,
    });
  } catch (error) {
    next(error);
  }
}

export async function getTaskById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid task ID.",
      });
      return;
    }

    const scope = await getLinkedRecordScope(req);
    const task = scope
      ? await Task.findOne({ _id: req.params.id, ...scope })
      : null;

    if (!task) {
      res.status(404).json({
        success: false,
        message: "Task not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: task,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateTask(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid task ID.",
      });
      return;
    }

    const parsed = updateTaskSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid task information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    if (!canManageTasks(req)) {
      res.status(403).json({ success: false, message: "You do not have permission to update tasks." });
      return;
    }

    const scope = await getLinkedRecordScope(req);
    const existing = scope
      ? await Task.findOne({ _id: req.params.id, ...scope })
      : null;

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Task not found.",
      });
      return;
    }

    const relatedTo = parsed.data.relatedTo ?? existing.relatedTo;
    const relatedId = parsed.data.relatedId ?? existing.relatedId?.toString();

    const relationshipError = await validateRelatedRecord(
      relatedTo,
      relatedId
    );

    if (relationshipError) {
      res.status(400).json({
        success: false,
        message: relationshipError,
      });
      return;
    }

    if (relatedTo && relatedId) {
      if (!(await canAccessLinkedRecord(req, relatedTo as "Client" | "Engagement" | "Property" | "Lease", relatedId))) {
        res.status(404).json({ success: false, message: "Related record not found." });
        return;
      }
    } else if (!isInternalReader(req)) {
      res.status(400).json({ success: false, message: "A linked record is required." });
      return;
    }

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, ...scope },
      parsed.data,
      { returnDocument: "after", runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: "Task updated successfully.",
      data: task,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteTask(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid task ID.",
      });
      return;
    }

    if (!canDeleteTasks(req)) {
      res.status(403).json({ success: false, message: "You do not have permission to delete tasks." });
      return;
    }

    const scope = await getLinkedRecordScope(req);
    const task = scope
      ? await Task.findOneAndDelete({ _id: req.params.id, ...scope })
      : null;

    if (!task) {
      res.status(404).json({
        success: false,
        message: "Task not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Task deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

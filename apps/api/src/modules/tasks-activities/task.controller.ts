import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Task from "./task.model";
import Client from "../clients/client.model";
import Engagement from "../engagements/engagement.model";
import Property from "../properties/property.model";
import Lease from "../leases/lease.model";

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

export async function getTasks(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const filter: Record<string, unknown> = {};

    const { status, priority, assignedTo, search, overdue } = req.query;

    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    if (assignedTo) {
      filter.assignedTo = {
        $regex: String(assignedTo),
        $options: "i",
      };
    }

    if (search) {
      const searchRegex = {
        $regex: String(search),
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

    const tasks = await Task.find(filter).sort({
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

    const task = await Task.findById(req.params.id);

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

    const existing = await Task.findById(req.params.id);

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

    const task = await Task.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { new: true, runValidators: true }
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

    const task = await Task.findByIdAndDelete(req.params.id);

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

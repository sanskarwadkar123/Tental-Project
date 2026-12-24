
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Property from "./property.model";
import User from "../users/user.model";

import {
  createPropertySchema,
  updatePropertySchema,
} from "./property.validation";

function getPropertyScope(req: Request): Record<string, unknown> | null {
  if (!req.user) return null;

  switch (req.user.role) {
    case "Super Admin":
    case "Admin":
    case "Manager":
    case "Analyst":
      return {};

    case "Consultant":
      return { assignedConsultant: req.user.id };

    case "Tenant":
      return { status: "Available" };

    default:
      return null;
  }
}

function getPropertyProjection(req: Request): string {
  if (req.user?.role === "Tenant") {
    return [
      "-landlordName",
      "-landlordPhone",
      "-landlordEmail",
      "-notes",
      "-assignedConsultant",
    ].join(" ");
  }

  return "";
}

async function validateConsultantAssignment(
  consultantId: string | undefined
): Promise<boolean> {
  if (consultantId === undefined || consultantId === "") {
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

export async function createProperty(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = createPropertySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid property information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const validAssignment = await validateConsultantAssignment(
      parsed.data.assignedConsultant
    );

    if (!validAssignment) {
      res.status(400).json({
        success: false,
        message: "Assigned consultant must be an active Consultant user ID.",
      });
      return;
    }

    const property = await Property.create(parsed.data);

    res.status(201).json({
      success: true,
      message: "Property created successfully.",
      data: property,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProperties(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const scope = getPropertyScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view properties.",
      });
      return;
    }

    const filter: Record<string, unknown> = { ...scope };

    if (typeof req.query.city === "string" && req.query.city.trim()) {
      const city = req.query.city.trim().slice(0, 100).replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.city = {
        $regex: city,
        $options: "i",
      };
    }

    if (typeof req.query.propertyType === "string" && req.query.propertyType.trim()) {
      filter.propertyType = req.query.propertyType.trim();
    }

    if (typeof req.query.status === "string" && req.query.status.trim()) {
      // Tenants cannot override the Available-only restriction.
      if (req.user?.role !== "Tenant") {
        filter.status = req.query.status.trim();
      }
    }

    if (typeof req.query.search === "string" && req.query.search.trim()) {
      filter.$text = { $search: req.query.search.trim().slice(0, 100) };
    }

    const properties = await Property.find(filter)
      .select(getPropertyProjection(req))
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: properties.length,
      data: properties,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPropertyById(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
      return;
    }

    const scope = getPropertyScope(req);

    if (!scope) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view properties.",
      });
      return;
    }

    const property = await Property.findOne({
      _id: req.params.id,
      ...scope,
    }).select(getPropertyProjection(req));

    if (!property) {
      res.status(404).json({
        success: false,
        message: "Property not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: property,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProperty(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
      return;
    }

    const parsed = updatePropertySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid property information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const validAssignment = await validateConsultantAssignment(
      parsed.data.assignedConsultant
    );

    if (!validAssignment) {
      res.status(400).json({
        success: false,
        message: "Assigned consultant must be an active Consultant user ID.",
      });
      return;
    }

    const existing = await Property.findById(req.params.id);

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Property not found.",
      });
      return;
    }

    const effectiveCarpetArea = parsed.data.carpetArea ?? existing.carpetArea;
    const effectiveBuiltUpArea = parsed.data.builtUpArea ?? existing.builtUpArea;
    if (
      effectiveBuiltUpArea !== undefined &&
      effectiveCarpetArea !== undefined &&
      effectiveBuiltUpArea < effectiveCarpetArea
    ) {
      res.status(400).json({
        success: false,
        message: "Built-up area must be greater than or equal to carpet area.",
      });
      return;
    }

    const updated = await Property.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { returnDocument: "after", runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: "Property updated successfully.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteProperty(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({
        success: false,
        message: "Invalid property ID.",
      });
      return;
    }

    const property = await Property.findByIdAndDelete(req.params.id);

    if (!property) {
      res.status(404).json({
        success: false,
        message: "Property not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Property deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}

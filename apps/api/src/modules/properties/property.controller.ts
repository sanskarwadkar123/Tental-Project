import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Property from "./property.model";
import {
  createPropertySchema,
  updatePropertySchema,
} from "./property.validation";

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
    const filter: Record<string, unknown> = {};

    if (req.query.city) {
      filter.city = {
        $regex: String(req.query.city),
        $options: "i",
      };
    }

    if (req.query.propertyType) {
      filter.propertyType = req.query.propertyType;
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    if (req.query.search) {
      filter.$text = { $search: String(req.query.search) };
    }

    const properties = await Property.find(filter)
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

    const property = await Property.findById(req.params.id);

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

    const existing = await Property.findById(req.params.id);

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Property not found.",
      });
      return;
    }

    const updated = await Property.findByIdAndUpdate(
      req.params.id,
      parsed.data,
      { new: true, runValidators: true }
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

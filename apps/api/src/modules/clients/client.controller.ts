import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import Client from "./client.model";
import User from "../users/user.model";

import {
  createClientSchema,
  updateClientSchema,
} from "./client.validation";

// ============================================
// CLIENT ACCESS SCOPE
// ============================================

function getClientScope(req: Request) {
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

    case "Tenant":
      return {
        tenantUser: req.user.id,
      };

    default:
      return null;
  }
}

// ============================================
// CONSULTANT ASSIGNMENT VALIDATION
// ============================================

async function validateConsultantAssignment(
  assignedConsultant: string | null | undefined
): Promise<boolean> {
  if (assignedConsultant === undefined || assignedConsultant === null) {
    return true;
  }

  if (!mongoose.isValidObjectId(assignedConsultant)) {
    return false;
  }

  const consultant = await User.findOne({
    _id: assignedConsultant,
    role: "Consultant",
    status: "Active",
  });

  return Boolean(consultant);
}

// ============================================
// CREATE CLIENT
// ============================================

export async function createClient(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validation = createClientSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid client information.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const isValidConsultant = await validateConsultantAssignment(
      validation.data.assignedConsultant
    );

    if (!isValidConsultant) {
      res.status(400).json({
        success: false,
        message: "Assigned consultant must be an active Consultant account.",
      });
      return;
    }

    const client = await Client.create(validation.data);

    res.status(201).json({
      success: true,
      message: "Client created successfully.",
      data: client,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET ALL CLIENTS
// ============================================

export async function getClients(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const scope = getClientScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view clients.",
      });
      return;
    }

    const clients = await Client.find(scope).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      count: clients.length,
      data: clients,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET CLIENT BY ID
// ============================================

export async function getClientById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid client ID.",
      });
      return;
    }

    const scope = getClientScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to view clients.",
      });
      return;
    }

    const client = await Client.findOne({
      _id: id,
      ...scope,
    });

    if (!client) {
      res.status(404).json({
        success: false,
        message: "Client not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: client,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// UPDATE CLIENT
// ============================================

export async function updateClient(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid client ID.",
      });
      return;
    }

    const validation = updateClientSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Invalid client information.",
        errors: validation.error.flatten(),
      });
      return;
    }

    const scope = getClientScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to update clients.",
      });
      return;
    }

    const isValidConsultant = await validateConsultantAssignment(
      validation.data.assignedConsultant
    );

    if (!isValidConsultant) {
      res.status(400).json({
        success: false,
        message: "Assigned consultant must be an active Consultant account.",
      });
      return;
    }

    const client = await Client.findOneAndUpdate(
      {
        _id: id,
        ...scope,
      },
      validation.data,
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!client) {
      res.status(404).json({
        success: false,
        message: "Client not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Client updated successfully.",
      data: client,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// DELETE CLIENT
// ============================================

export async function deleteClient(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid client ID.",
      });
      return;
    }

    const scope = getClientScope(req);

    if (scope === null) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to delete clients.",
      });
      return;
    }

    const client = await Client.findOneAndDelete({
      _id: id,
      ...scope,
    });

    if (!client) {
      res.status(404).json({
        success: false,
        message: "Client not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Client deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
}
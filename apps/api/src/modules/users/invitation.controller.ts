
import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";

import { createInvitation } from "./invitation.service";

export async function sendInvitation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { clientId } = req.body;

    if (
      typeof clientId !== "string" ||
      !mongoose.isValidObjectId(clientId)
    ) {
      res.status(400).json({
        success: false,
        message: "A valid client ID is required.",
      });
      return;
    }

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const result = await createInvitation({
      clientId,
      invitedBy: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: "Invitation created successfully.",
      invitation: result.invitation,
      token: result.token,
    });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, number> = {
        "Client not found.": 404,
        "This client already has a linked tenant account.": 409,
        "An account with this client email already exists.": 409,
        "An active invitation already exists for this client.": 409,
      };

      const statusCode = messages[error.message];

      if (statusCode) {
        res.status(statusCode).json({
          success: false,
          message: error.message,
        });
        return;
      }
    }

    next(error);
  }
}

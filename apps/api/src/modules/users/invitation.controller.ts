
import type { Request, Response, NextFunction } from "express";

import { createInvitation, getInvitationDetails } from "./invitation.service";
import { createUserInvitationSchema } from "./user.validation";

export async function inspectInvitation(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const token = req.body?.token;
    if (!/^[a-fA-F0-9]{64}$/.test(token)) {
      res.status(404).json({ success: false, message: "Invitation is invalid or expired." });
      return;
    }

    const invitation = await getInvitationDetails(token);
    res.setHeader("Cache-Control", "no-store");
    if (!invitation) {
      res.status(404).json({ success: false, message: "Invitation is invalid, expired, or already used." });
      return;
    }

    res.status(200).json({ success: true, data: invitation });
  } catch (error) {
    next(error);
  }
}

export async function sendInvitation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = createUserInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Enter a valid email and account role.",
        errors: parsed.error.flatten(),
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

    if (parsed.data.role === "Super Admin" || (parsed.data.role === "Admin" && req.user.role !== "Super Admin")) {
      res.status(403).json({
        success: false,
        message: "You cannot invite an account with that administrator role.",
      });
      return;
    }

    const result = await createInvitation({
      email: parsed.data.email,
      role: parsed.data.role,
      ...(parsed.data.clientId ? { clientId: parsed.data.clientId } : {}),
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
        "Tenant invitation email must match the selected client's email.": 400,
        "Only Tenant invitations can be linked to a client.": 400,
        "An account with this email already exists.": 409,
        "An active invitation already exists for this email.": 409,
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

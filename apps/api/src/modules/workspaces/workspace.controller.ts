import type { Request, Response, NextFunction } from "express";

import { isTransactionalEmailConfigured } from "../users/password-reset.mailer";
import Workspace from "./workspace.model";
import {
  createWorkspaceAccount,
  resendWorkspaceVerificationCode,
  verifyWorkspaceRegistration,
} from "./workspace-registration.service";
import {
  createWorkspaceSchema,
  resendWorkspaceCodeSchema,
  verifyWorkspaceSchema,
} from "./workspace.validation";
import { LEGACY_WORKSPACE_ID, LEGACY_WORKSPACE_NAME } from "./workspace-context";

export async function registerWorkspace(
  req: Request,
  res: Response,
) {
  const parsed = createWorkspaceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Enter a workspace name, your name, a valid email, and a strong password.",
      errors: parsed.error.flatten(),
    });
    return;
  }

  if (!isTransactionalEmailConfigured()) {
    res.status(503).json({
      success: false,
      code: "WORKSPACE_EMAIL_NOT_CONFIGURED",
      message: "Workspace signup is temporarily unavailable because email verification is not configured.",
    });
    return;
  }

  try {
    const result = await createWorkspaceAccount(parsed.data);
    res.setHeader("Cache-Control", "no-store");
    res.status(202).json({
      success: true,
      message: "If the details can be used, a verification code has been sent to that email address.",
      email: result.email,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "An account with this email already exists.") {
      res.setHeader("Cache-Control", "no-store");
      res.status(202).json({
        success: true,
        message: "If the details can be used, a verification code has been sent to that email address.",
        email: parsed.data.email,
      });
      return;
    }
    console.error("Workspace registration failed.", error instanceof Error ? error.name : "UnknownError");
    res.status(503).json({
      success: false,
      message: "Workspace signup could not be completed right now. Please try again later.",
    });
  }
}

export async function resendWorkspaceCode(
  req: Request,
  res: Response,
) {
  const parsed = resendWorkspaceCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Enter a valid email address." });
    return;
  }
  if (!isTransactionalEmailConfigured()) {
    res.status(503).json({
      success: false,
      code: "WORKSPACE_EMAIL_NOT_CONFIGURED",
      message: "Email verification is temporarily unavailable.",
    });
    return;
  }

  try {
    await resendWorkspaceVerificationCode(parsed.data.email);
    res.setHeader("Cache-Control", "no-store");
    res.status(202).json({
      success: true,
      message: "If workspace signup is waiting for verification, a new code has been sent.",
    });
  } catch (error) {
    console.error("Workspace verification email failed.", error instanceof Error ? error.name : "UnknownError");
    res.status(503).json({ success: false, message: "A verification code could not be sent right now." });
  }
}

export async function verifyWorkspace(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const parsed = verifyWorkspaceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Enter the email address and six-digit verification code." });
    return;
  }

  try {
    const result = await verifyWorkspaceRegistration(parsed.data.email, parsed.data.otp);
    res.setHeader("Cache-Control", "no-store");
    if (!result) {
      res.status(400).json({ success: false, message: "The verification code is invalid, expired, or has reached its attempt limit." });
      return;
    }
    res.status(200).json({ success: true, message: "Workspace created and email verified.", ...result });
  } catch (error) {
    next(error);
  }
}

export async function getCurrentWorkspace(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }
    const workspace = await Workspace.findById(req.user.workspaceId).select("name slug status");
    if (!workspace && req.user.workspaceId !== LEGACY_WORKSPACE_ID) {
      res.status(403).json({ success: false, message: "Workspace is unavailable." });
      return;
    }
    res.status(200).json({
      success: true,
      data: workspace
        ? { id: String(workspace._id), name: workspace.name, slug: workspace.slug, status: workspace.status }
        : { id: LEGACY_WORKSPACE_ID, name: LEGACY_WORKSPACE_NAME, slug: "tenant-workspace", status: "Active" },
    });
  } catch (error) {
    next(error);
  }
}

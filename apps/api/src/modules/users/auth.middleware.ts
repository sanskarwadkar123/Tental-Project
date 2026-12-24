import type { Request, Response, NextFunction } from "express";
import jwt, { JsonWebTokenError } from "jsonwebtoken";

import { env } from "../../config/env";
import User, { type UserRole } from "./user.model";
import Workspace from "../workspaces/workspace.model";
import {
  LEGACY_WORKSPACE_ID,
  LEGACY_WORKSPACE_NAME,
  runWithWorkspace,
} from "../workspaces/workspace-context";

// ============================================
// EXPRESS REQUEST TYPE
// ============================================

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
        marketplace?: boolean;
        reviewState?: string;
        workspaceId: string;
        workspaceName: string;
        workspaceSlug: string;
      };
    }
  }
}

// ============================================
// AUTHENTICATION MIDDLEWARE
// ============================================

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
    return;
  }

  let decoded: string | jwt.JwtPayload;

  try {
    decoded = jwt.verify(token, env.jwtSecret,{algorithms:["HS256"]});
  } catch (error) {
    if (error instanceof JsonWebTokenError) {
      res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token.",
      });
      return;
    }

    next(error);
    return;
  }

  if (
    typeof decoded === "string" ||
    typeof decoded.sub !== "string"
  ) {
    res.status(401).json({
      success: false,
      message: "Invalid authentication token.",
    });
    return;
  }

  try {
    const user = await User.findById(decoded.sub).select(
      "_id marketplace +companyReview role status workspaceId +tokenVersion"
    ).lean();

    if (!user || user.status !== "Active") {
      res.status(401).json({
        success: false,
        message: "User account is unavailable.",
      });
      return;
    }

    const tokenVersion = typeof decoded.ver === "number" ? decoded.ver : 0;
    if (tokenVersion !== (user.tokenVersion ?? 0)) {
      res.status(401).json({
        success: false,
        message: "Authentication session has expired. Please sign in again.",
      });
      return;
    }

    const workspaceId = user.workspaceId?.toString() ?? LEGACY_WORKSPACE_ID;
    const workspace = await Workspace.findById(workspaceId).select("name slug status").lean();
    if (workspace && workspace.status !== "Active") {
      res.status(403).json({
        success: false,
        message: "This workspace is not active.",
      });
      return;
    }
    if (!workspace && workspaceId !== LEGACY_WORKSPACE_ID) {
      res.status(403).json({
        success: false,
        message: "Workspace is unavailable.",
      });
      return;
    }

    req.user = {
      id: String(user._id),
      role: user.role,
      marketplace: user.marketplace,
      reviewState:user.companyReview?.state,
      workspaceId,
      workspaceName: workspace?.name ?? LEGACY_WORKSPACE_NAME,
      workspaceSlug: workspace?.slug ?? "tenant-workspace",
    };

    runWithWorkspace(workspaceId, next);
  } catch (error) {
    // Database/server errors must not be reported as invalid tokens.
    next(error);
  }
}

// ============================================
// ROLE-BASED ACCESS CONTROL
// ============================================

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
      return;
    }

    next();
  };
}

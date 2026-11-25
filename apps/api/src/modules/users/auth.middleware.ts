import type { Request, Response, NextFunction } from "express";
import jwt, { JsonWebTokenError } from "jsonwebtoken";

import { env } from "../../config/env";
import User, { type UserRole } from "./user.model";

// ============================================
// EXPRESS REQUEST TYPE
// ============================================

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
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
    decoded = jwt.verify(token, env.jwtSecret);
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
      "_id role status +tokenVersion"
    );

    if (!user || user.status !== "Active") {
      res.status(401).json({
        success: false,
        message: "User account is unavailable.",
      });
      return;
    }

    const tokenVersion = typeof decoded.ver === "number" ? decoded.ver : 0;
    if (tokenVersion !== user.tokenVersion) {
      res.status(401).json({
        success: false,
        message: "Authentication session has expired. Please sign in again.",
      });
      return;
    }

    req.user = {
      id: user.id,
      role: user.role,
    };

    next();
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

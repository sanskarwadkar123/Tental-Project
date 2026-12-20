import type { Request, Response, NextFunction } from "express";

import {
  loginSchema,
  acceptInvitationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyPasswordResetOtpSchema,
} from "./user.validation";
import { loginUser } from "./auth.service";
import { acceptInvitation } from "./invitation.service";
import { requestPasswordReset, resetPassword, verifyPasswordResetOtp } from "./password-reset.service";
import { isTransactionalEmailConfigured } from "./password-reset.mailer";
import User from "./user.model";

const MAX_RATE_LIMIT_BUCKETS = 10_000;
const requestsByIp = new Map<string, { count: number; expiresAt: number }>();
const requestsByIpAndRoute = new Map<string, { count: number; expiresAt: number }>();
const loginRequestsByAccount = new Map<string, { count: number; expiresAt: number }>();

export function limitPasswordResetRequests(limit: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    limitRateBucket(requestsByIp, `${req.ip || "unknown"}:${req.baseUrl}${req.path}`, limit, windowMs, res, next);
  };
}

export function limitPasswordResetRoute(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const key = `${req.ip || "unknown"}:${req.baseUrl}${req.path}`;
  limitRateBucket(requestsByIpAndRoute, key, 30, 15 * 60 * 1000, res, next);
}

export function limitAuthRequests(limit: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || "unknown"}:${req.baseUrl}${req.path}`;
    limitRateBucket(
      requestsByIp,
      key,
      limit,
      windowMs,
      res,
      next,
      "Too many authentication attempts. Try again later."
    );
  };
}

export function limitLoginByAccount(limit: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!rawEmail) {
      next();
      return;
    }
    const key = `${req.ip || "unknown"}:${rawEmail}`;
    limitRateBucket(
      loginRequestsByAccount,
      key,
      limit,
      windowMs,
      res,
      next,
      "Too many login attempts for this account. Try again later."
    );
  };
}

function evictExpiredOrOldest(
  limits: Map<string, { count: number; expiresAt: number }>,
  now: number
) {
  for (const [bucketKey, bucket] of limits) {
    if (bucket.expiresAt <= now) limits.delete(bucketKey);
  }
  while (limits.size >= MAX_RATE_LIMIT_BUCKETS) {
    const oldestKey = limits.keys().next().value;
    if (!oldestKey) break;
    limits.delete(oldestKey);
  }
}

function limitRateBucket(
  limits: Map<string, { count: number; expiresAt: number }>,
  key: string,
  maximum: number,
  windowMs: number,
  res: Response,
  next: NextFunction,
  message = "Too many requests. Try again later.",
) {
  const now = Date.now();
  const current = limits.get(key);
  if (!current && limits.size >= MAX_RATE_LIMIT_BUCKETS) {
    evictExpiredOrOldest(limits, now);
  }
  if (!current || current.expiresAt <= now) {
    limits.delete(key);
    limits.set(key, { count: 1, expiresAt: now + windowMs });
    next();
    return;
  }
  if (current.count >= maximum) {
    res.status(429).json({ success: false, message });
    return;
  }
  current.count += 1;
  // Refresh insertion order for LRU eviction.
  limits.delete(key);
  limits.set(key, current);
  next();
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid login information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const result = await loginUser(parsed.data);

    if (!result) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
      return;
    }

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    if (!isTransactionalEmailConfigured()) {
      res.status(503).json({
        success: false,
        code: "PASSWORD_RESET_EMAIL_NOT_CONFIGURED",
        message: "Password recovery email is not set up yet. Contact your workspace administrator.",
      });
      return;
    }

    await requestPasswordReset(parsed.data.email);
    res.setHeader("Cache-Control", "no-store");
    res.status(202).json({
      success: true,
      message: "If an active account exists for that email, a verification code will be sent.",
    });
  } catch (error) {
    console.error("Password reset email delivery failed.", error instanceof Error ? error.name : "UnknownError");
    res.setHeader("Cache-Control", "no-store");
    res.status(503).json({
      success: false,
      code: "PASSWORD_RESET_EMAIL_DELIVERY_FAILED",
      message: "We could not send a verification code right now. Please try again later.",
    });
  }
}

export async function completePasswordReset(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Verify your email code and use a password with at least 12 characters, including uppercase, lowercase, number, and symbol.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    const changed = await resetPassword(parsed.data.token, parsed.data.password);
    if (!changed) {
      res.status(400).json({
        success: false,
        message: "This reset session is invalid, expired, or already used. Request a new code.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Password updated. Sign in with your new password.",
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyPasswordResetOtpController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = verifyPasswordResetOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Enter the email and six-digit code from your reset email.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    const resetToken = await verifyPasswordResetOtp(parsed.data.email, parsed.data.otp);
    if (!resetToken) {
      res.status(400).json({
        success: false,
        message: "The code is invalid, expired, or has reached its attempt limit. Request a new code and try again.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Code verified. Choose a new password.",
      resetToken,
    });
  } catch (error) {
    next(error);
  }
}

export async function acceptInvitationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = acceptInvitationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid invitation registration information.",
        errors: parsed.error.flatten(),
      });
      return;
    }

    const result = await acceptInvitation(parsed.data);

    if (!result.success) {
      res.status(409).json(result);
      return;
    }

    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    await User.updateOne(
      { _id: req.user.id },
      { $inc: { tokenVersion: 1 } }
    );

    res.status(200).json({
      success: true,
      message: "Signed out successfully.",
    });
  } catch (error) {
    next(error);
  }
}

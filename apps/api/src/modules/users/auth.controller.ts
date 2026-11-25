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
import { isPasswordResetEmailConfigured } from "./password-reset.mailer";

const resetRequestsByIp = new Map<string, { count: number; expiresAt: number }>();
const resetRequestsByIpAndRoute = new Map<string, { count: number; expiresAt: number }>();

export function limitPasswordResetRequests(limit: number, windowMs: number) {
 return (req: Request, res: Response, next: NextFunction) => {
  limitPasswordResetAttempts(resetRequestsByIp, req.ip || "unknown", limit, windowMs, res, next);
 };
}

export function limitPasswordResetRoute(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const key = `${req.ip || "unknown"}:${req.baseUrl}${req.path}`;
  limitPasswordResetAttempts(resetRequestsByIpAndRoute, key, 30, 15 * 60 * 1000, res, next);
}

function limitPasswordResetAttempts(
  limits: Map<string, { count: number; expiresAt: number }>,
  key: string,
  maximum: number,
  windowMs: number,
  res: Response,
  next: NextFunction,
) {
  const now = Date.now();
  let current = limits.get(key);
  if (limits.size >= 2000 && !current) {
    for (const [bucketKey, bucket] of limits) {
      if (bucket.expiresAt <= now) limits.delete(bucketKey);
    }
    if (limits.size >= 2000) {
      res.status(429).json({ success: false, message: "Too many reset requests. Try again later." });
      return;
    }
  }
  if (!current || current.expiresAt <= now) {
    limits.set(key, { count: 1, expiresAt: now + windowMs });
    next();
    return;
  }
  if (current.count >= maximum) {
    res.status(429).json({ success: false, message: "Too many reset requests. Try again later." });
    return;
  }
  current.count += 1;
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
    if (!isPasswordResetEmailConfigured()) {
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

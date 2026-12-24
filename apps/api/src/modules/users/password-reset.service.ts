import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

import { env } from "../../config/env";
import User from "./user.model";
import Workspace from "../workspaces/workspace.model";
import { LEGACY_WORKSPACE_ID } from "../workspaces/workspace-context";
import { sendPasswordResetEmail } from "./password-reset.mailer";

const OTP_LIFETIME_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const RESET_TOKEN_LIFETIME_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashOtp(userId: string, otp: string): string {
  return createHmac("sha256", env.jwtSecret)
    .update(`${userId}:${otp}`)
    .digest("hex");
}

function hashesMatch(expected: string, actual: string): boolean {
  const expectedBytes = Buffer.from(expected, "hex");
  const actualBytes = Buffer.from(actual, "hex");
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const user = await User.findOne({ email, status: "Active" }).select(
    "+passwordResetOtpLastSentAt workspaceId email name"
  );
  if (!user) return;

  const workspaceId = user.workspaceId?.toString() ?? LEGACY_WORKSPACE_ID;
  const workspace = await Workspace.findById(workspaceId).select("status");
  if ((workspace && workspace.status !== "Active") || (!workspace && workspaceId !== LEGACY_WORKSPACE_ID)) {
    return;
  }

  const now = new Date();
  if (
    user.passwordResetOtpLastSentAt &&
    now.getTime() - user.passwordResetOtpLastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    return;
  }

  const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const otpHash = hashOtp(user.id, otp);
  const expiresAt = new Date(now.getTime() + OTP_LIFETIME_MS);

  await User.updateOne(
    { _id: user._id, status: "Active" },
    {
      $set: {
        passwordResetOtpHash: otpHash,
        passwordResetOtpExpiresAt: expiresAt,
        passwordResetOtpAttempts: 0,
        passwordResetOtpLastSentAt: now,
      },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
    }
  );

  try {
    await sendPasswordResetEmail(user.email, user.name, otp);
  } catch (error) {
    await User.updateOne(
      { _id: user._id, passwordResetOtpHash: otpHash },
      {
        $unset: {
          passwordResetOtpHash: 1,
          passwordResetOtpExpiresAt: 1,
          passwordResetOtpAttempts: 1,
          passwordResetOtpLastSentAt: 1,
        },
      }
    );
    throw error;
  }
}

export async function verifyPasswordResetOtp(email: string, otp: string): Promise<string | null> {
  const now = new Date();
  const user = await User.findOne({ email, status: "Active" }).select(
    "+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts"
  );
  if (
    !user?.passwordResetOtpHash ||
    !user.passwordResetOtpExpiresAt ||
    user.passwordResetOtpExpiresAt <= now ||
    (user.passwordResetOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS
  ) {
    return null;
  }

  const expectedHash = hashOtp(user.id, otp);
  if (!hashesMatch(user.passwordResetOtpHash, expectedHash)) {
    await User.updateOne(
      {
        _id: user._id,
        passwordResetOtpHash: user.passwordResetOtpHash,
        passwordResetOtpExpiresAt: { $gt: now },
        passwordResetOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      { $inc: { passwordResetOtpAttempts: 1 } }
    );
    return null;
  }

  const resetToken = randomBytes(32).toString("hex");
  const claimed = await User.findOneAndUpdate(
    {
      _id: user._id,
      status: "Active",
      passwordResetOtpHash: user.passwordResetOtpHash,
      passwordResetOtpExpiresAt: { $gt: now },
      passwordResetOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
    },
    {
      $set: {
        passwordResetTokenHash: hashToken(resetToken),
        passwordResetExpiresAt: new Date(Date.now() + RESET_TOKEN_LIFETIME_MS),
      },
      $unset: {
        passwordResetOtpHash: 1,
        passwordResetOtpExpiresAt: 1,
        passwordResetOtpAttempts: 1,
      },
    },
    { returnDocument: "after" }
  );

  return claimed ? resetToken : null;
}

export async function resetPassword(
  token: string,
  password: string
): Promise<boolean> {
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();
  const result = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: hashToken(token),
      passwordResetExpiresAt: { $gt: now },
      status: "Active",
    },
    {
      $set: { passwordHash },
      $inc: { tokenVersion: 1 },
      $unset: {
        passwordResetTokenHash: 1,
        passwordResetExpiresAt: 1,
        passwordResetOtpHash: 1,
        passwordResetOtpExpiresAt: 1,
        passwordResetOtpAttempts: 1,
      },
    },
    { returnDocument: "after" }
  );

  return Boolean(result);
}

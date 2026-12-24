import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { Types } from "mongoose";

import { env } from "../../config/env";
import User from "../users/user.model";
import { sendWorkspaceVerificationEmail } from "../users/password-reset.mailer";
import Workspace from "./workspace.model";

const OTP_LIFETIME_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

type VerificationSender = (email: string, name: string, workspaceName: string, otp: string) => Promise<void>;

function hashVerificationCode(userId: string, otp: string): string {
  return createHmac("sha256", env.jwtSecret)
    .update(`${userId}:workspace:${otp}`)
    .digest("hex");
}

function hashesMatch(expected: string, actual: string): boolean {
  const expectedBytes = Buffer.from(expected, "hex");
  const actualBytes = Buffer.from(actual, "hex");
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes);
}

function createWorkspaceSlug(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64) || "workspace";
  return `${base}-${randomBytes(3).toString("hex")}`;
}

export async function createWorkspaceAccount(
  input: { workspaceName: string; ownerName: string; email: string; password: string },
  deliver: VerificationSender = sendWorkspaceVerificationEmail,
) {
  const existingUser = await User.findOne({ email: input.email }).select("_id");
  if (existingUser) {
    // Equalize password-hashing latency before rejecting to reduce timing side-channels.
    await bcrypt.hash(input.password, 12);
    throw new Error("An account with this email already exists.");
  }

  const workspaceId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const now = new Date();
  const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const expiresAt = new Date(now.getTime() + OTP_LIFETIME_MS);
  const passwordHash = await bcrypt.hash(input.password, 12);

  const workspace = await Workspace.create({
    _id: workspaceId,
    name: input.workspaceName,
    slug: createWorkspaceSlug(input.workspaceName),
    ownerId,
    status: "PendingVerification",
  });

  try {
    await User.create({
      _id: ownerId,
      name: input.ownerName,
      email: input.email,
      passwordHash,
      role: "Admin",
      status: "Inactive",
      workspaceId,
      emailVerificationOtpHash: hashVerificationCode(String(ownerId), otp),
      emailVerificationOtpExpiresAt: expiresAt,
      emailVerificationOtpAttempts: 0,
      emailVerificationOtpLastSentAt: now,
    });
    await deliver(input.email, input.ownerName, workspace.name, otp);
  } catch (error) {
    await User.deleteOne({ _id: ownerId });
    await Workspace.deleteOne({ _id: workspaceId });
    throw error;
  }

  return { email: input.email, expiresAt };
}

export async function resendWorkspaceVerificationCode(
  email: string,
  deliver: VerificationSender = sendWorkspaceVerificationEmail,
): Promise<void> {
  const user = await User.findOne({
    email,
    status: "Inactive",
    emailVerificationOtpHash: { $exists: true },
  }).select("+emailVerificationOtpHash +emailVerificationOtpExpiresAt +emailVerificationOtpAttempts +emailVerificationOtpLastSentAt workspaceId name");

  if (!user) return;
  const workspace = await Workspace.findOne({ _id: user.workspaceId, status: "PendingVerification" }).select("name");
  if (!workspace) return;

  const now = new Date();
  if (
    user.emailVerificationOtpLastSentAt &&
    now.getTime() - user.emailVerificationOtpLastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    return;
  }

  const previousHash = user.emailVerificationOtpHash;
  const previousExpiresAt = user.emailVerificationOtpExpiresAt;
  const previousAttempts = user.emailVerificationOtpAttempts;
  const previousLastSentAt = user.emailVerificationOtpLastSentAt;

  const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
  user.emailVerificationOtpHash = hashVerificationCode(user.id, otp);
  user.emailVerificationOtpExpiresAt = new Date(now.getTime() + OTP_LIFETIME_MS);
  user.emailVerificationOtpAttempts = 0;
  user.emailVerificationOtpLastSentAt = now;
  await user.save();

  try {
    await deliver(email, user.name, workspace.name, otp);
  } catch (error) {
    user.emailVerificationOtpHash = previousHash;
    user.emailVerificationOtpExpiresAt = previousExpiresAt;
    user.emailVerificationOtpAttempts = previousAttempts;
    user.emailVerificationOtpLastSentAt = previousLastSentAt;
    await user.save();
    throw error;
  }
}

export async function verifyWorkspaceRegistration(email: string, otp: string) {
  const now = new Date();
  const user = await User.findOne({
    email,
    status: "Inactive",
    emailVerificationOtpHash: { $exists: true },
  }).select("+passwordHash +tokenVersion +emailVerificationOtpHash +emailVerificationOtpExpiresAt +emailVerificationOtpAttempts workspaceId name role status");

  if (
    !user?.emailVerificationOtpHash ||
    !user.emailVerificationOtpExpiresAt ||
    user.emailVerificationOtpExpiresAt <= now ||
    (user.emailVerificationOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS
  ) return null;

  if (!hashesMatch(user.emailVerificationOtpHash, hashVerificationCode(user.id, otp))) {
    await User.updateOne(
      {
        _id: user._id,
        emailVerificationOtpHash: user.emailVerificationOtpHash,
        emailVerificationOtpExpiresAt: { $gt: now },
        emailVerificationOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      { $inc: { emailVerificationOtpAttempts: 1 } },
    );
    return null;
  }

  const workspace = await Workspace.findOneAndUpdate(
    { _id: user.workspaceId, status: "PendingVerification" },
    { $set: { status: "Active" } },
    { returnDocument: "after" },
  );
  if (!workspace) return null;

  const verifiedUser = await User.findOneAndUpdate(
    {
      _id: user._id,
      status: "Inactive",
      emailVerificationOtpHash: user.emailVerificationOtpHash,
      emailVerificationOtpExpiresAt: { $gt: now },
      emailVerificationOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
    },
    {
      $set: { status: "Active", emailVerifiedAt: now },
      $unset: {
        emailVerificationOtpHash: 1,
        emailVerificationOtpExpiresAt: 1,
        emailVerificationOtpAttempts: 1,
      },
    },
    { returnDocument: "after" },
  ).select("_id name email role status workspaceId +tokenVersion");

  if (!verifiedUser) {
    await Workspace.updateOne({ _id: workspace._id, status: "Active" }, { $set: { status: "PendingVerification" } });
    return null;
  }

  const accessToken = jwt.sign(
    { sub: verifiedUser.id, ver: verifiedUser.tokenVersion },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"] },
  );

  return {
    accessToken,
    user: {
      id: verifiedUser.id,
      name: verifiedUser.name,
      email: verifiedUser.email,
      role: verifiedUser.role,
      status: verifiedUser.status,
      workspaceId: String(workspace._id),
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
    },
  };
}

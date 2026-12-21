import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";

import { env } from "../../config/env";
import User from "./user.model";
import Workspace from "../workspaces/workspace.model";
import { LEGACY_WORKSPACE_ID, LEGACY_WORKSPACE_NAME } from "../workspaces/workspace-context";

interface LoginInput {
  email: string;
  password: string;
}

function generateAccessToken(userId: string, tokenVersion = 0): string {
  return jwt.sign(
    { sub: userId, ver: tokenVersion },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
    }
  );
}

export async function loginUser(input: LoginInput) {
  const user = await User.findOne({
    email: input.email,
  }).select("+passwordHash +tokenVersion +companyReview");

  if (!user) {
    return null;
  }

  if (user.status !== "Active") {
    return null;
  }

  const passwordMatches = await bcrypt.compare(
    input.password,
    user.passwordHash
  );

  if (!passwordMatches) {
    return null;
  }

  const workspaceId = user.workspaceId?.toString() ?? LEGACY_WORKSPACE_ID;
  const workspace = await Workspace.findById(workspaceId).select("name slug status");
  if ((workspace && workspace.status !== "Active") || (!workspace && workspaceId !== LEGACY_WORKSPACE_ID)) {
    return null;
  }

  user.lastLoginAt = new Date();
  await user.save();

  const accessToken = generateAccessToken(user.id, user.tokenVersion);

  return {
    success: true as const,
    message: "Login successful.",
    accessToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      marketplace:user.marketplace,
      reviewState:user.companyReview?.state,
      status: user.status,
      workspaceId,
      workspaceName: workspace?.name ?? LEGACY_WORKSPACE_NAME,
      workspaceSlug: workspace?.slug ?? "tenant-workspace",
    },
  };
}

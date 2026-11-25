import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";

import { env } from "../../config/env";
import User from "./user.model";

interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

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

export async function registerUser(input: RegisterInput) {
  const existingUser = await User.findOne({
    email: input.email,
  });

  if (existingUser) {
    return {
      success: false as const,
      message: "An account with this email already exists.",
    };
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: "Tenant",
    status: "Active",
  });

  const accessToken = generateAccessToken(user.id, user.tokenVersion);

  return {
    success: true as const,
    message: "Account registered successfully.",
    accessToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    },
  };
}

export async function loginUser(input: LoginInput) {
  const user = await User.findOne({
    email: input.email,
  }).select("+passwordHash +tokenVersion");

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
      status: user.status,
    },
  };
}

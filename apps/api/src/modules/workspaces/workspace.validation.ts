import { z } from "zod";
import { passwordSchema } from "../users/user.validation";

export const createWorkspaceSchema = z.object({
  workspaceName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  password: passwordSchema,
});

export const verifyWorkspaceSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  otp: z.string().regex(/^\d{6}$/),
});

export const resendWorkspaceCodeSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
});

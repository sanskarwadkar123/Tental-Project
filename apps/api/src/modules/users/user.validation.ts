import { z } from "zod";

export const passwordSchema = z.string()
  .min(12, "Password must be at least 12 characters.")
  .max(128, "Password must not exceed 128 characters.")
  .regex(/[a-z]/, "Password must contain a lowercase letter.")
  .regex(/[A-Z]/, "Password must contain an uppercase letter.")
  .regex(/[0-9]/, "Password must contain a number.")
  .regex(/[^a-zA-Z0-9]/, "Password must contain a special character.");

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform(
    (value) => value.toLowerCase()
  ),
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform(
    (value) => value.toLowerCase()
  ),
  password: z.string().min(1).max(128),
});

export const acceptInvitationSchema = z.object({
  token: z.string().length(64).regex(/^[a-fA-F0-9]+$/),
  name: z.string().trim().min(2).max(100),
  password: passwordSchema,
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
});

export const resetPasswordSchema = z.object({
  token: z.string().length(64).regex(/^[a-fA-F0-9]+$/),
  password: passwordSchema,
});

export const verifyPasswordResetOtpSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  otp: z.string().regex(/^\d{6}$/),
});

export const createUserInvitationSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  role: z.enum(["Super Admin", "Admin", "Manager", "Consultant", "Analyst", "Landlord", "Tenant"]),
  clientId: z.string().regex(/^[a-fA-F0-9]{24}$/).optional(),
});

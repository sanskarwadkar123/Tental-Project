import nodemailer from "nodemailer";

import { env } from "../../config/env";

export function isPasswordResetEmailConfigured(): boolean {
  const sender = env.smtpFrom || "";
  return Boolean(
    env.smtpHost &&
    env.smtpPort > 0 &&
    (!env.smtpSecure || env.smtpPort === 465) &&
    sender.includes("@") &&
    Boolean(env.smtpUser) === Boolean(env.smtpPass)
  );
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  otp: string
): Promise<void> {
  if (!isPasswordResetEmailConfigured()) {
    throw new Error("Password reset email is not configured.");
  }

  const transport = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    ...(env.smtpUser && env.smtpPass
      ? { auth: { user: env.smtpUser, pass: env.smtpPass } }
      : {}),
  });

  try {
    await transport.sendMail({
      from: env.smtpFrom,
      to: email,
      ...(env.smtpReplyTo ? { replyTo: env.smtpReplyTo } : {}),
      subject: "Your Tenant Workspace password reset code",
      text: [
        `Hello ${name},`,
        "",
        "We received a request to reset your Tenant Workspace password.",
        `Your six-digit verification code is: ${otp}`,
        "This code expires in 10 minutes and can only be used once.",
        "",
        "If you did not request this reset, you can ignore this email.",
      ].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033;max-width:560px;margin:auto"><h2>Your password reset code</h2><p>Hello ${escapeHtml(name)},</p><p>We received a request to reset your Tenant Workspace password. Enter this code on the recovery page:</p><p style="margin:24px 0;padding:16px;background:#eef3ff;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#284a91">${otp}</p><p>This code expires in 10 minutes and can only be used once.</p><p>If you did not request this reset, you can ignore this email.</p></div>`,
    });
  } finally {
    transport.close();
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

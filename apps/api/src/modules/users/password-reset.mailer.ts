import nodemailer from "nodemailer";

import { env } from "../../config/env";
import { captureDevEmail } from "../dev-mailbox/dev-mailbox.store";

export function isTransactionalEmailConfigured(): boolean {
  if (env.devEmailCapture) return true;
  const sender = env.smtpFrom || "";
  return Boolean(
    env.smtpHost &&
    env.smtpPort > 0 &&
    (!env.smtpSecure || env.smtpPort === 465) &&
    sender.includes("@") &&
    Boolean(env.smtpUser) === Boolean(env.smtpPass)
  );
}

export async function deliverTransactionalEmail(
  to: string,
  subject: string,
  text: string,
  html: string,
): Promise<void> {
  if (!isTransactionalEmailConfigured()) {
    throw new Error("Transactional email is not configured.");
  }

  if (env.devEmailCapture) {
    captureDevEmail({
      from: env.smtpFrom ?? "Tenant Workspace <local-dev@localhost>",
      to,
      subject,
      text,
    });
    return;
  }

  const transport = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    requireTLS: env.nodeEnv === "production",
    connectionTimeout: 10000,
    socketTimeout: 15000,
    ...(env.smtpUser && env.smtpPass
      ? { auth: { user: env.smtpUser, pass: env.smtpPass } }
      : {}),
  });

  try {
    await transport.sendMail({
      from: env.smtpFrom,
      to,
      ...(env.smtpReplyTo ? { replyTo: env.smtpReplyTo } : {}),
      subject,
      text,
      html,
    });
  } finally {
    transport.close();
  }
}

export async function sendAccountCode(email:string,code:string){
  const text="Your Ricozz email verification code is "+code+". It expires in 10 minutes. Never share it. Ignore this email if you did not request it.";
  await deliverTransactionalEmail(email,"Verify your Ricozz email",text,"<p>"+text+"</p>");
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  otp: string
): Promise<void> {
  await deliverTransactionalEmail(
    email,
    "Your Tenant Workspace password reset code",
    [
      `Hello ${name},`,
      "",
      "We received a request to reset your Tenant Workspace password.",
      `Your six-digit verification code is: ${otp}`,
      "This code expires in 10 minutes and can only be used once.",
      "",
      "If you did not request this reset, you can ignore this email.",
    ].join("\n"),
    `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033;max-width:560px;margin:auto"><h2>Your password reset code</h2><p>Hello ${escapeHtml(name)},</p><p>We received a request to reset your Tenant Workspace password. Enter this code on the recovery page:</p><p style="margin:24px 0;padding:16px;background:#eef3ff;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#284a91">${otp}</p><p>This code expires in 10 minutes and can only be used once.</p><p>If you did not request this reset, you can ignore this email.</p></div>`,
  );
}

export async function sendWorkspaceVerificationEmail(
  email: string,
  name: string,
  workspaceName: string,
  otp: string,
): Promise<void> {
  await deliverTransactionalEmail(
    email,
    `Verify your ${workspaceName} workspace`,
    [
      `Hello ${name},`,
      "",
      `Use this code to verify the email address and activate ${workspaceName}:`,
      otp,
      "",
      "This code expires in 10 minutes and can only be used once.",
      "If you did not request this workspace, you can ignore this email.",
    ].join("\n"),
    `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033;max-width:560px;margin:auto"><h2>Verify your workspace email</h2><p>Hello ${escapeHtml(name)},</p><p>Use this code to verify the email address and activate <strong>${escapeHtml(workspaceName)}</strong>:</p><p style="margin:24px 0;padding:16px;background:#eef3ff;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#284a91">${otp}</p><p>This code expires in 10 minutes and can only be used once.</p><p>If you did not request this workspace, you can ignore this email.</p></div>`,
  );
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

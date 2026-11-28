
import dotenv from "dotenv";
import path from "node:path";

dotenv.config({
  path: path.resolve(process.cwd(), ".env"),
});

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from environment variables.");
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const devEmailCapture = process.env.DEV_EMAIL_CAPTURE === "true";

if (devEmailCapture && nodeEnv !== "development") {
  throw new Error("DEV_EMAIL_CAPTURE can only be enabled when NODE_ENV=development.");
}

export const env = {
  port: Number(process.env.PORT ?? 5000),
  nodeEnv,
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:3000",
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "15m",
  smtpHost: process.env.SMTP_HOST,
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM,
  smtpReplyTo: process.env.SMTP_REPLY_TO,
  devEmailCapture,
};

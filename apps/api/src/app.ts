import portal from "./modules/sales/portal";
import salesRoutes from "./modules/sales/sales.routes";
import pilotRoutes,{apply as applyForPilot} from "./modules/listings/pilot.routes";
import {limitAuthRequests} from "./modules/users/auth.controller";
import listingRoutes from "./modules/listings/listing.routes";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { ErrorRequestHandler } from "express";

import { env } from "./config/env";
import devMailboxRoutes from "./modules/dev-mailbox/dev-mailbox.routes";

import healthRoutes from "./modules/health/health.routes";
import authRoutes from "./modules/users/auth.routes";
import invitationRoutes from "./modules/users/invitation.routes";
import workspaceRoutes from "./modules/workspaces/workspace.routes";
import userRoutes from "./modules/users/user.routes";
import { requireAuth } from "./modules/users/auth.middleware";
import { connectDatabase } from "./database/connect";

import clientRoutes from "./modules/clients/client.routes";
import engagementRoutes from "./modules/engagements/engagement.routes";
import requirementRoutes from "./modules/requirements/requirement.routes";
import propertyRoutes from "./modules/properties/property.routes";
import matchingRoutes from "./modules/matching/matching.routes";
import siteVisitRoutes from "./modules/site-visits/site-visit.routes";
import proposalRoutes from "./modules/proposals/proposal.routes";
import financialAnalysisRoutes from "./modules/financial-analysis/financial-analysis.routes";
import negotiationRoutes from "./modules/negotiations/negotiation.routes";
import leaseRoutes from "./modules/leases/lease.routes";
import documentRoutes from "./modules/documents/document.routes";
import taskRoutes from "./modules/tasks-activities/task.routes";
import activityRoutes from "./modules/tasks-activities/activity.routes";
import reportRoutes from "./modules/reports/report.routes";

const app = express();
app.set("trust proxy", 1);

// ============================================
// GLOBAL MIDDLEWARE
// ============================================

app.disable("x-powered-by");
app.use(helmet());
app.use("/api/v1",(_req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  const started = Date.now();
  res.once("finish", () => {
    const ms = Date.now() - started;
    const metrics = { status: res.statusCode, method: _req.method, ms, route: _req.route?.path };
    if (res.statusCode >= 500) console.error("API failure", metrics);
    else if (ms >= 3000) console.warn("Slow API request", metrics);
  });
  next();
});
app.use(cors({ origin: [env.clientOrigin, "https://ricozz-offices.vercel.app", "https://ricozz-landlords.vercel.app", ...(process.env.MARKET_ORIGIN ? [new URL(process.env.MARKET_ORIGIN).origin] : [])], credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// ============================================
// PUBLIC ROUTES
// ============================================

app.get("/api/v1", (_req, res) => {
  res.json({
    success: true,
    message: "Tenant Representation API v1",
  });
});

app.use("/api/v1/health", healthRoutes);
app.use("/api/v1", async (_req, res, next) => {
  if (!env.mongoUri) {
    res.status(503).json({
      success: false,
      message: "The API database is not configured.",
    });
    return;
  }
  try {
    await connectDatabase();
    next();
  } catch (error) {
    next(error);
  }
});
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/invitations", invitationRoutes);
app.use("/api/v1/workspaces", workspaceRoutes);
if (env.devEmailCapture) {
  app.use("/api/v1/_dev/mailbox", devMailboxRoutes);
}

// ============================================
// AUTHENTICATION PROTECTION
// All business routes below require a valid JWT.
// ============================================

app.post("/api/v1/pilot/owner-signup",limitAuthRequests(5,15*60*1000),applyForPilot);
app.post("/api/v1/pilot/apply",limitAuthRequests(5,15*60*1000),applyForPilot);
app.use("/api/v1", requireAuth);
app.use("/api/v1/portal",portal);
app.use("/api/v1/pilot",pilotRoutes);
app.use("/api/v1/listings", (req,res,next)=>{
  if(req.user?.role==="Landlord" && req.user.reviewState!=="Approved"){
    res.status(403).json({message:"Your company must be approved before you can manage listings."});
    return;
  }
  next();
},listingRoutes);
// Landlords have no access to internal business modules.
app.use("/api/v1", (req, res, next) => {
  if (req.user?.marketplace) {
      res.status(403).json({message:"Customer access is limited to office listings and visits."});
      return;
    }
    if (req.user?.role === "Landlord") {
    res.status(403).json({ success: false, message: "Landlord access is limited to listings." });
    return;
  }
  next();
});

// ============================================
// PROTECTED BUSINESS ROUTES
// ============================================

app.use("/api/v1/sales",salesRoutes);
app.use("/api/v1/clients", clientRoutes);
app.use("/api/v1/engagements", engagementRoutes);
app.use("/api/v1/requirements", requirementRoutes);
app.use("/api/v1/properties", propertyRoutes);
app.use("/api/v1/matching", matchingRoutes);
app.use("/api/v1/site-visits", siteVisitRoutes);
app.use("/api/v1/proposals", proposalRoutes);
app.use("/api/v1/financial-analysis", financialAnalysisRoutes);
app.use("/api/v1/negotiations", negotiationRoutes);
app.use("/api/v1/leases", leaseRoutes);
app.use("/api/v1/documents", documentRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/tasks", taskRoutes);
app.use("/api/v1/activities", activityRoutes);
app.use("/api/v1/reports", reportRoutes);

// ============================================
// 404 HANDLER
// ============================================

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// ============================================
// GLOBAL ERROR HANDLER
// ============================================

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const err = error as {
    code?: number | string;
    name?: string;
    message?: string;
    type?: string;
  };

  if (err.name === "MulterError") {
    const statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;

    res.status(statusCode).json({
      success: false,
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "File exceeds the maximum upload size of 4 MB."
          : "Invalid file upload request.",
    });
    return;
  }

  if (
    err.message ===
    "Unsupported file type. Only PDF, JPG and PNG are allowed."
  ) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
    return;
  }

  if(err.type==="entity.too.large"){
    res.status(413).json({success:false,message:"Request body too large."});
    return;
  }
  // Database and validation errors may include contact details or credentials.
  console.error("API request failed",err.name,typeof err.code==="number"?err.code:undefined);

  if (err.code === 11000) {
    res.status(409).json({
      success: false,
      message: "A record with this information already exists.",
    });
    return;
  }

  if (err.name === "ValidationError") {
    res.status(400).json({
      success: false,
      message: "Database validation failed.",
    });
    return;
  }

  if (err.type === "entity.parse.failed") {
    res.status(400).json({
      success: false,
      message: "Invalid JSON request body.",
    });
    return;
  }

  res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
};

app.use(errorHandler);

export default app;

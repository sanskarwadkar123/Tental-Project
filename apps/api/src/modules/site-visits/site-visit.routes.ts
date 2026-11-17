
import { Router } from "express";

import {
  createSiteVisit,
  getSiteVisits,
  getSiteVisitById,
  updateSiteVisit,
  deleteSiteVisit,
} from "./site-visit.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const siteVisitManagers = [
  "Super Admin",
  "Admin",
  "Manager",
] as const;

const siteVisitAdministrators = [
  "Super Admin",
  "Admin",
] as const;

// Read access: all authenticated roles.
// Controller enforces record-level access.
router.get("/", getSiteVisits);
router.get("/:id", getSiteVisitById);

// Create and update: management roles.
router.post("/", requireRoles(...siteVisitManagers), createSiteVisit);
router.patch("/:id", requireRoles(...siteVisitManagers), updateSiteVisit);

// Delete: Super Admin and Admin only.
router.delete(
  "/:id",
  requireRoles(...siteVisitAdministrators),
  deleteSiteVisit
);

export default router;

import { Router } from "express";

import {
  createEngagement,
  getEngagements,
  getEngagementById,
  updateEngagement,
  deleteEngagement,
  getActiveConsultants,
} from "./engagement.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const engagementManagers = [
  "Super Admin",
  "Admin",
  "Manager",
] as const;

const engagementAdministrators = [
  "Super Admin",
  "Admin",
] as const;

// Read permissions are filtered inside the controller.
router.get("/consultants", requireRoles(...engagementManagers), getActiveConsultants);
router.get("/", getEngagements);
router.get("/:id", getEngagementById);

// Create and update
router.post(
  "/",
  requireRoles(...engagementManagers),
  createEngagement
);

router.patch(
  "/:id",
  requireRoles(...engagementManagers),
  updateEngagement
);

// Delete
router.delete(
  "/:id",
  requireRoles(...engagementAdministrators),
  deleteEngagement
);

export default router;

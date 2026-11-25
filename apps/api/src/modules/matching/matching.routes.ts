import { Router } from "express";

import {
  generateMatches,
  getRequirementMatches,
  updateMatchStatus,
  deleteMatch,
} from "./matching.controller";
import { requireRoles } from "../users/auth.middleware";

const router = Router();
const matchManagers = ["Super Admin", "Admin", "Manager", "Consultant"] as const;
const shortlistEditors = ["Super Admin", "Admin", "Manager", "Consultant", "Tenant"] as const;
const matchDeleters = ["Super Admin", "Admin", "Manager"] as const;

router.post("/requirements/:requirementId/generate", requireRoles(...matchManagers), generateMatches);
router.get("/requirements/:requirementId", getRequirementMatches);
router.patch("/:id/status", requireRoles(...shortlistEditors), updateMatchStatus);
router.delete("/:id", requireRoles(...matchDeleters), deleteMatch);

export default router;


import { Router } from "express";

import {
  createRequirement,
  getRequirements,
  getRequirementById,
  updateRequirement,
  deleteRequirement,
} from "./requirement.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const requirementManagers = [
  "Super Admin",
  "Admin",
  "Manager",
] as const;

const requirementAdministrators = [
  "Super Admin",
  "Admin",
] as const;

router.get("/", getRequirements);
router.get("/:id", getRequirementById);

router.post("/", requireRoles(...requirementManagers), createRequirement);

router.patch("/:id", requireRoles(...requirementManagers), updateRequirement);

router.delete(
  "/:id",
  requireRoles(...requirementAdministrators),
  deleteRequirement
);

export default router;

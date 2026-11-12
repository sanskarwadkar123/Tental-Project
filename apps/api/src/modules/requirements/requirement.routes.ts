import { Router } from "express";

import {
  createRequirement,
  getRequirements,
  getRequirementById,
  updateRequirement,
  deleteRequirement,
} from "./requirement.controller";

const router = Router();

router.post("/", createRequirement);
router.get("/", getRequirements);
router.get("/:id", getRequirementById);
router.patch("/:id", updateRequirement);
router.delete("/:id", deleteRequirement);

export default router;

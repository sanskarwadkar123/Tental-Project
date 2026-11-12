import { Router } from "express";

import {
  generateMatches,
  getRequirementMatches,
  updateMatchStatus,
  deleteMatch,
} from "./matching.controller";

const router = Router();

router.post("/requirements/:requirementId/generate", generateMatches);
router.get("/requirements/:requirementId", getRequirementMatches);
router.patch("/:id/status", updateMatchStatus);
router.delete("/:id", deleteMatch);

export default router;

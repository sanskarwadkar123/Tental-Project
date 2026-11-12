import { Router } from "express";

import {
  createEngagement,
  getEngagements,
  getEngagementById,
  updateEngagement,
  deleteEngagement,
} from "./engagement.controller";

const router = Router();

router.post("/", createEngagement);
router.get("/", getEngagements);
router.get("/:id", getEngagementById);
router.patch("/:id", updateEngagement);
router.delete("/:id", deleteEngagement);

export default router;

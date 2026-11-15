import { Router } from "express";
import {
  createActivity,
  getActivities,
  getActivityById,
  updateActivity,
  deleteActivity,
} from "./activity.controller";

const router = Router();

router.post("/", createActivity);
router.get("/", getActivities);
router.get("/:id", getActivityById);
router.patch("/:id", updateActivity);
router.delete("/:id", deleteActivity);

export default router;

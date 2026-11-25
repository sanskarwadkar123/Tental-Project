import { Router } from "express";
import {
  createActivity,
  getActivities,
  getActivityById,
  updateActivity,
  deleteActivity,
} from "./activity.controller";
import { requireRoles } from "../users/auth.middleware";

const router = Router();

const activityWriters = ["Super Admin", "Admin", "Manager", "Consultant"] as const;
const activityEditors = ["Super Admin", "Admin"] as const;

router.post("/", requireRoles(...activityWriters), createActivity);
router.get("/", getActivities);
router.get("/:id", getActivityById);
router.patch("/:id", requireRoles(...activityEditors), updateActivity);
router.delete("/:id", requireRoles(...activityEditors), deleteActivity);

export default router;

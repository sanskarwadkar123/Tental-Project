import { Router } from "express";
import {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
} from "./task.controller";
import { requireRoles } from "../users/auth.middleware";

const router = Router();

const taskWriters = ["Super Admin", "Admin", "Manager", "Consultant"] as const;
const taskDeleters = ["Super Admin", "Admin", "Manager"] as const;

router.post("/", requireRoles(...taskWriters), createTask);
router.get("/", getTasks);
router.get("/:id", getTaskById);
router.patch("/:id", requireRoles(...taskWriters), updateTask);
router.delete("/:id", requireRoles(...taskDeleters), deleteTask);

export default router;

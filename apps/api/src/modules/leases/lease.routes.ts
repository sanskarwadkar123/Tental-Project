
import { Router } from "express";
import { requireRoles } from "../users/auth.middleware";
import {
  createLease,
  getLeases,
  getLeaseById,
  updateLease,
  deleteLease,
  getLeaseMonitoring,
} from "./lease.controller";

const router = Router();

const leaseManagers = ["Super Admin", "Admin", "Manager"] as const;
const leaseAdministrators = ["Super Admin", "Admin"] as const;

router.get("/monitoring", getLeaseMonitoring);
router.get("/", getLeases);
router.get("/:id", getLeaseById);

router.post("/", requireRoles(...leaseManagers), createLease);
router.patch("/:id", requireRoles(...leaseManagers), updateLease);
router.delete("/:id", requireRoles(...leaseAdministrators), deleteLease);

export default router;

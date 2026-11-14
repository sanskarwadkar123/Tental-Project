import { Router } from "express";
import {
  createLease,
  getLeases,
  getLeaseById,
  updateLease,
  deleteLease,
  getLeaseMonitoring,
} from "./lease.controller";

const router = Router();

router.post("/", createLease);
router.get("/monitoring", getLeaseMonitoring);
router.get("/", getLeases);
router.get("/:id", getLeaseById);
router.patch("/:id", updateLease);
router.delete("/:id", deleteLease);

export default router;

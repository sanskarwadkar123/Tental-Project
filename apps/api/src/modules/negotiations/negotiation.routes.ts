
import { Router } from "express";

import {
  createNegotiation,
  getNegotiations,
  getNegotiationById,
  updateNegotiation,
  deleteNegotiation,
  addNegotiationOffer,
} from "./negotiation.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const negotiationManagers = [
  "Super Admin",
  "Admin",
  "Manager",
  "Consultant",
] as const;

const negotiationAdministrators = [
  "Super Admin",
  "Admin",
] as const;

const offerSubmitters = [
  "Super Admin",
  "Admin",
  "Manager",
  "Consultant",
  "Tenant",
] as const;

// Read access is scoped inside the controller.
router.get("/", getNegotiations);
router.get("/:id", getNegotiationById);

// Create and update.
router.post(
  "/",
  requireRoles(...negotiationManagers),
  createNegotiation
);

router.patch(
  "/:id",
  requireRoles(...negotiationManagers),
  updateNegotiation
);

// Only administrators can delete.
router.delete(
  "/:id",
  requireRoles(...negotiationAdministrators),
  deleteNegotiation
);

// Tenants can submit offers only as Tenant.
router.post(
  "/:id/offers",
  requireRoles(...offerSubmitters),
  addNegotiationOffer
);

export default router;

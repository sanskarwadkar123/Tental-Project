
import { Router } from "express";

import {
  createProperty,
  getProperties,
  getPropertyById,
  updateProperty,
  deleteProperty,
} from "./property.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const propertyManagers = [
  "Super Admin",
  "Admin",
  "Manager",
] as const;

const propertyAdministrators = [
  "Super Admin",
  "Admin",
] as const;

// Authenticated users can view properties.
// Visibility is filtered inside the controller.
router.get("/", getProperties);
router.get("/:id", getPropertyById);

// Management permissions.
router.post("/", requireRoles(...propertyManagers), createProperty);
router.patch("/:id", requireRoles(...propertyManagers), updateProperty);
router.delete(
  "/:id",
  requireRoles(...propertyAdministrators),
  deleteProperty
);

export default router;

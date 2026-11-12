import { Router } from "express";

import {
  createProperty,
  getProperties,
  getPropertyById,
  updateProperty,
  deleteProperty,
} from "./property.controller";

const router = Router();

router.post("/", createProperty);
router.get("/", getProperties);
router.get("/:id", getPropertyById);
router.patch("/:id", updateProperty);
router.delete("/:id", deleteProperty);

export default router;

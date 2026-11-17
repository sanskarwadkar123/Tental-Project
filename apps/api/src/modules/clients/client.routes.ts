import { Router } from "express";

import {
  createClient,
  getClients,
  getClientById,
  updateClient,
  deleteClient,
} from "./client.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const clientManagers = ["Super Admin", "Admin", "Manager"] as const;
const clientAdministrators = ["Super Admin", "Admin"] as const;

// Read access is filtered by role inside the controller.
router.get("/", getClients);
router.get("/:id", getClientById);

// Client management
router.post("/", requireRoles(...clientManagers), createClient);
router.patch("/:id", requireRoles(...clientManagers), updateClient);
router.delete("/:id", requireRoles(...clientAdministrators), deleteClient);

export default router;
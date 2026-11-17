
import { Router } from "express";

import {
  createProposal,
  getProposals,
  getProposalById,
  updateProposal,
  deleteProposal,
} from "./proposal.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const proposalManagers = [
  "Super Admin",
  "Admin",
  "Manager",
] as const;

const proposalAdministrators = [
  "Super Admin",
  "Admin",
] as const;

// Read access is authenticated; controller enforces data scope.
router.get("/", getProposals);
router.get("/:id", getProposalById);

// Write access is role restricted.
router.post("/", requireRoles(...proposalManagers), createProposal);
router.patch("/:id", requireRoles(...proposalManagers), updateProposal);
router.delete("/:id", requireRoles(...proposalAdministrators), deleteProposal);

export default router;

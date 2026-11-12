import { Router } from "express";

import {
  createProposal,
  getProposals,
  getProposalById,
  updateProposal,
  deleteProposal,
} from "./proposal.controller";

const router = Router();

router.post("/", createProposal);
router.get("/", getProposals);
router.get("/:id", getProposalById);
router.patch("/:id", updateProposal);
router.delete("/:id", deleteProposal);

export default router;

import { Router } from "express";

import {
  createNegotiation,
  getNegotiations,
  getNegotiationById,
  updateNegotiation,
  deleteNegotiation,
  addNegotiationOffer,
} from "./negotiation.controller";

const router = Router();

router.post("/", createNegotiation);
router.get("/", getNegotiations);
router.get("/:id", getNegotiationById);
router.patch("/:id", updateNegotiation);
router.delete("/:id", deleteNegotiation);
router.post("/:id/offers", addNegotiationOffer);

export default router;

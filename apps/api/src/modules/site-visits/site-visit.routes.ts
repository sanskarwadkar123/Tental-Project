import { Router } from "express";
import {
  createSiteVisit,
  getSiteVisits,
  getSiteVisitById,
  updateSiteVisit,
  deleteSiteVisit,
} from "./site-visit.controller";

const router = Router();

router.post("/", createSiteVisit);
router.get("/", getSiteVisits);
router.get("/:id", getSiteVisitById);
router.patch("/:id", updateSiteVisit);
router.delete("/:id", deleteSiteVisit);

export default router;

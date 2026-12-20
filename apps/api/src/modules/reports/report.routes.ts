
import { Router } from "express";

import { requireRoles } from "../users/auth.middleware";
import { getReportOverview } from "./report.controller";

const router = Router();

router.get(
  "/overview",
  requireRoles("Super Admin", "Admin", "Manager", "Analyst"),
  getReportOverview
);

export default router;

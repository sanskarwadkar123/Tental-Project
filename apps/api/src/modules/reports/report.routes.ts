
import { Router } from "express";

import { getReportOverview } from "./report.controller";

const router = Router();

router.get("/overview", getReportOverview);

export default router;

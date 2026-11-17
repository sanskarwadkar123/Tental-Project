
import { Router } from "express";

import {
  createFinancialAnalysis,
  getFinancialAnalyses,
  getFinancialAnalysisById,
  updateFinancialAnalysis,
  deleteFinancialAnalysis,
} from "./financial-analysis.controller";

import { requireRoles } from "../users/auth.middleware";

const router = Router();

const analysisManagers = [
  "Super Admin",
  "Admin",
  "Manager",
] as const;

const analysisAdministrators = [
  "Super Admin",
  "Admin",
] as const;

// Read access is scoped inside the controller.
router.get("/", getFinancialAnalyses);
router.get("/:id", getFinancialAnalysisById);

// Only management roles can modify financial analyses.
router.post(
  "/",
  requireRoles(...analysisManagers),
  createFinancialAnalysis
);

router.patch(
  "/:id",
  requireRoles(...analysisManagers),
  updateFinancialAnalysis
);

// Only Super Admin and Admin can delete.
router.delete(
  "/:id",
  requireRoles(...analysisAdministrators),
  deleteFinancialAnalysis
);

export default router;

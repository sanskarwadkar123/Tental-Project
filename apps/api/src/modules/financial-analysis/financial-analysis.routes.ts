import { Router } from "express";

import {
  createFinancialAnalysis,
  getFinancialAnalyses,
  getFinancialAnalysisById,
  updateFinancialAnalysis,
  deleteFinancialAnalysis,
} from "./financial-analysis.controller";

const router = Router();

router.post("/", createFinancialAnalysis);
router.get("/", getFinancialAnalyses);
router.get("/:id", getFinancialAnalysisById);
router.patch("/:id", updateFinancialAnalysis);
router.delete("/:id", deleteFinancialAnalysis);

export default router;

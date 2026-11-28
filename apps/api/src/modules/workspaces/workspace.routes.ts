import { Router } from "express";

import { limitPasswordResetRequests, limitPasswordResetRoute } from "../users/auth.controller";
import { requireAuth } from "../users/auth.middleware";
import {
  getCurrentWorkspace,
  registerWorkspace,
  resendWorkspaceCode,
  verifyWorkspace,
} from "./workspace.controller";

const router = Router();

router.post("/register", limitPasswordResetRequests(5, 15 * 60 * 1000), limitPasswordResetRoute, registerWorkspace);
router.post("/verify", limitPasswordResetRequests(20, 15 * 60 * 1000), limitPasswordResetRoute, verifyWorkspace);
router.post("/resend-code", limitPasswordResetRequests(5, 15 * 60 * 1000), limitPasswordResetRoute, resendWorkspaceCode);
router.get("/current", requireAuth, getCurrentWorkspace);

export default router;

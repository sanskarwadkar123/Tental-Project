
import { Router } from "express";

import { inspectInvitation, sendInvitation } from "./invitation.controller";
import { requireAuth, requireRoles } from "./auth.middleware";

const router = Router();

router.post("/validate", inspectInvitation);
router.post(
  "/",
  requireAuth,
  requireRoles("Super Admin", "Admin"),
  sendInvitation
);

export default router;

import { Router } from "express";

import {
  login,
  acceptInvitationController,
} from "./auth.controller";

import { requireAuth } from "./auth.middleware";

const router = Router();

// Public login
router.post("/login", login);

// Public invitation acceptance (requires a valid invitation token)
router.post("/accept-invitation", acceptInvitationController);

// Authenticated user information
router.get("/me", requireAuth, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authenticated user retrieved successfully.",
    user: req.user,
  });
});

export default router;
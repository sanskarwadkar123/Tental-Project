import { Router } from "express";

import {
  login,
  forgotPassword,
  completePasswordReset,
  verifyPasswordResetOtpController,
  limitPasswordResetRequests,
  limitPasswordResetRoute,
  acceptInvitationController,
} from "./auth.controller";

import { requireAuth } from "./auth.middleware";

const router = Router();

// Public login
router.post("/login", login);
router.post("/forgot-password", limitPasswordResetRequests(5, 15 * 60 * 1000), limitPasswordResetRoute, forgotPassword);
router.post("/verify-reset-otp", limitPasswordResetRequests(20, 15 * 60 * 1000), limitPasswordResetRoute, verifyPasswordResetOtpController);
router.post("/reset-password", limitPasswordResetRequests(10, 15 * 60 * 1000), limitPasswordResetRoute, completePasswordReset);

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

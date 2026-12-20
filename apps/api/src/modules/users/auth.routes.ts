import { Router } from "express";

import {
  login,
  logout,
  forgotPassword,
  completePasswordReset,
  verifyPasswordResetOtpController,
  limitPasswordResetRequests,
  limitPasswordResetRoute,
  limitAuthRequests,
  limitLoginByAccount,
  acceptInvitationController,
} from "./auth.controller";

import { requireAuth } from "./auth.middleware";

const router = Router();

import { createCustomer } from "./customer";
router.post("/customers", limitAuthRequests(6, 15 * 60 * 1000), createCustomer);

// Public login
router.post(
  "/login",
  limitAuthRequests(30, 15 * 60 * 1000),
  limitLoginByAccount(10, 15 * 60 * 1000),
  login
);
router.post("/forgot-password", limitPasswordResetRequests(5, 15 * 60 * 1000), limitPasswordResetRoute, forgotPassword);
router.post("/verify-reset-otp", limitPasswordResetRequests(20, 15 * 60 * 1000), limitPasswordResetRoute, verifyPasswordResetOtpController);
router.post("/reset-password", limitPasswordResetRequests(10, 15 * 60 * 1000), limitPasswordResetRoute, completePasswordReset);

// Public invitation acceptance (requires a valid invitation token)
router.post(
  "/accept-invitation",
  limitAuthRequests(10, 15 * 60 * 1000),
  acceptInvitationController
);

// Revoke active JWT sessions for the current user
router.post("/logout", requireAuth, logout);

// Authenticated user information
router.get("/me", requireAuth, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authenticated user retrieved successfully.",
    user: req.user,
  });
});

export default router;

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

import { requireAuth, requireRoles } from "./auth.middleware";

const router = Router();

import {issueCode,createAccount,account,review,changePassword} from "./customer";
const limited=()=>limitAuthRequests(10,15*60*1000);
router.post("/email-code",limited(),issueCode);
router.post("/customers",limited(),createAccount(false));
router.post("/landlords",limited(),createAccount(true));
router.get("/account",requireAuth,account);
router.post("/account/verify",requireAuth,limited(),account);
router.post("/account/company",requireAuth,limited(),account);
router.post("/account/password",requireAuth,limited(),changePassword);
router.get("/reviews",requireAuth,requireRoles("Admin","Super Admin"),review);
router.post("/reviews",requireAuth,requireRoles("Admin","Super Admin"),review);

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

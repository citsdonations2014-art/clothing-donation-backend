import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import validate from "../middlewares/validate.middleware.js";
import authenticate from "../middlewares/auth.middleware.js";
import requireTrustedOrigin from "../middlewares/trustedOrigin.middleware.js";
import {
  loginAccountLimiter,
  loginIpLimiter,
  passwordResetLimiter,
  refreshLimiter,
  registerLimiter,
  verificationLimiter,
} from "../middlewares/rateLimit.middleware.js";
import {
  emailVerificationConfirmValidator,
  emailVerificationRequestValidator,
  forgotPasswordValidator,
  loginValidator,
  registerValidator,
  resetPasswordValidator,
} from "../validators/auth.validator.js";

const router = Router();

router.post(
  "/register",
  registerLimiter,
  validate(registerValidator),
  authController.register,
);
router.post(
  "/login",
  loginIpLimiter,
  validate(loginValidator),
  loginAccountLimiter,
  authController.login,
);
router.post(
  "/refresh-token",
  refreshLimiter,
  requireTrustedOrigin,
  authController.refreshToken,
);
router.post("/logout", requireTrustedOrigin, authController.logout);
router.get("/me", authenticate, authController.getCurrentUser);

router.post(
  "/forgot-password",
  passwordResetLimiter,
  validate(forgotPasswordValidator),
  authController.forgotPassword,
);
router.post(
  "/reset-password",
  verificationLimiter,
  validate(resetPasswordValidator),
  authController.resetPassword,
);

router.post(
  "/verify-email/request",
  verificationLimiter,
  validate(emailVerificationRequestValidator),
  authController.requestEmailVerification,
);
router.post(
  "/verify-email/confirm",
  verificationLimiter,
  validate(emailVerificationConfirmValidator),
  authController.confirmEmailVerification,
);
export default router;

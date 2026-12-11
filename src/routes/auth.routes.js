import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import validate from "../middlewares/validate.middleware.js";
import authenticate from "../middlewares/auth.middleware.js";
import requireTrustedOrigin from "../middlewares/trustedOrigin.middleware.js";
import {
  loginAccountLimiter,
  loginIpLimiter,
  passwordResetLimiter,
  resetPasswordTokenLimiter,
  refreshLimiter,
  registerLimiter,
} from "../middlewares/rateLimit.middleware.js";
import {
  forgotPasswordValidator,
  loginValidator,
  registerValidator,
  resetPasswordValidator,
  updateProfileValidator,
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
router.patch(
  "/me",
  authenticate,
  requireTrustedOrigin,
  validate(updateProfileValidator),
  authController.updateCurrentUser,
);

router.post(
  "/forgot-password",
  passwordResetLimiter,
  validate(forgotPasswordValidator),
  authController.forgotPassword,
);
router.post(
  "/reset-password",
  resetPasswordTokenLimiter,
  validate(resetPasswordValidator),
  authController.resetPassword,
);
export default router;

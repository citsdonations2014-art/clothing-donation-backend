import { Router } from "express";
import * as adminController from "../controllers/admin.controller.js";
import authenticate from "../middlewares/auth.middleware.js";
import allowRoles from "../middlewares/authorize.middleware.js";
import requireTrustedOrigin from "../middlewares/trustedOrigin.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { registerLimiter } from "../middlewares/rateLimit.middleware.js";
import { ROLES } from "../constants/roles.js";
import { registerValidator } from "../validators/auth.validator.js";

const router = Router();

router.post(
  "/admins",
  requireTrustedOrigin,
  authenticate,
  allowRoles(ROLES.SUPER_ADMIN),
  registerLimiter,
  validate(registerValidator),
  adminController.createAdmin,
);

export default router;

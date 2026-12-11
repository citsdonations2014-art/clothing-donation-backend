import { Router } from "express";
import * as adminController from "../controllers/admin.controller.js";
import authenticate from "../middlewares/auth.middleware.js";
import allowRoles from "../middlewares/authorize.middleware.js";
import requireTrustedOrigin from "../middlewares/trustedOrigin.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { registerLimiter } from "../middlewares/rateLimit.middleware.js";
import { ADMIN_ROLES, ROLES } from "../constants/roles.js";
import { registerValidator } from "../validators/auth.validator.js";
import { paginationValidator } from "../validators/requestFields.js";
import { adminDonationRoutes } from "./donation.routes.js";
import { adminServiceAreaRoutes } from "./serviceArea.routes.js";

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

router.get(
  "/pickup-staff",
  authenticate,
  allowRoles(...ADMIN_ROLES),
  validate(paginationValidator, "query"),
  adminController.listPickupStaff,
);
router.post(
  "/pickup-staff",
  requireTrustedOrigin,
  authenticate,
  allowRoles(...ADMIN_ROLES),
  registerLimiter,
  validate(registerValidator),
  adminController.createPickupStaff,
);
router.use("/donations", adminDonationRoutes);
router.use("/service-areas", adminServiceAreaRoutes);

export default router;

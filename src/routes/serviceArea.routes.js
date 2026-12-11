import { Router } from "express";
import { ADMIN_ROLES } from "../constants/roles.js";
import * as serviceAreas from "../controllers/serviceArea.controller.js";
import authenticate from "../middlewares/auth.middleware.js";
import allowRoles from "../middlewares/authorize.middleware.js";
import requireTrustedOrigin from "../middlewares/trustedOrigin.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { paginationValidator } from "../validators/requestFields.js";
import {
  createServiceAreaValidator,
  serviceAreaIdValidator,
  serviceAreaListValidator,
  updateServiceAreaValidator,
} from "../validators/serviceArea.validator.js";

const publicRoutes = Router();
publicRoutes.get(
  "/",
  validate(paginationValidator, "query"),
  serviceAreas.listEnabled,
);

export const adminServiceAreaRoutes = Router();

adminServiceAreaRoutes.use(authenticate, allowRoles(...ADMIN_ROLES));

adminServiceAreaRoutes.get(
  "/",
  validate(serviceAreaListValidator, "query"),
  serviceAreas.list,
);
adminServiceAreaRoutes.post(
  "/",
  requireTrustedOrigin,
  validate(createServiceAreaValidator),
  serviceAreas.create,
);
adminServiceAreaRoutes.patch(
  "/:serviceAreaId",
  requireTrustedOrigin,
  validate(serviceAreaIdValidator, "params"),
  validate(updateServiceAreaValidator),
  serviceAreas.update,
);

export default publicRoutes;

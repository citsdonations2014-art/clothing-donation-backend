import ApiError from "../utils/ApiError.js";
import { ALL_ROLES } from "../constants/roles.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

/**
 * Role-based authorization. Use after `authenticate`:
 *   router.get("/admin/users", authenticate, allowRoles("admin", "super_admin"), handler)
 * The role is read from req.user, which authenticate loads from the database.
 */
export const allowRoles = (...roles) => {
  const unknown = roles.filter((role) => !ALL_ROLES.includes(role));
  if (!roles.length || unknown.length) {
    // Developer error: fail at startup, not at request time.
    throw new Error(`allowRoles: invalid roles [${unknown.join(", ")}]`);
  }
  const permitted = new Set(roles);

  return (req, res, next) => {
    if (!req.user) {
      return next(
        new ApiError(401, ERROR_MESSAGES.unauthorized, {
          errorCode: ERROR_CODES.UNAUTHORIZED,
        }),
      );
    }
    if (!permitted.has(req.user.role)) {
      return next(
        new ApiError(403, ERROR_MESSAGES.forbidden, {
          errorCode: ERROR_CODES.FORBIDDEN,
        }),
      );
    }
    return next();
  };
};

export default allowRoles;

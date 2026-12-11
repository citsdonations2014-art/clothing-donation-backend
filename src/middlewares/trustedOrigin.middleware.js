import ApiError from "../utils/ApiError.js";
import authConfig from "../config/auth.config.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

export const isTrustedOrigin = (origin) =>
  !origin || authConfig.corsOrigins.includes(origin);

export const requireTrustedOrigin = (req, res, next) => {
  const origin = req.get("origin");
  if (!isTrustedOrigin(origin)) {
    return next(
      new ApiError(403, ERROR_MESSAGES.forbiddenOrigin, {
        errorCode: ERROR_CODES.FORBIDDEN,
      }),
    );
  }
  return next();
};

export default requireTrustedOrigin;

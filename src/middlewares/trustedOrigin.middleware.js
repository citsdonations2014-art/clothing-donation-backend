import ApiError from "../utils/ApiError.js";
import authConfig from "../config/auth.config.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

/**
 * CSRF guard for the endpoints that act on the refresh-token cookie
 * (refresh-token, logout). Browsers always send an Origin header on
 * cross-origin POSTs, so a forged request from another site is rejected here
 * even where SameSite does not apply (e.g. COOKIE_SAME_SITE=none in production).
 * Requests without Origin (Postman, server-to-server) carry no ambient
 * browser cookies, so they are not a CSRF vector.
 */
export const requireTrustedOrigin = (req, res, next) => {
  const origin = req.get("origin");
  if (origin && !authConfig.corsOrigins.includes(origin)) {
    return next(
      new ApiError(403, ERROR_MESSAGES.forbiddenOrigin, {
        errorCode: ERROR_CODES.FORBIDDEN,
      }),
    );
  }
  return next();
};

export default requireTrustedOrigin;

import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";
import User from "../models/User.model.js";
import AuthSession from "../models/AuthSession.model.js";
import { verifyAccessToken } from "../utils/token.js";
import { accountInactive } from "../services/auth.service.js";
import asyncHandler from "./asyncHandler.middleware.js";

const extractBearerToken = (req) => {
  const header = req.get("authorization");
  if (!header) return undefined;
  const [scheme, token] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token.trim() : undefined;
};

/**
 * Verifies the access token (Authorization: Bearer <token>), then re-checks
 * the user and session in the database so deactivation, deletion, logout and
 * password resets take effect immediately rather than when the JWT expires.
 *
 * Sets req.user (safe profile) and req.auth ({ userId, sessionId }). Identity
 * comes only from the verified token, never from the request body.
 */
export const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw new ApiError(401, ERROR_MESSAGES.unauthorized, {
      errorCode: ERROR_CODES.UNAUTHORIZED,
    });
  }

  // Expired/invalid signatures throw jsonwebtoken errors, which
  // errorMiddleware already maps to 401 TOKEN_EXPIRED / INVALID_TOKEN.
  const payload = verifyAccessToken(token);

  const [user, sessionActive] = await Promise.all([
    User.findById(payload.sub),
    AuthSession.exists({
      _id: payload.sid,
      user: payload.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }),
  ]);

  if (!user || user.isDeleted) {
    throw new ApiError(401, ERROR_MESSAGES.invalidToken, {
      errorCode: ERROR_CODES.INVALID_TOKEN,
    });
  }
  if (!sessionActive) {
    throw new ApiError(401, ERROR_MESSAGES.sessionRevoked, {
      errorCode: ERROR_CODES.SESSION_REVOKED,
    });
  }
  if (!user.isActive) throw accountInactive();

  req.user = user.toSafeObject();
  req.auth = { userId: req.user.id, sessionId: String(payload.sid) };
  next();
});

export default authenticate;

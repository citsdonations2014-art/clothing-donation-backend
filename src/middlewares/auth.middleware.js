import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";
import authConfig from "../config/auth.config.js";
import User from "../models/User.model.js";
import AuthSession from "../models/AuthSession.model.js";
import { verifyAccessToken } from "../utils/token.js";
import { accountInactive } from "../services/auth.service.js";
import asyncHandler from "./asyncHandler.middleware.js";
import { isTrustedOrigin } from "./trustedOrigin.middleware.js";

const extractBearerToken = (req) => {
  const header = req.get("authorization");
  if (!header) return undefined;
  const [scheme, token] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token.trim() : undefined;
};

export const authenticate = asyncHandler(async (req, res, next) => {
  const bearerToken = extractBearerToken(req);
  const cookieToken = req.cookies?.[authConfig.cookie.accessTokenName];
  const token = bearerToken ?? cookieToken;

  if (!token) {
    throw new ApiError(401, ERROR_MESSAGES.unauthorized, {
      errorCode: ERROR_CODES.UNAUTHORIZED,
    });
  }

  if (!bearerToken && cookieToken && !isTrustedOrigin(req.get("origin"))) {
    throw new ApiError(403, ERROR_MESSAGES.forbiddenOrigin, {
      errorCode: ERROR_CODES.FORBIDDEN,
    });
  }

  const payload = verifyAccessToken(token);

  const [user, session] = await Promise.all([
    User.findById(payload.sub),
    AuthSession.findOne({
      _id: payload.sid,
      user: payload.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).select("sessionVersion"),
  ]);

  if (!user || user.isDeleted) {
    throw new ApiError(401, ERROR_MESSAGES.invalidToken, {
      errorCode: ERROR_CODES.INVALID_TOKEN,
    });
  }
  if (!session || session.sessionVersion !== user.sessionVersion) {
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

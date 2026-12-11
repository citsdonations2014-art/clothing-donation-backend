import { rateLimit } from "express-rate-limit";
import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";
import { hashToken } from "../utils/token.js";

/*
 * Uses express-rate-limit's in-memory store, which is per process. When the
 * API runs on more than one instance, plug in a shared store (e.g.
 * rate-limit-redis) so limits apply across instances.
 * Behind a reverse proxy, set TRUST_PROXY so req.ip is the real client IP.
 */

const MINUTE = 60_000;
const envInt = (name, fallback) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const createLimiter = (options) =>
  rateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res, next) =>
      next(
        new ApiError(429, ERROR_MESSAGES.tooManyRequests, {
          errorCode: ERROR_CODES.TOO_MANY_REQUESTS,
        }),
      ),
    ...options,
  });

// The identifier is hashed so raw emails/phone numbers aren't kept as keys.
const identifierKey = (prefix) => (req) =>
  `${prefix}:${hashToken(req.body?.identifier?.value ?? "")}`;

/** Per-IP cap on login attempts (all accounts). */
export const loginIpLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: envInt("LOGIN_RATE_LIMIT_PER_IP", 20),
});

/**
 * Per-account cap on FAILED logins, which slows distributed brute force against
 * one account. Must run after validation (it keys on the normalized identifier).
 */
export const loginAccountLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: envInt("LOGIN_RATE_LIMIT_PER_ACCOUNT", 5),
  skipSuccessfulRequests: true,
  keyGenerator: identifierKey("login"),
});

export const registerLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: envInt("REGISTER_RATE_LIMIT_PER_IP", 10),
});

export const passwordResetLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: envInt("PASSWORD_RESET_RATE_LIMIT_PER_IP", 5),
});

export const changePasswordLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: envInt("PASSWORD_CHANGE_RATE_LIMIT_PER_ACCOUNT", 5),
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.auth.userId,
});

export const resetPasswordTokenLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: envInt(
    "RESET_PASSWORD_TOKEN_RATE_LIMIT_PER_IP",
    envInt("VERIFICATION_RATE_LIMIT_PER_IP", 10),
  ),
});

export const refreshLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: envInt("REFRESH_RATE_LIMIT_PER_IP", 60),
});

export const donationCreateLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: envInt("DONATION_CREATE_RATE_LIMIT_PER_ACCOUNT", 20),
  keyGenerator: (req) => req.auth.userId,
});

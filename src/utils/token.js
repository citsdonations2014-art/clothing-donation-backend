import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import authConfig from "../config/auth.config.js";

const ALGORITHM = "HS256";
const TOKEN_TYPES = Object.freeze({ ACCESS: "access", REFRESH: "refresh" });

const sign = (payload, { secret, expiry }) =>
  jwt.sign(payload, secret, {
    algorithm: ALGORITHM,
    expiresIn: expiry,
    issuer: authConfig.jwtIssuer,
  });

const verify = (token, secret, expectedType) => {
  const payload = jwt.verify(token, secret, {
    algorithms: [ALGORITHM],
    issuer: authConfig.jwtIssuer,
  });
  // Separate secrets already prevent mix-ups; the type claim is a second guard.
  if (payload.typ !== expectedType) {
    throw new jwt.JsonWebTokenError("invalid token type");
  }
  return payload;
};

export const signAccessToken = ({ userId, sessionId }) =>
  sign(
    { sub: String(userId), sid: String(sessionId), typ: TOKEN_TYPES.ACCESS },
    authConfig.accessToken,
  );

export const signRefreshToken = ({ userId, sessionId }) => {
  const token = sign(
    {
      sub: String(userId),
      sid: String(sessionId),
      typ: TOKEN_TYPES.REFRESH,
      // Unique per issue, so every rotation yields a different token/hash.
      jti: crypto.randomUUID(),
    },
    authConfig.refreshToken,
  );
  const { exp } = jwt.decode(token);
  return { token, expiresAt: new Date(exp * 1000) };
};

export const verifyAccessToken = (token) =>
  verify(token, authConfig.accessToken.secret, TOKEN_TYPES.ACCESS);

export const verifyRefreshToken = (token) =>
  verify(token, authConfig.refreshToken.secret, TOKEN_TYPES.REFRESH);

// Stored refresh tokens and one-time tokens are high-entropy, so a fast
// SHA-256 hash is sufficient (bcrypt is only needed for low-entropy passwords).
export const hashToken = (value) =>
  crypto.createHash("sha256").update(String(value)).digest("hex");

export const generateSecureToken = (bytes = 32) =>
  crypto.randomBytes(bytes).toString("hex");


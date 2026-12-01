const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const toList = (value, fallback) =>
  value
    ? value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : fallback;

const isProduction = process.env.NODE_ENV === "production";

// Values a login may require before credentials are issued.
export const VERIFICATION_POLICIES = Object.freeze([
  "none",
  "email",
]);

const loginVerificationPolicy = VERIFICATION_POLICIES.includes(
  process.env.AUTH_LOGIN_VERIFICATION_POLICY,
)
  ? process.env.AUTH_LOGIN_VERIFICATION_POLICY
  : "none";

const authConfig = Object.freeze({
  isProduction,
  // Development-only convenience: one-time tokens are echoed in API responses
  // while no email provider is connected. Never enabled in production.
  exposeDevTokens: process.env.NODE_ENV === "development",

  accessToken: Object.freeze({
    secret: process.env.ACCESS_TOKEN_SECRET,
    expiry: process.env.ACCESS_TOKEN_EXPIRY || "15m",
  }),
  refreshToken: Object.freeze({
    secret: process.env.REFRESH_TOKEN_SECRET,
    expiry: process.env.REFRESH_TOKEN_EXPIRY || "7d",
  }),
  jwtIssuer: process.env.JWT_ISSUER || "donation-api",

  bcryptSaltRounds: toInt(process.env.BCRYPT_SALT_ROUNDS, 12),

  cookie: Object.freeze({
    refreshTokenName: "refreshToken",
    path: "/api/v1/auth",
    secure: process.env.COOKIE_SECURE
      ? process.env.COOKIE_SECURE === "true"
      : isProduction,
    sameSite: process.env.COOKIE_SAME_SITE || "strict",
    domain: process.env.COOKIE_DOMAIN || undefined,
  }),

  corsOrigins: toList(process.env.CORS_ORIGINS, [
    "http://localhost:5173",
    "http://localhost:5174",
  ]),
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",

  loginVerificationPolicy,

  passwordResetTokenTtlMinutes: toInt(
    process.env.PASSWORD_RESET_TOKEN_TTL_MINUTES,
    15,
  ),
  emailVerificationTokenTtlMinutes: toInt(
    process.env.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES,
    24 * 60,
  ),
  verificationResendCooldownSeconds: toInt(
    process.env.VERIFICATION_RESEND_COOLDOWN_SECONDS,
    60,
  ),
});

// Fail fast at startup instead of signing tokens with an undefined secret.
export const assertAuthConfig = () => {
  const problems = [];
  const { accessToken, refreshToken } = authConfig;

  if (!accessToken.secret || accessToken.secret.length < 32) {
    problems.push("ACCESS_TOKEN_SECRET must be set (32+ characters).");
  }
  if (!refreshToken.secret || refreshToken.secret.length < 32) {
    problems.push("REFRESH_TOKEN_SECRET must be set (32+ characters).");
  }
  if (accessToken.secret && accessToken.secret === refreshToken.secret) {
    problems.push("ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must differ.");
  }
  if (authConfig.cookie.sameSite === "none" && !authConfig.cookie.secure) {
    problems.push("COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.");
  }

  if (problems.length) {
    throw new Error(`Invalid auth configuration:\n- ${problems.join("\n- ")}`);
  }
};

export default authConfig;

import authConfig from "../config/auth.config.js";
import asyncHandler from "../middlewares/asyncHandler.middleware.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as authService from "../services/auth.service.js";
import * as verificationService from "../services/verification.service.js";

const { cookie } = authConfig;

const baseCookieOptions = () => ({
  httpOnly: true,
  secure: cookie.secure,
  sameSite: cookie.sameSite,
  path: cookie.path,
  domain: cookie.domain,
});

const setRefreshCookie = (res, token, expiresAt) =>
  res.cookie(cookie.refreshTokenName, token, {
    ...baseCookieOptions(),
    expires: expiresAt,
  });

const clearRefreshCookie = (res) =>
  res.clearCookie(cookie.refreshTokenName, baseCookieOptions());

const readRefreshCookie = (req) => req.cookies?.[cookie.refreshTokenName];

const requestMeta = (req) => ({
  userAgent: req.get("user-agent"),
  ipAddress: req.ip,
});

const authData = ({ user, accessToken }) => ({
  user: user.toSafeObject(),
  accessToken,
  tokenType: "Bearer",
  accessTokenExpiresIn: authConfig.accessToken.expiry,
});

// Development only (see authConfig.exposeDevTokens): one-time tokens are
// echoed so flows can be tested before an email provider is connected.
const withDebug = (data, debugToken) =>
  debugToken ? { ...data, debug: { token: debugToken } } : data;

export const register = asyncHandler(async (req, res) => {
  const user = await authService.registerDonor(req.body);

  // Verification is best-effort: a delivery failure must not undo a
  // successful registration (the user can request a new link).
  let verification = { sent: false };
  try {
    verification = await verificationService.sendEmailVerification(user);
  } catch (error) {
    console.error(`[auth] verification email not sent: ${error.name}`);
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: "Registration successful",
    data: withDebug(
      {
        user: user.toSafeObject(),
        verification: {
          emailVerificationSent: verification.sent,
          loginRequires: authConfig.loginVerificationPolicy,
        },
      },
      verification.debugToken,
    ),
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, requestMeta(req));
  setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
  return sendSuccess(res, { message: "Login successful", data: authData(result) });
});

export const refreshToken = asyncHandler(async (req, res) => {
  try {
    const result = await authService.refreshSession(readRefreshCookie(req));
    setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
    return sendSuccess(res, {
      message: "Token refreshed successfully",
      data: authData(result),
    });
  } catch (error) {
    clearRefreshCookie(res);
    throw error;
  }
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(readRefreshCookie(req));
  clearRefreshCookie(res);
  return sendSuccess(res, { message: "Logged out successfully" });
});

export const getCurrentUser = (req, res) =>
  sendSuccess(res, {
    message: "User profile fetched successfully",
    data: { user: req.user },
  });

export const forgotPassword = asyncHandler(async (req, res) => {
  const { debugToken } = await authService.forgotPassword(req.body);
  return sendSuccess(res, {
    message:
      "If an account exists for these details, a password reset link has been sent to the registered email.",
    data: withDebug(undefined, debugToken),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body);
  clearRefreshCookie(res);
  return sendSuccess(res, {
    message: "Password has been reset successfully. Please log in again.",
  });
});

export const requestEmailVerification = asyncHandler(async (req, res) => {
  const { debugToken } = await verificationService.requestEmailVerification(req.body);
  return sendSuccess(res, {
    message:
      "If this email belongs to an unverified account, a verification link has been sent.",
    data: withDebug(undefined, debugToken),
  });
});

export const confirmEmailVerification = asyncHandler(async (req, res) => {
  const user = await verificationService.confirmEmailVerification(req.body);
  return sendSuccess(res, {
    message: "Email verified successfully",
    data: { user: user.toSafeObject() },
  });
});


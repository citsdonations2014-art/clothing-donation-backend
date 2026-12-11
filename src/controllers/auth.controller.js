import authConfig from "../config/auth.config.js";
import asyncHandler from "../middlewares/asyncHandler.middleware.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as authService from "../services/auth.service.js";

const { cookie } = authConfig;

const baseCookieOptions = (path) => ({
  httpOnly: true,
  secure: cookie.secure,
  sameSite: cookie.sameSite,
  path,
  domain: cookie.domain,
});

const setTokenCookie = (res, name, path, token, expiresAt) =>
  res.cookie(name, token, {
    ...baseCookieOptions(path),
    expires: expiresAt,
  });

const clearTokenCookie = (res, name, path) =>
  res.clearCookie(name, baseCookieOptions(path));

const setAuthCookies = (res, result) => {
  setTokenCookie(
    res,
    cookie.accessTokenName,
    cookie.accessTokenPath,
    result.accessToken,
    result.accessTokenExpiresAt,
  );
  setTokenCookie(
    res,
    cookie.refreshTokenName,
    cookie.refreshTokenPath,
    result.refreshToken,
    result.refreshTokenExpiresAt,
  );
};

const clearAuthCookies = (res) => {
  clearTokenCookie(res, cookie.accessTokenName, cookie.accessTokenPath);
  clearTokenCookie(res, cookie.refreshTokenName, cookie.refreshTokenPath);
};

const readRefreshCookie = (req) => req.cookies?.[cookie.refreshTokenName];

const requestMeta = (req) => ({
  userAgent: req.get("user-agent"),
  ipAddress: req.ip,
});

const authData = ({ user }) => ({ user: user.toSafeObject() });

// Development only (see authConfig.exposeDevTokens): one-time tokens are
// echoed so flows can be tested before an email provider is connected.
const withDebug = (data, debugToken) =>
  debugToken ? { ...data, debug: { token: debugToken } } : data;

export const register = asyncHandler(async (req, res) => {
  const user = await authService.registerDonor(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: "Registration successful",
    data: { user: user.toSafeObject() },
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, requestMeta(req));
  setAuthCookies(res, result);
  return sendSuccess(res, {
    message: "Login successful",
    data: authData(result),
  });
});

export const refreshToken = asyncHandler(async (req, res) => {
  try {
    const result = await authService.refreshSession(readRefreshCookie(req));
    setAuthCookies(res, result);
    return sendSuccess(res, {
      message: "Token refreshed successfully",
      data: authData(result),
    });
  } catch (error) {
    clearAuthCookies(res);
    throw error;
  }
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(readRefreshCookie(req));
  clearAuthCookies(res);
  return sendSuccess(res, { message: "Logged out successfully" });
});

export const getCurrentUser = (req, res) =>
  sendSuccess(res, {
    message: "User profile fetched successfully",
    data: { user: req.user },
  });

export const updateCurrentUser = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.auth.userId, req.body);
  return sendSuccess(res, {
    message: "Profile updated successfully.",
    data: { user: user.toSafeObject() },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.auth.userId, req.body);
  clearAuthCookies(res);
  return sendSuccess(res, {
    message: "Password updated successfully. Please sign in again.",
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { debugToken } = await authService.forgotPassword(req.body);
  return sendSuccess(res, {
    message:
      "A password reset link has been sent to your registered email address.",
    data: withDebug(undefined, debugToken),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body);
  clearAuthCookies(res);
  return sendSuccess(res, {
    message: "Password has been reset successfully. Please log in again.",
  });
});


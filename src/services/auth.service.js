import mongoose from "mongoose";
import authConfig from "../config/auth.config.js";
import { ROLES } from "../constants/roles.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";
import User from "../models/User.model.js";
import AuthSession from "../models/AuthSession.model.js";
import { AUTH_TOKEN_PURPOSES } from "../models/AuthToken.model.js";
import ApiError from "../utils/ApiError.js";
import {
  hashPassword,
  simulatePasswordCheck,
  verifyPassword,
} from "../utils/password.js";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/token.js";
import { assertEmailDeliveryAvailable, sendEmail } from "./delivery.service.js";
import {
  consumeLinkToken,
  isInCooldown,
  issueOneTimeToken,
} from "./verification.service.js";

const invalidCredentials = () =>
  new ApiError(401, ERROR_MESSAGES.invalidCredentials, {
    errorCode: ERROR_CODES.INVALID_CREDENTIALS,
  });

const sessionRevoked = () =>
  new ApiError(401, ERROR_MESSAGES.sessionRevoked, {
    errorCode: ERROR_CODES.SESSION_REVOKED,
  });

export const accountInactive = () =>
  new ApiError(403, ERROR_MESSAGES.accountInactive, {
    errorCode: ERROR_CODES.ACCOUNT_INACTIVE,
  });

const identifierFilter = ({ type, value }) =>
  type === "email" ? { email: value } : { mobileNumber: value };

const duplicateAccountError = (fields) => {
  const labels = { email: "email", mobileNumber: "mobile number" };
  return new ApiError(409, "An account with these details already exists.", {
    errorCode: ERROR_CODES.DUPLICATE_KEY,
    errors: fields.map((field) => ({
      field,
      message: `An account with this ${labels[field] ?? field} already exists.`,
    })),
  });
};

export const registerDonor = async ({
  fullName,
  email,
  mobileNumber,
  password,
}) => {
  const existing = await User.find({ $or: [{ email }, { mobileNumber }] })
    .select("email mobileNumber")
    .lean();
  if (existing.length) {
    const fields = [];
    if (existing.some((u) => u.email === email)) fields.push("email");
    if (existing.some((u) => u.mobileNumber === mobileNumber)) {
      fields.push("mobileNumber");
    }
    throw duplicateAccountError(fields);
  }

  try {
    return await User.create({
      fullName,
      email,
      mobileNumber,
      password: await hashPassword(password),
      role: ROLES.DONOR,
      isEmailVerified: false,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw duplicateAccountError(
        Object.keys(error.keyPattern ?? { email: 1 }),
      );
    }
    throw error;
  }
};

const isVerifiedForLogin = (user) => {
  switch (authConfig.loginVerificationPolicy) {
    case "email":
      return user.isEmailVerified;
    default:
      return true;
  }
};

const createSession = async (user, meta = {}) => {
  const sessionId = new mongoose.Types.ObjectId();
  const refresh = signRefreshToken({ userId: user._id, sessionId });

  await AuthSession.create({
    _id: sessionId,
    user: user._id,
    refreshTokenHash: hashToken(refresh.token),
    expiresAt: refresh.expiresAt,
    userAgent: meta.userAgent?.slice(0, 256),
    ipAddress: meta.ipAddress?.slice(0, 64),
  });

  return {
    accessToken: signAccessToken({ userId: user._id, sessionId }),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
  };
};

export const revokeAllSessions = (userId, reason) =>
  AuthSession.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );

export const login = async ({ identifier, password }, meta) => {
  const user = await User.findOne(identifierFilter(identifier)).select(
    "+password",
  );
  if (!user || user.isDeleted) {
    await simulatePasswordCheck(password);
    throw invalidCredentials();
  }
  if (!(await verifyPassword(password, user.password))) {
    throw invalidCredentials();
  }

  if (!user.isActive) throw accountInactive();
  if (!isVerifiedForLogin(user)) {
    throw new ApiError(403, ERROR_MESSAGES.accountNotVerified, {
      errorCode: ERROR_CODES.ACCOUNT_NOT_VERIFIED,
      details: { policy: authConfig.loginVerificationPolicy },
    });
  }

  const tokens = await createSession(user, meta);
  user.lastLoginAt = new Date();
  await User.updateOne(
    { _id: user._id },
    { $set: { lastLoginAt: user.lastLoginAt } },
  );

  return { user, ...tokens };
};

export const refreshSession = async (rawRefreshToken) => {
  if (!rawRefreshToken) throw new ApiError(401, ERROR_MESSAGES.unauthorized);
  const payload = verifyRefreshToken(rawRefreshToken);
  const now = new Date();
  const next = signRefreshToken({
    userId: payload.sub,
    sessionId: payload.sid,
  });

  const session = await AuthSession.findOneAndUpdate(
    {
      _id: payload.sid,
      user: payload.sub,
      refreshTokenHash: hashToken(rawRefreshToken),
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        refreshTokenHash: hashToken(next.token),
        expiresAt: next.expiresAt,
        lastUsedAt: now,
      },
    },
    { returnDocument: "after" },
  );

  if (!session) {
    await AuthSession.updateOne(
      { _id: payload.sid, user: payload.sub, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: "token_reuse" } },
    );
    throw sessionRevoked();
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.canAuthenticate()) {
    await AuthSession.updateOne(
      { _id: session._id },
      { $set: { revokedAt: now, revokedReason: "admin" } },
    );
    if (user && !user.isDeleted) throw accountInactive();
    throw sessionRevoked();
  }

  return {
    user,
    accessToken: signAccessToken({ userId: user._id, sessionId: session._id }),
    refreshToken: next.token,
    refreshTokenExpiresAt: next.expiresAt,
  };
};

export const logout = async (rawRefreshToken) => {
  if (!rawRefreshToken) return;
  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    return;
  }
  await AuthSession.updateOne(
    {
      _id: payload.sid,
      user: payload.sub,
      refreshTokenHash: hashToken(rawRefreshToken),
      revokedAt: null,
    },
    { $set: { revokedAt: new Date(), revokedReason: "logout" } },
  );
};

export const forgotPassword = async ({ identifier }) => {
  assertEmailDeliveryAvailable();

  const user = await User.findOne(identifierFilter(identifier));
  if (!user || !user.canAuthenticate() || !user.email) return {};

  const purpose = AUTH_TOKEN_PURPOSES.PASSWORD_RESET;
  if (await isInCooldown(user._id, purpose)) return {};

  const token = await issueOneTimeToken({
    userId: user._id,
    purpose,
    ttlMinutes: authConfig.passwordResetTokenTtlMinutes,
  });
  const link = `${authConfig.clientUrl}/reset-password?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: "Reset your password",
    text: `Reset your password using this link: ${link}\nIt expires in ${authConfig.passwordResetTokenTtlMinutes} minutes. If you did not request this, you can ignore this email.`,
  });

  return authConfig.exposeDevTokens ? { debugToken: token } : {};
};

export const resetPassword = async ({ token, password }) => {
  const invalid = () =>
    new ApiError(400, ERROR_MESSAGES.invalidResetToken, {
      errorCode: ERROR_CODES.INVALID_RESET_TOKEN,
    });

  const record = await consumeLinkToken(
    token,
    AUTH_TOKEN_PURPOSES.PASSWORD_RESET,
  );
  if (!record) throw invalid();

  const user = await User.findById(record.user);
  if (!user || user.isDeleted) throw invalid();

  user.password = await hashPassword(password);
  user.passwordChangedAt = new Date();
  user.isEmailVerified = true;
  await user.save();

  await revokeAllSessions(user._id, "password_reset");
};

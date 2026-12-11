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
import { assertEmailDeliveryAvailable, sendEmail } from "./mail.service.js";
import resetPasswordTemplate from "./templates/resetPasswordTemplate.js";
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

const createAccount = async ({
  fullName,
  email,
  mobileNumber,
  password,
  role,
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
      role,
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

export const registerDonor = (account) =>
  createAccount({ ...account, role: ROLES.DONOR });

export const createAdmin = (account) =>
  createAccount({ ...account, role: ROLES.ADMIN });

export const createPickupStaff = (account) =>
  createAccount({ ...account, role: ROLES.PICKUP_STAFF });

export const updateProfile = async (userId, updates) => {
  try {
    const user = await User.findOneAndUpdate(
      { _id: userId, isActive: true, isDeleted: false },
      { $set: updates },
      { returnDocument: "after", runValidators: true },
    );
    if (!user) throw accountInactive();
    return user;
  } catch (error) {
    if (error?.code === 11000) throw duplicateAccountError(["mobileNumber"]);
    throw error;
  }
};

export const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select("+password");
  if (!user?.canAuthenticate()) throw accountInactive();

  if (!(await verifyPassword(currentPassword, user.password))) {
    throw new ApiError(422, ERROR_MESSAGES.validation, {
      errors: [
        { field: "currentPassword", message: "Current password is incorrect." },
      ],
    });
  }

  const password = await hashPassword(newPassword);
  // Commit the new hash and invalidate existing sessions in the same write.
  const { matchedCount } = await User.updateOne(
    {
      _id: userId,
      password: user.password,
      isActive: { $ne: false },
      isDeleted: { $ne: true },
    },
    {
      $set: { password, passwordChangedAt: new Date() },
      $inc: { sessionVersion: 1 },
    },
  );
  if (!matchedCount) {
    throw new ApiError(409, "Your account changed. Please sign in again.");
  }
};

const createSession = async (user, meta = {}) => {
  const sessionId = new mongoose.Types.ObjectId();
  const refresh = signRefreshToken({ userId: user._id, sessionId });

  await AuthSession.create({
    _id: sessionId,
    user: user._id,
    refreshTokenHash: hashToken(refresh.token),
    sessionVersion: user.sessionVersion,
    expiresAt: refresh.expiresAt,
    userAgent: meta.userAgent?.slice(0, 256),
    ipAddress: meta.ipAddress?.slice(0, 64),
  });

  const access = signAccessToken({ userId: user._id, sessionId });

  return {
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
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
  if (session.sessionVersion !== user.sessionVersion) throw sessionRevoked();

  const access = signAccessToken({ userId: user._id, sessionId: session._id });

  return {
    user,
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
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
  const { html, text } = resetPasswordTemplate({
    resetLink: link,
    expiryMinutes: authConfig.passwordResetTokenTtlMinutes,
  });
  await sendEmail({
    to: user.email,
    subject: "Reset your password",
    text,
    html,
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
  await user.save();

  await revokeAllSessions(user._id, "password_reset");
};

import authConfig from "../config/auth.config.js";
import AuthToken, { AUTH_TOKEN_PURPOSES } from "../models/AuthToken.model.js";
import User from "../models/User.model.js";
import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";
import { generateSecureToken, hashToken } from "../utils/token.js";
import {
  assertEmailDeliveryAvailable,
  isEmailDeliveryAvailable,
  sendEmail,
} from "./delivery.service.js";

const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60_000);
const debugPayload = (token) =>
  authConfig.exposeDevTokens && token ? { debugToken: token } : {};

const isInCooldown = async (userId, purpose) => {
  const since = new Date(
    Date.now() - authConfig.verificationResendCooldownSeconds * 1000,
  );
  return Boolean(
    await AuthToken.exists({
      user: userId,
      purpose,
      createdAt: { $gt: since },
    }),
  );
};

export const issueOneTimeToken = async ({ userId, purpose, ttlMinutes }) => {
  const raw = generateSecureToken();
  await AuthToken.deleteMany({ user: userId, purpose, usedAt: null });
  await AuthToken.create({
    user: userId,
    purpose,
    tokenHash: hashToken(raw),
    expiresAt: minutesFromNow(ttlMinutes),
  });
  return raw;
};

export const consumeLinkToken = (rawToken, purpose) =>
  AuthToken.findOneAndUpdate(
    {
      tokenHash: hashToken(rawToken),
      purpose,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { returnDocument: "after" },
  );

const invalidCode = () =>
  new ApiError(400, ERROR_MESSAGES.invalidVerificationCode, {
    errorCode: ERROR_CODES.INVALID_VERIFICATION_CODE,
  });

const canReceiveVerification = (user) =>
  user && !user.isDeleted && user.isActive;

/** Sends a verification link to a user. Used after registration and on resend. */
export const sendEmailVerification = async (user) => {
  if (!isEmailDeliveryAvailable() || !user.email || user.isEmailVerified) {
    return { sent: false };
  }
  const purpose = AUTH_TOKEN_PURPOSES.EMAIL_VERIFICATION;
  if (await isInCooldown(user._id, purpose)) return { sent: false };

  const token = await issueOneTimeToken({
    userId: user._id,
    purpose,
    ttlMinutes: authConfig.emailVerificationTokenTtlMinutes,
  });
  const link = `${authConfig.clientUrl}/verify-email?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: "Verify your email address",
    text: `Verify your email by opening this link: ${link}\nIt expires in ${authConfig.emailVerificationTokenTtlMinutes} minutes.`,
  });
  return { sent: true, ...debugPayload(token) };
};

/** Public resend endpoint. Always returns the same shape (no enumeration). */
export const requestEmailVerification = async ({ email }) => {
  assertEmailDeliveryAvailable();
  const user = await User.findOne({ email });
  if (!canReceiveVerification(user)) return {};
  const { sent, ...debug } = await sendEmailVerification(user);
  return sent ? debug : {};
};

export const confirmEmailVerification = async ({ token }) => {
  const record = await consumeLinkToken(
    token,
    AUTH_TOKEN_PURPOSES.EMAIL_VERIFICATION,
  );
  if (!record) throw invalidCode();

  const user = await User.findOneAndUpdate(
    { _id: record.user, isDeleted: false },
    { $set: { isEmailVerified: true } },
    { returnDocument: "after" },
  );
  if (!user) throw invalidCode();
  return user;
};

export { isInCooldown };

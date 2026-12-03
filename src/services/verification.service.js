import authConfig from "../config/auth.config.js";
import AuthToken, { AUTH_TOKEN_PURPOSES } from "../models/AuthToken.model.js";
import { generateSecureToken, hashToken } from "../utils/token.js";

const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60_000);

const isInCooldown = async (userId, purpose) => {
  const since = new Date(
    Date.now() - authConfig.passwordResetCooldownSeconds * 1000,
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

export { isInCooldown };

import crypto from "node:crypto";
import bcrypt from "bcrypt";
import authConfig from "../config/auth.config.js";

// bcrypt silently ignores input beyond 72 bytes. Passwords may be up to 128
// characters (and multi-byte), so they are pre-hashed to a fixed 44-char
// base64 SHA-256 digest first. Base64 avoids NUL bytes that would truncate.
const prehash = (password) =>
  crypto.createHash("sha256").update(password, "utf8").digest("base64");

export const hashPassword = (password) =>
  bcrypt.hash(prehash(password), authConfig.bcryptSaltRounds);

export const verifyPassword = (password, passwordHash) =>
  bcrypt.compare(prehash(password), passwordHash);

let dummyHashPromise;

/**
 * Runs a bcrypt comparison against a throwaway hash so a login for an unknown
 * account takes about as long as one with a wrong password. That keeps the
 * response time from revealing whether an account exists.
 */
export const simulatePasswordCheck = async (password) => {
  dummyHashPromise ??= hashPassword(crypto.randomBytes(32).toString("hex"));
  await verifyPassword(String(password), await dummyHashPromise);
  return false;
};

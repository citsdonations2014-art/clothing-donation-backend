import crypto from "node:crypto";
import bcrypt from "bcrypt";
import authConfig from "../config/auth.config.js";


const prehash = (password) =>
  crypto.createHash("sha256").update(password, "utf8").digest("base64");

export const hashPassword = (password) =>
  bcrypt.hash(prehash(password), authConfig.bcryptSaltRounds);

export const verifyPassword = (password, passwordHash) =>
  bcrypt.compare(prehash(password), passwordHash);

let dummyHashPromise;


export const simulatePasswordCheck = async (password) => {
  dummyHashPromise ??= hashPassword(crypto.randomBytes(32).toString("hex"));
  await verifyPassword(String(password), await dummyHashPromise);
  return false;
};

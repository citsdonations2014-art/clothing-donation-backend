import {
  EMAIL_REGEX,
  INDIAN_MOBILE_REGEX,
  collapseWhitespace,
  isEmailLike,
  normalizeEmail,
  normalizeMobileNumber,
} from "../utils/normalize.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

/*
 * Each validator takes the raw request body and returns { value, errors }.
 * `value` contains ONLY the whitelisted, normalized fields, so controllers and
 * services never see unexpected keys (mass-assignment protection) or
 * non-string values such as {"$gt": ""} (NoSQL operator injection).
 */

const FULL_NAME_REGEX = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
const RESET_TOKEN_REGEX = /^[a-f0-9]{64}$/;

const createContext = (body, allowedFields) => {
  const errors = [];
  const source = body ?? {};
  for (const key of Object.keys(source)) {
    if (!allowedFields.includes(key)) {
      errors.push({ field: key, message: `${key} is not allowed.` });
    }
  }
  return { source, errors };
};

const readString = (ctx, field, { label = field, trim = true } = {}) => {
  const raw = ctx.source[field];
  if (raw === undefined || raw === null || raw === "") {
    ctx.errors.push({ field, message: `${label} is required.` });
    return undefined;
  }
  if (typeof raw !== "string") {
    ctx.errors.push({ field, message: `${label} must be a string.` });
    return undefined;
  }
  const value = trim ? raw.trim() : raw;
  if (!value) {
    ctx.errors.push({ field, message: `${label} is required.` });
    return undefined;
  }
  return value;
};

const checkPasswordStrength = (ctx, field, password) => {
  if (password === undefined) return;
  const problems = [];
  if (password.length < 8) problems.push("at least 8 characters");
  if (password.length > 128) problems.push("at most 128 characters");
  if (!/[a-z]/.test(password)) problems.push("a lowercase letter");
  if (!/[A-Z]/.test(password)) problems.push("an uppercase letter");
  if (!/\d/.test(password)) problems.push("a number");
  if (!/[^A-Za-z0-9]/.test(password)) problems.push("a special character");
  if (problems.length) {
    ctx.errors.push({
      field,
      message: `Password must contain ${problems.join(", ")}.`,
    });
  }
};

const readNewPassword = (ctx, field = "password") => {
  // Passwords are not trimmed: spaces are legitimate password characters.
  const password = readString(ctx, field, { trim: false });
  const confirmPassword = readString(ctx, "confirmPassword", {
    label: "Confirm password",
    trim: false,
  });
  checkPasswordStrength(ctx, field, password);
  if (password && confirmPassword && password !== confirmPassword) {
    ctx.errors.push({
      field: "confirmPassword",
      message: "Passwords do not match.",
    });
  }
  return password;
};

const readEmail = (ctx, field = "email") => {
  const raw = readString(ctx, field, { label: "Email" });
  if (raw === undefined) return undefined;
  const email = normalizeEmail(raw);
  if (email.length > 254 || !EMAIL_REGEX.test(email)) {
    ctx.errors.push({ field, message: "Enter a valid email address." });
    return undefined;
  }
  return email;
};

const readMobileNumber = (ctx, field = "mobileNumber") => {
  const raw = readString(ctx, field, { label: "Mobile number" });
  if (raw === undefined) return undefined;
  const mobileNumber = normalizeMobileNumber(raw);
  if (!INDIAN_MOBILE_REGEX.test(mobileNumber)) {
    ctx.errors.push({
      field,
      message: "Enter a valid 10-digit Indian mobile number.",
    });
    return undefined;
  }
  return mobileNumber;
};

/** Returns { type: "email" | "mobile", value } for a login/recovery identifier. */
const readIdentifier = (ctx) => {
  const raw = readString(ctx, "identifier", { label: "Email or mobile number" });
  if (raw === undefined) return undefined;
  if (raw.length > 254) {
    ctx.errors.push({
      field: "identifier",
      message: "Enter a valid email address or mobile number.",
    });
    return undefined;
  }

  if (isEmailLike(raw)) {
    const email = normalizeEmail(raw);
    if (EMAIL_REGEX.test(email)) return { type: "email", value: email };
  } else {
    const mobileNumber = normalizeMobileNumber(raw);
    if (INDIAN_MOBILE_REGEX.test(mobileNumber)) {
      return { type: "mobile", value: mobileNumber };
    }
  }

  ctx.errors.push({
    field: "identifier",
    message: "Enter a valid email address or mobile number.",
  });
  return undefined;
};

const result = (ctx, value, metadata = {}) => ({
  value,
  errors: ctx.errors,
  ...metadata,
});

const readFullName = (ctx) => {
  let fullName = readString(ctx, "fullName", { label: "Full name" });
  if (fullName !== undefined) {
    fullName = collapseWhitespace(fullName);
    if (fullName.length < 2 || fullName.length > 100) {
      ctx.errors.push({
        field: "fullName",
        message: "Full name must be between 2 and 100 characters.",
      });
    } else if (!FULL_NAME_REGEX.test(fullName)) {
      ctx.errors.push({
        field: "fullName",
        message: "Full name may only contain letters, spaces, . ' and -.",
      });
    }
  }
  return fullName;
};

export const registerValidator = (body) => {
  const ctx = createContext(body, [
    "fullName",
    "email",
    "mobileNumber",
    "password",
    "confirmPassword",
  ]);

  const fullName = readFullName(ctx);
  const email = readEmail(ctx);
  const mobileNumber = readMobileNumber(ctx);
  const password = readNewPassword(ctx);

  return result(ctx, { fullName, email, mobileNumber, password });
};

export const updateProfileValidator = (body) => {
  const ctx = createContext(body, ["fullName", "mobileNumber"]);
  const updates = {};

  if (Object.hasOwn(ctx.source, "fullName")) {
    updates.fullName = readFullName(ctx);
  }
  if (Object.hasOwn(ctx.source, "mobileNumber")) {
    updates.mobileNumber = readMobileNumber(ctx);
  }
  if (!Object.keys(updates).length && !ctx.errors.length) {
    ctx.errors.push({ field: "profile", message: "Provide a full name or mobile number." });
  }

  return result(ctx, updates);
};

export const loginValidator = (body) => {
  const ctx = createContext(body, ["identifier", "password"]);
  const identifier = readIdentifier(ctx);
  // No strength checks at login: the policy may change over time.
  const password = readString(ctx, "password", { trim: false });
  if (password && password.length > 128) {
    ctx.errors.push({ field: "password", message: "Password is too long." });
  }
  return result(ctx, { identifier, password });
};

export const changePasswordValidator = (body) => {
  const ctx = createContext(body, [
    "currentPassword",
    "newPassword",
    "confirmPassword",
  ]);
  const currentPassword = readString(ctx, "currentPassword", {
    label: "Current password",
    trim: false,
  });
  if (currentPassword && currentPassword.length > 128) {
    ctx.errors.push({
      field: "currentPassword",
      message: "Current password is too long.",
    });
  }
  const newPassword = readNewPassword(ctx, "newPassword");
  return result(ctx, { currentPassword, newPassword });
};

export const forgotPasswordValidator = (body) => {
  const ctx = createContext(body, ["identifier"]);
  return result(ctx, { identifier: readIdentifier(ctx) });
};

export const resetPasswordValidator = (body) => {
  const ctx = createContext(body, ["token", "password", "confirmPassword"]);
  const rawToken = ctx.source.token;
  const tokenMissing =
    rawToken === undefined ||
    rawToken === null ||
    rawToken === "" ||
    (typeof rawToken === "string" && !rawToken.trim());
  const token = readString(ctx, "token", { label: "Reset token" });
  if (token && !RESET_TOKEN_REGEX.test(token)) {
    ctx.errors.push({ field: "token", message: "Reset token is invalid." });
  }
  const password = readNewPassword(ctx);
  return result(
    ctx,
    { token, password },
    tokenMissing
      ? {
          statusCode: 400,
          errorCode: ERROR_CODES.INVALID_RESET_TOKEN,
          message: ERROR_MESSAGES.invalidResetToken,
        }
      : undefined,
  );
};



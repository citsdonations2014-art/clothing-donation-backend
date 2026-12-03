// Pragmatic email check: one "@", no spaces, a dot in the domain, sane length.
export const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,63}$/;

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;

export const normalizeMobileNumber = (value) => {
  if (typeof value !== "string") return value;
  let digits = value.trim().replace(/[\s()-]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith("91"))
    digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0"))
    digits = digits.slice(1);
  return digits;
};

export const collapseWhitespace = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value;

export const isEmailLike = (value) =>
  typeof value === "string" && value.includes("@");

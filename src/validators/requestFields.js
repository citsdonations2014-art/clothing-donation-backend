import { collapseWhitespace } from "../utils/normalize.js";
import { isCalendarDate } from "../utils/pickupDate.js";

export const fields = (source, allowed) => ({
  source,
  errors: Object.keys(source)
    .filter((field) => !allowed.includes(field))
    .map((field) => ({ field, message: "This field is not allowed." })),
});

export const fieldError = (context, field, message) => {
  context.errors.push({ field, message });
};

export const readText = (context, field, options = {}) => {
  const { required = false, max = 255, normalize = collapseWhitespace, pattern } = options;
  const raw = context.source[field];
  if (raw === undefined) {
    if (required) fieldError(context, field, "This field is required.");
    return undefined;
  }

  if (typeof raw !== "string" || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw)) {
    fieldError(context, field, "Enter a valid text value.");
    return undefined;
  }

  const value = normalize(raw);
  if (!value || value.length > max || (pattern && !pattern.test(value))) {
    fieldError(context, field, options.message ?? `Enter between 1 and ${max} characters.`);
    return undefined;
  }
  return value;
};

export const readChoice = (context, field, allowed, { required = false } = {}) => {
  const value = context.source[field];
  if (value === undefined && !required) return undefined;
  if (!allowed.includes(value)) {
    fieldError(context, field, `Choose one of ${allowed.join(", ")}.`);
    return undefined;
  }
  return value;
};

export const readDate = (context, field, { required = false } = {}) => {
  const value = context.source[field];
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string" || !isCalendarDate(value)) {
    fieldError(context, field, "Enter a valid date in YYYY-MM-DD format.");
    return undefined;
  }
  return value;
};

export const readId = (context, field, { required = false } = {}) =>
  readText(context, field, {
    required,
    max: 24,
    pattern: /^[a-f0-9]{24}$/i,
    normalize: (value) => value.trim().toLowerCase(),
    message: "Enter a valid ID.",
  });

export const readAmount = (context, field, { integer = false, required = false } = {}) => {
  const value = context.source[field];
  if (value === undefined && !required) return undefined;
  if (!Number.isFinite(value) || value <= 0 || (integer && !Number.isSafeInteger(value))) {
    fieldError(context, field, integer ? "Enter a positive whole number." : "Enter a positive number.");
    return undefined;
  }
  return value;
};

export const readArray = (context, field, { required = false, max, normalizeItem }) => {
  const raw = context.source[field];
  if (raw === undefined && !required) return undefined;
  if (!Array.isArray(raw) || raw.length > max || (required && raw.length === 0)) {
    fieldError(context, field, `Enter ${required ? "between 1 and" : "at most"} ${max} values.`);
    return undefined;
  }

  const values = raw.map(normalizeItem);
  if (values.some((value) => value === undefined)) {
    fieldError(context, field, "One or more values are invalid.");
    return undefined;
  }
  return values;
};

const queryInteger = (context, field, fallback, max) => {
  const raw = context.source[field];
  if (raw === undefined) return fallback;
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw) || Number(raw) > max) {
    fieldError(context, field, `Enter a whole number from 1 to ${max}.`);
    return fallback;
  }
  return Number(raw);
};

export const readPagination = (context) => ({
  page: queryInteger(context, "page", 1, 10000),
  limit: queryInteger(context, "limit", 20, 100),
});

export const paginationValidator = (source) => {
  const context = fields(source, ["page", "limit"]);
  return { value: readPagination(context), errors: context.errors };
};

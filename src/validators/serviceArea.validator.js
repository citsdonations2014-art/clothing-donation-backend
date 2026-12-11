import { PIN_CODE_REGEX } from "../constants/donations.js";
import { collapseWhitespace } from "../utils/normalize.js";
import { fieldError, fields, readArray, readId, readPagination, readText } from "./requestFields.js";

const areaFields = ["city", "enabled", "localities", "pinCodes"];

const readEnabled = (context, allowed) => {
  const value = context.source.enabled;
  if (value === undefined) return undefined;
  if (!allowed.includes(value)) {
    fieldError(context, "enabled", "Use true or false.");
    return undefined;
  }
  return value === true || value === "true";
};

const areaValidator = (source, required) => {
  const context = fields(source, areaFields);
  if (!required && Object.keys(source).length === 0) {
    fieldError(context, "city", "Provide at least one change to the service area.");
  }
  const city = readText(context, "city", { required, max: 100 });
  const enabled = readEnabled(context, [true, false]);
  const localities = readArray(context, "localities", {
    max: 250,
    normalizeItem: (raw) => {
      const value = typeof raw === "string" ? collapseWhitespace(raw) : "";
      return value && value.length <= 100 && !/\p{Cc}/u.test(value) ? value : undefined;
    },
  });
  const pinCodes = readArray(context, "pinCodes", {
    max: 250,
    normalizeItem: (raw) => typeof raw === "string" && PIN_CODE_REGEX.test(raw.trim()) ? raw.trim() : undefined,
  });
  if (localities && new Set(localities.map((name) => name.toLowerCase())).size !== localities.length) {
    fieldError(context, "localities", "Localities must be unique.");
  }
  if (pinCodes && new Set(pinCodes).size !== pinCodes.length) {
    fieldError(context, "pinCodes", "PIN codes must be unique.");
  }
  const value = Object.fromEntries(Object.entries({ city, enabled, localities, pinCodes }).filter(([, item]) => item !== undefined));
  return { value, errors: context.errors };
};

export const createServiceAreaValidator = (source) => areaValidator(source, true);
export const updateServiceAreaValidator = (source) => areaValidator(source, false);

export const serviceAreaIdValidator = (source) => {
  const context = fields(source, ["serviceAreaId"]);
  return {
    value: { serviceAreaId: readId(context, "serviceAreaId", { required: true }) },
    errors: context.errors,
  };
};

export const serviceAreaListValidator = (source) => {
  const context = fields(source, ["enabled", "page", "limit"]);
  const enabled = readEnabled(context, ["true", "false"]);
  return { value: { enabled, ...readPagination(context) }, errors: context.errors };
};

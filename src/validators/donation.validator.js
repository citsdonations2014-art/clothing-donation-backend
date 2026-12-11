import {
  CLOTHING_CATEGORIES,
  DONATION_REFERENCE_REGEX,
  DONATION_STATUS as STATUS,
  DONATION_STATUSES,
  MAX_DONATION_PHOTOS,
  PIN_CODE_REGEX,
} from "../constants/donations.js";
import { EMAIL_REGEX, INDIAN_MOBILE_REGEX, normalizeEmail, normalizeMobileNumber } from "../utils/normalize.js";
import {
  fieldError, fields, readAmount, readArray, readChoice, readDate, readId, readPagination, readText,
} from "./requestFields.js";

const UUID_REGEX = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const remarksFields = ["donorRemark", "internalNote"];

const readReference = (context, required = false) => readText(context, "reference", {
  required,
  max: 20,
  normalize: (value) => value.trim().toUpperCase(),
  pattern: DONATION_REFERENCE_REGEX,
  message: "Enter a valid donation reference.",
});

const normalizePhotoUrl = (raw) => {
  if (typeof raw !== "string" || raw.length > 2048) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password && url.href.length <= 2048) {
      return url.href;
    }
  } catch {
    // Invalid URL. The array validator reports the field error.
  }
  return undefined;
};

const readPhotoUrls = (context) => readArray(context, "photoUrls", {
  max: MAX_DONATION_PHOTOS,
  normalizeItem: normalizePhotoUrl,
});

const readRemarks = (context) => ({
  donorRemark: readText(context, "donorRemark", { max: 500 }),
  internalNote: readText(context, "internalNote", { max: 500 }),
});

const readClothingAmounts = (context, quantityField, weightField) => {
  const quantity = readAmount(context, quantityField, { integer: true });
  const weight = readAmount(context, weightField);
  if (context.source[quantityField] === undefined && context.source[weightField] === undefined) {
    fieldError(context, quantityField, "Provide the clothing quantity or weight in kilograms.");
  }
  return { [quantityField]: quantity, [weightField]: weight };
};

export const createDonationValidator = (source) => {
  const context = fields(source, [
    "serviceAreaId", "donorName", "mobileNumber", "email", "locality", "pickupAddress",
    "pinCode", "preferredPickupDate", "categories", "estimatedQuantity", "estimatedWeightKg",
    "instructions", "photoUrls", "clientRequestId",
  ]);
  const categories = readArray(context, "categories", {
    required: true,
    max: CLOTHING_CATEGORIES.length,
    normalizeItem: (category) => {
      const value = typeof category === "string" ? category.trim().toLowerCase() : "";
      return CLOTHING_CATEGORIES.includes(value) ? value : undefined;
    },
  });
  if (categories && new Set(categories).size !== categories.length) {
    fieldError(context, "categories", "Clothing categories must be unique.");
  }

  return {
    value: {
      serviceAreaId: readId(context, "serviceAreaId", { required: true }),
      donorName: readText(context, "donorName", { max: 100 }),
      mobileNumber: readText(context, "mobileNumber", {
        max: 10,
        normalize: normalizeMobileNumber,
        pattern: INDIAN_MOBILE_REGEX,
        message: "Enter a valid Indian mobile number.",
      }),
      email: readText(context, "email", { max: 254, normalize: normalizeEmail, pattern: EMAIL_REGEX, message: "Enter a valid email address." }),
      locality: readText(context, "locality", { required: true, max: 100 }),
      pickupAddress: readText(context, "pickupAddress", { required: true, max: 500 }),
      pinCode: readText(context, "pinCode", { required: true, max: 6, pattern: PIN_CODE_REGEX, message: "Enter a valid six-digit Indian PIN code." }),
      preferredPickupDate: readDate(context, "preferredPickupDate", { required: true }),
      categories,
      ...readClothingAmounts(context, "estimatedQuantity", "estimatedWeightKg"),
      instructions: readText(context, "instructions", { max: 500 }),
      photoUrls: readPhotoUrls(context),
      clientRequestId: readText(context, "clientRequestId", {
        max: 36,
        pattern: UUID_REGEX,
        normalize: (value) => value.trim().toLowerCase(),
        message: "Enter a valid UUID.",
      }),
    },
    errors: context.errors,
  };
};

export const donationReferenceValidator = (source) => {
  const context = fields(source, ["reference"]);
  return { value: { reference: readReference(context, true) }, errors: context.errors };
};

export const donationListValidator = (source) => {
  const context = fields(source, ["page", "limit", "status", "serviceAreaId", "reference", "from", "to", "sort"]);
  const from = readDate(context, "from");
  const to = readDate(context, "to");
  if (from && to && from > to) fieldError(context, "to", "The end date must be on or after the start date.");

  return {
    value: {
      ...readPagination(context),
      status: readChoice(context, "status", DONATION_STATUSES),
      serviceAreaId: readId(context, "serviceAreaId"),
      reference: readReference(context),
      from,
      to,
      sort: readChoice(context, "sort", ["newest", "oldest"]) ?? "newest",
    },
    errors: context.errors,
  };
};

export const reviewDonationValidator = (source) => {
  const context = fields(source, ["status", ...remarksFields]);
  const status = readChoice(context, "status", [STATUS.APPROVED, STATUS.REJECTED], { required: true });
  return { value: { status, ...readRemarks(context) }, errors: context.errors };
};

export const configurePickupValidator = (source) => {
  const context = fields(source, ["scheduledPickupDate", "pickupStaffId", ...remarksFields]);
  const scheduledPickupDate = readDate(context, "scheduledPickupDate");
  const pickupStaffId = readId(context, "pickupStaffId");
  if (source.scheduledPickupDate === undefined && source.pickupStaffId === undefined) {
    fieldError(context, "scheduledPickupDate", "Provide a pickup date or a staff ID.");
  }
  return { value: { scheduledPickupDate, pickupStaffId, ...readRemarks(context) }, errors: context.errors };
};

export const pickupStatusValidator = ({ admin = false } = {}) => (source) => {
  const context = fields(source, [
    "status", "collectedQuantity", "collectedWeightKg", "photoUrls", "internalNote", ...(admin ? ["donorRemark"] : []),
  ]);
  const status = readChoice(context, "status", [STATUS.ON_THE_WAY, STATUS.COLLECTED, STATUS.PICKUP_FAILED], { required: true });
  let amounts;
  if (status === STATUS.COLLECTED) {
    amounts = readClothingAmounts(context, "collectedQuantity", "collectedWeightKg");
  } else if (source.collectedQuantity !== undefined || source.collectedWeightKg !== undefined || source.photoUrls !== undefined) {
    fieldError(context, "status", "Collection details require collected status.");
  }
  return { value: { status, ...amounts, photoUrls: readPhotoUrls(context), ...readRemarks(context) }, errors: context.errors };
};

export const receiveDonationValidator = (source) => {
  const context = fields(source, ["receivedWeightKg", ...remarksFields]);
  const receivedWeightKg = readAmount(context, "receivedWeightKg", { required: true });
  return { value: { receivedWeightKg, ...readRemarks(context) }, errors: context.errors };
};

export const donationNoteValidator = (source) => {
  const context = fields(source, ["note"]);
  const note = readText(context, "note", { required: true, max: 500 });
  return { value: { note }, errors: context.errors };
};


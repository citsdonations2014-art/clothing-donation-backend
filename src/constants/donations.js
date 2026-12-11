export const CLOTHING_CATEGORIES = Object.freeze(["men", "women", "kids", "mixed"]);

export const DONATION_STATUS = Object.freeze({
  SUBMITTED: "submitted",
  APPROVED: "approved",
  REJECTED: "rejected",
  PICKUP_SCHEDULED: "pickup_scheduled",
  PICKUP_ASSIGNED: "pickup_assigned",
  ON_THE_WAY: "on_the_way",
  PICKUP_FAILED: "pickup_failed",
  PICKUP_RESCHEDULED: "pickup_rescheduled",
  COLLECTED: "collected",
  RECEIVED: "received",
});

export const DONATION_STATUSES = Object.freeze(Object.values(DONATION_STATUS));
export const DONATION_REFERENCE_REGEX = /^DON-[A-F0-9]{16}$/;
export const PIN_CODE_REGEX = /^[1-9]\d{5}$/;
export const MAX_DONATION_PHOTOS = 5;
export const MAX_DONATION_PHOTO_BYTES = 5 * 1024 * 1024;
export const DONATION_PHOTO_ROUTE = "/api/v1/donation-photos";

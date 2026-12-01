export const ROLES = Object.freeze({
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  PICKUP_STAFF: "pickup_staff",
  INSPECTION_STAFF: "inspection_staff",
  PROCESSING_STAFF: "processing_staff",
  DISTRIBUTION_STAFF: "distribution_staff",
  ACCOUNTS_STAFF: "accounts_staff",
  DONOR: "donor",
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));

export const ADMIN_ROLES = Object.freeze([ROLES.SUPER_ADMIN, ROLES.ADMIN]);

export const STAFF_ROLES = Object.freeze([
  ROLES.PICKUP_STAFF,
  ROLES.INSPECTION_STAFF,
  ROLES.PROCESSING_STAFF,
  ROLES.DISTRIBUTION_STAFF,
  ROLES.ACCOUNTS_STAFF,
]);

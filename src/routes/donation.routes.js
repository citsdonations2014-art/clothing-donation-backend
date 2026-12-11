import { Router } from "express";
import { ADMIN_ROLES, ROLES } from "../constants/roles.js";
import * as donations from "../controllers/donation.controller.js";
import authenticate from "../middlewares/auth.middleware.js";
import allowRoles from "../middlewares/authorize.middleware.js";
import parseDonationUpload from "../middlewares/donationUpload.middleware.js";
import { donationCreateLimiter } from "../middlewares/rateLimit.middleware.js";
import requireTrustedOrigin from "../middlewares/trustedOrigin.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import {
  configurePickupValidator,
  createDonationValidator,
  donationListValidator,
  donationNoteValidator,
  donationReferenceValidator,
  pickupStatusValidator,
  receiveDonationValidator,
  reviewDonationValidator,
} from "../validators/donation.validator.js";

const validateList = validate(donationListValidator, "query");
const validateReference = validate(donationReferenceValidator, "params");
const validateChange = [requireTrustedOrigin, validateReference];

const noStore = (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

const donorRoutes = Router();
donorRoutes.use(noStore, authenticate, allowRoles(ROLES.DONOR));
donorRoutes.post(
  "/",
  requireTrustedOrigin,
  donationCreateLimiter,
  parseDonationUpload,
  validate(createDonationValidator),
  donations.create,
);
donorRoutes.get("/", validateList, donations.list);
donorRoutes.get("/:reference", validateReference, donations.get);

export const donationPhotoRoutes = Router();
donationPhotoRoutes.use(noStore, authenticate, allowRoles(ROLES.DONOR, ROLES.PICKUP_STAFF, ...ADMIN_ROLES));
donationPhotoRoutes.get("/:reference/:filename", donations.getPhoto);

export const adminDonationRoutes = Router();

adminDonationRoutes.use(noStore, authenticate, allowRoles(...ADMIN_ROLES));

adminDonationRoutes.get("/", validateList, donations.list);
adminDonationRoutes.get("/:reference", validateReference, donations.get);
adminDonationRoutes.patch(
  "/:reference/review",
  ...validateChange,
  validate(reviewDonationValidator),
  donations.review,
);
adminDonationRoutes.patch(
  "/:reference/pickup",
  ...validateChange,
  validate(configurePickupValidator),
  donations.configurePickup,
);
adminDonationRoutes.patch(
  "/:reference/pickup/status",
  ...validateChange,
  validate(pickupStatusValidator({ admin: true })),
  donations.updatePickupStatus,
);
adminDonationRoutes.patch(
  "/:reference/receive",
  ...validateChange,
  validate(receiveDonationValidator),
  donations.receive,
);
adminDonationRoutes.post(
  "/:reference/notes",
  ...validateChange,
  validate(donationNoteValidator),
  donations.addNote,
);

export const pickupRoutes = Router();
pickupRoutes.use(noStore, authenticate, allowRoles(ROLES.PICKUP_STAFF));
pickupRoutes.get("/", validateList, donations.list);
pickupRoutes.get("/:reference", validateReference, donations.get);
pickupRoutes.patch(
  "/:reference/status",
  ...validateChange,
  validate(pickupStatusValidator()),
  donations.updatePickupStatus,
);

export default donorRoutes;

import mongoose from "mongoose";
import {
  CLOTHING_CATEGORIES,
  DONATION_REFERENCE_REGEX,
  DONATION_STATUS,
  DONATION_STATUSES,
  PIN_CODE_REGEX,
} from "../constants/donations.js";
import { EMAIL_REGEX, INDIAN_MOBILE_REGEX } from "../utils/normalize.js";
import { isCalendarDate } from "../utils/pickupDate.js";

const { ObjectId } = mongoose.Schema.Types;
const userReference = { type: ObjectId, ref: "User" };
const calendarDate = { type: String, validate: isCalendarDate };
const positiveWeight = { type: Number, min: Number.MIN_VALUE, validate: Number.isFinite };
const positiveCount = { type: Number, min: 1, validate: Number.isSafeInteger };
const photoUrls = [{ type: String, maxlength: 2048 }];

const statusEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: DONATION_STATUSES, required: true },
    at: { type: Date, required: true },
    actor: { ...userReference, required: true },
    donorRemark: { type: String, maxlength: 500 },
    internalNote: { type: String, maxlength: 500 },
    scheduledPickupDate: calendarDate,
    pickupStaff: userReference,
  },
  { _id: false },
);

const internalNoteSchema = new mongoose.Schema({
  text: { type: String, required: true, maxlength: 500 },
  at: { type: Date, required: true },
  actor: { ...userReference, required: true },
});

const donationSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, match: DONATION_REFERENCE_REGEX, unique: true },
    donor: { ...userReference, required: true },
    donorName: { type: String, required: true, maxlength: 100 },
    email: { type: String, match: EMAIL_REGEX, maxlength: 254 },
    mobileNumber: { type: String, required: true, match: INDIAN_MOBILE_REGEX },
    serviceArea: { type: ObjectId, ref: "ServiceArea", required: true },
    city: { type: String, required: true, maxlength: 100 },
    locality: { type: String, required: true, maxlength: 100 },
    pickupAddress: { type: String, required: true, maxlength: 500 },
    pinCode: { type: String, required: true, match: PIN_CODE_REGEX },
    preferredPickupDate: { ...calendarDate, required: true },
    categories: {
      type: [{ type: String, enum: CLOTHING_CATEGORIES }],
      validate: (categories) => categories.length > 0 && new Set(categories).size === categories.length,
    },
    estimatedQuantity: positiveCount,
    estimatedWeightKg: positiveWeight,
    instructions: { type: String, maxlength: 500 },
    photoUrls,
    status: { type: String, enum: DONATION_STATUSES, required: true, default: DONATION_STATUS.SUBMITTED },
    scheduledPickupDate: calendarDate,
    pickupStaff: userReference,
    collectedQuantity: positiveCount,
    collectedWeightKg: positiveWeight,
    collectionPhotoUrls: photoUrls,
    receivedWeightKg: positiveWeight,
    statusHistory: { type: [statusEventSchema], default: [] },
    internalNotes: { type: [internalNoteSchema], default: [] },
    clientRequestId: { type: String, maxlength: 36 },
    requestFingerprint: { type: String, maxlength: 64 },
  },
  { timestamps: true },
);

donationSchema.pre("validate", function requireEstimate() {
  if (this.estimatedQuantity == null && this.estimatedWeightKg == null) {
    this.invalidate("estimatedQuantity", "Provide an estimated clothing quantity or weight.");
  }
});

donationSchema.index(
  { donor: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } },
);
donationSchema.index({ donor: 1, createdAt: -1, _id: -1 });
donationSchema.index({ pickupStaff: 1, createdAt: -1, _id: -1 });
donationSchema.index({ serviceArea: 1, createdAt: -1, _id: -1 });
donationSchema.index({ status: 1, createdAt: -1, _id: -1 });
donationSchema.index({ createdAt: -1, _id: -1 });

const Donation = mongoose.models.Donation || mongoose.model("Donation", donationSchema);
export default Donation;

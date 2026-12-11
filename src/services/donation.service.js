import { createHash, randomBytes } from "node:crypto";
import { DONATION_STATUS as STATUS } from "../constants/donations.js";
import { ADMIN_ROLES, ROLES } from "../constants/roles.js";
import Donation from "../models/Donation.model.js";
import User from "../models/User.model.js";
import ApiError from "../utils/ApiError.js";
import { paginate } from "../utils/page.js";
import { pickupDateRange, pickupToday } from "../utils/pickupDate.js";
import { hashToken } from "../utils/token.js";
import {
  discardDonationPhotos,
  donationPhotoAsset,
  saveDonationPhotos,
  validateDonationPhotos,
} from "./donationPhoto.service.js";
import { getAvailableServiceArea } from "./serviceArea.service.js";

const isAdmin = (user) => ADMIN_ROLES.includes(user.role);
const notFound = () => new ApiError(404, "Donation request was not found.");

const scopeFor = (user) => {
  if (isAdmin(user)) return {};
  if (user.role === ROLES.PICKUP_STAFF) return { pickupStaff: user.id };
  return { donor: user.id };
};

const serializeDonation = (donation, user, includeDetails = true) => {
  const admin = isAdmin(user);
  const result = {
    reference: donation.reference,
    status: donation.status,
    donorName: donation.donorName,
    email: donation.email ?? null,
    mobileNumber: donation.mobileNumber,
    serviceAreaId: String(donation.serviceArea),
    city: donation.city,
    locality: donation.locality,
    pickupAddress: donation.pickupAddress,
    pinCode: donation.pinCode,
    preferredPickupDate: donation.preferredPickupDate,
    scheduledPickupDate: donation.scheduledPickupDate ?? null,
    pickupAssigned: Boolean(donation.pickupStaff),
    categories: donation.categories,
    estimatedQuantity: donation.estimatedQuantity ?? null,
    estimatedWeightKg: donation.estimatedWeightKg ?? null,
    collectedQuantity: donation.collectedQuantity ?? null,
    collectedWeightKg: donation.collectedWeightKg ?? null,
    receivedWeightKg: donation.receivedWeightKg ?? null,
    photoUrls: donation.photoUrls,
    createdAt: donation.createdAt,
  };

  if (admin) {
    result.donorId = String(donation.donor);
    result.pickupStaffId = donation.pickupStaff ? String(donation.pickupStaff) : null;
    result.updatedAt = donation.updatedAt;
  }

  if (includeDetails) {
    result.instructions = donation.instructions ?? null;
    result.collectionPhotoUrls = donation.collectionPhotoUrls;
    result.statusHistory = donation.statusHistory.map((event) => ({
      status: event.status,
      at: event.at,
      donorRemark: event.donorRemark,
      scheduledPickupDate: event.scheduledPickupDate,
      ...(admin && {
        actorId: String(event.actor),
        internalNote: event.internalNote,
        pickupStaffId: event.pickupStaff ? String(event.pickupStaff) : undefined,
      }),
    }));
    if (admin) {
      result.internalNotes = donation.internalNotes.map((note) => ({
        id: String(note._id),
        text: note.text,
        at: note.at,
        actorId: String(note.actor),
      }));
    }
  }
  return result;
};

const eventFor = (status, user, details = {}) => ({
  status,
  at: new Date(),
  actor: user.id,
  ...details,
});

const checkPickupDate = (date, field) => {
  if (date < pickupToday()) {
    const message = "The pickup date must be today or later.";
    throw new ApiError(422, message, { errors: [{ field, message }] });
  }
};

const existingSubmission = async (filter, fingerprint, user) => {
  const donation = await Donation.findOne(filter).lean();
  if (!donation) return null;
  if (donation.requestFingerprint !== fingerprint) {
    throw new ApiError(409, "The client request ID has already been used for different donation details.");
  }
  return { donation: serializeDonation(donation, user), created: false };
};

export const createDonation = async (input, user, files = []) => {
  const { serviceAreaId, clientRequestId, ...details } = input;
  const images = validateDonationPhotos(files, details.photoUrls?.length ?? 0);
  const fingerprint = clientRequestId ? hashToken(JSON.stringify({
    serviceAreaId,
    ...details,
    ...(images.length > 0 && {
      uploadedPhotoHashes: images.map(({ buffer }) => createHash("sha256").update(buffer).digest("hex")),
    }),
  })) : undefined;
  const idempotencyFilter = { donor: user.id, clientRequestId };
  if (clientRequestId) {
    const existing = await existingSubmission(idempotencyFilter, fingerprint, user);
    if (existing) return existing;
  }

  const mobileNumber = details.mobileNumber ?? user.mobileNumber;
  if (!mobileNumber) {
    throw new ApiError(422, "A mobile number is required for pickup.", {
      errors: [{ field: "mobileNumber", message: "Enter a mobile number for pickup." }],
    });
  }
  checkPickupDate(details.preferredPickupDate, "preferredPickupDate");
  const area = await getAvailableServiceArea({ serviceAreaId, locality: details.locality, pinCode: details.pinCode });
  const reference = `DON-${randomBytes(8).toString("hex").toUpperCase()}`;
  const uploadedUrls = await saveDonationPhotos(reference, images);

  try {
    const donation = await Donation.create({
      ...details,
      ...(uploadedUrls.length > 0 && { photoUrls: [...(details.photoUrls ?? []), ...uploadedUrls] }),
      reference,
      donor: user.id,
      donorName: details.donorName ?? user.fullName,
      email: details.email ?? user.email ?? undefined,
      mobileNumber,
      serviceArea: area._id,
      city: area.city,
      clientRequestId,
      requestFingerprint: fingerprint,
      statusHistory: [eventFor(STATUS.SUBMITTED, user)],
    });
    return { donation: serializeDonation(donation, user), created: true };
  } catch (error) {
    if (uploadedUrls.length > 0) {
      // Keep the files if the write succeeded or the database cannot confirm its outcome.
      const persisted = await Donation.exists({ reference }).catch(() => true);
      if (!persisted) await discardDonationPhotos(reference).catch(() => {});
    }
    if (clientRequestId && error.code === 11000 && error.keyPattern?.clientRequestId) {
      const existing = await existingSubmission(idempotencyFilter, fingerprint, user);
      if (existing) return existing;
    }
    throw error;
  }
};

export const listDonations = async (query, user) => {
  const { status, serviceAreaId, reference, from, to, sort } = query;
  const filter = {
    ...scopeFor(user),
    ...(status && { status }),
    ...(serviceAreaId && { serviceArea: serviceAreaId }),
    ...(reference && { reference }),
    ...((from || to) && { createdAt: pickupDateRange({ from, to }) }),
  };
  const direction = sort === "oldest" ? 1 : -1;
  const selection = Donation.find(filter).select("-statusHistory -internalNotes -requestFingerprint -clientRequestId");
  const { items, pagination } = await paginate(selection, query, { createdAt: direction, _id: direction });
  return { donations: items.map((donation) => serializeDonation(donation, user, false)), pagination };
};

export const getDonation = async (reference, user) => {
  const donation = await Donation.findOne({ reference, ...scopeFor(user) }).lean();
  if (!donation) throw notFound();
  return serializeDonation(donation, user);
};

export const getDonationPhoto = async (reference, filename, user) => {
  const asset = donationPhotoAsset(reference, filename);
  if (!asset || !await Donation.exists({ reference, photoUrls: asset.url, ...scopeFor(user) })) {
    throw new ApiError(404, "Donation photo was not found.");
  }
  return asset.path;
};

export const listPickupStaff = async (query) => {
  const selection = User.find({ role: ROLES.PICKUP_STAFF, isActive: true, isDeleted: false })
    .select("fullName email mobileNumber");
  const { items, pagination } = await paginate(selection, query, { fullName: 1, _id: 1 });
  const pickupStaff = items.map(({ _id, fullName, email, mobileNumber }) => ({
    id: String(_id), fullName, email: email ?? null, mobileNumber: mobileNumber ?? null,
  }));
  return { pickupStaff, pagination };
};

const loadForUpdate = async (reference, user) => {
  const donation = await Donation.findOne({ reference, ...scopeFor(user) })
    .select("status scheduledPickupDate pickupStaff __v")
    .lean();
  if (!donation) throw notFound();
  return donation;
};

// The state and its timeline are updated together on the same document.
const applyUpdate = async (donation, user, changes, events) => {
  const updated = await Donation.findOneAndUpdate(
    { _id: donation._id, __v: donation.__v, ...scopeFor(user) },
    {
      $set: { ...changes, status: events.at(-1).status },
      $push: { statusHistory: { $each: events } },
      $inc: { __v: 1 },
    },
    { returnDocument: "after", runValidators: true },
  ).lean();
  if (!updated) throw new ApiError(409, "The donation changed. Reload it and try again.");
  return serializeDonation(updated, user);
};

export const reviewDonation = async (reference, { status, donorRemark, internalNote }, user) => {
  const donation = await loadForUpdate(reference, user);
  if (donation.status !== STATUS.SUBMITTED) {
    throw new ApiError(409, "Only submitted donations can be approved or rejected.");
  }
  return applyUpdate(donation, user, {}, [eventFor(status, user, { donorRemark, internalNote })]);
};

const configurableStatuses = [STATUS.APPROVED, STATUS.PICKUP_SCHEDULED, STATUS.PICKUP_ASSIGNED, STATUS.PICKUP_RESCHEDULED, STATUS.PICKUP_FAILED, STATUS.ON_THE_WAY];

export const configurePickup = async (reference, { scheduledPickupDate, pickupStaffId, donorRemark, internalNote }, user) => {
  const donation = await loadForUpdate(reference, user);
  if (!configurableStatuses.includes(donation.status)) {
    throw new ApiError(409, "Pickup can only be configured for an approved donation awaiting collection.");
  }
  if ((!donation.scheduledPickupDate || donation.status === STATUS.PICKUP_FAILED) && !scheduledPickupDate) {
    throw new ApiError(409, "Set a pickup date before assigning staff or retrying a failed pickup.");
  }

  const changes = {};
  const events = [];
  if (scheduledPickupDate && (scheduledPickupDate !== donation.scheduledPickupDate || donation.status === STATUS.PICKUP_FAILED)) {
    checkPickupDate(scheduledPickupDate, "scheduledPickupDate");
    changes.scheduledPickupDate = scheduledPickupDate;
    const status = donation.scheduledPickupDate ? STATUS.PICKUP_RESCHEDULED : STATUS.PICKUP_SCHEDULED;
    events.push(eventFor(status, user, { scheduledPickupDate }));
  }
  if (pickupStaffId && pickupStaffId !== String(donation.pickupStaff)) {
    const staff = await User.exists({ _id: pickupStaffId, role: ROLES.PICKUP_STAFF, isActive: true, isDeleted: false });
    if (!staff) {
      const message = "Select an active pickup staff account.";
      throw new ApiError(422, message, { errors: [{ field: "pickupStaffId", message }] });
    }
    changes.pickupStaff = pickupStaffId;
    events.push(eventFor(STATUS.PICKUP_ASSIGNED, user, { pickupStaff: pickupStaffId }));
  }
  if (!events.length) throw new ApiError(409, "The pickup date and assigned staff are unchanged.");
  Object.assign(events.at(-1), { donorRemark, internalNote });
  return applyUpdate(donation, user, changes, events);
};

export const updatePickupStatus = async (reference, input, user) => {
  const { status, collectedQuantity, collectedWeightKg, photoUrls, donorRemark, internalNote } = input;
  const donation = await loadForUpdate(reference, user);
  const allowed = [STATUS.PICKUP_ASSIGNED, STATUS.PICKUP_RESCHEDULED];
  if (status !== STATUS.ON_THE_WAY) allowed.push(STATUS.ON_THE_WAY);
  if (!donation.pickupStaff || !allowed.includes(donation.status)) {
    throw new ApiError(409, "The assigned pickup cannot move to the requested status.");
  }

  const changes = {};
  if (collectedQuantity !== undefined) changes.collectedQuantity = collectedQuantity;
  if (collectedWeightKg !== undefined) changes.collectedWeightKg = collectedWeightKg;
  if (photoUrls !== undefined) changes.collectionPhotoUrls = photoUrls;
  const event = eventFor(status, user, { donorRemark: isAdmin(user) ? donorRemark : undefined, internalNote });
  return applyUpdate(donation, user, changes, [event]);
};

export const receiveDonation = async (reference, { receivedWeightKg, donorRemark, internalNote }, user) => {
  const donation = await loadForUpdate(reference, user);
  if (donation.status !== STATUS.COLLECTED) {
    throw new ApiError(409, "Only collected donations can be received at the facility.");
  }
  return applyUpdate(donation, user, { receivedWeightKg }, [eventFor(STATUS.RECEIVED, user, { donorRemark, internalNote })]);
};

export const addInternalNote = async (reference, text, user) => {
  const donation = await Donation.findOneAndUpdate(
    { reference, ...scopeFor(user) },
    { $push: { internalNotes: { text, at: new Date(), actor: user.id } } },
    { returnDocument: "after", runValidators: true },
  ).lean();
  if (!donation) throw notFound();
  return serializeDonation(donation, user);
};

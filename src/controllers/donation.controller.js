import asyncHandler from "../middlewares/asyncHandler.middleware.js";
import ApiError from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as donationService from "../services/donation.service.js";

export const create = asyncHandler(async (req, res) => {
  const { donation, created } = await donationService.createDonation(req.body, req.user, req.files);
  return sendSuccess(res, {
    statusCode: created ? 201 : 200,
    message: created ? "Donation request submitted." : "Donation request already submitted.",
    data: { donation },
  });
});

export const list = asyncHandler(async (req, res) => {
  const data = await donationService.listDonations(res.locals.query, req.user);
  return sendSuccess(res, { message: "Donation requests fetched.", data });
});

export const get = asyncHandler(async (req, res) => {
  const donation = await donationService.getDonation(res.locals.params.reference, req.user);
  return sendSuccess(res, { message: "Donation request fetched.", data: { donation } });
});

export const getPhoto = asyncHandler(async (req, res, next) => {
  const { reference, filename } = req.params;
  const path = await donationService.getDonationPhoto(reference, filename, req.user);
  res.sendFile(path, { cacheControl: false }, (error) => {
    if (error?.status === 404) return next(new ApiError(404, "Donation photo was not found."));
    if (error) return next(error);
  });
});

export const review = asyncHandler(async (req, res) => {
  const donation = await donationService.reviewDonation(res.locals.params.reference, req.body, req.user);
  return sendSuccess(res, { message: "Donation request reviewed.", data: { donation } });
});

export const configurePickup = asyncHandler(async (req, res) => {
  const donation = await donationService.configurePickup(res.locals.params.reference, req.body, req.user);
  return sendSuccess(res, { message: "Pickup details updated.", data: { donation } });
});

export const updatePickupStatus = asyncHandler(async (req, res) => {
  const donation = await donationService.updatePickupStatus(res.locals.params.reference, req.body, req.user);
  return sendSuccess(res, { message: "Pickup status updated.", data: { donation } });
});

export const receive = asyncHandler(async (req, res) => {
  const donation = await donationService.receiveDonation(res.locals.params.reference, req.body, req.user);
  return sendSuccess(res, { message: "Donation received at the facility.", data: { donation } });
});

export const addNote = asyncHandler(async (req, res) => {
  const donation = await donationService.addInternalNote(res.locals.params.reference, req.body.note, req.user);
  return sendSuccess(res, { statusCode: 201, message: "Internal note added.", data: { donation } });
});

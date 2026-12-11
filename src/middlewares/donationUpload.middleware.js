import multer from "multer";
import { MAX_DONATION_PHOTO_BYTES, MAX_DONATION_PHOTOS } from "../constants/donations.js";
import ApiError from "../utils/ApiError.js";

const receivePhotos = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DONATION_PHOTO_BYTES,
    files: MAX_DONATION_PHOTOS,
    fields: 1,
    fieldSize: 100 * 1024,
    fieldNameSize: 32,
    fieldNestingDepth: 0,
  },
}).array("photos", MAX_DONATION_PHOTOS);

const invalidForm = (cause) => new ApiError(
  400,
  "Send the donation details as JSON in the donation field.",
  { cause },
);

export default function parseDonationUpload(req, res, next) {
  if (!req.is("multipart/form-data")) return next();

  receivePhotos(req, res, (error) => {
    if (error instanceof multer.MulterError) return next(error);
    if (error) return next(invalidForm(error));
    if (typeof req.body?.donation !== "string") return next(invalidForm());

    try {
      req.body = JSON.parse(req.body.donation);
    } catch (error) {
      return next(invalidForm(error));
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return next(invalidForm());
    }
    return next();
  });
}

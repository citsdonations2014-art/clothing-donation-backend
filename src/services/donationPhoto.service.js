import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DONATION_PHOTO_ROUTE,
  DONATION_REFERENCE_REGEX,
  MAX_DONATION_PHOTOS,
} from "../constants/donations.js";
import ApiError from "../utils/ApiError.js";

const photoDirectory = resolve(
  process.env.DONATION_PHOTO_DIR?.trim() ||
    fileURLToPath(new URL("../../uploads/donations", import.meta.url)),
);
const photoNamePattern = /^[1-9]\d*\.(jpg|png|webp)$/;
const jpegSignature = Buffer.from("ffd8ff", "hex");
const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");

function imageExtension(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return;
  if (buffer.subarray(0, 3).equals(jpegSignature)) return "jpg";
  if (buffer.subarray(0, 8).equals(pngSignature) && buffer.toString("ascii", 12, 16) === "IHDR") {
    return "png";
  }
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP" &&
    ["VP8 ", "VP8L", "VP8X"].includes(buffer.toString("ascii", 12, 16))
  ) {
    return "webp";
  }
}

const invalidPhotos = (message) => new ApiError(422, message, {
  errors: [{ field: "photos", message }],
});

export function validateDonationPhotos(files, linkedPhotoCount) {
  if (files.length + linkedPhotoCount > MAX_DONATION_PHOTOS) {
    throw invalidPhotos(`A donation can include up to ${MAX_DONATION_PHOTOS} photos.`);
  }

  return files.map(({ buffer }) => {
    const extension = imageExtension(buffer);
    if (!extension) throw invalidPhotos("Upload photos in JPEG, PNG, or WebP format.");
    return { buffer, extension };
  });
}

export function donationPhotoAsset(reference, filename) {
  if (!DONATION_REFERENCE_REGEX.test(reference) || !photoNamePattern.test(filename)) return null;
  return {
    url: `${DONATION_PHOTO_ROUTE}/${reference}/${filename}`,
    path: join(photoDirectory, reference, filename),
  };
}

export async function discardDonationPhotos(reference) {
  await rm(join(photoDirectory, reference), { recursive: true, force: true });
}

export async function saveDonationPhotos(reference, images) {
  if (images.length === 0) return [];

  await mkdir(photoDirectory, { recursive: true, mode: 0o700 });
  await mkdir(join(photoDirectory, reference), { mode: 0o700 });

  const urls = [];
  try {
    for (const [index, { buffer, extension }] of images.entries()) {
      const asset = donationPhotoAsset(reference, `${index + 1}.${extension}`);
      await writeFile(asset.path, buffer, { flag: "wx", mode: 0o600 });
      urls.push(asset.url);
    }
    return urls;
  } catch (error) {
    await discardDonationPhotos(reference).catch(() => {});
    throw error;
  }
}

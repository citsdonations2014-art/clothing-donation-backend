import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { after, test } from "node:test";
import { MAX_DONATION_PHOTO_BYTES, MAX_DONATION_PHOTOS } from "../src/constants/donations.js";
import { ROLES } from "../src/constants/roles.js";
import parseDonationUpload from "../src/middlewares/donationUpload.middleware.js";
import Donation from "../src/models/Donation.model.js";
import ServiceArea from "../src/models/ServiceArea.model.js";
import { pickupToday } from "../src/utils/pickupDate.js";
import { createDonationValidator } from "../src/validators/donation.validator.js";

const directory = await mkdtemp(join(tmpdir(), "donation-photos-"));
process.env.DONATION_PHOTO_DIR = directory;
const { createDonation, getDonationPhoto } = await import("../src/services/donation.service.js");
after(() => rm(directory, { force: true, recursive: true }));

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lGQAAAAASUVORK5CYII=",
  "base64",
);
const donor = { id: "111111111111111111111111", role: ROLES.DONOR, fullName: "Sample Donor", mobileNumber: "7777777777" };
const staff = { id: "222222222222222222222222", role: ROLES.PICKUP_STAFF };
const area = { _id: "333333333333333333333333", city: "Indore", localities: ["Vijay Nagar"], pinCodes: ["452010"] };
const details = {
  serviceAreaId: area._id,
  locality: area.localities[0],
  pickupAddress: "12 Example Road",
  pinCode: area.pinCodes[0],
  preferredPickupDate: pickupToday(),
  categories: ["men"],
  estimatedQuantity: 5,
  clientRequestId: randomUUID(),
};

async function multipart(detailsText, ...images) {
  const form = new FormData();
  form.append("donation", detailsText);
  for (const bytes of images) {
    form.append("photos", new Blob([bytes], { type: "image/png" }), "donation.png");
  }

  const request = new Request("http://localhost/api/v1/donations", { method: "POST", body: form });
  const req = Readable.fromWeb(request.body);
  req.headers = { ...Object.fromEntries(request.headers), "transfer-encoding": "chunked" };
  req.is = (type) => req.headers["content-type"].startsWith(type);

  await new Promise((resolve, reject) => {
    parseDonationUpload(req, {}, (error) => error ? reject(error) : resolve());
  });
  return req;
}

test("stores uploaded photos, scopes reads, and reuses an identical submission", async (t) => {
  const req = await multipart(JSON.stringify(details), png);
  const { value, errors } = createDonationValidator(req.body);
  assert.deepEqual(errors, []);

  t.mock.method(ServiceArea, "findOne", () => ({ lean: async () => area }));
  let stored;
  t.mock.method(Donation, "create", async (donation) => {
    stored = { ...donation, pickupStaff: staff.id };
    return stored;
  });
  t.mock.method(Donation, "findOne", () => ({ lean: async () => stored }));
  t.mock.method(Donation, "exists", async (filter) => (
    filter.reference === stored.reference &&
    stored.photoUrls.includes(filter.photoUrls) &&
    (!filter.donor || filter.donor === stored.donor) &&
    (!filter.pickupStaff || filter.pickupStaff === stored.pickupStaff)
  ));

  const { donation, created } = await createDonation(value, donor, req.files);
  assert.equal(created, true);
  const { reference } = donation;
  assert.deepEqual(donation.photoUrls, [`/api/v1/donation-photos/${reference}/1.png`]);
  const path = await getDonationPhoto(reference, "1.png", donor);
  assert.equal(path, join(directory, reference, "1.png"));
  assert.deepEqual(await readFile(path), png);
  assert.equal(await getDonationPhoto(reference, "1.png", staff), path);
  assert.equal(await getDonationPhoto(reference, "1.png", { role: ROLES.ADMIN }), path);
  await assert.rejects(getDonationPhoto(reference, "1.png", { ...donor, id: "other" }), { statusCode: 404 });
  await assert.rejects(getDonationPhoto(reference, "2.png", donor), { statusCode: 404 });

  const retry = await createDonation(value, donor, req.files);
  assert.equal(retry.created, false);
  assert.equal(retry.donation.reference, reference);
  const changed = { buffer: Buffer.concat([png, Buffer.from("changed")]) };
  await assert.rejects(createDonation(value, donor, [changed]), { statusCode: 409 });
});

test("rejects invalid multipart details, excessive uploads, and non-image content", async () => {
  await assert.rejects(multipart("broken", png), { statusCode: 400 });
  const input = JSON.stringify(details);
  const fullSize = Buffer.alloc(MAX_DONATION_PHOTO_BYTES);
  const req = await multipart(input, fullSize);
  assert.equal(req.files[0].size, MAX_DONATION_PHOTO_BYTES);
  await assert.rejects(multipart(input, Buffer.alloc(MAX_DONATION_PHOTO_BYTES + 1)), { code: "LIMIT_FILE_SIZE" });
  await assert.rejects(multipart(input, ...Array(MAX_DONATION_PHOTOS + 1).fill(png)), { code: "LIMIT_FILE_COUNT" });
  const disguisedImage = await multipart(input, Buffer.from("<svg></svg>"));
  await assert.rejects(createDonation(details, donor, disguisedImage.files), { statusCode: 422 });
});

test("cleans up uploaded files when the database rejects the donation", async (t) => {
  const before = await readdir(directory);
  const failure = new Error("Test database write failed");
  t.mock.method(ServiceArea, "findOne", () => ({ lean: async () => area }));
  t.mock.method(Donation, "findOne", () => ({ lean: async () => null }));
  t.mock.method(Donation, "create", async () => { throw failure; });
  t.mock.method(Donation, "exists", async () => null);

  await assert.rejects(createDonation(details, donor, [{ buffer: png }]), failure);
  assert.deepEqual(await readdir(directory), before);
});

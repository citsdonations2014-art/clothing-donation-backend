# clothing-donation-backend
Develop a clothing donation platform where individuals can donate their used clothes through a scheduled doorstep pickup service.

## Bootstrap the first super-admin

Set these values temporarily in the local `backend/.env` file, which is ignored by Git:

```env
SUPER_ADMIN_FULL_NAME=YOUR_NAME
SUPER_ADMIN_EMAIL=YOUR_EMAIL
SUPER_ADMIN_MOBILE_NUMBER=YOUR_10_DIGIT_MOBILE_NUMBER
SUPER_ADMIN_PASSWORD=REPLACE_WITH_A_STRONG_UNIQUE_PASSWORD
```

Then run:

```sh
npm run seed:super-admin
```

The seed uses `DATABASE_URL`, validates the credentials with the registration rules, hashes the password, and creates a `super_admin` account. It only bootstraps the first super-admin. It will not promote an existing donor or overwrite an existing account. Remove the temporary `SUPER_ADMIN_*` values from `.env` after the seed completes.

## Create an admin

An authenticated `super_admin` can create an admin with `POST /api/v1/admin/admins`. The request must include the existing registration fields `fullName`, `email`, `mobileNumber`, `password`, and `confirmPassword`. The API validates and hashes the password, assigns the `admin` role on the server, and returns the safe user object. A `role` field is not accepted from the request.

## Donation API

All routes below are under `/api/v1`. Authenticated routes use the existing access cookie or bearer token. In a browser, send cookies with the request.

| Method and path | Access | Purpose and request body |
| --- | --- | --- |
| `GET /service-areas` | Public | List enabled cities and their locality and PIN restrictions with `page` and `limit` |
| `GET /admin/service-areas` | Admin | List service areas with `enabled`, `page`, and `limit` filters |
| `POST /admin/service-areas` | Admin | Create a city with `city`, optional `enabled`, `localities`, and `pinCodes` |
| `PATCH /admin/service-areas/:serviceAreaId` | Admin | Update any of those fields. Empty locality or PIN arrays remove their restriction |
| `GET /admin/pickup-staff` | Admin | List active pickup staff with `page` and `limit` |
| `POST /admin/pickup-staff` | Admin | Create a pickup staff account using the same body as registration |
| `POST /donations` | Donor | Submit a clothing donation as JSON or upload photos with a multipart request |
| `GET /donations` | Donor | List the signed-in donor's requests |
| `GET /donations/:reference` | Donor | View a request and its donor-visible status history |
| `GET /donation-photos/:reference/:filename` | Donor, assigned pickup staff, or admin | View a locally uploaded donation photo if the signed-in user can access the donation |
| `GET /admin/donations` | Admin | List donation requests |
| `GET /admin/donations/:reference` | Admin | View a request, contact details, status history, and internal notes |
| `PATCH /admin/donations/:reference/review` | Admin | Set `status` to `approved` or `rejected` |
| `PATCH /admin/donations/:reference/pickup` | Admin | Set `scheduledPickupDate`, `pickupStaffId`, or both |
| `PATCH /admin/donations/:reference/pickup/status` | Admin | Record a pickup outcome for an assigned request |
| `PATCH /admin/donations/:reference/receive` | Admin | Record `receivedWeightKg` after collection |
| `POST /admin/donations/:reference/notes` | Admin | Add an internal `note` without changing status |
| `GET /pickups` | Pickup staff | List requests assigned to the signed-in staff member |
| `GET /pickups/:reference` | Pickup staff | View an assigned request and its pickup details |
| `PATCH /pickups/:reference/status` | Pickup staff | Set `status` to `on_the_way`, `pickup_failed`, or `collected`. Collection requires `collectedQuantity` or `collectedWeightKg` and accepts optional `photoUrls` |

Admin access includes `admin` and `super_admin`. City creation defaults to disabled. Pickup requests require an enabled city and must satisfy each configured restriction. The pickup day and donation-list date filters use India Standard Time.

```json
{
  "serviceAreaId": "507f1f77bcf86cd799439011",
  "locality": "Vijay Nagar",
  "pickupAddress": "12 Example Road",
  "pinCode": "452010",
  "preferredPickupDate": "YYYY-MM-DD",
  "categories": ["men", "kids"],
  "estimatedWeightKg": 8.5
}
```

At least one of `estimatedQuantity` and `estimatedWeightKg` is required. `donorName`, `mobileNumber`, and `email` default to the signed-in profile. The request accepts optional `instructions`, up to five HTTPS `photoUrls`, and a UUID `clientRequestId`. Retry the same normalized body with the same `clientRequestId` to recover the existing request. The first submission returns `201`, a matching retry returns `200`, and reusing the ID for different details returns `409`. Donations can be submitted without a contribution.

Donation lists accept `page`, `limit`, `status`, `serviceAreaId`, exact `reference`, `from`, `to`, and `sort` (`newest` or `oldest`). List responses include `data.pagination`. A successful submission returns `data.donation.reference`, which the detail and update routes use.

For photo uploads, send `POST /donations` as `multipart/form-data`. Put the JSON body in a text field named `donation` and attach each image as a file field named `photos`. Donation photos support JPEG, PNG, and WebP, up to 5 MB per file and five photos total including any `photoUrls` in the JSON. Uploaded images are stored under `backend/uploads/donations` by default. Set `DONATION_PHOTO_DIR` to use a different local directory. The API returns protected image paths in `data.donation.photoUrls`.

Review, scheduling, pickup and receipt updates accept optional `internalNote`. Admin updates also accept `donorRemark` for publication on the donor timeline. A failed pickup needs a new scheduling update before pickup can continue. Collection photos use HTTPS URL references. Contributions, inspection, and distribution have separate workflows.

`DONATION_CREATE_RATE_LIMIT_PER_ACCOUNT` is optional and defaults to 20 submission attempts per account per hour.

Run `npm test` for the request validation tests. To also exercise the API against MongoDB, run `DONATION_TEST_MONGO_URL=mongodb://127.0.0.1:27017 npm test` using a local test instance. The integration test creates and removes its own randomly named database.

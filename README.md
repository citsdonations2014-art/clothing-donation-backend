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

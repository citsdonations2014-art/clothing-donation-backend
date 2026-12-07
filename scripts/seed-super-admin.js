import "dotenv/config";
import mongoose from "mongoose";
import connection from "../src/config/database.js";
import { ROLES } from "../src/constants/roles.js";
import User from "../src/models/User.model.js";
import { hashPassword } from "../src/utils/password.js";
import { registerValidator } from "../src/validators/auth.validator.js";

const seedInput = {
  fullName: process.env.SUPER_ADMIN_FULL_NAME,
  email: process.env.SUPER_ADMIN_EMAIL,
  mobileNumber: process.env.SUPER_ADMIN_MOBILE_NUMBER,
  password: process.env.SUPER_ADMIN_PASSWORD,
};

const validateSeedInput = () => {
  const missing = Object.entries(seedInput)
    .filter(([, value]) => !value?.trim())
    .map(([key]) => key);

  if (missing.length) {
    throw new Error(
      `Missing super-admin configuration: ${missing.join(", ")}.`,
    );
  }

  const { value, errors } = registerValidator({
    ...seedInput,
    confirmPassword: seedInput.password,
  });

  if (errors.length) {
    throw new Error(
      `Invalid super-admin details:\n- ${errors.map(({ message }) => message).join("\n- ")}`,
    );
  }

  return value;
};

const createSuperAdmin = async ({ fullName, email, mobileNumber, password }) => {
  const existingSuperAdmin = await User.findOne({ role: ROLES.SUPER_ADMIN })
    .select("email")
    .lean();

  if (existingSuperAdmin) {
    if (existingSuperAdmin.email === email) {
      console.info(`Super-admin ${email} is already seeded; no changes made.`);
      return;
    }

    throw new Error(
      "A super-admin already exists. This seed only bootstraps the first one.",
    );
  }

  const existingAccount = await User.findOne({
    $or: [{ email }, { mobileNumber }],
  })
    .select("email mobileNumber role")
    .lean();

  if (existingAccount) {
    throw new Error(
      "An account already uses this email or mobile number. The seed will not promote or modify existing accounts.",
    );
  }

  await User.create({
    fullName,
    email,
    mobileNumber,
    password: await hashPassword(password),
    role: ROLES.SUPER_ADMIN,
  });

  console.info(`Created super-admin account: ${email}`);
};

try {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set before running this seed.");
  }

  const validatedInput = validateSeedInput();
  await connection();
  await createSuperAdmin(validatedInput);
} catch (error) {
  console.error(`Super-admin seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

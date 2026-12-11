import mongoose from "mongoose";
import { ALL_ROLES, ROLES } from "../constants/roles.js";
import {
  EMAIL_REGEX,
  INDIAN_MOBILE_REGEX,
  collapseWhitespace,
  normalizeEmail,
  normalizeMobileNumber,
} from "../utils/normalize.js";

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      set: collapseWhitespace,
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      set: normalizeEmail,
      match: EMAIL_REGEX,
      maxlength: 254,
    },
    mobileNumber: {
      type: String,
      set: normalizeMobileNumber,
      match: INDIAN_MOBILE_REGEX,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ALL_ROLES,
      default: ROLES.DONOR,
    },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    profileImage: { type: String, default: null },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

userSchema.pre("validate", function requireAnIdentifier() {
  if (!this.email && !this.mobileNumber) {
    this.invalidate("email", "Either email or mobileNumber is required.");
  }
});

userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: "string" } } },
);
userSchema.index(
  { mobileNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { mobileNumber: { $type: "string" } },
  },
);
userSchema.index({ role: 1, isActive: 1, isDeleted: 1 });

userSchema.methods.canAuthenticate = function canAuthenticate() {
  return this.isActive && !this.isDeleted;
};

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    email: this.email ?? null,
    mobileNumber: this.mobileNumber ?? null,
    role: this.role,
    profileImage: this.profileImage,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

userSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.sessionVersion;
    delete ret.__v;
    return ret;
  },
});

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;

import mongoose from "mongoose";

export const AUTH_TOKEN_PURPOSES = Object.freeze({
  PASSWORD_RESET: "password_reset",
  EMAIL_VERIFICATION: "email_verification",
});

// Single-use secrets (reset links and email links). Only a hash is
// stored; the raw value exists only in the message delivered to the user.
const authTokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    purpose: {
      type: String,
      enum: Object.values(AUTH_TOKEN_PURPOSES),
      required: true,
    },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

authTokenSchema.index({ tokenHash: 1, purpose: 1 });
authTokenSchema.index({ user: 1, purpose: 1, createdAt: -1 });
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AuthToken =
  mongoose.models.AuthToken || mongoose.model("AuthToken", authTokenSchema);

export default AuthToken;

import mongoose from "mongoose";

// One document per login (device/browser). The refresh token itself is never
// stored, only its SHA-256 hash, which is replaced on every rotation.
const authSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    refreshTokenHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: {
      type: String,
      enum: ["logout", "password_reset", "token_reuse", "admin", null],
      default: null,
    },
    lastUsedAt: { type: Date, default: Date.now },
    userAgent: { type: String, maxlength: 256 },
    ipAddress: { type: String, maxlength: 64 },
  },
  { timestamps: true },
);

authSessionSchema.index({ user: 1, revokedAt: 1 });
// MongoDB removes sessions automatically once the refresh token has expired.
authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AuthSession =
  mongoose.models.AuthSession ||
  mongoose.model("AuthSession", authSessionSchema);

export default AuthSession;

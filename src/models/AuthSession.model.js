import mongoose from "mongoose";

const authSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    refreshTokenHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, default: 0 },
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

authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AuthSession =
  mongoose.models.AuthSession ||
  mongoose.model("AuthSession", authSessionSchema);

export default AuthSession;

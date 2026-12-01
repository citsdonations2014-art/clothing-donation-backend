import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { startTestServer, uniqueDonor } from "./helpers.js";

let request;
let stop;
let User;
let AuthSession;
let AuthToken;

before(async () => {
  ({ request, stop } = await startTestServer("main", {
    NODE_ENV: "development",
    AUTH_LOGIN_VERIFICATION_POLICY: "none",
    LOGIN_RATE_LIMIT_PER_IP: "1000",
    REGISTER_RATE_LIMIT_PER_IP: "1000",
    PASSWORD_RESET_RATE_LIMIT_PER_IP: "1000",
    VERIFICATION_RATE_LIMIT_PER_IP: "1000",
    VERIFICATION_RESEND_COOLDOWN_SECONDS: "1",
  }));
  ({ default: User } = await import("../src/models/User.model.js"));
  ({ default: AuthSession } = await import("../src/models/AuthSession.model.js"));
  ({ default: AuthToken } = await import("../src/models/AuthToken.model.js"));
});
after(() => stop());

const register = (overrides) => {
  const donor = uniqueDonor(overrides);
  return request("POST", "/register", { body: donor }).then((res) => ({ res, donor }));
};

const registerAndLogin = async () => {
  const { donor } = await register();
  const res = await request("POST", "/login", {
    body: { identifier: donor.email, password: donor.password },
  });
  assert.equal(res.status, 200);
  return { donor, res, accessToken: res.body.data.accessToken, cookie: res.cookie };
};

const fieldsOf = (res) => res.body.errors?.map((e) => e.field) ?? [];

describe("POST /register", () => {
  test("valid registration creates a donor and returns a safe user", async () => {
    const { res, donor } = await register({
      email: `  Mixed.Case${Date.now()}@Example.COM `,
      mobileNumber: "+91 91234 56789",
      fullName: "  Aditi   Upadhyay ",
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.message, "Registration successful");
    const { user } = res.body.data;
    assert.equal(user.email, donor.email.trim().toLowerCase());
    assert.equal(user.mobileNumber, "9123456789");
    assert.equal(user.fullName, "Aditi Upadhyay");
    assert.equal(user.role, "donor");
    assert.equal(user.isEmailVerified, false);
    assert.equal(user.password, undefined);
    assert.equal(res.body.data.accessToken, undefined, "no tokens on register");
    assert.equal(res.refreshCookie, undefined);

    const stored = await User.findById(user.id).select("+password").lean();
    assert.match(stored.password, /^\$2[aby]\$/);
    assert.equal(stored.confirmPassword, undefined);
  });

  test("missing required fields -> 422 listing each field", async () => {
    const res = await request("POST", "/register", { body: {} });
    assert.equal(res.status, 422);
    assert.equal(res.body.errorCode, "VALIDATION_ERROR");
    for (const field of ["fullName", "email", "mobileNumber", "password", "confirmPassword"]) {
      assert.ok(fieldsOf(res).includes(field), `expected error for ${field}`);
    }
  });

  test("invalid email -> 422", async () => {
    const { res } = await register({ email: "not-an-email" });
    assert.equal(res.status, 422);
    assert.deepEqual(fieldsOf(res), ["email"]);
  });

  test("invalid mobile number -> 422", async () => {
    for (const mobileNumber of ["12345", "5123456789", "98765432101"]) {
      const { res } = await register({ mobileNumber });
      assert.equal(res.status, 422, mobileNumber);
      assert.deepEqual(fieldsOf(res), ["mobileNumber"]);
    }
  });

  test("weak password -> 422", async () => {
    const { res } = await register({ password: "password", confirmPassword: "password" });
    assert.equal(res.status, 422);
    assert.deepEqual(fieldsOf(res), ["password"]);
  });

  test("password mismatch -> 422", async () => {
    const { res } = await register({ confirmPassword: "SecurePassword@124" });
    assert.equal(res.status, 422);
    assert.deepEqual(fieldsOf(res), ["confirmPassword"]);
  });

  test("duplicate email -> 409", async () => {
    const { donor } = await register();
    const { res } = await register({ email: donor.email.toUpperCase() });
    assert.equal(res.status, 409);
    assert.deepEqual(fieldsOf(res), ["email"]);
  });

  test("duplicate mobile -> 409", async () => {
    const { donor } = await register();
    const { res } = await register({ mobileNumber: `0${donor.mobileNumber}` });
    assert.equal(res.status, 409);
    assert.deepEqual(fieldsOf(res), ["mobileNumber"]);
  });

  test("concurrent duplicate registrations: exactly one succeeds", async () => {
    const donor = uniqueDonor();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => request("POST", "/register", { body: donor })),
    );
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
    assert.equal(await User.countDocuments({ email: donor.email }), 1);
  });

  test("attempt to register as admin is rejected", async () => {
    const { res, donor } = await register({ role: "admin", isActive: true, isEmailVerified: true });
    assert.equal(res.status, 422);
    assert.deepEqual(fieldsOf(res).sort(), ["isActive", "isEmailVerified", "role"]);
    assert.equal(await User.countDocuments({ email: donor.email }), 0);
  });

  test("NoSQL operator injection is rejected", async () => {
    const { res } = await register({ email: { $gt: "" } });
    assert.equal(res.status, 422);
  });

  test("malformed JSON body -> 400", async () => {
    const res = await request("POST", "/register", { body: "{bad json" });
    assert.equal(res.status, 400);
    assert.equal(res.body.errorCode, "INVALID_REQUEST_BODY");
  });

  test("array body -> 400", async () => {
    const res = await request("POST", "/register", { body: [] });
    assert.equal(res.status, 400);
  });
});

describe("POST /login", () => {
  test("login with email returns access token + HttpOnly refresh cookie", async () => {
    const { donor } = await register();
    const res = await request("POST", "/login", {
      body: { identifier: donor.email.toUpperCase(), password: donor.password },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.email, donor.email);
    assert.equal(res.body.data.tokenType, "Bearer");
    assert.ok(res.body.data.accessToken);
    assert.equal(res.body.data.refreshToken, undefined, "refresh token only in cookie");
    assert.match(res.refreshCookie, /HttpOnly/i);
    assert.match(res.refreshCookie, /SameSite=Strict/i);
    assert.match(res.refreshCookie, /Path=\/api\/v1\/auth/);
    const user = await User.findOne({ email: donor.email });
    assert.ok(user.lastLoginAt);
  });

  test("login with mobile number (any common format)", async () => {
    const { donor } = await register();
    const res = await request("POST", "/login", {
      body: { identifier: `+91-${donor.mobileNumber}`, password: donor.password },
    });
    assert.equal(res.status, 200);
  });

  test("incorrect password and unknown account give identical 401s", async () => {
    const { donor } = await register();
    const wrong = await request("POST", "/login", {
      body: { identifier: donor.email, password: "WrongPassword@1" },
    });
    const unknown = await request("POST", "/login", {
      body: { identifier: "nobody@example.com", password: "WrongPassword@1" },
    });
    assert.equal(wrong.status, 401);
    // `stack` is a development-only field added by errorMiddleware.
    const { stack: _a, ...wrongBody } = wrong.body;
    const { stack: _b, ...unknownBody } = unknown.body;
    assert.deepEqual(wrongBody, unknownBody);
    assert.equal(wrong.body.errorCode, "INVALID_CREDENTIALS");
  });

  test("deactivated account -> 403 (only after correct password)", async () => {
    const { donor } = await register();
    await User.updateOne({ email: donor.email }, { isActive: false });
    const res = await request("POST", "/login", {
      body: { identifier: donor.email, password: donor.password },
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.errorCode, "ACCOUNT_INACTIVE");
    const wrong = await request("POST", "/login", {
      body: { identifier: donor.email, password: "WrongPassword@1" },
    });
    assert.equal(wrong.status, 401, "status not revealed without password");
  });

  test("deleted account -> generic 401", async () => {
    const { donor } = await register();
    await User.updateOne({ email: donor.email }, { isDeleted: true, deletedAt: new Date() });
    const res = await request("POST", "/login", {
      body: { identifier: donor.email, password: donor.password },
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.errorCode, "INVALID_CREDENTIALS");
  });

  test("missing credentials -> 422", async () => {
    const res = await request("POST", "/login", { body: {} });
    assert.equal(res.status, 422);
    assert.deepEqual(fieldsOf(res).sort(), ["identifier", "password"]);
  });

  test("per-account limiter: 6th failed attempt -> 429", async () => {
    const { donor } = await register();
    const statuses = [];
    for (let i = 0; i < 6; i += 1) {
      const res = await request("POST", "/login", {
        body: { identifier: donor.email, password: "WrongPassword@1" },
      });
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
  });
});

describe("GET /me and authentication middleware", () => {
  test("returns the safe profile", async () => {
    const { accessToken, donor } = await registerAndLogin();
    const res = await request("GET", "/me", { token: accessToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.message, "User profile fetched successfully");
    assert.equal(res.body.data.user.email, donor.email);
    assert.equal(res.body.data.user.password, undefined);
  });

  test("without token -> 401", async () => {
    const res = await request("GET", "/me");
    assert.equal(res.status, 401);
    assert.equal(res.body.errorCode, "UNAUTHORIZED");
  });

  test("invalid JWT -> 401 INVALID_TOKEN", async () => {
    const res = await request("GET", "/me", { token: "not.a.jwt" });
    assert.equal(res.status, 401);
    assert.equal(res.body.errorCode, "INVALID_TOKEN");
  });

  test("token signed with another secret -> 401", async () => {
    const forged = jwt.sign({ sub: "x", typ: "access" }, "attacker-secret");
    const res = await request("GET", "/me", { token: forged });
    assert.equal(res.status, 401);
  });

  test("refresh token used as access token -> 401", async () => {
    const { cookie } = await registerAndLogin();
    const res = await request("GET", "/me", { token: cookie.split("=")[1] });
    assert.equal(res.status, 401);
  });

  test("expired access token -> 401 TOKEN_EXPIRED", async () => {
    const { accessToken } = await registerAndLogin();
    const { sub, sid } = jwt.decode(accessToken);
    const expired = jwt.sign(
      { sub, sid, typ: "access", exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.ACCESS_TOKEN_SECRET,
      { issuer: "donation-api" },
    );
    const res = await request("GET", "/me", { token: expired });
    assert.equal(res.status, 401);
    assert.equal(res.body.errorCode, "TOKEN_EXPIRED");
  });

  test("deactivated after login -> 403 immediately", async () => {
    const { accessToken, donor } = await registerAndLogin();
    await User.updateOne({ email: donor.email }, { isActive: false });
    const res = await request("GET", "/me", { token: accessToken });
    assert.equal(res.status, 403);
  });

  test("deleted after login -> 401", async () => {
    const { accessToken, donor } = await registerAndLogin();
    await User.updateOne({ email: donor.email }, { isDeleted: true });
    const res = await request("GET", "/me", { token: accessToken });
    assert.equal(res.status, 401);
  });
});

describe("refresh-token, logout", () => {
  test("rotation issues new tokens; the old refresh token is reuse-detected", async () => {
    const { cookie: first } = await registerAndLogin();
    const rotated = await request("POST", "/refresh-token", { cookie: first });
    assert.equal(rotated.status, 200);
    assert.ok(rotated.body.data.accessToken);
    assert.notEqual(rotated.cookie, first);

    // Replaying the old token revokes the whole session...
    const replay = await request("POST", "/refresh-token", { cookie: first });
    assert.equal(replay.status, 401);
    assert.equal(replay.body.errorCode, "SESSION_REVOKED");
    assert.match(replay.setCookies.join(";"), /refreshToken=;/, "cookie cleared");

    // ...so even the legitimately rotated token stops working.
    const after = await request("POST", "/refresh-token", { cookie: rotated.cookie });
    assert.equal(after.status, 401);
    const me = await request("GET", "/me", { token: rotated.body.data.accessToken });
    assert.equal(me.status, 401);
  });

  test("stored session holds only a hash of the refresh token", async () => {
    const { cookie } = await registerAndLogin();
    const raw = cookie.split("=")[1];
    const { sid } = jwt.decode(raw);
    const session = await AuthSession.findById(sid).select("+refreshTokenHash").lean();
    assert.match(session.refreshTokenHash, /^[a-f0-9]{64}$/);
    assert.notEqual(session.refreshTokenHash, raw);
  });

  test("missing refresh cookie -> 401", async () => {
    const res = await request("POST", "/refresh-token");
    assert.equal(res.status, 401);
  });

  test("expired refresh token -> 401 TOKEN_EXPIRED", async () => {
    const { cookie } = await registerAndLogin();
    const { sub, sid } = jwt.decode(cookie.split("=")[1]);
    const expired = jwt.sign(
      { sub, sid, typ: "refresh", jti: "x", exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.REFRESH_TOKEN_SECRET,
      { issuer: "donation-api" },
    );
    const res = await request("POST", "/refresh-token", { cookie: `refreshToken=${expired}` });
    assert.equal(res.status, 401);
    assert.equal(res.body.errorCode, "TOKEN_EXPIRED");
  });

  test("refresh from an untrusted Origin -> 403 (CSRF guard)", async () => {
    const { cookie } = await registerAndLogin();
    const res = await request("POST", "/refresh-token", {
      cookie,
      headers: { origin: "https://evil.example" },
    });
    assert.equal(res.status, 403);
    const ok = await request("POST", "/refresh-token", {
      cookie,
      headers: { origin: "http://localhost:5173" },
    });
    assert.equal(ok.status, 200);
  });

  test("logout revokes the session, clears the cookie, and is idempotent", async () => {
    const { cookie, accessToken } = await registerAndLogin();
    const res = await request("POST", "/logout", { cookie });
    assert.equal(res.status, 200);
    assert.equal(res.body.message, "Logged out successfully");
    assert.match(res.setCookies.join(";"), /refreshToken=;/);

    const reuse = await request("POST", "/refresh-token", { cookie });
    assert.equal(reuse.status, 401, "revoked refresh token unusable");
    const me = await request("GET", "/me", { token: accessToken });
    assert.equal(me.status, 401, "access token for revoked session rejected");

    const again = await request("POST", "/logout", { cookie });
    assert.equal(again.status, 200);
    const noCookie = await request("POST", "/logout");
    assert.equal(noCookie.status, 200);
  });
});

describe("forgot / reset password", () => {
  test("generic response for unknown accounts", async () => {
    const res = await request("POST", "/forgot-password", {
      body: { identifier: "ghost@example.com" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data, undefined);
  });

  test("full reset flow: token single-use, sessions revoked, new password works", async () => {
    const { donor, cookie } = await registerAndLogin();
    const forgot = await request("POST", "/forgot-password", {
      body: { identifier: donor.mobileNumber },
    });
    assert.equal(forgot.status, 200);
    const token = forgot.body.data.debug.token;
    assert.match(token, /^[a-f0-9]{64}$/);

    const stored = await AuthToken.findOne({ purpose: "password_reset" }).sort({ createdAt: -1 }).lean();
    assert.notEqual(stored.tokenHash, token, "only hash stored");

    const newPassword = "BrandNew#Pass99";
    const reset = await request("POST", "/reset-password", {
      body: { token, password: newPassword, confirmPassword: newPassword },
    });
    assert.equal(reset.status, 200);

    const reuse = await request("POST", "/reset-password", {
      body: { token, password: newPassword, confirmPassword: newPassword },
    });
    assert.equal(reuse.status, 400);
    assert.equal(reuse.body.errorCode, "INVALID_RESET_TOKEN");

    const oldSession = await request("POST", "/refresh-token", { cookie });
    assert.equal(oldSession.status, 401, "existing sessions revoked");

    const oldLogin = await request("POST", "/login", {
      body: { identifier: donor.email, password: donor.password },
    });
    assert.equal(oldLogin.status, 401);
    const newLogin = await request("POST", "/login", {
      body: { identifier: donor.email, password: newPassword },
    });
    assert.equal(newLogin.status, 200);
    assert.equal(newLogin.body.data.user.isEmailVerified, true);
  });

  test("invalid reset token -> 400", async () => {
    const res = await request("POST", "/reset-password", {
      body: { token: "a".repeat(64), password: "BrandNew#Pass99", confirmPassword: "BrandNew#Pass99" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.errorCode, "INVALID_RESET_TOKEN");
  });

  test("expired reset token -> 400", async () => {
    const { donor } = await register();
    const forgot = await request("POST", "/forgot-password", { body: { identifier: donor.email } });
    const token = forgot.body.data.debug.token;
    const user = await User.findOne({ email: donor.email });
    await AuthToken.updateMany({ user: user._id }, { expiresAt: new Date(Date.now() - 1000) });
    const res = await request("POST", "/reset-password", {
      body: { token, password: "BrandNew#Pass99", confirmPassword: "BrandNew#Pass99" },
    });
    assert.equal(res.status, 400);
  });

  test("weak new password -> 422", async () => {
    const res = await request("POST", "/reset-password", {
      body: { token: "a".repeat(64), password: "weak", confirmPassword: "weak" },
    });
    assert.equal(res.status, 422);
  });
});

describe("email verification", () => {
  test("registration sends an email link that verifies the account once", async () => {
    const { res } = await register();
    assert.equal(res.body.data.verification.emailVerificationSent, true);
    const token = res.body.data.debug.token;

    const confirm = await request("POST", "/verify-email/confirm", { body: { token } });
    assert.equal(confirm.status, 200);
    assert.equal(confirm.body.data.user.isEmailVerified, true);

    const again = await request("POST", "/verify-email/confirm", { body: { token } });
    assert.equal(again.status, 400);
  });

  test("resend is generic for unknown emails", async () => {
    const res = await request("POST", "/verify-email/request", {
      body: { email: "ghost@example.com" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data, undefined);
  });

});

describe("allowRoles middleware", () => {
  test("403 for wrong role, passes for permitted role, throws for unknown role", async () => {
    const { allowRoles } = await import("../src/middlewares/authorize.middleware.js");
    const run = (mw, user) =>
      new Promise((resolve) => mw({ user }, {}, (err) => resolve(err)));

    const adminOnly = allowRoles("admin", "super_admin");
    assert.equal((await run(adminOnly, { role: "donor" })).statusCode, 403);
    assert.equal((await run(adminOnly, undefined)).statusCode, 401);
    assert.equal(await run(adminOnly, { role: "admin" }), undefined);
    assert.throws(() => allowRoles("superuser"));
  });
});

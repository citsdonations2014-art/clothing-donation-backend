// Production-like configuration: email verification required at login,
// no delivery provider configured, default rate limits.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, uniqueDonor } from "./helpers.js";

let request;
let stop;
let User;

before(async () => {
  ({ request, stop } = await startTestServer("production", {
    NODE_ENV: "production",
    AUTH_LOGIN_VERIFICATION_POLICY: "email",
    COOKIE_SECURE: "true",
  }));
  ({ default: User } = await import("../src/models/User.model.js"));
});
after(() => stop());

test("registration works, but no debug token and no email sent without a provider", async () => {
  const donor = uniqueDonor();
  const res = await request("POST", "/register", { body: donor });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.debug, undefined);
  assert.equal(res.body.data.verification.emailVerificationSent, false);
  assert.equal(res.body.data.verification.loginRequires, "email");
});

test("unverified account cannot log in; verified account can (Secure cookie)", async () => {
  const donor = uniqueDonor();
  await request("POST", "/register", { body: donor });
  const body = { identifier: donor.email, password: donor.password };

  const blocked = await request("POST", "/login", { body });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.errorCode, "ACCOUNT_NOT_VERIFIED");
  assert.equal(blocked.body.stack, undefined, "no stack traces in production");

  await User.updateOne({ email: donor.email }, { isEmailVerified: true });
  const ok = await request("POST", "/login", { body });
  assert.equal(ok.status, 200);
  assert.match(ok.refreshCookie, /Secure/);
  assert.match(ok.refreshCookie, /HttpOnly/);
});

test("forgot-password returns 503 when no email provider is configured", async () => {
  const forgot = await request("POST", "/forgot-password", {
    body: { identifier: "someone@example.com" },
  });
  assert.equal(forgot.status, 503);
  assert.equal(forgot.body.errorCode, "SERVICE_UNAVAILABLE");

});

test("forgot-password is rate limited per IP (5/hour)", async () => {
  const statuses = [];
  for (let i = 0; i < 6; i += 1) {
    const res = await request("POST", "/forgot-password", {
      body: { identifier: "someone@example.com" },
    });
    statuses.push(res.status);
  }
  // One request was already used in the previous test.
  assert.equal(statuses.at(-1), 429);
  assert.ok(statuses.slice(0, 4).every((s) => s === 503));
});

test("helmet security headers are present, x-powered-by is not", async () => {
  const res = await request("GET", "/me");
  assert.equal(res.status, 401);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.ok(res.headers.get("strict-transport-security"));
  assert.equal(res.headers.get("x-powered-by"), null);
});

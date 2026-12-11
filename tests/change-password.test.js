import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import mongoose from "mongoose";
import { changePasswordValidator } from "../src/validators/auth.validator.js";

test("password change validation preserves credentials and rejects invalid input", () => {
  const currentPassword = " Short ";
  const newPassword = " A much longer password 42! ";
  const valid = changePasswordValidator({
    currentPassword,
    newPassword,
    confirmPassword: newPassword,
  });
  assert.deepEqual(valid.errors, []);
  assert.deepEqual(valid.value, { currentPassword, newPassword });

  const invalid = changePasswordValidator({
    currentPassword: { $ne: "" },
    newPassword: "weak",
    confirmPassword: "different",
    userId: "unexpected",
  });
  assert.deepEqual(invalid.errors.map(({ field }) => field), [
    "userId",
    "currentPassword",
    "newPassword",
    "confirmPassword",
  ]);
});

const mongoUrl = process.env.DONATION_TEST_MONGO_URL;

test("changing a password invalidates existing sessions and accepts the new password", {
  skip: !mongoUrl && "Set DONATION_TEST_MONGO_URL to run the MongoDB integration test.",
}, async (t) => {
  process.env.ACCESS_TOKEN_SECRET = randomUUID();
  process.env.REFRESH_TOKEN_SECRET = randomUUID();
  process.env.BCRYPT_SALT_ROUNDS = "4";
  const { default: app } = await import("../src/app.js");
  const { default: User } = await import("../src/models/User.model.js");
  const { default: AuthSession } = await import("../src/models/AuthSession.model.js");

  await mongoose.connect(mongoUrl, { dbName: `donation_test_${randomUUID()}` });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/auth`;

  const request = (method, path, body, cookie, origin) =>
    fetch(baseUrl + path, {
      method,
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        ...(cookie && { Cookie: cookie }),
        ...(origin && { Origin: origin }),
      },
      body: JSON.stringify(body),
    });
  const email = "password-change@example.test";
  const currentPassword = "OriginalPassword1!";
  const newPassword = " A new password longer than 18 characters 1! ";
  const passwords = { currentPassword, newPassword, confirmPassword: newPassword };
  const change = (body, cookie, origin) =>
    request("PATCH", "/me/password", body, cookie, origin);

  const registration = await request("POST", "/register", {
    fullName: "Sample Donor",
    email,
    mobileNumber: "7777777777",
    password: currentPassword,
    confirmPassword: currentPassword,
  });
  assert.equal(registration.status, 201);

  const login = (password) => request("POST", "/login", { identifier: email, password });
  const getCookies = (response) =>
    response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  const firstLogin = await login(currentPassword);
  assert.equal(firstLogin.status, 200);
  const firstSession = getCookies(firstLogin);
  const secondLogin = await login(currentPassword);
  assert.equal(secondLogin.status, 200);
  const secondSession = getCookies(secondLogin);

  // Sessions and users created before password changes have no version field.
  const user = await User.findOne({ email });
  await User.collection.updateOne({ _id: user._id }, { $unset: { sessionVersion: "" } });
  await AuthSession.collection.updateMany({ user: user._id }, { $unset: { sessionVersion: "" } });
  assert.equal((await request("GET", "/me", undefined, firstSession)).status, 200);
  assert.equal((await change(passwords)).status, 401);
  assert.equal((await change(passwords, firstSession, "https://example.test")).status, 403);

  const invalid = await change({ ...passwords, currentPassword: "IncorrectPassword1!" }, firstSession);
  assert.equal(invalid.status, 422);
  assert.equal((await invalid.json()).errors[0].field, "currentPassword");
  assert.equal((await request("GET", "/me", undefined, firstSession)).status, 200);

  const responses = await Promise.all([
    change(passwords, firstSession),
    change(passwords, secondSession),
  ]);
  assert.equal(responses.filter(({ status }) => status === 200).length, 1);
  const changed = responses.find(({ status }) => status === 200);
  assert.equal(getCookies(changed), "accessToken=; refreshToken=");

  const oldAccess = await request("GET", "/me", undefined, secondSession);
  assert.equal(oldAccess.status, 401);
  assert.equal((await oldAccess.json()).errorCode, "SESSION_REVOKED");
  const oldRefresh = await request("POST", "/refresh-token", undefined, secondSession);
  assert.equal(oldRefresh.status, 401);
  assert.equal((await oldRefresh.json()).errorCode, "SESSION_REVOKED");
  assert.equal((await login(currentPassword)).status, 401);

  const newLogin = await login(newPassword);
  assert.equal(newLogin.status, 200);
  const newSession = getCookies(newLogin);
  assert.equal((await request("GET", "/me", undefined, newSession)).status, 200);
  assert.equal((await request("POST", "/refresh-token", undefined, newSession)).status, 200);
});

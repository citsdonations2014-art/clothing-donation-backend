import crypto from "node:crypto";

/**
 * Boots the Express app against an isolated test database.
 * Requires TEST_DATABASE_URL (e.g. mongodb://127.0.0.1:27017). The tests
 * create and drop their own database, so never point this at real data.
 */
export async function startTestServer(name, env = {}) {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error("Set TEST_DATABASE_URL to run the auth tests.");

  Object.assign(process.env, {
    ACCESS_TOKEN_SECRET: crypto.randomBytes(48).toString("hex"),
    REFRESH_TOKEN_SECRET: crypto.randomBytes(48).toString("hex"),
    ACCESS_TOKEN_EXPIRY: "15m",
    REFRESH_TOKEN_EXPIRY: "7d",
    BCRYPT_SALT_ROUNDS: "4",
    ...env,
  });

  // Imported only after env is set, because config is read at import time.
  const { default: mongoose } = await import("mongoose");
  const { default: app } = await import("../src/app.js");
  const { assertAuthConfig } = await import("../src/config/auth.config.js");
  assertAuthConfig();

  const url = new URL(base);
  url.pathname = `/donation_auth_test_${name}`;
  await mongoose.connect(url.toString());
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/auth`;

  const request = async (method, path, { body, token, cookie, headers = {} } = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "content-type": "application/json" }),
        ...(token && { authorization: `Bearer ${token}` }),
        ...(cookie && { cookie }),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const setCookies = response.headers.getSetCookie();
    const refreshCookie = setCookies.find((c) => c.startsWith("refreshToken="));
    return {
      status: response.status,
      headers: response.headers,
      body: await response.json(),
      setCookies,
      refreshCookie,
      // "refreshToken=<value>" ready to send back, or undefined
      cookie: refreshCookie?.split(";")[0],
    };
  };

  const stop = async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  };

  return { request, stop, mongoose };
}

let counter = 0;
export const uniqueDonor = (overrides = {}) => {
  counter += 1;
  const n = String(Date.now() % 1e6).padStart(6, "0");
  const suffix = String(counter).padStart(3, "0");
  return {
    fullName: "Aditi Upadhyay",
    email: `donor${n}${suffix}@example.com`,
    mobileNumber: `9${n}${suffix}`.slice(0, 10),
    password: "SecurePassword@123",
    confirmPassword: "SecurePassword@123",
    ...overrides,
  };
};

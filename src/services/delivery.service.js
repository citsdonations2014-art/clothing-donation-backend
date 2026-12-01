import authConfig from "../config/auth.config.js";
import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

const maskEmail = (email) => {
  const [local = "", domain = ""] = String(email).split("@");
  return `${local.slice(0, 1)}***@${domain}`;
};
const consoleProvider = (channel, mask) => ({
  developmentOnly: true,
  async send({ to, subject }) {
    console.info(
      `[delivery:${channel}] message${subject ? ` "${subject}"` : ""} -> ${mask(to)} (console provider, body not logged)`,
    );
  },
});

const EMAIL_PROVIDERS = { console: consoleProvider("email", maskEmail) };

const defaultProvider = authConfig.isProduction ? undefined : "console";

const resolveProvider = (registry, name) => {
  const provider = registry[name ?? defaultProvider];
  if (!provider) return undefined;
  if (provider.developmentOnly && authConfig.isProduction) return undefined;
  return provider;
};

const emailProvider = () =>
  resolveProvider(EMAIL_PROVIDERS, process.env.EMAIL_PROVIDER);

export const isEmailDeliveryAvailable = () => Boolean(emailProvider());

const unavailable = () =>
  new ApiError(503, ERROR_MESSAGES.deliveryUnavailable, {
    errorCode: ERROR_CODES.SERVICE_UNAVAILABLE,
  });

export const assertEmailDeliveryAvailable = () => {
  if (!isEmailDeliveryAvailable()) throw unavailable();
};
export const sendEmail = async ({ to, subject, text }) => {
  const provider = emailProvider();
  if (!provider) throw unavailable();
  await provider.send({ to, subject, text });
};

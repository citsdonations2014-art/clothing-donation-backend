import nodemailer from "nodemailer";
import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
const smtpConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);
const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    })
  : undefined;

export const isEmailDeliveryAvailable = () => Boolean(transporter);

const unavailable = () =>
  new ApiError(503, ERROR_MESSAGES.deliveryUnavailable, {
    errorCode: ERROR_CODES.SERVICE_UNAVAILABLE,
  });

export const assertEmailDeliveryAvailable = () => {
  if (!isEmailDeliveryAvailable()) throw unavailable();
};

export const sendEmail = async ({ to, subject, text, html }) => {
  if (!isEmailDeliveryAvailable()) throw unavailable();
  await transporter.sendMail({
    from: SMTP_USER,
    to,
    subject,
    text,
    ...(html ? { html } : {}),
  });
};

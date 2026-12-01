import {
  DEFAULT_ERROR_CODES,
  DEFAULT_ERROR_MESSAGES,
} from "../constants/errorMessages.js";

export default class ApiError extends Error {
  constructor(statusCode, message, options = {}) {
    const isValidStatusCode =
      Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599;
    const safeStatusCode = isValidStatusCode ? statusCode : 500;
    super(
      message ??
        DEFAULT_ERROR_MESSAGES[safeStatusCode] ??
        DEFAULT_ERROR_MESSAGES[500],
      options.cause ? { cause: options.cause } : undefined,
    );

    this.name = "ApiError";
    this.statusCode = safeStatusCode;
    this.errorCode =
      options.errorCode ??
      DEFAULT_ERROR_CODES[safeStatusCode] ??
      DEFAULT_ERROR_CODES[500];
    this.details = options.details;
    this.errors = options.errors;
    this.isOperational = options.isOperational ?? true;

    Error.captureStackTrace?.(this, ApiError);
  }
}

import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

/**
 * Runs a validator ({ value, errors }) against req.body. On success req.body
 * is replaced with the whitelisted, normalized value.
 */
export const validate = (validator) => (req, res, next) => {
  const body = req.body ?? {};
  if (typeof body !== "object" || Array.isArray(body)) {
    return next(
      new ApiError(400, ERROR_MESSAGES.invalidRequest, {
        errorCode: ERROR_CODES.INVALID_REQUEST_BODY,
      }),
    );
  }

  const {
    value,
    errors,
    message,
    statusCode = 422,
    errorCode = ERROR_CODES.VALIDATION_ERROR,
  } = validator(body);
  if (errors.length) {
    return next(
      new ApiError(statusCode, message ?? ERROR_MESSAGES.validation, {
        errorCode,
        errors,
      }),
    );
  }

  req.body = value;
  return next();
};

export default validate;

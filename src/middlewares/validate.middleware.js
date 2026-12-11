import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

/**
 * Keeps the existing body contract and stores normalized route/query data in locals.
 */
export const validate = (validator, source = "body") => (req, res, next) => {
  const input = req[source] ?? {};
  if (typeof input !== "object" || Array.isArray(input)) {
    return next(
      new ApiError(400, ERROR_MESSAGES.invalidRequest, {
        errorCode: source === "body" ? ERROR_CODES.INVALID_REQUEST_BODY : ERROR_CODES.BAD_REQUEST,
      }),
    );
  }

  const {
    value,
    errors,
    message,
    statusCode = 422,
    errorCode = ERROR_CODES.VALIDATION_ERROR,
  } = validator(input);
  if (errors.length) {
    return next(
      new ApiError(statusCode, message ?? ERROR_MESSAGES.validation, {
        errorCode,
        errors,
      }),
    );
  }

  if (source === "body") req.body = value;
  else res.locals[source] = value;
  return next();
};

export default validate;

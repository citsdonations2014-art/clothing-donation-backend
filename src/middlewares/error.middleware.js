import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

const mongooseValidationErrors = (error) =>
  Object.values(error.errors ?? {}).flatMap((item) => {
    const field = item.path ?? item.properties?.path;
    if (typeof field !== "string" || !field) return [];

    const kind = item.kind ?? item.properties?.type;
    let message = `${field} is invalid.`;
    if (kind === "required") message = `${field} is required.`;
    else if (kind === "enum") message = `Select a valid ${field}.`;
    else if (kind === "regexp" || kind === "matches") {
      message = `${field} has an invalid format.`;
    }

    return [{ field, message }];
  });

function safeDevelopmentMessage(message) {
  return String(message)
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[DATABASE_URI]")
    .replace(
      /\b(password|passwd|token|authorization|secret)(\s*[:=]\s*)[^\s,;]+/gi,
      "$1$2[REDACTED]",
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/(?<!\w)\+?\d[\d ()-]{7,}\d(?!\w)/g, "[REDACTED_NUMBER]");
}

const safeApiErrors = (errors) => {
  if (!Array.isArray(errors)) return undefined;
  return errors.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const field = typeof item.field === "string" ? item.field : undefined;
    const message =
      typeof item.message === "string" ? item.message : undefined;
    if (!field || !message) return [];
    return [{ field, message: safeDevelopmentMessage(message) }];
  });
};

const duplicateKeyFields = (error) => {
  const fields = Object.keys(error.keyPattern ?? error.keyValue ?? {});
  return fields.map((field) => ({
    field,
    message: `${field} already exists.`,
  }));
};

const normalizeMulterError = (error) => {
  if (error.code === "INVALID_FILE_TYPE") {
    return {
      statusCode: 400,
      errorCode: ERROR_CODES.INVALID_FILE,
      message: ERROR_MESSAGES.invalidFile,
    };
  }

  if (error.code === "LIMIT_FILE_SIZE") {
    return {
      statusCode: 413,
      errorCode: ERROR_CODES.FILE_TOO_LARGE,
      message: ERROR_MESSAGES.fileTooLarge,
    };
  }

  if (error.name === "MulterError" || String(error.code).startsWith("LIMIT_")) {
    return {
      statusCode: 400,
      errorCode: ERROR_CODES.INVALID_FILE,
      message: ERROR_MESSAGES.invalidFile,
    };
  }

  return undefined;
};

const normalizeBodyParserError = (error) => {
  switch (error.type) {
    case "entity.parse.failed":
      return {
        statusCode: 400,
        errorCode: ERROR_CODES.INVALID_REQUEST_BODY,
        message: ERROR_MESSAGES.invalidJson,
      };
    case "entity.too.large":
      return {
        statusCode: 413,
        errorCode: ERROR_CODES.PAYLOAD_TOO_LARGE,
        message: ERROR_MESSAGES.payloadTooLarge,
      };
    case "encoding.unsupported":
    case "charset.unsupported":
      return {
        statusCode: 415,
        errorCode: ERROR_CODES.INVALID_REQUEST_BODY,
        message: ERROR_MESSAGES.unsupportedBody,
      };
    case "request.aborted":
    case "request.size.invalid":
      return {
        statusCode: 400,
        errorCode: ERROR_CODES.BAD_REQUEST,
        message: ERROR_MESSAGES.invalidRequest,
      };
    default:
      return undefined;
  }
};

const isDatabaseUnavailable = (error) => {
  const databaseErrorNames = new Set([
    "MongooseServerSelectionError",
    "MongoServerSelectionError",
    "MongoNetworkError",
    "MongoTimeoutError",
    "MongoTopologyClosedError",
  ]);
  const connectionErrorCodes = new Set([
    "ECONNREFUSED",
    "ECONNRESET",
    "ETIMEDOUT",
    "ENOTFOUND",
    "HOSTUNREACHABLE",
  ]);

  return (
    databaseErrorNames.has(error.name) ||
    error.name?.startsWith("Mongo") ||
    connectionErrorCodes.has(error.code) ||
    error.codeName === "HostUnreachable"
  );
};

const normalizeError = (error) => {
  if (error instanceof ApiError) {
    if (!error.isOperational) {
      return {
        statusCode: 500,
        errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
        message: ERROR_MESSAGES.internalServerError,
      };
    }

    return {
      statusCode: error.statusCode,
      errorCode: error.errorCode,
      message: safeDevelopmentMessage(error.message),
      errors: safeApiErrors(error.errors),
    };
  }

  if (error?.name === "ValidationError" && error.errors) {
    return {
      statusCode: 422,
      errorCode: ERROR_CODES.VALIDATION_ERROR,
      message: ERROR_MESSAGES.validation,
      errors: mongooseValidationErrors(error),
    };
  }

  if (error?.name === "CastError") {
    const field = typeof error.path === "string" ? error.path : undefined;
    return {
      statusCode: 400,
      errorCode: ERROR_CODES.INVALID_ID,
      message: ERROR_MESSAGES.invalidId,
      errors: field ? [{ field, message: `${field} is invalid.` }] : undefined,
    };
  }

  if (error?.code === 11000) {
    return {
      statusCode: 409,
      errorCode: ERROR_CODES.DUPLICATE_KEY,
      message: ERROR_MESSAGES.duplicate,
      errors: duplicateKeyFields(error),
    };
  }

  if (error?.name === "TokenExpiredError") {
    return {
      statusCode: 401,
      errorCode: ERROR_CODES.TOKEN_EXPIRED,
      message: ERROR_MESSAGES.expiredToken,
    };
  }

  if (error?.name === "JsonWebTokenError") {
    return {
      statusCode: 401,
      errorCode: ERROR_CODES.INVALID_TOKEN,
      message: ERROR_MESSAGES.invalidToken,
    };
  }

  const multerError = normalizeMulterError(error ?? {});
  if (multerError) return multerError;

  const bodyParserError = normalizeBodyParserError(error ?? {});
  if (bodyParserError) return bodyParserError;

  if (isDatabaseUnavailable(error ?? {})) {
    return {
      statusCode: 503,
      errorCode: ERROR_CODES.DATABASE_UNAVAILABLE,
      message: ERROR_MESSAGES.databaseUnavailable,
    };
  }

  return {
    statusCode: 500,
    errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
    message: ERROR_MESSAGES.internalServerError,
  };
};

export const errorMiddleware = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  const normalized = normalizeError(error);
  const response = {
    success: false,
    message: normalized.message,
    errorCode: normalized.errorCode,
  };

  if (normalized.errors?.length) response.errors = normalized.errors;

  if (process.env.NODE_ENV === "development" && error?.stack) {
    const stackFrames = error.stack.split("\n").slice(1).join("\n");
    response.stack = stackFrames
      ? `${normalized.message}\n${stackFrames}`
      : normalized.message;
  }

  return res.status(normalized.statusCode).json(response);
};

export default errorMiddleware;

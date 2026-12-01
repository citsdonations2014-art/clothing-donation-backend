import ApiError from "../utils/ApiError.js";
import { ERROR_CODES, ERROR_MESSAGES } from "../constants/errorMessages.js";

export const notFoundMiddleware = (req, res, next) => {
  next(
    new ApiError(404, ERROR_MESSAGES.routeNotFound, {
      errorCode: ERROR_CODES.ROUTE_NOT_FOUND,
    }),
  );
};

export default notFoundMiddleware;

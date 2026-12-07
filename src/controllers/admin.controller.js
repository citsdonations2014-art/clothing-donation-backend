import asyncHandler from "../middlewares/asyncHandler.middleware.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as authService from "../services/auth.service.js";

export const createAdmin = asyncHandler(async (req, res) => {
  const user = await authService.createAdmin(req.body);

  return sendSuccess(res, {
    statusCode: 201,
    message: "Admin account created successfully",
    data: { user: user.toSafeObject() },
  });
});

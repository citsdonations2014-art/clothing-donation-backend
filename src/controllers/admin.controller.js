import asyncHandler from "../middlewares/asyncHandler.middleware.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as authService from "../services/auth.service.js";
import { listPickupStaff as findPickupStaff } from "../services/donation.service.js";

export const createAdmin = asyncHandler(async (req, res) => {
  const user = await authService.createAdmin(req.body);

  return sendSuccess(res, {
    statusCode: 201,
    message: "Admin account created successfully",
    data: { user: user.toSafeObject() },
  });
});

export const createPickupStaff = asyncHandler(async (req, res) => {
  const user = await authService.createPickupStaff(req.body);
  return sendSuccess(res, { statusCode: 201, message: "Pickup staff account created.", data: { user: user.toSafeObject() } });
});

export const listPickupStaff = asyncHandler(async (req, res) => {
  const data = await findPickupStaff(res.locals.query);
  res.set("Cache-Control", "no-store");
  return sendSuccess(res, { message: "Pickup staff fetched.", data });
});

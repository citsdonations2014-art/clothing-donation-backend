import asyncHandler from "../middlewares/asyncHandler.middleware.js";
import { sendSuccess } from "../utils/apiResponse.js";
import * as serviceAreaService from "../services/serviceArea.service.js";

export const listEnabled = asyncHandler(async (req, res) => {
  const data = await serviceAreaService.listEnabledServiceAreas(res.locals.query);
  return sendSuccess(res, { message: "Pickup service areas fetched.", data });
});

export const list = asyncHandler(async (req, res) => {
  const data = await serviceAreaService.listServiceAreas(res.locals.query);
  return sendSuccess(res, { message: "Service areas fetched.", data });
});

export const create = asyncHandler(async (req, res) => {
  const serviceArea = await serviceAreaService.createServiceArea(req.body);
  return sendSuccess(res, { statusCode: 201, message: "Service area created.", data: { serviceArea } });
});

export const update = asyncHandler(async (req, res) => {
  const serviceArea = await serviceAreaService.updateServiceArea(res.locals.params.serviceAreaId, req.body);
  return sendSuccess(res, { message: "Service area updated.", data: { serviceArea } });
});

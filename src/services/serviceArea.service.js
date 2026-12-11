import ServiceArea from "../models/ServiceArea.model.js";
import ApiError from "../utils/ApiError.js";
import { paginate } from "../utils/page.js";

const serializeArea = (area) => ({
  id: String(area._id),
  city: area.city,
  enabled: area.enabled,
  localities: area.localities,
  pinCodes: area.pinCodes,
});

export const listServiceAreas = async (query) => {
  const filter = query.enabled === undefined ? {} : { enabled: query.enabled };
  const { items, pagination } = await paginate(ServiceArea.find(filter), query, { cityKey: 1 });
  return { serviceAreas: items.map(serializeArea), pagination };
};

export const listEnabledServiceAreas = (query) => listServiceAreas({ ...query, enabled: true });

export const createServiceArea = async (input) => {
  const area = await ServiceArea.create({ ...input, cityKey: input.city.toLowerCase() });
  return serializeArea(area);
};

export const updateServiceArea = async (id, input) => {
  const changes = input.city ? { ...input, cityKey: input.city.toLowerCase() } : input;
  const area = await ServiceArea.findByIdAndUpdate(
    id,
    { $set: changes },
    { returnDocument: "after", runValidators: true },
  ).lean();
  if (!area) throw new ApiError(404, "Service area was not found.");
  return serializeArea(area);
};

const unavailable = (field, message) => new ApiError(422, message, {
  errors: [{ field, message }],
});

export const getAvailableServiceArea = async ({ serviceAreaId, locality, pinCode }) => {
  const area = await ServiceArea.findOne({ _id: serviceAreaId, enabled: true }).lean();
  if (!area) throw unavailable("serviceAreaId", "Pickup is unavailable in this city.");

  const localityKey = locality.toLowerCase();
  if (area.localities.length && !area.localities.some((name) => name.toLowerCase() === localityKey)) {
    throw unavailable("locality", "Pickup is unavailable in this locality.");
  }
  if (area.pinCodes.length && !area.pinCodes.includes(pinCode)) {
    throw unavailable("pinCode", "Pickup is unavailable for this PIN code.");
  }
  return area;
};

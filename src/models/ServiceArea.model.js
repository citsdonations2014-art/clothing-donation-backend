import mongoose from "mongoose";
import { PIN_CODE_REGEX } from "../constants/donations.js";

const serviceAreaSchema = new mongoose.Schema(
  {
    city: { type: String, required: true, maxlength: 100 },
    cityKey: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: false },
    localities: [{ type: String, maxlength: 100 }],
    pinCodes: [{ type: String, match: PIN_CODE_REGEX }],
  },
  { timestamps: true },
);

serviceAreaSchema.index({ enabled: 1, cityKey: 1 });

const ServiceArea = mongoose.models.ServiceArea || mongoose.model("ServiceArea", serviceAreaSchema);
export default ServiceArea;

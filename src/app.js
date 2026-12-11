import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authConfig from "./config/auth.config.js";
import { DONATION_PHOTO_ROUTE } from "./constants/donations.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import donationRoutes, { donationPhotoRoutes, pickupRoutes } from "./routes/donation.routes.js";
import serviceAreaRoutes from "./routes/serviceArea.routes.js";
import notFoundMiddleware from "./middlewares/notFound.middleware.js";
import errorMiddleware from "./middlewares/error.middleware.js";

// Configuration of cors policy
const corsOption = {
  origin: authConfig.corsOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
};

const parseTrustProxy = (value) => {
  if (!value) return false;
  if (value === "true") return true;
  const hops = Number.parseInt(value, 10);
  return Number.isFinite(hops) ? hops : value;
};

const app = express();
// Needed behind a load balancer/reverse proxy so req.ip (rate limiting) and
// secure cookies work. E.g. TRUST_PROXY=1 for a single proxy hop.
app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY));
app.disable("x-powered-by");

app.use(helmet());
app.use(cors(corsOption));
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/donations", donationRoutes);
app.use(DONATION_PHOTO_ROUTE, donationPhotoRoutes);
app.use("/api/v1/pickups", pickupRoutes);
app.use("/api/v1/service-areas", serviceAreaRoutes);

// Register API routes above these terminal middlewares.
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;

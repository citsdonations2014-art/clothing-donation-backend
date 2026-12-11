import "dotenv/config";
import connection from "./src/config/database.js";
import { assertAuthConfig } from "./src/config/auth.config.js";
import app from "./src/app.js";
import Donation from "./src/models/Donation.model.js";
import ServiceArea from "./src/models/ServiceArea.model.js";

assertAuthConfig();

await connection();
await Promise.all([Donation.init(), ServiceArea.init()]);
app.listen(process.env.PORT, () => {
  console.log(`Server is running on ${process.env.PORT}`);
});

// Must be the first import: ES modules evaluate imports before the importing
// module's body, so env vars have to be loaded before any config module runs.
import "dotenv/config";
import connection from "./src/config/database.js";
import { assertAuthConfig } from "./src/config/auth.config.js";
import app from "./src/app.js";

assertAuthConfig();

await connection();
app.listen(process.env.PORT, () => {
  console.log(`Server is running on ${process.env.PORT}`);
});

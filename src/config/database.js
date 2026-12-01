import mongoose from "mongoose";

async function connection() {
  await mongoose.connect(process.env.DATABASE_URL);
  console.log("Database connection is happened successfully");
}

export default connection;

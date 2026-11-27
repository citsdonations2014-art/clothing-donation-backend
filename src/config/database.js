import mongoose from "mongoose";

async function connection() {
  try {
    await mongoose.connect(process.env.DATABASE_URL);
    console.log("Database connection is happened successfully");
  } catch (error) {
    console.log(error);
  }
}

export default connection;

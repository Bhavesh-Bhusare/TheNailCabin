import mongoose from "mongoose";

// Wrap any `$`-prefixed keys that reach a query filter in `$eq`, so request
// data can never inject query operators. Code that needs a real operator in a
// filter must wrap it with `mongoose.trusted()`.
mongoose.set("sanitizeFilter", true);

let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

export async function mongoConnection() {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    console.log(" Connecting to MongoDB...");

    cached.promise = mongoose
      .connect(process.env.MONGO_URI, {
        user: process.env.MONGO_USER,
        pass: process.env.MONGO_PASS,
        retryWrites: true,
        w: "majority",
      })
      .then((mongoose) => {
        console.log(" MongoDB Connected");
        return mongoose;
      })
      .catch((error) => {
        console.error(" MongoDB Connection Error:", error.message);
        throw error;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

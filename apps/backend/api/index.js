import "dotenv/config";
import app from "../app.js";
import { mongoConnection } from "../config/mongo.js";

// Vercel serverless entry point: connect once per cold start (the connection
// is cached and reused by later invocations of a warm function).
await mongoConnection();

export default app;

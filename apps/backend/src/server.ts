// Local / long-running entry point (`npm run dev`, `npm start`).
// On Vercel the exported app in src/app.ts is used directly.
import "dotenv/config";
import http from "node:http";
import app from "./app.js";
import { mongoConnection, mongoDisconnect } from "./config/mongo.js";
import { logger } from "./lib/logger.js";

await mongoConnection();

const PORT = Number(process.env.PORT) || 3500;
const server = http.createServer(app).listen(PORT, () => {
  logger.info(`API listening on http://localhost:${PORT}`);
});

function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  server.close(async () => {
    await mongoDisconnect().catch(() => {});
    process.exit(0);
  });
  // Force exit if open connections keep the server alive.
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// An unknown error leaves the process in an unknown state: log it and exit so
// the process manager restarts a clean one, instead of carrying on silently.
process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "Uncaught exception");
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "Unhandled promise rejection");
  process.exit(1);
});

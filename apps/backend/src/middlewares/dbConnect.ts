import type { RequestHandler } from "express";
import { mongoConnection } from "../config/mongo.js";

/** Makes sure MongoDB is connected before a handler runs (cached after the first call). */
export const ensureDb: RequestHandler = (_req, _res, next) => {
  mongoConnection().then(() => next(), next);
};

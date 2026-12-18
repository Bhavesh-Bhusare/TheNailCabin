import { MongoMemoryReplSet } from "mongodb-memory-server";

// One throwaway MongoDB replica set for the whole run (replica set mode, so
// transactions behave as in production). Nothing touches a real database.
export default async function setup({ provide }) {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    binary: { version: "7.0.14" },
  });
  provide("mongoUri", replSet.getUri("nail_cabin_test"));
  return async () => {
    await replSet.stop();
  };
}

// Helpers for command-line scripts that write to a database.

/** "host:port/dbname" from a MongoDB URI, without credentials. */
export function databaseHost(uri: string): string {
  try {
    const url = new URL(uri);
    return `${url.host}${url.pathname}`;
  } catch {
    return "(unparseable MONGO_URI)";
  }
}

const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "::1",
  "mongo",
]);

/** True only when every host in the URI is this machine (or the compose service). */
export function isLocalDatabase(uri: string): boolean {
  if (!uri.startsWith("mongodb://")) return false; // mongodb+srv is always remote
  const hosts = uri
    .replace(/^mongodb:\/\/([^@/]*@)?/, "")
    .split(/[/?]/)[0]
    .split(",");
  return (
    hosts.length > 0 &&
    hosts.every((h) => LOCAL_HOSTS.has(h.replace(/:\d+$/, "")))
  );
}

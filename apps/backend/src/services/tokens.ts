import crypto from "node:crypto";

// No 0/O, 1/I/L: easy to read out over the phone.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** "NC-7K3P9Q" */
export function newReference(): string {
  let code = "";
  for (const byte of crypto.randomBytes(6))
    code += ALPHABET[byte % ALPHABET.length];
  return `NC-${code}`;
}

/** A secret token for the customer's manage link, and the hash stored in the database. */
export function newManageToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Create an admin account from the command line.
//
//   npm run create-admin
//
// The public API has no registration endpoint; this script is the only way to
// add an admin. It connects with MONGO_URI / MONGO_USER / MONGO_PASS from the
// environment (or apps/backend/.env), shows which database host it will write to,
// and asks for confirmation before creating anything.
import "dotenv/config";
import readline from "node:readline";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { AdminModel } from "../src/models/Admin.js";
import { databaseHost } from "./lib/db-target.js";

const MIN_PASSWORD_LENGTH = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: Boolean(process.stdin.isTTY),
});
// Reading through the iterator works for typed and piped input alike
// (rl.question drops lines that arrive before it is called).
const lines = rl[Symbol.asyncIterator]();

// While muted, characters typed in a terminal are not echoed. readline has no
// public API for this; _writeToOutput is the documented-by-convention hook.
type MutableInterface = readline.Interface & {
  _writeToOutput: (text: string) => void;
};
const output = rl as MutableInterface;
let muted = false;
const writeToOutput = output._writeToOutput.bind(rl);
output._writeToOutput = (text) => {
  if (!muted) writeToOutput(text);
};

async function nextLine(): Promise<string> {
  const { value, done } = await lines.next();
  if (done) throw new Error("Input ended before all questions were answered.");
  return value;
}

async function ask(question: string) {
  process.stdout.write(question);
  return (await nextLine()).trim();
}

// Prompt without echoing what is typed.
async function askHidden(question: string) {
  process.stdout.write(question);
  muted = true;
  try {
    return await nextLine();
  } finally {
    muted = false;
    process.stdout.write("\n");
  }
}

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is not set.");

  const host = databaseHost(uri);
  console.log(`\nTarget database: ${host}\n`);

  const name = await ask("Name: ");
  if (name.length < 2) throw new Error("Name must be at least 2 characters.");

  const email = (await ask("Email: ")).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw new Error("Invalid email address.");

  const password = await askHidden("Password (min 12 chars): ");
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new Error(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  const confirm = await askHidden("Confirm password: ");
  if (password !== confirm) throw new Error("Passwords do not match.");

  const answer = await ask(
    `Create admin <${email}> on ${host}? Type "yes" to continue: `,
  );
  if (answer !== "yes") {
    console.log("Aborted. Nothing was written.");
    return;
  }

  await mongoose.connect(uri, {
    user: process.env.MONGO_USER || undefined,
    pass: process.env.MONGO_PASS || undefined,
    serverSelectionTimeoutMS: 10000,
  });

  const existing = await AdminModel.findOne({ email });
  if (existing) throw new Error("An admin with this email already exists.");

  await AdminModel.create({
    name,
    email,
    password: await bcrypt.hash(password, 12),
  });

  console.log(`Admin <${email}> created.`);
}

main()
  .then(() => {
    process.exitCode = 0;
  })
  .catch((error) => {
    console.error(
      `Error: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  });

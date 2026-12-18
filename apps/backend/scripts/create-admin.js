// Create an admin account from the command line.
//
//   npm run create-admin
//
// The public API has no registration endpoint; this script is the only way to
// add an admin. It connects with MONGO_URI / MONGO_USER / MONGO_PASS from the
// environment (or Backend/.env), shows which database host it will write to,
// and asks for confirmation before creating anything.
import "dotenv/config";
import readline from "node:readline";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import AdminModel from "../models/Admin.model.js";

const MIN_PASSWORD_LENGTH = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true,
});

function ask(question) {
  return new Promise((resolve) => rl.question(question, (a) => resolve(a.trim())));
}

// Prompt without echoing what is typed.
function askHidden(question) {
  return new Promise((resolve) => {
    const originalWrite = rl._writeToOutput;
    rl._writeToOutput = (text) => {
      if (text.includes(question)) originalWrite.call(rl, text);
    };
    rl.question(question, (answer) => {
      rl._writeToOutput = originalWrite;
      rl.output.write("\n");
      resolve(answer);
    });
  });
}

function databaseHost(uri) {
  try {
    const url = new URL(uri);
    return `${url.host}${url.pathname}`;
  } catch {
    return "(unparseable MONGO_URI)";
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
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  const confirm = await askHidden("Confirm password: ");
  if (password !== confirm) throw new Error("Passwords do not match.");

  const answer = await ask(`Create admin <${email}> on ${host}? Type "yes" to continue: `);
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
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  });

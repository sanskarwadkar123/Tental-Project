
import readline from "node:readline";
import process from "node:process";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import { env } from "../config/env";
import { connectDatabase } from "../database/connect";
import User from "../modules/users/user.model";

function ask(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askPassword(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error("A terminal is required to enter the password securely."));
      return;
    }

    process.stdout.write("Super Admin password (input hidden): ");

    process.stdin.setRawMode(true);
    process.stdin.resume();

    let password = "";

    const finish = (value: string) => {
      process.stdin.removeListener("data", onData);
      process.stdin.setRawMode(false);
      process.stdout.write("\n");
      resolve(value);
    };

    const onData = (chunk: Buffer) => {
      const input = chunk.toString("utf8");

      if (input === "\u0003") {
        process.stdin.removeListener("data", onData);
        process.stdin.setRawMode(false);
        process.stdout.write("\n");
        reject(new Error("Operation cancelled."));
        return;
      }

      if (input === "\r" || input === "\n") {
        finish(password);
        return;
      }

      if (input === "\u007f" || input === "\b") {
        password = password.slice(0, -1);
        return;
      }

      if (input >= " " && input.length === 1) {
        password += input;
      }
    };

    process.stdin.on("data", onData);
  });
}

async function main() {
  if (!env.mongoUri) {
    throw new Error("MONGODB_URI is not configured.");
  }

  const existingAdmin = await User.exists({
    role: "Super Admin",
  });

  if (existingAdmin) {
    throw new Error("A Super Admin already exists. Bootstrap refused.");
  }

  const name = await ask("Super Admin name: ");
  const email = (await ask("Super Admin email: ")).toLowerCase();
  const password = await askPassword();

  if (name.length < 2 || name.length > 100) {
    throw new Error("Name must contain between 2 and 100 characters.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }

  if (
    password.length < 12 ||
    password.length > 128 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^a-zA-Z0-9]/.test(password)
  ) {
    throw new Error(
      "Password must be 12-128 characters and contain uppercase, lowercase, number and special character."
    );
  }

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new Error("An account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await User.create({
    name,
    email,
    passwordHash,
    role: "Super Admin",
    status: "Active",
  });

  console.log("\nSuper Admin created successfully.");
  console.log(`Email: ${email}`);
  console.log("Role: Super Admin");
  console.log("Password: Hidden");
}

async function run() {
  try {
    await connectDatabase();
    await main();
  } catch (error) {
    console.error(
      "\nBootstrap failed:",
      error instanceof Error ? error.message : error
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

run();

// Loads .env so importing ~/env (pulled in by the tRPC context and db
// modules) passes validation outside of `next dev`. Tests never connect to
// the database — every db call is mocked — so a placeholder URL is enough
// when no .env exists.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

try {
  const raw = readFileSync(resolve(__dirname, ".env"), "utf-8");
  for (const line of raw.split("\n")) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]!] === undefined) {
      process.env[match[1]!] = (match[2] ?? "").replace(/^["']|["']$/g, "");
    }
  }
} catch {
  // No .env file — fall through to the placeholders below.
}

process.env.DATABASE_URL ??=
  "postgresql://placeholder:placeholder@localhost:5432/placeholder";
process.env.BETTER_AUTH_SECRET ??= "test-secret";

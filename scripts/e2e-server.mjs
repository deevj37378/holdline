// Starts the server the browser tests use: its own port, build folder and database,
// with every outside service switched off. Never touches the dev server or its data.
import { spawnSync, spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import postgres from "postgres";

const port = process.env.E2E_PORT ?? "3100";
let base = process.env.DATABASE_URL;
if (!base && existsSync(".env.local")) base = /^DATABASE_URL=(.*)$/m.exec(readFileSync(".env.local", "utf8"))?.[1]?.replace(/^"|"$/g, "");
if (!base) base = "postgres://holdline:holdline@localhost:54329/holdline";
const u = new URL(base);
if (!["localhost", "127.0.0.1"].includes(u.hostname)) throw new Error("Browser tests only run against a local database.");
const dbName = "holdline_e2e";
const admin = postgres(base, { max: 1, onnotice: () => {} });
const [exists] = await admin`select 1 from pg_database where datname = ${dbName}`;
if (!exists) await admin.unsafe(`create database ${dbName}`);
await admin.end();
u.pathname = `/${dbName}`;

const env = {
  ...process.env,
  DATABASE_URL: u.toString(),
  NEXT_DIST_DIR: ".next-e2e",
  BETTER_AUTH_URL: `http://localhost:${port}`,
  BETTER_AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else-0000",
  // A throwaway key: e2e data is never real.
  HOLDLINE_DATA_KEY: Buffer.alloc(32, 7).toString("base64"),
  CLOUDFLARE_API_TOKEN: "",
  CLOUDFLARE_ACCOUNT_ID: "",
  SAFE_BROWSING_KEY: "",
  SAFE_BROWSING_API_KEY: "",
  GROQ_API_KEY: "",
  ANTHROPIC_API_KEY: "",
  GEMINI_API_KEY: "",
  VAPID_PRIVATE_KEY: "",
  RESEND_API_KEY: "",
  RESEND_WEBHOOK_SECRET: "",
  RESEND_INBOUND_DOMAIN: "",
};
const m = spawnSync("npx", ["drizzle-kit", "migrate"], { env, stdio: "ignore" });
if (m.status !== 0) throw new Error("Migrating the e2e database failed.");
const child = spawn("npx", ["next", "dev", "-p", port], { env, stdio: "inherit" });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));

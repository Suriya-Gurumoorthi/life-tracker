#!/usr/bin/env node
/**
 * Deploys the API to a private Hugging Face Docker Space.
 *
 *   HF_TOKEN=hf_... node scripts/deploy-space.mjs <owner>/<space> [--app-url https://...] [--init-secrets]
 *
 * - creates the Space (private, Docker) if it does not exist
 * - uploads the staged monorepo (scripts/stage-space.sh) as one commit; the Space rebuilds
 * - --app-url sets the APP_URL variable (the web app's public URL)
 * - --init-secrets generates and stores BETTER_AUTH_SECRET (first deploy only: it signs sessions)
 *
 * DATABASE_URL, AI_API_KEY and Google keys are set by you in the Space settings.
 * Behind a proxy, run with NODE_USE_ENV_PROXY=1.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HF = process.env.HF_ENDPOINT ?? "https://huggingface.co";
const token = process.env.HF_TOKEN;
const [repo, ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(name);
const option = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};

if (!token || !repo?.includes("/")) {
  console.error("Usage: HF_TOKEN=... node scripts/deploy-space.mjs <owner>/<space> [--app-url URL] [--init-secrets]");
  process.exit(1);
}

async function hf(method, url, body, type = "application/json") {
  const res = await fetch(`${HF}${url}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": type } : {}) },
    body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const [owner, name] = repo.split("/");
const who = await hf("GET", "/api/whoami-v2");
console.log(`Signed in to Hugging Face as ${who.name}`);

// 1. Create the Space if needed.
const exists = await fetch(`${HF}/api/spaces/${repo}`, { headers: { authorization: `Bearer ${token}` } }).then((r) => r.ok);
if (!exists) {
  await hf("POST", "/api/repos/create", {
    type: "space",
    name,
    ...(owner !== who.name ? { organization: owner } : {}),
    private: true,
    sdk: "docker",
  });
  console.log(`Created private Space ${repo}`);
}

// 2. Stage and upload in one commit.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const staged = execFileSync(path.join(root, "scripts/stage-space.sh"), { encoding: "utf8" }).trim().split("\n").pop();
const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else files.push(path.relative(staged, full));
  }
})(staged);

const lines = [
  { key: "header", value: { summary: "Deploy Life Tracker API", description: "" } },
  ...files.map((f) => ({
    key: "file",
    value: { path: f.split(path.sep).join("/"), encoding: "base64", content: readFileSync(path.join(staged, f)).toString("base64") },
  })),
];
await hf("POST", `/api/spaces/${repo}/commit/main`, lines.map((l) => JSON.stringify(l)).join("\n"), "application/x-ndjson");
console.log(`Uploaded ${files.length} files; the Space is rebuilding`);

// 3. Settings.
await hf("POST", `/api/spaces/${repo}/variables`, { key: "NODE_ENV", value: "production" });
const appUrl = option("--app-url");
if (appUrl) {
  await hf("POST", `/api/spaces/${repo}/variables`, { key: "APP_URL", value: appUrl.replace(/\/$/, "") });
  console.log(`APP_URL = ${appUrl}`);
}
if (flag("--init-secrets")) {
  await hf("POST", `/api/spaces/${repo}/secrets`, { key: "BETTER_AUTH_SECRET", value: randomBytes(32).toString("base64url") });
  console.log("Stored a new BETTER_AUTH_SECRET");
}

const host = `${owner}-${name}`.toLowerCase().replace(/[^a-z0-9-]/g, "-");
console.log(`\nSpace:   ${HF}/spaces/${repo}\nAPI URL: https://${host}.hf.space  (use as API_URL for the web app)`);

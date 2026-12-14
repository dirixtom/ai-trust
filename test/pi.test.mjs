// The Pi extension: it hands each tool call to the guard, blocks what the guard denies and asks on an ask door.
// Run with `node --test`. Node 18+, no dependencies. Needs python3 on PATH, like the guard tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXTENSION = join(ROOT, "pi", "ai-trust.js");

const DOORS = {
  doors: [
    { name: "Destroy infra", tool: "Bash", match: "\\b(tofu|terraform)\\s+destroy\\b", instead: "Run tofu plan -destroy." },
    { name: "Apply infra", tool: "Bash", match: "\\b(tofu|terraform)\\s+apply\\b", action: "ask" },
    { name: "Write secrets", tool: "Write", match: "\\.env\\b" },
  ],
};

function project(doors = DOORS) {
  const dir = mkdtempSync(join(tmpdir(), "ai-trust-pi-"));
  mkdirSync(join(dir, ".git"));
  mkdirSync(join(dir, ".claude"));
  writeFileSync(join(dir, ".claude", "one-way-doors.json"), JSON.stringify(doors));
  return dir;
}

// The extension's handler, loaded from the repository (guard in ../hooks) or from a copy with no guard beside it.
async function handler(file = EXTENSION) {
  const { default: extension } = await import(file);
  let registered;
  extension({ on: (name, fn) => (name === "tool_call" ? (registered = fn) : null) });
  assert.equal(typeof registered, "function");
  return registered;
}

// Calls the handler as Pi does, with an empty home so no user register applies.
async function call(dir, toolName, input, { ui, env = {}, file } = {}) {
  const saved = { ...process.env };
  Object.assign(process.env, { HOME: mkdtempSync(join(tmpdir(), "ai-trust-home-")) }, env);
  delete process.env.CLAUDE_PROJECT_DIR;
  const asked = [];
  const ctx = {
    cwd: dir,
    hasUI: ui !== undefined,
    ui: { confirm: async (title, message) => (asked.push(message), ui) },
  };
  try {
    const fn = await handler(file);
    const result = await fn({ type: "tool_call", toolCallId: "t", toolName, input }, ctx);
    return { result, asked };
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
}

test("a deny door blocks the bash tool with the guard's reason", async () => {
  const { result } = await call(project(), "bash", { command: "cd infra && tofu destroy -auto-approve" });
  assert.equal(result.block, true);
  assert.match(result.reason, /One-way door: Destroy infra/);
  assert.match(result.reason, /Run tofu plan -destroy\./);
});

test("a call no door matches passes", async () => {
  assert.equal((await call(project(), "bash", { command: "tofu plan" })).result, undefined);
  assert.equal((await call(project(), "read", { path: "README.md" })).result, undefined);
});

test("Pi's tool names map to the names registers use", async () => {
  const { result } = await call(project(), "write", { path: "app/.env", content: "x" });
  assert.match(result.reason, /One-way door: Write secrets/);
});

test("an ask door asks the user and passes when they approve", async () => {
  const { result, asked } = await call(project(), "bash", { command: "tofu apply" }, { ui: true });
  assert.equal(result, undefined);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /One-way door: Apply infra/);
});

test("an ask door blocks when the user declines", async () => {
  const { result, asked } = await call(project(), "bash", { command: "tofu apply" }, { ui: false });
  assert.equal(asked.length, 1);
  assert.equal(result.block, true);
  assert.match(result.reason, /did not approve/);
});

test("an ask door blocks without asking when Pi has no UI", async () => {
  const { result, asked } = await call(project(), "bash", { command: "tofu apply" });
  assert.deepEqual(asked, []);
  assert.equal(result.block, true);
  assert.match(result.reason, /One-way door: Apply infra/);
});

test("a copy outside the package finds the guard in .agents/hooks from a subfolder", async () => {
  const dir = project();
  mkdirSync(join(dir, ".agents", "hooks"), { recursive: true });
  copyFileSync(join(ROOT, "hooks", "guard_one_way_doors.py"), join(dir, ".agents", "hooks", "guard_one_way_doors.py"));
  // .mjs, since Node 18 loads a .js file with no package.json above it as CommonJS. Pi loads either through jiti.
  const copy = join(dir, ".pi", "extensions", "ai-trust.mjs");
  mkdirSync(dirname(copy), { recursive: true });
  copyFileSync(EXTENSION, copy);
  const sub = join(dir, "infra", "prod");
  mkdirSync(sub, { recursive: true });
  assert.match((await call(sub, "bash", { command: "tofu destroy" }, { file: copy })).result.reason, /Destroy infra/);
});

test("with no guard file every tool passes", async () => {
  const dir = project();
  const copy = join(mkdtempSync(join(tmpdir(), "ai-trust-ext-")), "ai-trust.mjs");
  copyFileSync(EXTENSION, copy);
  assert.equal((await call(dir, "bash", { command: "tofu destroy" }, { file: copy })).result, undefined);
});

test("with no python3 on PATH every tool passes", async () => {
  const empty = mkdtempSync(join(tmpdir(), "ai-trust-path-"));
  assert.equal((await call(project(), "bash", { command: "tofu destroy" }, { env: { PATH: empty } })).result, undefined);
});

test("package.json makes the repository a Pi package with the extension and the core skills", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.ok(pkg.keywords.includes("pi-package"));
  assert.deepEqual(pkg.pi, { extensions: ["./pi/ai-trust.js"], skills: ["./skills"] });
  assert.ok(pkg.files.includes("pi"));
});

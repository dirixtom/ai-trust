// The OpenCode plugin: it hands each tool call to the guard and blocks what the guard denies.
// Run with `node --test`. Node 18+, no dependencies. Needs python3 on PATH, like the guard tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = join(ROOT, "opencode", "ai-trust.js");
const plugin = await import(PLUGIN);

const DOORS = {
  doors: [
    { name: "Destroy infra", tool: "Bash", match: "\\b(tofu|terraform)\\s+destroy\\b", instead: "Run tofu plan -destroy." },
    { name: "Apply infra", tool: "Bash", match: "\\b(tofu|terraform)\\s+apply\\b", action: "ask" },
    { name: "Send a message", tool: "mcp__.*__(.*_)?send_mail" },
  ],
};

// A repository bootstrapped the way `ai-trust repo` does it: the guard in .agents/hooks, a register in .claude.
function project({ guard = true, doors = DOORS } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ai-trust-opencode-"));
  mkdirSync(join(dir, ".git"));
  if (guard) {
    mkdirSync(join(dir, ".agents", "hooks"), { recursive: true });
    copyFileSync(join(ROOT, "hooks", "guard_one_way_doors.py"), join(dir, ".agents", "hooks", "guard_one_way_doors.py"));
  }
  mkdirSync(join(dir, ".claude"));
  writeFileSync(join(dir, ".claude", "one-way-doors.json"), JSON.stringify(doors));
  return dir;
}

// Calls the plugin's hook as OpenCode does, with an empty home so no user register applies.
async function call(dir, tool, args, env = {}) {
  const saved = { ...process.env };
  Object.assign(process.env, { HOME: mkdtempSync(join(tmpdir(), "ai-trust-home-")) }, env);
  delete process.env.CLAUDE_PROJECT_DIR;
  try {
    const hooks = await plugin.AiTrust({ directory: dir, worktree: dir });
    await hooks["tool.execute.before"]({ tool, sessionID: "s", callID: "c" }, { args });
    return null;
  } catch (err) {
    return err.message;
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
}

test("the module exports only the plugin, since OpenCode loads every export as one", () => {
  assert.deepEqual(Object.keys(plugin), ["AiTrust"]);
});

test("a deny door blocks the bash tool with the guard's reason", async () => {
  const reason = await call(project(), "bash", { command: "cd infra && tofu destroy -auto-approve" });
  assert.match(reason, /One-way door: Destroy infra/);
  assert.match(reason, /Run tofu plan -destroy\./);
});

test("a call no door matches passes", async () => {
  assert.equal(await call(project(), "bash", { command: "tofu plan" }), null);
  assert.equal(await call(project(), "read", { filePath: "README.md" }), null);
});

test("an MCP tool, named <server>_<tool> by OpenCode, matches a door written for mcp__<server>__<tool>", async () => {
  assert.match(await call(project(), "outlook_send_mail", { to: "x" }), /One-way door: Send a message/);
  assert.equal(await call(project(), "outlook_save_draft", { to: "x" }), null);
});

test("an ask door denies, since OpenCode cannot ask", async () => {
  const reason = await call(project(), "bash", { command: "tofu apply" });
  assert.match(reason, /One-way door: Apply infra/);
  assert.match(reason, /cannot ask for approval/);
});

test("the guard is found from a subfolder of the project", async () => {
  const dir = project();
  const sub = join(dir, "infra", "prod");
  mkdirSync(sub, { recursive: true });
  assert.match(await call(sub, "bash", { command: "tofu destroy" }), /Destroy infra/);
});

test("with no guard file every tool passes", async () => {
  assert.equal(await call(project({ guard: false }), "bash", { command: "tofu destroy" }), null);
});

test("with no python3 on PATH every tool passes", async () => {
  const empty = mkdtempSync(join(tmpdir(), "ai-trust-path-"));
  assert.equal(await call(project(), "bash", { command: "tofu destroy" }, { PATH: empty }), null);
});

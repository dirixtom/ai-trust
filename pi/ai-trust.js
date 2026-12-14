// ai-trust guard for Pi. Before every tool call it hands the call to
// guard_one_way_doors.py, the same guard the other hosts run, and blocks the call
// when the guard denies it. An `ask` door asks the user with Pi's confirm dialog,
// and blocks when Pi runs without a UI (print or JSON mode).
//
// The guard is looked up in this package (../hooks/guard_one_way_doors.py, where
// `pi install` puts it), then at .agents/hooks/guard_one_way_doors.py from the
// session's folder up to the filesystem root (where `ai-trust repo` puts it).
// With no guard, or no python3, every tool passes.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const GUARD = "guard_one_way_doors.py";
const HERE = dirname(fileURLToPath(import.meta.url));

// Pi's built-in tools under the names registers use.
const NAMES = {
  bash: "Bash",
  read: "Read",
  write: "Write",
  edit: "Edit",
  grep: "Grep",
  find: "Glob",
  ls: "LS",
};

function findGuard(folder) {
  const packaged = join(HERE, "..", "hooks", GUARD);
  if (existsSync(packaged)) return packaged;
  for (let dir = folder; dir; ) {
    const path = join(dir, ".agents", "hooks", GUARD);
    if (existsSync(path)) return path;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

// Runs the guard on one event. Resolves to {deny: reason}, {ask: reason} or null.
function runGuard(guard, event) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn("python3", [guard], { stdio: ["pipe", "pipe", "pipe"] });
    } catch {
      resolve(null);
      return;
    }
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", () => resolve(null));
    child.on("close", (code) => {
      let data = {};
      try {
        data = JSON.parse(out) || {};
      } catch {
        // no JSON: the guard let the call through, or stderr carries the reason
      }
      if (code === 2) {
        return resolve({ deny: data.permissionDecisionReason || err.trim() || "One-way door: blocked by the ai-trust guard." });
      }
      const hook = data.hookSpecificOutput || {};
      if (code === 0 && hook.permissionDecision === "ask") return resolve({ ask: hook.permissionDecisionReason || "One-way door." });
      resolve(null);
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(event));
  });
}

export default function aiTrust(pi) {
  pi.on("tool_call", async (event, ctx) => {
    const folder = (ctx && ctx.cwd) || process.cwd();
    const guard = findGuard(folder);
    if (!guard) return undefined;
    const tool = event.toolName;
    const result = await runGuard(guard, {
      host: "pi",
      hook_event_name: "PreToolUse",
      cwd: folder,
      tool_name: NAMES[tool] || tool,
      tool_input: event.input && typeof event.input === "object" ? event.input : {},
    });
    if (!result) return undefined;
    if (result.deny) return { block: true, reason: result.deny };
    if (ctx && ctx.hasUI && (await ctx.ui.confirm("ai-trust: one-way door", result.ask))) return undefined;
    return {
      block: true,
      reason: `${result.ask} The user did not approve it, so the door stays shut: tell the user the exact step and let them take it.`,
    };
  });
}

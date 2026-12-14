// ai-trust guard for OpenCode. Before every tool call it hands the call to
// guard_one_way_doors.py, the same guard the other hosts run, and blocks the call
// when the guard denies it. OpenCode cannot ask the user from a plugin, so an
// `ask` door denies here too.
//
// The guard is looked up beside this file (ai-trust/guard_one_way_doors.py, where
// the installer puts it), then at .agents/hooks/guard_one_way_doors.py from the
// session's folder up to the filesystem root (where `ai-trust repo` puts it).
// With no guard, or no python3, every tool passes.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const GUARD = "guard_one_way_doors.py";
const HERE = dirname(fileURLToPath(import.meta.url));

// OpenCode's built-in tools under the names registers use.
const NAMES = {
  bash: "Bash",
  read: "Read",
  write: "Write",
  edit: "Edit",
  multiedit: "Edit",
  patch: "apply_patch",
  apply_patch: "apply_patch",
  glob: "Glob",
  grep: "Grep",
  list: "LS",
  webfetch: "WebFetch",
  websearch: "WebSearch",
  task: "Task",
  skill: "Skill",
  question: "AskUserQuestion",
  todowrite: "TodoWrite",
  todoread: "TodoRead",
};

// Names a register can match for one OpenCode tool. OpenCode names an MCP tool
// <server>_<tool>, so every split into mcp__<server>__<tool> is offered as well.
function toolNames(tool) {
  if (NAMES[tool]) return [NAMES[tool]];
  const names = [tool];
  for (let i = tool.indexOf("_"); i > 0 && i < tool.length - 1; i = tool.indexOf("_", i + 1)) {
    names.push(`mcp__${tool.slice(0, i)}__${tool.slice(i + 1)}`);
  }
  return names;
}

function findGuard(folder) {
  const beside = join(HERE, "ai-trust", GUARD);
  if (existsSync(beside)) return beside;
  for (let dir = folder; dir; ) {
    const path = join(dir, ".agents", "hooks", GUARD);
    if (existsSync(path)) return path;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

// Runs the guard on one event. Resolves to the reason when it denies, else null.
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
      if (code !== 2) return resolve(null);
      let reason = err.trim();
      try {
        reason = JSON.parse(out).permissionDecisionReason || reason;
      } catch {
        // stderr carries the reason
      }
      resolve(reason || "One-way door: blocked by the ai-trust guard.");
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(event));
  });
}

export const AiTrust = async ({ directory, worktree }) => {
  const folder = directory || worktree || process.cwd();
  return {
    "tool.execute.before": async (input, output) => {
      const guard = findGuard(folder);
      if (!guard) return;
      const names = toolNames(input.tool);
      const reason = await runGuard(guard, {
        host: "opencode",
        hook_event_name: "PreToolUse",
        session_id: input.sessionID,
        cwd: folder,
        tool_name: names[0],
        tool_names: names,
        tool_input: output.args && typeof output.args === "object" ? output.args : {},
      });
      if (reason) throw new Error(reason);
    },
  };
};

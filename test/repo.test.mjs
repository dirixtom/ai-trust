// Repo bootstrap: `ai-trust repo [dir]` copies skills and the guard into one repository,
// merges the hook into its Claude Code and Codex settings, and writes a starter register.
// Run with `node --test`. Node 22+, no dependencies; the end-to-end tests need git and python3 on PATH.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIN = join(ROOT, "cli", "ai-trust.mjs");
const STACKS = JSON.parse(readFileSync(join(ROOT, "stacks", "stacks.json"), "utf8"));
const HOOK_COMMAND =
  'g=.agents/hooks/guard_one_way_doors.py; d=${CLAUDE_PROJECT_DIR:-$PWD}; ' +
  'while [ ! -f "$d/$g" ]; do p=$(dirname "$d"); [ "$p" != "$d" ] || break; d=$p; done; ' +
  '[ ! -f "$d/$g" ] || exec python3 "$d/$g"';
// Other forms of the hook command, which a re-run replaces.
const OTHER_HOOK_COMMANDS = [
  'f="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}/.agents/hooks/guard_one_way_doors.py"; [ ! -f "$f" ] || exec python3 "$f"',
  'g=.agents/hooks/guard_one_way_doors.py; d=${CLAUDE_PROJECT_DIR:-$PWD}; ' +
    '[ -n "$CLAUDE_PROJECT_DIR" ] || while [ ! -f "$d/$g" ]; do p=$(dirname "$d"); [ "$p" != "$d" ] || break; d=$p; done; ' +
    '[ ! -f "$d/$g" ] || exec python3 "$d/$g"',
];
const SKILL_DIRS = [".claude/skills", ".agents/skills"];
const CORE_SKILLS = readdirSync(join(ROOT, "skills")).filter((n) => existsSync(join(ROOT, "skills", n, "SKILL.md")));

// An add-on's starter register ships beside its skill.
function starterFile(id) {
  return join(ROOT, "stacks", id, "skills", `ai-trust-${id}`, "doors.example.json");
}

function tempDir(label) {
  return mkdtempSync(join(tmpdir(), `ai-trust-${label}-`));
}

// An empty home and a fresh git repository.
function fixture() {
  const home = tempDir("home");
  const repo = tempDir("repo");
  execFileSync("git", ["init", "-q", repo]);
  return { home, repo };
}

function env(fx, extra = {}) {
  const e = { ...process.env, AI_TRUST_HOME: fx.home, HOME: fx.home };
  delete e.CLAUDE_PROJECT_DIR;
  return { ...e, ...extra };
}

function run(fx, args, cwd = fx.repo) {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd, env: env(fx), encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

// Every file under dir, relative to it, with its content.
function snapshot(dir) {
  const files = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== ".git") walk(p);
      } else {
        files[relative(dir, p)] = readFileSync(p, "utf8");
      }
    }
  };
  walk(dir);
  return files;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function write(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function ourEntries(groups) {
  return (groups || []).filter((g) => (g.hooks || []).some((h) => h.command === HOOK_COMMAND));
}

// How many doors the guard loads from a register.
function guardDoorCount(register) {
  const code = "import sys; sys.path.insert(0, sys.argv[1]); import guard_one_way_doors as g; print(len(g.load_doors([sys.argv[2]])))";
  return Number(execFileSync("python3", ["-c", code, join(ROOT, "hooks"), register], { encoding: "utf8" }));
}

// Runs the hook command a host would run, from a folder, with an event on stdin.
function runHook(fx, command, cwd, event, extraEnv = {}) {
  const r = spawnSync("sh", ["-c", command], { cwd, env: env(fx, extraEnv), input: JSON.stringify(event), encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function claudeEvent(cwd, tool_name, tool_input) {
  return { session_id: "s", transcript_path: "/tmp/t.jsonl", cwd, hook_event_name: "PreToolUse", tool_name, tool_input };
}

function codexEvent(cwd, tool_name, tool_input) {
  return {
    session_id: "s",
    turn_id: "t",
    transcript_path: null,
    cwd,
    hook_event_name: "PreToolUse",
    model: "m",
    permission_mode: "default",
    tool_name,
    tool_input,
    tool_use_id: "u",
  };
}

test("a fresh repository gets the skills, the guard, both hook entries and a starter register", () => {
  const fx = fixture();
  const stack = STACKS[0];
  const r = run(fx, ["repo", "--stack", stack.id]);
  assert.equal(r.code, 0, r.err);

  const addon = `ai-trust-${stack.id}`;
  const sources = [
    ...CORE_SKILLS.map((n) => [n, join(ROOT, "skills", n)]),
    [addon, join(ROOT, "stacks", stack.id, "skills", addon)],
  ];
  for (const dir of SKILL_DIRS) {
    for (const [name, src] of sources) {
      assert.deepEqual(snapshot(join(fx.repo, dir, name)), snapshot(src), `${dir}/${name}`);
    }
  }
  assert.equal(
    readFileSync(join(fx.repo, ".agents", "hooks", "guard_one_way_doors.py"), "utf8"),
    readFileSync(join(ROOT, "hooks", "guard_one_way_doors.py"), "utf8"),
  );
  assert.equal(
    readFileSync(join(fx.repo, ".opencode", "plugins", "ai-trust.js"), "utf8"),
    readFileSync(join(ROOT, "opencode", "ai-trust.js"), "utf8"),
  );
  assert.equal(readFileSync(join(fx.repo, ".pi", "extensions", "ai-trust.js"), "utf8"), readFileSync(join(ROOT, "pi", "ai-trust.js"), "utf8"));

  const expected = { hooks: { PreToolUse: [{ hooks: [{ type: "command", command: HOOK_COMMAND }] }] } };
  assert.deepEqual(readJson(join(fx.repo, ".claude", "settings.json")), expected);
  assert.deepEqual(readJson(join(fx.repo, ".codex", "hooks.json")), expected);

  const register = join(fx.repo, ".claude", "one-way-doors.json");
  const names = readJson(register).doors.map((d) => d.name);
  assert.equal(new Set(names).size, names.length, `duplicate door names: ${names}`);
  for (const door of readJson(starterFile(stack.id)).doors) {
    assert.ok(names.includes(door.name), `register lacks ${door.name}`);
  }
  assert.equal(guardDoorCount(register), names.length);

  for (const path of [".claude/skills/", ".agents/skills/", ".agents/hooks/guard_one_way_doors.py", ".opencode/plugins/ai-trust.js", ".pi/extensions/ai-trust.js", ".claude/settings.json", ".codex/hooks.json", ".claude/one-way-doors.json"]) {
    assert.ok(r.out.includes(path), `output lacks ${path}:\n${r.out}`);
  }
  assert.match(r.out, /Codex runs project hooks only once .*\/hooks/);
});

test("with every add-on, the starter register has one door per name and loads in the guard", () => {
  const fx = fixture();
  const r = run(fx, ["repo", ...STACKS.flatMap((s) => ["--stack", s.id])]);
  assert.equal(r.code, 0, r.err);
  const register = join(fx.repo, ".claude", "one-way-doors.json");
  const names = readJson(register).doors.map((d) => d.name);
  assert.equal(new Set(names).size, names.length, `duplicate door names: ${names}`);
  const all = STACKS.flatMap((s) => readJson(starterFile(s.id)).doors.map((d) => d.name));
  assert.deepEqual([...new Set([...names, ...all])].sort(), [...names].sort());
  assert.equal(guardDoorCount(register), names.length);
});

test("the starter register holds only the core doors when no stack is included", () => {
  const fx = fixture();
  const r = run(fx, ["repo", fx.repo, "--no-stacks"]);
  assert.equal(r.code, 0, r.err);
  const doors = readJson(join(fx.repo, ".claude", "one-way-doors.json")).doors;
  assert.equal(doors.length, 2);
  assert.ok(doors.every((d) => d.action === "deny"));
  for (const dir of SKILL_DIRS) {
    assert.deepEqual(readdirSync(join(fx.repo, dir)).sort(), [...CORE_SKILLS].sort());
  }
});

test("the starter send door denies sends, forwards and scheduled sends and leaves drafts open", () => {
  const fx = fixture();
  const r = run(fx, ["repo", "--no-stacks"]);
  assert.equal(r.code, 0, r.err);
  const guard = join(fx.repo, ".agents", "hooks", "guard_one_way_doors.py");
  const verdict = (tool) => runHook(fx, `exec python3 "${guard}"`, fx.repo, claudeEvent(fx.repo, tool, { to: "a@b.c" })).code;
  for (const tool of ["outlook_send_draft", "outlook_forward_mail", "slack_schedule_message", "slack_send_message", "send_email"]) {
    assert.equal(verdict(`mcp__srv__${tool}`), 2, `${tool} should be denied`);
  }
  for (const tool of ["slack_send_message_draft", "outlook_create_draft", "outlook_create_reply_draft"]) {
    assert.equal(verdict(`mcp__srv__${tool}`), 0, `${tool} should pass`);
  }
});

test("detected stacks get their add-on and --no-stacks skips it", () => {
  const fx = fixture();
  const stack = STACKS[STACKS.length - 1];
  for (const name of stack.skills.slice(0, 2)) write(join(fx.home, ".claude", "skills", name, "SKILL.md"), "---\nname: x\n---\n");
  const r = run(fx, ["repo"]);
  assert.equal(r.code, 0, r.err);
  assert.ok(existsSync(join(fx.repo, ".claude", "skills", `ai-trust-${stack.id}`, "SKILL.md")));

  const other = fixture();
  for (const name of stack.skills.slice(0, 2)) write(join(other.home, ".claude", "skills", name, "SKILL.md"), "---\nname: x\n---\n");
  const skipped = run(other, ["repo", "--no-stacks"]);
  assert.equal(skipped.code, 0, skipped.err);
  assert.ok(!existsSync(join(other.repo, ".claude", "skills", `ai-trust-${stack.id}`)));
});

test("existing settings keep every key and hook and gain one entry", () => {
  const fx = fixture();
  const settings = {
    model: "opus",
    permissions: { allow: ["Bash(ls*)"], deny: ["Bash(rm -rf*)"] },
    hooks: {
      PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] }],
      PostToolUse: [{ matcher: "Edit", hooks: [{ type: "command", command: "echo after" }] }],
    },
  };
  const codex = {
    hooks: {
      PreToolUse: [{ matcher: "^Bash$", hooks: [{ type: "command", command: "python3 /tmp/json-hook.py", timeout: 5 }] }],
      SessionStart: [{ hooks: [{ type: "command", command: "echo start" }] }],
    },
  };
  write(join(fx.repo, ".claude", "settings.json"), JSON.stringify(settings, null, 2));
  write(join(fx.repo, ".codex", "hooks.json"), JSON.stringify(codex, null, 2));
  const r = run(fx, ["repo", "--no-stacks"]);
  assert.equal(r.code, 0, r.err);

  const ours = { hooks: [{ type: "command", command: HOOK_COMMAND }] };
  for (const [file, before] of [[".claude/settings.json", settings], [".codex/hooks.json", codex]]) {
    const after = readJson(join(fx.repo, file));
    const want = structuredClone(before);
    want.hooks.PreToolUse.push(ours);
    assert.deepEqual(after, want, file);
  }
});

test("a second run changes nothing and adds no duplicate entry", () => {
  const fx = fixture();
  const stack = STACKS[0];
  const first = run(fx, ["repo", "--stack", stack.id]);
  assert.equal(first.code, 0, first.err);
  const before = snapshot(fx.repo);
  const second = run(fx, ["repo", "--stack", stack.id]);
  assert.equal(second.code, 0, second.err);
  assert.deepEqual(snapshot(fx.repo), before);
  for (const file of [".claude/settings.json", ".codex/hooks.json"]) {
    assert.equal(ourEntries(readJson(join(fx.repo, file)).hooks.PreToolUse).length, 1, file);
  }
});

for (const [i, old] of OTHER_HOOK_COMMANDS.entries()) {
  test(`a re-run replaces a guard hook entry in another form instead of adding one (form ${i + 1})`, () => {
    const fx = fixture();
    const settings = {
      model: "opus",
      hooks: {
        PreToolUse: [
          { matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] },
          { hooks: [{ type: "command", command: old }] },
        ],
      },
    };
    for (const file of [".claude/settings.json", ".codex/hooks.json"]) write(join(fx.repo, file), JSON.stringify(settings, null, 2));
    const r = run(fx, ["repo", "--no-stacks"]);
    assert.equal(r.code, 0, r.err);
    const want = structuredClone(settings);
    want.hooks.PreToolUse[1].hooks[0].command = HOOK_COMMAND;
    for (const file of [".claude/settings.json", ".codex/hooks.json"]) assert.deepEqual(readJson(join(fx.repo, file)), want, file);
  });
}

for (const file of [".claude/settings.json", ".codex/hooks.json"]) {
  test(`invalid JSON in ${file} stops with an error and writes nothing`, () => {
    const fx = fixture();
    write(join(fx.repo, file), "{ not json");
    const before = snapshot(fx.repo);
    const r = run(fx, ["repo"]);
    assert.notEqual(r.code, 0);
    assert.ok(r.err.includes(file), r.err);
    assert.deepEqual(snapshot(fx.repo), before);
  });
}

test("hooks in an unexpected shape stop with an error and write nothing", () => {
  const fx = fixture();
  write(join(fx.repo, ".claude", "settings.json"), JSON.stringify({ hooks: { PreToolUse: {} } }));
  const before = snapshot(fx.repo);
  const r = run(fx, ["repo"]);
  assert.notEqual(r.code, 0);
  assert.match(r.err, /PreToolUse/);
  assert.deepEqual(snapshot(fx.repo), before);
});

for (const folder of [".claude", ".agents"]) {
  test(`an existing register in ${folder} is left untouched and no starter is written`, () => {
    const fx = fixture();
    const text = '{"doors": [{"name": "Mine", "tool": "Bash", "match": "\\\\bmine\\\\b"}]}\n';
    write(join(fx.repo, folder, "one-way-doors.json"), text);
    const r = run(fx, ["repo"]);
    assert.equal(r.code, 0, r.err);
    assert.equal(readFileSync(join(fx.repo, folder, "one-way-doors.json"), "utf8"), text);
    const others = [".claude", ".agents"].filter((f) => f !== folder);
    for (const other of others) assert.ok(!existsSync(join(fx.repo, other, "one-way-doors.json")));
  });
}

test("with a register already there, the output names each included add-on's starter file to merge", () => {
  const fx = fixture();
  write(join(fx.repo, ".claude", "one-way-doors.json"), '{"doors": []}\n');
  const [a, b] = STACKS;
  const r = run(fx, ["repo", "--stack", a.id, "--stack", b.id]);
  assert.equal(r.code, 0, r.err);
  for (const { id } of [a, b]) {
    const rel = `.claude/skills/ai-trust-${id}/doors.example.json`;
    assert.ok(r.out.includes(rel), `output lacks ${rel}:\n${r.out}`);
    assert.ok(existsSync(join(fx.repo, ...rel.split("/"))), `${rel} not written`);
  }
  assert.match(r.out, /merge/i);
  const none = run(fixture(), ["repo", "--no-stacks"]);
  assert.doesNotMatch(none.out, /doors\.example\.json/);
});

test("--dry-run prints the file plan and writes nothing", () => {
  const fx = fixture();
  const before = snapshot(fx.repo);
  const r = run(fx, ["repo", fx.repo, "--dry-run"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(snapshot(fx.repo), before);
  assert.match(r.out, /dry run/i);
  for (const path of [".agents/hooks/guard_one_way_doors.py", ".opencode/plugins/ai-trust.js", ".pi/extensions/ai-trust.js", ".claude/settings.json", ".codex/hooks.json", ".claude/one-way-doors.json"]) {
    assert.ok(r.out.includes(path), `output lacks ${path}:\n${r.out}`);
  }
});

test("the folder must exist and be a folder", () => {
  const fx = fixture();
  const missing = run(fx, ["repo", join(fx.repo, "nope")]);
  assert.equal(missing.code, 1);
  assert.match(missing.err, /not a folder/);
  write(join(fx.repo, "file.txt"), "x");
  const file = run(fx, ["repo", join(fx.repo, "file.txt")]);
  assert.equal(file.code, 1);
  assert.match(file.err, /not a folder/);
  const extra = run(fx, ["repo", fx.repo, "more"]);
  assert.equal(extra.code, 1);
  assert.match(extra.err, /usage/i);
});

for (const [host, event] of [["Claude Code", claudeEvent], ["Codex", codexEvent]]) {
  test(`end to end on ${host}: the written hook command denies a door from a subfolder and passes the rest`, () => {
    const fx = fixture();
    const r = run(fx, ["repo", "--no-stacks"]);
    assert.equal(r.code, 0, r.err);
    const file = host === "Codex" ? join(fx.repo, ".codex", "hooks.json") : join(fx.repo, ".claude", "settings.json");
    const [entry] = ourEntries(readJson(file).hooks.PreToolUse);
    const command = entry.hooks[0].command;
    const sub = join(fx.repo, "src", "deep");
    mkdirSync(sub, { recursive: true });

    const destroy = runHook(fx, command, sub, event(sub, "Bash", { command: "terraform destroy -auto-approve" }));
    assert.equal(destroy.code, 2, destroy.err);
    assert.match(destroy.err, /One-way door/);

    const send = runHook(fx, command, sub, event(sub, "mcp__mail__send_email", { to: "a@b.c" }));
    assert.equal(send.code, 2, send.err);

    const ls = runHook(fx, command, sub, event(sub, "Bash", { command: "ls" }));
    assert.equal(ls.code, 0, ls.err);
    assert.equal(ls.out, "");
    assert.equal(ls.err, "");
  });
}

test("on Claude Code started in a subfolder, the hook command walks up from the project variable to the guard", () => {
  const fx = fixture();
  const r = run(fx, ["repo", "--no-stacks"]);
  assert.equal(r.code, 0, r.err);
  const [entry] = ourEntries(readJson(join(fx.repo, ".claude", "settings.json")).hooks.PreToolUse);
  const sub = join(fx.repo, "sub", "deep");
  mkdirSync(sub, { recursive: true });
  const event = claudeEvent(sub, "Bash", { command: "tofu destroy" });
  const destroy = runHook(fx, entry.hooks[0].command, sub, event, { CLAUDE_PROJECT_DIR: sub });
  assert.equal(destroy.code, 2, destroy.err);
  assert.match(destroy.err, /One-way door/);
});

test("outside git and without the project variable, the hook command finds the guard from a subfolder", () => {
  const fx = { home: tempDir("home"), repo: tempDir("plain") };
  const r = run(fx, ["repo", "--no-stacks"]);
  assert.equal(r.code, 0, r.err);
  const [entry] = ourEntries(readJson(join(fx.repo, ".claude", "settings.json")).hooks.PreToolUse);
  const sub = join(fx.repo, "src", "deep dir");
  mkdirSync(sub, { recursive: true });
  const destroy = runHook(fx, entry.hooks[0].command, sub, claudeEvent(sub, "Bash", { command: "terraform destroy" }));
  assert.equal(destroy.code, 2, destroy.err);
  assert.match(destroy.err, /One-way door/);
});

test("the hook command lets everything through outside a bootstrapped repository", () => {
  const fx = fixture();
  const r = runHook(fx, HOOK_COMMAND, fx.repo, claudeEvent(fx.repo, "Bash", { command: "terraform destroy" }));
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, "");
});

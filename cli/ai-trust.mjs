#!/usr/bin/env node
// ai-trust installer. Node 18+, no dependencies.
// Run with `npx github:dirixtom/ai-trust` or `pnpm dlx github:dirixtom/ai-trust`.
import { spawnSync } from "node:child_process";
import { accessSync, constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSpec } from "./spawn.mjs";
import { zipFiles } from "./zip.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "dirixtom/ai-trust";
const GIT_URL = `https://github.com/${REPO}.git`;
const MARKETPLACE = "ai-trust";
const CORE = "ai-trust";
const HOST_IDS = ["claude", "codex", "copilot", "cursor", "gemini", "agy", "opencode", "pi"];
// Commands that mark a host as present, when they differ from its id. agy is Antigravity's CLI.
const HOST_BINS = { cursor: ["cursor-agent", "cursor"] };
const MAX_DEPTH = 7;
const MAX_DIRS = 20000;
const SKIP_DIRS = new Set(["node_modules", ".git"]);

const STACKS = JSON.parse(readFileSync(join(ROOT, "stacks", "stacks.json"), "utf8"));
const STACK_IDS = STACKS.map((s) => s.id);

const USAGE = `Usage: ai-trust [mode] [options]

Modes:
  install          Install the core plugin and detected add-ons on every host found (default)
  detect           Print the hosts and stacks found, change nothing
  repo [dir]       Copy the skills and the guard into one repository and wire the hook (default: this folder)
  claude-apps [outdir]
                   Write one ZIP per skill to upload in the Claude apps (default ./ai-trust-skills)

Options:
  --dry-run        Print the commands or files, change nothing
  --host <id>      Only this host, repeatable: ${HOST_IDS.join(", ")}
  --stack <id>     Add this stack's add-on even if not detected, repeatable: ${STACK_IDS.join(", ")}
  --no-stacks      Skip stack detection, install the core and any --stack add-ons only
  --json           Machine-readable output
  --home <dir>     Home folder to search for stacks and to copy files under
                   (default: AI_TRUST_HOME or your home)
  -h, --help       Print this help
`;

class UsageError extends Error {}

// Options that take a value, and flags that do not.
const VALUE_OPTIONS = { "--host": "hosts", "--stack": "stacks", "--home": "home" };
const FLAG_OPTIONS = { "--dry-run": "dryRun", "--no-stacks": "noStacks", "--json": "json", "--help": "help", "-h": "help" };

function parseArgs(argv) {
  const opts = { hosts: [], stacks: [], home: null, dryRun: false, noStacks: false, json: false, help: false };
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("-")) {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    if (FLAG_OPTIONS[name] && eq === -1) {
      opts[FLAG_OPTIONS[name]] = true;
      continue;
    }
    const key = VALUE_OPTIONS[name];
    if (!key) throw new UsageError(`unknown option ${arg}`);
    const value = eq === -1 ? argv[++i] : arg.slice(eq + 1);
    if (value === undefined || value === "") throw new UsageError(`${name} needs a value`);
    if (Array.isArray(opts[key])) opts[key].push(value);
    else opts[key] = value;
  }
  for (const id of opts.hosts) if (!HOST_IDS.includes(id)) throw new UsageError(`unknown host ${id}`);
  for (const id of opts.stacks) if (!STACK_IDS.includes(id)) throw new UsageError(`unknown stack ${id}`);
  return { opts, positionals };
}

// Hosts

function onPath(name) {
  const exts = process.platform === "win32" ? (process.env.PATHEXT || ".EXE;.CMD;.BAT").split(";") : [""];
  for (const dir of (process.env.PATH || "").split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const file = join(dir, name + ext);
      try {
        accessSync(file, constants.X_OK);
        if (statSync(file).isFile()) return file;
      } catch {
        // not here
      }
    }
  }
  return null;
}

function findHosts(ids) {
  return ids.map((id) => ({ id, path: (HOST_BINS[id] || [id]).map(onPath).find(Boolean) || null }));
}

// Stacks

function expandHome(path, home) {
  if (path === "~") return home;
  return path.startsWith("~/") ? join(home, path.slice(2)) : path;
}

function isDir(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Names of every folder holding a SKILL.md under the roots, to MAX_DEPTH levels, following symlinks.
function skillNames(roots) {
  const names = new Set();
  let visited = 0;
  const walk = (dir, depth) => {
    if (depth > MAX_DEPTH || visited >= MAX_DIRS) return;
    visited++;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      const path = join(dir, e.name);
      if (!(e.isDirectory() || (e.isSymbolicLink() && isDir(path)))) continue;
      if (existsSync(join(path, "SKILL.md"))) names.add(e.name);
      walk(path, depth + 1);
    }
  };
  for (const root of roots) if (isDir(root)) walk(root, 1);
  return names;
}

// OpenCode's global config folder, which holds its skills and plugins.
function opencodeConfig(home) {
  return process.env.XDG_CONFIG_HOME ? join(process.env.XDG_CONFIG_HOME, "opencode") : join(home, ".config", "opencode");
}

function skillRoots(home, project) {
  return [
    join(home, ".claude", "skills"),
    join(home, ".claude", "plugins"),
    join(home, ".agents", "skills"),
    join(home, ".codex", "skills"),
    join(home, ".copilot"),
    join(home, ".gemini"),
    join(home, ".gemini", "config", "skills"),
    join(home, ".pi", "agent", "skills"),
    join(home, ".cursor", "plugins"),
    join(opencodeConfig(home), "skills"),
    join(project, ".claude", "skills"),
    join(project, ".agents", "skills"),
    join(project, ".opencode", "skills"),
    join(project, ".pi", "skills"),
  ];
}

// A stack is present when a signature path exists, or two of its signature skills do.
function detectStacks(home, project) {
  const found = skillNames(skillRoots(home, project));
  const stacks = [];
  for (const s of STACKS) {
    const paths = s.paths.filter((p) => existsSync(expandHome(p, home)));
    const skills = s.skills.filter((name) => found.has(name));
    if (paths.length || skills.length >= 2) {
      stacks.push({ id: s.id, name: s.name, plugin: `${CORE}-${s.id}`, paths, skills });
    }
  }
  return stacks;
}

// Detected stacks unless --no-stacks, plus each --stack, in catalogue order.
function selectStacks(opts, home, project) {
  const detected = opts.noStacks ? [] : detectStacks(home, project);
  const forced = opts.stacks
    .filter((id) => !detected.some((s) => s.id === id))
    .map((id) => {
      const s = STACKS.find((x) => x.id === id);
      return { id, name: s.name, plugin: `${CORE}-${id}`, paths: [], skills: [], forced: true };
    });
  return STACKS.map((s) => [...detected, ...forced].find((x) => x.id === s.id)).filter(Boolean);
}

// Plan

function hostCommands(host, stackIds) {
  if (host === "gemini") {
    return [
      ["gemini", "skills", "install", GIT_URL, "--path", "skills"],
      ...stackIds.map((id) => ["gemini", "skills", "install", GIT_URL, "--path", `stacks/${id}/skills`]),
    ];
  }
  // Pi and Antigravity install the core from the repository and get each add-on's skill as files.
  if (host === "pi") return [["pi", "install", `git:github.com/${REPO}`]];
  if (host === "agy") return [["agy", "plugin", "install", `https://github.com/${REPO}`]];
  const install = host === "codex" ? "add" : "install";
  const plugins = [CORE, ...stackIds.map((id) => `${CORE}-${id}`)];
  return [
    [host, "plugin", "marketplace", "add", REPO],
    ...plugins.map((p) => [host, "plugin", install, `${p}@${MARKETPLACE}`]),
  ];
}

const HOST_NOTES = {
  codex: "Codex runs plugin hooks only once you trust them: open /hooks in Codex and trust ai-trust's hook.",
  cursor: "Cursor has no command to install a plugin from GitHub, so it is copied to its local plugins. Restart Cursor to load it, and run the installer again to update it. Skills only: the guard runs in a repository set up with `ai-trust repo`.",
  gemini: "Gemini gets the skills only, no hook.",
  agy: "Antigravity gets the skills only, no hook.",
  opencode: "OpenCode has no plugin marketplace, so these files are copied. Run the installer again to update them. An ask door denies on OpenCode.",
  pi: "Pi runs the guard as an extension and asks on an ask door. Update with `pi update`.",
};

const OPENCODE_PLUGIN = "ai-trust.js";

// The files OpenCode gets: each skill folder, the guard plugin and the guard beside it.
function opencodeFiles(home, stackIds) {
  const config = opencodeConfig(home);
  const files = appSkills(stackIds).map(({ name, dir }) => ({
    path: join(config, "skills", name) + "/",
    write: () => copyDir(dir, join(config, "skills", name)),
  }));
  const plugin = join(config, "plugins", OPENCODE_PLUGIN);
  const guard = join(config, "plugins", "ai-trust", GUARD);
  files.push({ path: plugin, write: () => writeText(plugin, readFileSync(join(ROOT, "opencode", OPENCODE_PLUGIN))) });
  files.push({ path: guard, write: () => writeText(guard, readFileSync(join(ROOT, "hooks", GUARD))) });
  return files;
}

// Each add-on's skill, copied into a host's skills folder.
function addOnFiles(skillsDir, stackIds) {
  return appSkills(stackIds)
    .filter(({ name }) => name.startsWith(`${CORE}-`))
    .map(({ name, dir }) => ({ path: join(skillsDir, name) + "/", write: () => copyDir(dir, join(skillsDir, name)) }));
}

// Cursor's local plugin: the manifest and every skill, core and add-on, in one folder.
function cursorFiles(home, stackIds) {
  const plugin = join(home, ".cursor", "plugins", "local", CORE);
  const manifest = join(plugin, ".cursor-plugin", "plugin.json");
  return [
    { path: manifest, write: () => writeText(manifest, readFileSync(join(ROOT, ".cursor-plugin", "plugin.json"))) },
    ...appSkills(stackIds).map(({ name, dir }) => ({
      path: join(plugin, "skills", name) + "/",
      write: () => copyDir(dir, join(plugin, "skills", name)),
    })),
  ];
}

// The commands and files one host gets.
function hostStep(h, home, stackIds) {
  if (h.id === "opencode") return { host: h.id, path: h.path, commands: [], files: opencodeFiles(home, stackIds) };
  if (h.id === "cursor") return { host: h.id, path: h.path, commands: [], files: cursorFiles(home, stackIds) };
  const step = { host: h.id, path: h.path, commands: hostCommands(h.id, stackIds) };
  const skillsDir = { pi: join(home, ".pi", "agent", "skills"), agy: join(home, ".gemini", "config", "skills") }[h.id];
  if (skillsDir && stackIds.length) step.files = addOnFiles(skillsDir, stackIds);
  return step;
}

function runCommand(path, argv, json) {
  const { file, args, shell } = spawnSpec(path, argv.slice(1));
  const r = spawnSync(file, args, { stdio: ["inherit", json ? 2 : "inherit", "inherit"], shell });
  return r.status === 0;
}

// Modes

function detect(opts, { home, project }) {
  const hosts = findHosts(opts.hosts.length ? opts.hosts : HOST_IDS).filter((h) => h.path);
  const stacks = opts.noStacks ? [] : detectStacks(home, project);
  if (opts.json) {
    console.log(JSON.stringify({ hosts, stacks }, null, 2));
    return 0;
  }
  console.log("Hosts:");
  if (!hosts.length) console.log(`  no host found on PATH (looked for ${HOST_IDS.join(", ")})`);
  for (const h of hosts) console.log(`  ${h.id.padEnd(9)}${h.path}`);
  console.log("Stacks:");
  if (!stacks.length) console.log("  no stack found");
  for (const s of stacks) {
    const evidence = [...s.paths, ...s.skills.map((n) => `skill ${n}`)].join(", ");
    console.log(`  ${s.id.padEnd(14)}${s.name}: ${evidence}`);
  }
  return 0;
}

function install(opts, { home, project }) {
  const out = opts.json ? (line) => console.error(line) : (line) => console.log(line);
  const requested = opts.hosts.length ? opts.hosts : HOST_IDS;
  const all = findHosts(requested);
  const missing = opts.hosts.length ? all.filter((h) => !h.path) : [];
  const hosts = all.filter((h) => h.path);
  const stacks = selectStacks(opts, home, project);
  const stackIds = stacks.map((s) => s.id);
  const plan = hosts.map((h) => hostStep(h, home, stackIds));

  for (const h of missing) console.error(`${h.id}: not found on PATH`);
  if (!hosts.length && !missing.length) {
    console.error(`No host found on PATH (looked for ${HOST_IDS.join(", ")}). Nothing to install.`);
    if (opts.json) console.log(JSON.stringify({ hosts: [], stacks, plan: [] }, null, 2));
    return 1;
  }

  out(`Stacks: ${stackIds.length ? stackIds.join(", ") : "none, core only"}`);
  if (opts.dryRun) out("Dry run: these commands would run.");
  const failed = missing.map((h) => h.id);
  const results = [];
  for (const step of plan) {
    out(`\n${step.host}:`);
    let ok = true;
    for (const argv of step.commands) {
      out(`$ ${argv.join(" ")}`);
      if (!opts.dryRun && !runCommand(step.path, argv, opts.json)) {
        ok = false;
        console.error(`${step.host}: command failed: ${argv.join(" ")}`);
      }
    }
    for (const file of step.files || []) {
      out(`+ ${file.path}`);
      if (opts.dryRun || !ok) continue;
      try {
        file.write();
      } catch (err) {
        ok = false;
        console.error(`${step.host}: could not write ${file.path} (${err.message})`);
      }
    }
    if (HOST_NOTES[step.host]) out(HOST_NOTES[step.host]);
    if (!ok) failed.push(step.host);
    results.push({ host: step.host, ok });
  }

  if (opts.json) {
    const shown = plan.map(({ host, commands, files }) => (files ? { host, commands, files: files.map((f) => f.path) } : { host, commands }));
    const body = { hosts: hosts.map(({ id, path }) => ({ id, path })), stacks, plan: shown };
    if (!opts.dryRun) body.results = results;
    console.log(JSON.stringify(body, null, 2));
  }
  if (!opts.dryRun) {
    out("");
    for (const r of results) if (r.ok) out(`${r.host}: installed`);
    for (const id of failed) console.error(`${id}: failed`);
  }
  return failed.length ? 1 : 0;
}

// Skill folders: the core skills, then each --stack add-on's skill.
function appSkills(stackIds) {
  const core = join(ROOT, "skills");
  const skills = readdirSync(core)
    .sort()
    .filter((name) => existsSync(join(core, name, "SKILL.md")))
    .map((name) => ({ name, dir: join(core, name) }));
  for (const id of STACK_IDS.filter((x) => stackIds.includes(x))) {
    skills.push({ name: `${CORE}-${id}`, dir: join(ROOT, "stacks", id, "skills", `${CORE}-${id}`) });
  }
  return skills;
}

// ZIP entries for one skill: the folder <name>/ and every file under it, unchanged.
function skillEntries(name, dir) {
  const entries = [{ name: `${name}/`, data: null }];
  const walk = (abs, rel) => {
    const items = readdirSync(abs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const e of items) {
      const path = join(abs, e.name);
      if (e.isDirectory()) {
        entries.push({ name: `${rel}${e.name}/`, data: null });
        walk(path, `${rel}${e.name}/`);
      } else if (e.isFile()) {
        entries.push({ name: `${rel}${e.name}`, data: readFileSync(path) });
      }
    }
  };
  walk(dir, `${name}/`);
  return entries;
}

function claudeApps(opts, { project, args }) {
  const outdir = resolve(project, args[0] || "ai-trust-skills");
  if (opts.dryRun) console.log("Dry run: these ZIPs would be written.");
  else mkdirSync(outdir, { recursive: true });
  for (const { name, dir } of appSkills(opts.stacks)) {
    const file = join(outdir, `${name}.zip`);
    if (!opts.dryRun) writeFileSync(file, zipFiles(skillEntries(name, dir)));
    console.log(file);
  }
  console.log("\nUpload each ZIP in Claude app > Customize > Skills > + > Create skill > Upload a skill, with code execution on.");
  return 0;
}

// Repo bootstrap

const GUARD = "guard_one_way_doors.py";
const GUARD_PATH = `.agents/hooks/${GUARD}`;
// Walks up to the guard from CLAUDE_PROJECT_DIR, which Claude Code sets to the folder it
// started in, or from the session's folder on Codex and Copilot CLI. Either can be a subfolder. POSIX sh.
const REPO_HOOK_COMMAND =
  `g=${GUARD_PATH}; d=\${CLAUDE_PROJECT_DIR:-$PWD}; ` +
  `while [ ! -f "$d/$g" ]; do p=$(dirname "$d"); [ "$p" != "$d" ] || break; d=$p; done; ` +
  `[ ! -f "$d/$g" ] || exec python3 "$d/$g"`;
const SKILL_TARGETS = [".claude/skills", ".agents/skills"];
const OPENCODE_REPO_PLUGIN = `.opencode/plugins/${OPENCODE_PLUGIN}`;
const PI_REPO_EXTENSION = ".pi/extensions/ai-trust.js";
// Claude Code's project settings, also read by Copilot CLI, and Codex's project hooks file.
const HOOK_FILES = [".claude/settings.json", ".codex/hooks.json"];
const REGISTERS = [".claude/one-way-doors.json", ".agents/one-way-doors.json"];
const STARTER_DOORS = [
  {
    name: "Send a message",
    tool: "mcp__.*__(.*_)?(send|forward|schedule)_(mail|message|email|draft)",
    action: "deny",
    instead: "Save a draft and give the user the link.",
  },
  {
    name: "Destroy infra",
    tool: "Bash",
    match: "\\b(tofu|terraform)\\s+destroy\\b",
    action: "deny",
    instead: "Run tofu plan -destroy and show the plan.",
  },
];
const CODEX_NOTE = "Codex runs project hooks only once you trust them: open /hooks in Codex and trust the ai-trust guard.";

class BootstrapError extends Error {}

function copyDir(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const e of readdirSync(src, { withFileTypes: true })) {
    if (e.isDirectory()) copyDir(join(src, e.name), join(dest, e.name));
    else copyFileSync(join(src, e.name), join(dest, e.name));
  }
}

function writeText(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

// Adds the guard's PreToolUse entry to a hooks file's data, keeping everything else.
// An entry an earlier version wrote, found by the guard's path, gets the current command.
// Returns false when the data needs no change.
function addHook(data, file) {
  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  if (!isObject(data)) throw new BootstrapError(`${file} is not a JSON object`);
  if (data.hooks === undefined) data.hooks = {};
  if (!isObject(data.hooks)) throw new BootstrapError(`${file}: "hooks" is not an object`);
  if (data.hooks.PreToolUse === undefined) data.hooks.PreToolUse = [];
  const groups = data.hooks.PreToolUse;
  if (!Array.isArray(groups)) throw new BootstrapError(`${file}: "hooks.PreToolUse" is not a list`);
  const ours = groups
    .filter((g) => isObject(g) && Array.isArray(g.hooks))
    .flatMap((g) => g.hooks)
    .filter((h) => isObject(h) && typeof h.command === "string" && h.command.includes(GUARD_PATH));
  if (!ours.length) {
    groups.push({ hooks: [{ type: "command", command: REPO_HOOK_COMMAND }] });
    return true;
  }
  const stale = ours.filter((h) => h.command !== REPO_HOOK_COMMAND);
  for (const h of stale) h.command = REPO_HOOK_COMMAND;
  return stale.length > 0;
}

// An add-on's starter register ships beside its skill, so every copy of the skill carries it.
const STARTER_FILE = "doors.example.json";

// The starter doors, then each add-on's example doors, one door per name.
function starterRegister(stacks) {
  const doors = [...STARTER_DOORS];
  for (const s of stacks) {
    for (const door of JSON.parse(readFileSync(join(ROOT, "stacks", s.id, "skills", s.plugin, STARTER_FILE), "utf8")).doors) {
      if (!doors.some((d) => d.name === door.name)) doors.push(door);
    }
  }
  return JSON.stringify({ doors }, null, 2) + "\n";
}

// Every file to write, worked out before anything is written, so a bad settings file stops the run clean.
function repoPlan(dir, stacks) {
  const at = (rel) => join(dir, ...rel.split("/"));
  const skills = [
    ...readdirSync(join(ROOT, "skills"))
      .sort()
      .filter((n) => existsSync(join(ROOT, "skills", n, "SKILL.md")))
      .map((n) => [n, join(ROOT, "skills", n)]),
    ...stacks.map((s) => [s.plugin, join(ROOT, "stacks", s.id, "skills", s.plugin)]),
  ];
  const plan = [];
  for (const target of SKILL_TARGETS) {
    for (const [name, src] of skills) {
      plan.push({ path: `${target}/${name}/`, write: () => copyDir(src, at(`${target}/${name}`)) });
    }
  }
  plan.push({ path: GUARD_PATH, write: () => writeText(at(GUARD_PATH), readFileSync(join(ROOT, "hooks", GUARD))) });
  // OpenCode reads the skills above and finds the guard from this plugin.
  plan.push({ path: OPENCODE_REPO_PLUGIN, write: () => writeText(at(OPENCODE_REPO_PLUGIN), readFileSync(join(ROOT, "opencode", OPENCODE_PLUGIN))) });
  // So does Pi, once the project is trusted, through this extension.
  plan.push({ path: PI_REPO_EXTENSION, write: () => writeText(at(PI_REPO_EXTENSION), readFileSync(join(ROOT, "pi", "ai-trust.js"))) });

  for (const file of HOOK_FILES) {
    let data = {};
    if (existsSync(at(file))) {
      try {
        data = JSON.parse(readFileSync(at(file), "utf8"));
      } catch (err) {
        throw new BootstrapError(`${file} is not valid JSON (${err.message})`);
      }
    }
    if (addHook(data, file)) {
      const text = JSON.stringify(data, null, 2) + "\n";
      plan.push({ path: file, write: () => writeText(at(file), text) });
    } else {
      plan.push({ path: file, note: "hook already there" });
    }
  }

  const existing = REGISTERS.find((r) => existsSync(at(r)));
  if (existing) {
    plan.push({ path: existing, note: "register already there, left as is" });
    for (const s of stacks) {
      plan.push({ path: `${SKILL_TARGETS[0]}/${s.plugin}/${STARTER_FILE}`, note: `merge its doors into ${existing}` });
    }
  } else {
    const text = starterRegister(stacks);
    plan.push({ path: REGISTERS[0], write: () => writeText(at(REGISTERS[0]), text) });
  }
  return plan;
}

function repo(opts, { home, args }) {
  const dir = resolve(args[0] || process.cwd());
  if (!isDir(dir)) {
    console.error(`ai-trust: ${dir} is not a folder`);
    return 1;
  }
  const stacks = selectStacks(opts, home, dir);
  let plan;
  try {
    plan = repoPlan(dir, stacks);
  } catch (err) {
    if (!(err instanceof BootstrapError)) throw err;
    console.error(`ai-trust: ${err.message}. Fix it and run again; nothing was written.`);
    return 1;
  }
  console.log(`Stacks: ${stacks.length ? stacks.map((s) => s.id).join(", ") : "none, core only"}`);
  console.log(opts.dryRun ? `Dry run: these files would be written in ${dir}:` : `Wrote in ${dir}:`);
  for (const step of plan) {
    if (step.write && !opts.dryRun) step.write();
    console.log(`  ${step.path}${step.note ? ` (${step.note})` : ""}`);
  }
  console.log(CODEX_NOTE);
  return 0;
}

const MODES = { install, detect, repo, "claude-apps": claudeApps };
// How many arguments each mode takes after its name.
const MODE_ARGS = { install: 0, detect: 0, repo: 1, "claude-apps": 1 };

function main(argv) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    if (!(err instanceof UsageError)) throw err;
    console.error(`ai-trust: ${err.message}\n\n${USAGE}`);
    return 1;
  }
  const { opts, positionals } = parsed;
  if (opts.help) {
    console.log(USAGE);
    return 0;
  }
  const [mode = "install", ...rest] = positionals;
  if (!MODES[mode]) {
    console.error(`ai-trust: unknown mode ${mode}\n\n${USAGE}`);
    return 1;
  }
  if (rest.length > MODE_ARGS[mode]) {
    console.error(`ai-trust: ${mode} takes no further argument ${rest[MODE_ARGS[mode]]}\n\n${USAGE}`);
    return 1;
  }
  const context = {
    home: opts.home || process.env.AI_TRUST_HOME || homedir(),
    project: process.cwd(),
    args: rest,
  };
  return MODES[mode](opts, context);
}

process.exitCode = main(process.argv.slice(2));

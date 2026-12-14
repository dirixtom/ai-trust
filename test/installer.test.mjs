// Installer: host and stack detection, the install plan per host, flags and failures.
// Run with `node --test`. Node 22+, no dependencies. Hosts are fake scripts on a fixture PATH.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIN = join(ROOT, "cli", "ai-trust.mjs");
const HOSTS = ["claude", "codex", "copilot", "gemini"];
const REPO = "dirixtom/ai-trust";
const GIT_URL = "https://github.com/dirixtom/ai-trust.git";
const STACKS = JSON.parse(readFileSync(join(ROOT, "stacks", "stacks.json"), "utf8"));

function tempDir(label) {
  return mkdtempSync(join(tmpdir(), `ai-trust-${label}-`));
}

// A fixture: an empty home, an empty project and a bin folder with fake hosts that log their argv.
function fixture({ hosts = HOSTS, failing = [] } = {}) {
  const home = tempDir("home");
  const project = tempDir("project");
  const bin = tempDir("bin");
  const log = join(bin, "calls.log");
  writeFileSync(log, "");
  for (const host of hosts) {
    const file = join(bin, host);
    const exit = failing.includes(host) ? 1 : 0;
    writeFileSync(file, `#!/bin/sh\necho "${host} $*" >> '${log}'\nexit ${exit}\n`);
    chmodSync(file, 0o755);
  }
  return { home, project, bin, log, calls: () => readFileSync(log, "utf8").split("\n").filter(Boolean) };
}

function run(fx, args, extraEnv = {}) {
  const env = { ...process.env, PATH: fx.bin, AI_TRUST_HOME: fx.home };
  delete env.XDG_CONFIG_HOME;
  Object.assign(env, extraEnv);
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd: fx.project, env, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function skill(dir, name) {
  mkdirSync(join(dir, name), { recursive: true });
  writeFileSync(join(dir, name, "SKILL.md"), `---\nname: ${name}\ndescription: fixture\n---\n`);
}

function touch(file) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, "");
}

// The commands one host gets for the core and the given add-ons, as printed and as logged.
function hostCommands(host, stackIds) {
  const plugins = ["ai-trust", ...stackIds.map((id) => `ai-trust-${id}`)];
  if (host === "gemini") {
    return [
      `gemini skills install ${GIT_URL} --path skills`,
      ...stackIds.map((id) => `gemini skills install ${GIT_URL} --path stacks/${id}/skills`),
    ];
  }
  const install = { claude: "install", codex: "add", copilot: "install" }[host];
  return [
    `${host} plugin marketplace add ${REPO}`,
    ...plugins.map((p) => `${host} plugin ${install} ${p}@ai-trust`),
  ];
}

test("detect on an empty home with no hosts finds nothing", () => {
  const fx = fixture({ hosts: [] });
  const r = run(fx, ["detect", "--json"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out), { hosts: [], stacks: [] });
  const text = run(fx, ["detect"]);
  assert.equal(text.code, 0, text.err);
  assert.match(text.out, /no host found/i);
  assert.match(text.out, /no stack found/i);
});

test("detect --json gives each host's path and each stack's evidence", () => {
  const fx = fixture({ hosts: ["claude", "gemini"] });
  const [first] = STACKS;
  for (const name of first.skills.slice(0, 2)) skill(join(fx.home, ".claude", "skills"), name);
  const r = run(fx, ["detect", "--json"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out), {
    hosts: [
      { id: "claude", path: join(fx.bin, "claude") },
      { id: "gemini", path: join(fx.bin, "gemini") },
    ],
    stacks: [
      { id: first.id, name: first.name, plugin: `ai-trust-${first.id}`, paths: [], skills: first.skills.slice(0, 2) },
    ],
  });
});

for (const stack of STACKS) {
  test(`detect finds ${stack.id} by two signature skills`, () => {
    const fx = fixture();
    // One in a user skill folder, one deep in a plugin cache.
    skill(join(fx.home, ".claude", "skills"), stack.skills[0]);
    skill(join(fx.home, ".claude", "plugins", "cache", "market", "plugin", "1.0.0", "skills"), stack.skills[1]);
    const r = run(fx, ["detect", "--json"]);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(JSON.parse(r.out).stacks.map((s) => s.id), [stack.id]);
  });

  if (stack.paths.length) {
    test(`detect finds ${stack.id} by a signature path`, () => {
      const fx = fixture();
      touch(join(fx.home, stack.paths[0].replace(/^~\//, "")));
      const r = run(fx, ["detect", "--json"]);
      assert.equal(r.code, 0, r.err);
      const found = JSON.parse(r.out).stacks;
      assert.deepEqual(found.map((s) => s.id), [stack.id]);
      assert.deepEqual(found[0].paths, [stack.paths[0]]);
    });
  }
}

test("detect reads every listed skill folder, in the home and the project", () => {
  const [a, b, c, d] = STACKS;
  const fx = fixture();
  skill(join(fx.home, ".agents", "skills"), a.skills[0]);
  skill(join(fx.home, ".codex", "skills"), a.skills[1]);
  skill(join(fx.home, ".copilot", "installed-plugins", "market", "plugin", "skills"), b.skills[0]);
  skill(join(fx.home, ".gemini", "skills"), b.skills[1]);
  skill(join(fx.project, ".claude", "skills"), c.skills[0]);
  skill(join(fx.project, ".agents", "skills"), c.skills[1]);
  skill(join(fx.home, "elsewhere", "skills"), d.skills[0]);
  skill(join(fx.home, "elsewhere", "skills"), d.skills[1]);
  const r = run(fx, ["detect", "--json"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).stacks.map((s) => s.id), [a.id, b.id, c.id]);
});

test("one signature skill alone is not enough", () => {
  const fx = fixture();
  for (const stack of STACKS) skill(join(fx.home, ".claude", "skills"), stack.skills[0]);
  const r = run(fx, ["detect", "--json"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).stacks, []);
});

test("a signature folder without SKILL.md is not a skill", () => {
  const fx = fixture();
  const [stack] = STACKS;
  for (const name of stack.skills.slice(0, 2)) mkdirSync(join(fx.home, ".claude", "skills", name), { recursive: true });
  const r = run(fx, ["detect", "--json"]);
  assert.deepEqual(JSON.parse(r.out).stacks, []);
});

test("the plugin cache is searched to a depth limit", () => {
  const fx = fixture();
  const [stack] = STACKS;
  const deep = join(fx.home, ".claude", "plugins", "a", "b", "c", "d", "e", "f", "g", "h", "skills");
  for (const name of stack.skills.slice(0, 2)) skill(deep, name);
  const r = run(fx, ["detect", "--json"]);
  assert.deepEqual(JSON.parse(r.out).stacks, []);
});

test("detect prints hosts and stacks found and changes nothing", () => {
  const fx = fixture();
  const [stack] = STACKS;
  for (const name of stack.skills.slice(0, 2)) skill(join(fx.home, ".claude", "skills"), name);
  const r = run(fx, ["detect"]);
  assert.equal(r.code, 0, r.err);
  for (const host of HOSTS) assert.match(r.out, new RegExp(`${host}\\s+${fx.bin}`));
  assert.match(r.out, new RegExp(`${stack.id}\\b`));
  assert.deepEqual(fx.calls(), []);
});

for (const host of HOSTS) {
  test(`dry run on ${host} prints the exact commands and runs nothing`, () => {
    const fx = fixture({ hosts: [host] });
    const [stack] = STACKS;
    for (const name of stack.skills.slice(0, 2)) skill(join(fx.home, ".claude", "skills"), name);
    const r = run(fx, ["install", "--dry-run"]);
    assert.equal(r.code, 0, r.err);
    const printed = r.out.split("\n").filter((l) => l.startsWith("$ ")).map((l) => l.slice(2));
    assert.deepEqual(printed, hostCommands(host, [stack.id]));
    assert.deepEqual(fx.calls(), []);
    if (host === "codex") assert.match(r.out, /\/hooks/);
    else assert.doesNotMatch(r.out, /\/hooks/);
  });
}

test("install is the default mode and runs every host in order, core first", () => {
  const fx = fixture();
  const [a, b] = STACKS;
  for (const s of [a, b]) for (const name of s.skills.slice(0, 2)) skill(join(fx.home, ".claude", "skills"), name);
  const r = run(fx, []);
  assert.equal(r.code, 0, r.err);
  const expected = HOSTS.flatMap((h) => hostCommands(h, [a.id, b.id]));
  assert.deepEqual(fx.calls(), expected);
  const printed = r.out.split("\n").filter((l) => l.startsWith("$ ")).map((l) => l.slice(2));
  assert.deepEqual(printed, expected);
  assert.match(r.out, /trust .*\/hooks|\/hooks.*trust/i);
});

test("a failing host is reported, the others still run, and the exit code is non-zero", () => {
  const fx = fixture({ failing: ["codex"] });
  const r = run(fx, ["install"]);
  assert.notEqual(r.code, 0);
  assert.deepEqual(fx.calls(), HOSTS.flatMap((h) => hostCommands(h, [])));
  assert.match(r.out + r.err, /codex.*fail/i);
  assert.doesNotMatch(r.out + r.err, /(claude|copilot|gemini).*fail/i);
});

test("--host limits the install to the hosts named", () => {
  const fx = fixture();
  const r = run(fx, ["install", "--host", "copilot", "--host=gemini"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fx.calls(), [...hostCommands("copilot", []), ...hostCommands("gemini", [])]);
});

test("--host naming a host that is not on PATH is reported and exits non-zero", () => {
  const fx = fixture({ hosts: ["claude"] });
  const r = run(fx, ["install", "--host", "codex", "--host", "claude"]);
  assert.notEqual(r.code, 0);
  assert.match(r.err, /codex.*not found/i);
  assert.deepEqual(fx.calls(), hostCommands("claude", []));
});

test("--host with an unknown id prints usage and exits 1", () => {
  const fx = fixture();
  const r = run(fx, ["install", "--host", "nano"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /usage/i);
  assert.deepEqual(fx.calls(), []);
});

test("--stack forces an add-on that was not detected", () => {
  const fx = fixture({ hosts: ["claude"] });
  const [, second] = STACKS;
  const r = run(fx, ["install", "--stack", second.id]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fx.calls(), hostCommands("claude", [second.id]));
});

test("--stack with an unknown id prints usage and exits 1", () => {
  const fx = fixture({ hosts: ["claude"] });
  const r = run(fx, ["install", "--stack", "nope"]);
  assert.equal(r.code, 1);
  assert.match(r.err, /usage/i);
  assert.deepEqual(fx.calls(), []);
});

test("--no-stacks installs the core only, and --stack still adds the ones named", () => {
  const fx = fixture({ hosts: ["claude"] });
  const [a, b] = STACKS;
  for (const name of a.skills.slice(0, 2)) skill(join(fx.home, ".claude", "skills"), name);
  const none = run(fx, ["install", "--no-stacks", "--dry-run"]);
  const printed = (out) => out.split("\n").filter((l) => l.startsWith("$ ")).map((l) => l.slice(2));
  assert.equal(none.code, 0, none.err);
  assert.deepEqual(printed(none.out), hostCommands("claude", []));
  const forced = run(fx, ["install", "--no-stacks", "--stack", b.id, "--dry-run"]);
  assert.deepEqual(printed(forced.out), hostCommands("claude", [b.id]));
});

test("install --dry-run --json gives the plan without running it", () => {
  const fx = fixture({ hosts: ["claude", "gemini"] });
  const [stack] = STACKS;
  const r = run(fx, ["install", "--dry-run", "--json", "--stack", stack.id]);
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.deepEqual(out.stacks.map((s) => s.id), [stack.id]);
  assert.deepEqual(
    out.plan.map((p) => ({ host: p.host, commands: p.commands.map((c) => c.join(" ")) })),
    [
      { host: "claude", commands: hostCommands("claude", [stack.id]) },
      { host: "gemini", commands: hostCommands("gemini", [stack.id]) },
    ],
  );
  assert.deepEqual(fx.calls(), []);
});

test("install with no host on PATH says so and exits non-zero", () => {
  const fx = fixture({ hosts: [] });
  const r = run(fx, ["install"]);
  assert.notEqual(r.code, 0);
  assert.match(r.err, /no host found/i);
});

test("--home overrides AI_TRUST_HOME", () => {
  const fx = fixture({ hosts: [] });
  const other = tempDir("other-home");
  const [stack] = STACKS;
  for (const name of stack.skills.slice(0, 2)) skill(join(other, ".claude", "skills"), name);
  const r = run(fx, ["detect", "--json", "--home", other]);
  assert.deepEqual(JSON.parse(r.out).stacks.map((s) => s.id), [stack.id]);
});

test("--help prints usage and exits 0; an unknown mode prints usage and exits 1", () => {
  const fx = fixture();
  const help = run(fx, ["--help"]);
  assert.equal(help.code, 0);
  assert.match(help.out, /usage/i);
  for (const word of ["install", "detect", "--dry-run", "--host", "--stack", "--no-stacks", "--json"]) {
    assert.ok(help.out.includes(word), `usage lacks ${word}`);
  }
  const bad = run(fx, ["frobnicate"]);
  assert.equal(bad.code, 1);
  assert.match(bad.err, /usage/i);
  const flag = run(fx, ["detect", "--frob"]);
  assert.equal(flag.code, 1);
  assert.match(flag.err, /usage/i);
  assert.deepEqual(fx.calls(), []);
});

// OpenCode

const CORE_SKILLS = readdirSync(join(ROOT, "skills")).filter((n) => existsSync(join(ROOT, "skills", n, "SKILL.md"))).sort();

function opencodeFiles(config, stackIds = []) {
  return [
    ...CORE_SKILLS.map((n) => join(config, "skills", n) + "/"),
    ...stackIds.map((id) => join(config, "skills", `ai-trust-${id}`) + "/"),
    join(config, "plugins", "ai-trust.js"),
    join(config, "plugins", "ai-trust", "guard_one_way_doors.py"),
  ];
}

test("detect finds a stack from OpenCode's skill folders", () => {
  const [stack] = STACKS;
  const fx = fixture({ hosts: ["opencode"] });
  skill(join(fx.home, ".config", "opencode", "skills"), stack.skills[0]);
  skill(join(fx.project, ".opencode", "skills"), stack.skills[1]);
  const r = run(fx, ["detect", "--json"]);
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out);
  assert.deepEqual(out.hosts, [{ id: "opencode", path: join(fx.bin, "opencode") }]);
  assert.deepEqual(out.stacks.map((s) => s.id), [stack.id]);
});

test("install on OpenCode copies the skills, the plugin and the guard into its config folder and runs nothing", () => {
  const fx = fixture({ hosts: ["opencode"] });
  const config = join(fx.home, ".config", "opencode");
  const r = run(fx, ["--no-stacks"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fx.calls(), []);
  for (const path of opencodeFiles(config)) assert.ok(existsSync(path), path);
  for (const name of CORE_SKILLS) {
    assert.equal(readFileSync(join(config, "skills", name, "SKILL.md"), "utf8"), readFileSync(join(ROOT, "skills", name, "SKILL.md"), "utf8"));
  }
  assert.equal(readFileSync(join(config, "plugins", "ai-trust.js"), "utf8"), readFileSync(join(ROOT, "opencode", "ai-trust.js"), "utf8"));
  assert.equal(
    readFileSync(join(config, "plugins", "ai-trust", "guard_one_way_doors.py"), "utf8"),
    readFileSync(join(ROOT, "hooks", "guard_one_way_doors.py"), "utf8"),
  );
  assert.match(r.out, /opencode: installed/);
  assert.match(r.out, /ask door denies on OpenCode/);
});

test("install on OpenCode adds each add-on's skill and follows XDG_CONFIG_HOME", () => {
  const [stack] = STACKS;
  const fx = fixture({ hosts: ["opencode"] });
  const xdg = tempDir("xdg");
  const r = run(fx, ["--no-stacks", "--stack", stack.id], { XDG_CONFIG_HOME: xdg });
  assert.equal(r.code, 0, r.err);
  for (const path of opencodeFiles(join(xdg, "opencode"), [stack.id])) assert.ok(existsSync(path), path);
  assert.ok(!existsSync(join(fx.home, ".config", "opencode")));
});

test("install --dry-run --json lists OpenCode's files and writes none", () => {
  const fx = fixture({ hosts: ["opencode"] });
  const config = join(fx.home, ".config", "opencode");
  const r = run(fx, ["--no-stacks", "--dry-run", "--json"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).plan, [{ host: "opencode", commands: [], files: opencodeFiles(config) }]);
  assert.ok(!existsSync(config));
});

// Pi, Antigravity and Cursor

test("install on Pi installs the repository as a Pi package and copies each add-on's skill", () => {
  const [stack] = STACKS;
  const fx = fixture({ hosts: ["pi"] });
  const r = run(fx, ["--no-stacks", "--stack", stack.id]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fx.calls(), [`pi install git:github.com/${REPO}`]);
  const skill = join(fx.home, ".pi", "agent", "skills", `ai-trust-${stack.id}`, "SKILL.md");
  assert.equal(readFileSync(skill, "utf8"), readFileSync(join(ROOT, "stacks", stack.id, "skills", `ai-trust-${stack.id}`, "SKILL.md"), "utf8"));
  assert.match(r.out, /pi: installed/);
  assert.match(r.out, /asks on an ask door/);
});

test("install on Antigravity installs the plugin from GitHub and copies each add-on's skill", () => {
  const [stack] = STACKS;
  const fx = fixture({ hosts: ["agy"] });
  const r = run(fx, ["--no-stacks", "--stack", stack.id]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fx.calls(), [`agy plugin install https://github.com/${REPO}`]);
  assert.ok(existsSync(join(fx.home, ".gemini", "config", "skills", `ai-trust-${stack.id}`, "SKILL.md")));
  assert.match(r.out, /Antigravity gets the skills only/);
});

test("a failed host command leaves its add-on skills unwritten", () => {
  const [stack] = STACKS;
  const fx = fixture({ hosts: ["pi"], failing: ["pi"] });
  const r = run(fx, ["--no-stacks", "--stack", stack.id]);
  assert.equal(r.code, 1);
  assert.ok(!existsSync(join(fx.home, ".pi")));
});

test("install on Cursor copies the plugin manifest and every skill into its local plugins and runs nothing", () => {
  const [stack] = STACKS;
  const fx = fixture({ hosts: ["cursor-agent"] });
  const plugin = join(fx.home, ".cursor", "plugins", "local", "ai-trust");
  const r = run(fx, ["--no-stacks", "--stack", stack.id]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fx.calls(), []);
  assert.equal(readFileSync(join(plugin, ".cursor-plugin", "plugin.json"), "utf8"), readFileSync(join(ROOT, ".cursor-plugin", "plugin.json"), "utf8"));
  for (const name of [...CORE_SKILLS, `ai-trust-${stack.id}`]) assert.ok(existsSync(join(plugin, "skills", name, "SKILL.md")), name);
  assert.match(r.out, /cursor: installed/);
});

test("detect finds Cursor through either of its commands", () => {
  for (const bin of ["cursor-agent", "cursor"]) {
    const fx = fixture({ hosts: [bin] });
    const r = run(fx, ["detect", "--json", "--no-stacks"]);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(JSON.parse(r.out).hosts, [{ id: "cursor", path: join(fx.bin, bin) }]);
  }
});

test("install --dry-run --json lists the commands and files of every new host in order", () => {
  const [stack] = STACKS;
  const fx = fixture({ hosts: ["pi", "agy", "cursor"] });
  const r = run(fx, ["--no-stacks", "--stack", stack.id, "--dry-run", "--json"]);
  assert.equal(r.code, 0, r.err);
  const plan = JSON.parse(r.out).plan;
  assert.deepEqual(plan.map((s) => s.host), ["cursor", "agy", "pi"]);
  assert.deepEqual(plan[2], {
    host: "pi",
    commands: [["pi", "install", `git:github.com/${REPO}`]],
    files: [join(fx.home, ".pi", "agent", "skills", `ai-trust-${stack.id}`) + "/"],
  });
  assert.deepEqual(fx.calls(), []);
  assert.ok(!existsSync(join(fx.home, ".cursor")));
});

test("package.json runs the installer through npx and ships what later modes copy", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "ai-trust");
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, "module");
  assert.deepEqual(pkg.bin, { "ai-trust": "cli/ai-trust.mjs" });
  assert.equal(pkg.engines.node, ">=22");
  assert.equal(pkg.scripts.test, "node --test");
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  for (const dir of ["cli", "skills", "hooks", "opencode", "pi", "stacks", ".claude-plugin", ".cursor-plugin", "plugin.json"]) {
    assert.ok(pkg.files.includes(dir), `files lacks ${dir}`);
    assert.ok(existsSync(join(ROOT, dir)), `${dir} missing`);
  }
  assert.match(readFileSync(BIN, "utf8"), /^#!\/usr\/bin\/env node\n/);
});

test("on Windows a .cmd host runs through the shell with its path quoted, elsewhere directly", async () => {
  const { spawnSpec } = await import(new URL("../cli/spawn.mjs", import.meta.url));
  const cmd = "C:\\Program Files\\nodejs\\claude.cmd";
  assert.deepEqual(spawnSpec(cmd, ["plugin", "install", "ai-trust@ai-trust"], "win32"), {
    file: `"${cmd}"`,
    args: ["plugin", "install", "ai-trust@ai-trust"],
    shell: true,
  });
  assert.equal(spawnSpec("C:\\Tools\\codex.BAT", [], "win32").file, '"C:\\Tools\\codex.BAT"');
  assert.deepEqual(spawnSpec("C:\\Program Files\\Codex\\codex.exe", ["x"], "win32"), {
    file: "C:\\Program Files\\Codex\\codex.exe",
    args: ["x"],
    shell: false,
  });
  assert.deepEqual(spawnSpec("/opt/my tools/claude", ["x"], "linux"), { file: "/opt/my tools/claude", args: ["x"], shell: false });
});

// Installer claude-apps mode: one ZIP per skill for upload to the Claude apps.
// Run with `node --test`. Node 22+, no dependencies. ZIPs are read back with python3's zipfile and, when present, unzip.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIN = join(ROOT, "cli", "ai-trust.mjs");
const STACKS = JSON.parse(readFileSync(join(ROOT, "stacks", "stacks.json"), "utf8"));
const CORE_SKILLS = readdirSync(join(ROOT, "skills")).filter((n) => existsSync(join(ROOT, "skills", n, "SKILL.md"))).sort();
const MAX_DESCRIPTION = 200;
const UPLOAD = "Claude app > Customize > Skills > + > Create skill > Upload a skill";

function tempDir(label) {
  return mkdtempSync(join(tmpdir(), `ai-trust-${label}-`));
}

function run(args, cwd = tempDir("cwd")) {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr, cwd };
}

function has(cmd) {
  return spawnSync(cmd, ["-v"], { encoding: "utf8" }).error === undefined;
}

function python(args) {
  const r = spawnSync("python3", ["-I", ...args], { encoding: "utf8" });
  assert.equal(r.status, 0, `python3 ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

function zipNames(zip) {
  const code = "import json, sys, zipfile; print(json.dumps(zipfile.ZipFile(sys.argv[1]).namelist()))";
  return JSON.parse(python(["-c", code, zip]));
}

// Every file under dir, as forward-slash paths relative to base.
function files(dir, base = dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) out.push(...files(path, base));
    else out.push(relative(base, path).split(sep).join("/"));
  }
  return out.sort();
}

function description(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const line = m && m[1].split(/\r?\n/).find((l) => l.startsWith("description:"));
  return line ? line.slice("description:".length).trim().replace(/^(["'])(.*)\1$/, "$2") : null;
}

function stackSkillDir(id) {
  return join(ROOT, "stacks", id, "skills", `ai-trust-${id}`);
}

test("claude-apps writes one ZIP per core skill into the given folder", () => {
  const out = join(tempDir("out"), "zips");
  const r = run(["claude-apps", out]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(readdirSync(out).sort(), CORE_SKILLS.map((s) => `${s}.zip`));
});

test("claude-apps defaults to ./ai-trust-skills", () => {
  const r = run(["claude-apps"]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(readdirSync(join(r.cwd, "ai-trust-skills")).sort(), CORE_SKILLS.map((s) => `${s}.zip`));
});

test("each ZIP holds one top folder named after the skill, with every skill file", () => {
  const out = tempDir("out");
  assert.equal(run(["claude-apps", out]).code, 0);
  for (const skill of CORE_SKILLS) {
    const names = zipNames(join(out, `${skill}.zip`));
    const tops = new Set(names.map((n) => n.split("/")[0]));
    assert.deepEqual([...tops], [skill], `${skill}.zip top-level entries`);
    for (const n of names) assert.ok(n.startsWith(`${skill}/`), `${skill}.zip: ${n} is not under ${skill}/`);
    const filesInZip = names.filter((n) => !n.endsWith("/")).map((n) => n.slice(skill.length + 1)).sort();
    assert.deepEqual(filesInZip, files(join(ROOT, "skills", skill)));
  }
});

test("each ZIP passes python3 zipfile -t and, when present, unzip -t", (t) => {
  const out = tempDir("out");
  assert.equal(run(["claude-apps", out]).code, 0);
  for (const skill of CORE_SKILLS) {
    const zip = join(out, `${skill}.zip`);
    python(["-m", "zipfile", "-t", zip]);
  }
  if (!has("unzip")) {
    t.diagnostic("unzip not found, skipped unzip -t");
    return;
  }
  for (const skill of CORE_SKILLS) {
    const r = spawnSync("unzip", ["-t", join(out, `${skill}.zip`)], { encoding: "utf8" });
    assert.equal(r.status, 0, `unzip -t ${skill}.zip: ${r.stdout}${r.stderr}`);
  }
});

test("extracted files equal the source files byte for byte, descriptions within limit", () => {
  const out = tempDir("out");
  assert.equal(run(["claude-apps", out]).code, 0);
  for (const skill of CORE_SKILLS) {
    const dest = tempDir("x");
    python(["-m", "zipfile", "-e", join(out, `${skill}.zip`), dest]);
    assert.deepEqual(readdirSync(dest), [skill]);
    const src = join(ROOT, "skills", skill);
    assert.deepEqual(files(join(dest, skill)), files(src));
    for (const f of files(src)) {
      assert.ok(readFileSync(join(dest, skill, f)).equals(readFileSync(join(src, f))), `${skill}/${f} differs`);
    }
    const desc = description(readFileSync(join(dest, skill, "SKILL.md"), "utf8"));
    assert.ok(desc, `${skill}: no description`);
    assert.ok(desc.length <= MAX_DESCRIPTION, `${skill}: description is ${desc.length} characters`);
  }
});

test("claude-apps prints the upload path once", () => {
  const r = run(["claude-apps", tempDir("out")]);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out.split(UPLOAD).length - 1, 1, r.out);
  assert.match(r.out, /code execution/i);
});

test("--dry-run lists the ZIPs and writes nothing", () => {
  const out = join(tempDir("out"), "zips");
  const r = run(["claude-apps", out, "--dry-run"]);
  assert.equal(r.code, 0, r.err);
  assert.equal(existsSync(out), false);
  for (const skill of CORE_SKILLS) assert.ok(r.out.includes(join(out, `${skill}.zip`)), r.out);
  const dflt = run(["claude-apps", "--dry-run"]);
  assert.equal(dflt.code, 0, dflt.err);
  assert.equal(existsSync(join(dflt.cwd, "ai-trust-skills")), false);
});

test("--stack adds that add-on's skill ZIP, laid out the same way", () => {
  assert.ok(STACKS.length > 0);
  for (const { id } of STACKS) {
    const out = tempDir("out");
    const r = run(["claude-apps", out, "--stack", id]);
    assert.equal(r.code, 0, r.err);
    const name = `ai-trust-${id}`;
    assert.deepEqual(readdirSync(out).sort(), [...CORE_SKILLS, name].map((s) => `${s}.zip`).sort());
    const dest = tempDir("x");
    python(["-m", "zipfile", "-e", join(out, `${name}.zip`), dest]);
    assert.deepEqual(readdirSync(dest), [name]);
    assert.ok(existsSync(join(dest, name, "doors.example.json")), `${name}.zip lacks doors.example.json`);
    for (const f of files(stackSkillDir(id))) {
      assert.ok(readFileSync(join(dest, name, f)).equals(readFileSync(join(stackSkillDir(id), f))), `${name}/${f} differs`);
    }
  }
});

test("claude-apps takes at most one folder and rejects an unknown stack", () => {
  assert.equal(run(["claude-apps", "a", "b"]).code, 1);
  assert.equal(run(["claude-apps", "--stack", "nope"]).code, 1);
});

test("a large, compressible file round-trips through deflate", () => {
  // The core skills are small text; check the writer on its own with a file well over one deflate block.
  const zipModule = join(ROOT, "cli", "zip.mjs");
  const code = `
    import { zipFiles } from ${JSON.stringify(zipModule)};
    const big = Buffer.from("ai-trust ".repeat(50000));
    const bin = Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 7919) % 256));
    process.stdout.write(zipFiles([{ name: "d/", data: null }, { name: "d/big.txt", data: big }, { name: "d/bin", data: bin }]));
  `;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { maxBuffer: 1 << 24 });
  assert.equal(r.status, 0, String(r.stderr));
  assert.ok(r.stdout.length < 50000, `zip is ${r.stdout.length} bytes, expected deflate`);
  const dir = tempDir("big");
  const zip = join(dir, "big.zip");
  writeFileSync(zip, r.stdout);
  python(["-m", "zipfile", "-t", zip]);
  const dest = tempDir("x");
  python(["-m", "zipfile", "-e", zip, dest]);
  assert.equal(readFileSync(join(dest, "d", "big.txt"), "utf8"), "ai-trust ".repeat(50000));
  assert.equal(readFileSync(join(dest, "d", "bin")).length, 4096);
});

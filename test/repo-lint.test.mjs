// Repo lint: skill frontmatter, description length, em-dashes, outside stack names.
// Run with `node --test test/`. Node 18+, no dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EM_DASH = String.fromCharCode(0x2014);
const MAX_DESCRIPTION = 200;
const OUTSIDE_NAMES = [
  /mattpocock/i,
  /superpowers/i,
  /gstack/i,
  /agent-skills/i,
  /addy\s+osmani/i,
  /osmani/i,
  /pstack/i,
  /wayfinder/i,
];
// This file holds the list, so it is allowed too. The marketplace and the stacks test name the add-ons.
const OUTSIDE_NAMES_ALLOWED = [
  /^stacks\//,
  /^\.claude-plugin\/marketplace\.json$/,
  /^test\/stacks\.test\.mjs$/,
  /^docs\/stacks\.md$/,
  /^CHANGELOG\.md$/,
  /^research\//,
  /^test\/repo-lint\.test\.mjs$/,
];

function trackedFiles() {
  return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" })
    .split("\0")
    .filter((f) => f && existsSync(join(ROOT, f)));
}

function readText(file) {
  const buf = readFileSync(join(ROOT, file));
  if (buf.includes(0)) return null;
  return buf.toString("utf8");
}

function skillFiles() {
  const roots = ["skills"];
  const stacks = join(ROOT, "stacks");
  if (existsSync(stacks)) {
    for (const s of readdirSync(stacks, { withFileTypes: true })) {
      if (s.isDirectory()) roots.push(join("stacks", s.name, "skills"));
    }
  }
  const out = [];
  for (const r of roots) {
    const abs = join(ROOT, r);
    if (!existsSync(abs)) continue;
    for (const d of readdirSync(abs, { withFileTypes: true })) {
      const file = join(r, d.name, "SKILL.md");
      if (d.isDirectory() && existsSync(join(ROOT, file))) out.push({ folder: d.name, file });
    }
  }
  return out;
}

function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fields = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return fields;
}

// Lines of README.md that sit under a "Compatibility" or "Works with your stack" heading, up to the next heading of the same or higher level.
function readmeCompatibilityLines(text) {
  const allowed = new Set();
  let level = 0;
  text.split("\n").forEach((line, i) => {
    const h = line.match(/^(#+)\s+(.*)$/);
    if (h) {
      if (/compatib|^works with your stack$/i.test(h[2].trim())) level = h[1].length;
      else if (level && h[1].length <= level) level = 0;
    }
    if (level) allowed.add(i);
  });
  return allowed;
}

test("every skill has a frontmatter name equal to its folder", () => {
  const skills = skillFiles();
  assert.ok(skills.length > 0, "no SKILL.md found");
  for (const { folder, file } of skills) {
    const fm = frontmatter(readFileSync(join(ROOT, file), "utf8"));
    assert.ok(fm, `${file}: no frontmatter`);
    assert.equal(fm.name, folder, `${file}: name "${fm.name}" differs from folder "${folder}"`);
  }
});

test(`every skill description is at most ${MAX_DESCRIPTION} characters`, () => {
  for (const { file } of skillFiles()) {
    const fm = frontmatter(readFileSync(join(ROOT, file), "utf8"));
    assert.ok(fm && fm.description, `${file}: no description`);
    assert.ok(
      fm.description.length <= MAX_DESCRIPTION,
      `${file}: description is ${fm.description.length} characters`,
    );
  }
});

test("no tracked text file contains an em-dash", () => {
  const hits = [];
  for (const file of trackedFiles()) {
    const text = readText(file);
    if (text === null) continue;
    text.split("\n").forEach((line, i) => {
      if (line.includes(EM_DASH)) hits.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(hits, [], `em-dash found, use a period or comma:\n${hits.join("\n")}`);
});

test("outside stack names appear only in README's compatibility section and stack docs", () => {
  const hits = [];
  for (const file of trackedFiles()) {
    if (OUTSIDE_NAMES_ALLOWED.some((re) => re.test(file))) continue;
    const text = readText(file);
    if (text === null) continue;
    const allowed = file === "README.md" ? readmeCompatibilityLines(text) : new Set();
    text.split("\n").forEach((line, i) => {
      if (allowed.has(i)) return;
      const name = OUTSIDE_NAMES.find((re) => re.test(line));
      if (name) hits.push(`${file}:${i + 1} ${line.match(name)[0]}`);
    });
  }
  assert.deepEqual(hits, [], `outside stack name outside the allowed places:\n${hits.join("\n")}`);
});

// Stack add-ons: catalogue, plugin folders, starter door registers, versions, marketplace.
// Run with `node --test`. Node 18+, no dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STACK_IDS = ["mattpocock", "superpowers", "gstack", "agent-skills", "pstack"];
const SECTIONS = ["Planning", "Building", "Verifying", "Doors", "Corrections"];

const readJson = (file) => JSON.parse(readFileSync(join(ROOT, file), "utf8"));
const catalogue = () => readJson("stacks/stacks.json");

function versionFiles() {
  const files = [".claude-plugin/plugin.json", ".cursor-plugin/plugin.json", "plugin.json"];
  for (const id of STACK_IDS) files.push(`stacks/${id}/.claude-plugin/plugin.json`);
  if (existsSync(join(ROOT, "package.json"))) files.push("package.json");
  return files;
}

test("the stack catalogue lists the five stacks with name, homepage, plugins, skills and paths", () => {
  const stacks = catalogue();
  assert.ok(Array.isArray(stacks), "stacks/stacks.json is not an array");
  assert.deepEqual(stacks.map((s) => s.id), STACK_IDS);
  for (const s of stacks) {
    assert.ok(typeof s.name === "string" && s.name, `${s.id}: no name`);
    assert.match(s.homepage, /^https:\/\//, `${s.id}: homepage is not a URL`);
    assert.ok(Array.isArray(s.plugins) && s.plugins.length > 0, `${s.id}: no plugin ids`);
    assert.ok(Array.isArray(s.skills) && s.skills.length >= 2, `${s.id}: fewer than two signature skills`);
    assert.ok(Array.isArray(s.paths), `${s.id}: paths is not an array`);
  }
});

test("every catalogued stack has a plugin ai-trust-<id> with one skill of the same name", () => {
  for (const { id } of catalogue()) {
    const manifest = `stacks/${id}/.claude-plugin/plugin.json`;
    assert.ok(existsSync(join(ROOT, manifest)), `${manifest} missing`);
    const plugin = readJson(manifest);
    assert.equal(plugin.name, `ai-trust-${id}`, `${manifest}: name`);
    for (const key of ["description", "author", "homepage", "license", "keywords"]) {
      assert.ok(plugin[key], `${manifest}: no ${key}`);
    }
    const skill = `stacks/${id}/skills/ai-trust-${id}/SKILL.md`;
    assert.ok(existsSync(join(ROOT, skill)), `${skill} missing`);
  }
});

test("every add-on skill opens by narrowing where the core skills apply, never what they require", () => {
  const opening =
    "It narrows where and when the core skills apply and where their output goes, never what they require.";
  for (const { id } of catalogue()) {
    const file = `stacks/${id}/skills/ai-trust-${id}/SKILL.md`;
    const first = readFileSync(join(ROOT, file), "utf8").split(/\n---\n/)[1].trim().split("\n")[0];
    assert.ok(first.endsWith(opening), `${file}: opening is "${first}"`);
  }
});

test("every add-on skill has the five sections in order, one to three rules each", () => {
  for (const { id } of catalogue()) {
    const file = `stacks/${id}/skills/ai-trust-${id}/SKILL.md`;
    const body = readFileSync(join(ROOT, file), "utf8");
    const headings = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
    assert.deepEqual(headings, SECTIONS, `${file}: sections`);
    const parts = body.split(/^## .+$/m).slice(1);
    parts.forEach((part, i) => {
      const rules = part.split("\n").filter((l) => /^- /.test(l)).length;
      assert.ok(rules >= 1 && rules <= 3, `${file}: ${SECTIONS[i]} has ${rules} rules`);
    });
  }
});

test("no add-on skill names another stack", () => {
  const stacks = catalogue();
  for (const { id } of stacks) {
    const body = readFileSync(join(ROOT, `stacks/${id}/skills/ai-trust-${id}/SKILL.md`), "utf8");
    for (const other of stacks) {
      if (other.id === id) continue;
      for (const word of [other.id, other.name]) {
        assert.ok(!body.toLowerCase().includes(word.toLowerCase()), `ai-trust-${id} names ${word}`);
      }
    }
  }
});

test("every doors.example.json is a register whose patterns compile in Python", () => {
  const patterns = [];
  for (const { id } of catalogue()) {
    const file = `stacks/${id}/skills/ai-trust-${id}/doors.example.json`;
    const register = readJson(file);
    assert.ok(Array.isArray(register.doors) && register.doors.length > 0, `${file}: no doors`);
    for (const door of register.doors) {
      const where = `${file} "${door.name}"`;
      for (const key of ["name", "tool", "action", "instead"]) {
        assert.ok(typeof door[key] === "string" && door[key], `${where}: no ${key}`);
      }
      assert.ok(["deny", "ask"].includes(door.action), `${where}: action ${door.action}`);
      for (const key of ["tool", "match"]) {
        if (door[key] === undefined) continue;
        assert.doesNotMatch(door[key], /\(\?</, `${where}: ${key} uses lookbehind or a named group`);
        assert.doesNotThrow(() => new RegExp(door[key]), `${where}: ${key} does not compile`);
        patterns.push(door[key]);
      }
    }
  }
  const script = "import json, re, sys\nfor p in json.load(sys.stdin): re.compile(p)";
  execFileSync("python3", ["-c", script], { input: JSON.stringify(patterns) });
});

test("every plugin and package shares the core version", () => {
  const core = readJson(".claude-plugin/plugin.json").version;
  for (const file of versionFiles()) {
    assert.equal(readJson(file).version, core, `${file}: version differs from the core's ${core}`);
  }
});

test("the marketplace lists the core and the five add-ons with existing sources", () => {
  const market = readJson(".claude-plugin/marketplace.json");
  const expected = [
    { name: "ai-trust", source: "./" },
    ...STACK_IDS.map((id) => ({ name: `ai-trust-${id}`, source: `./stacks/${id}` })),
  ];
  assert.deepEqual(market.plugins.map(({ name, source }) => ({ name, source })), expected);
  for (const { source } of expected) {
    assert.ok(existsSync(join(ROOT, source, ".claude-plugin", "plugin.json")), `${source}: no plugin.json`);
  }
});

// skills/code-not-comments/check_comments.py fails on comments a change adds, and passes allowed ones.
// Run with `node --test`. Needs git and python3 on PATH.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = join(ROOT, "skills", "code-not-comments", "check_comments.py");

function git(dir, ...args) {
  return execFileSync("git", args, { cwd: dir, encoding: "utf8" });
}

// A repository with `before` committed and `after` staged on top.
function repo(before, after) {
  const dir = mkdtempSync(join(tmpdir(), "ai-trust-comments-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "user.name", "test");
  const write = (files) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
  };
  write({ "README.md": "x\n", ...before });
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "base");
  write(after);
  git(dir, "add", "-A");
  return dir;
}

function check(dir, ...args) {
  const r = spawnSync("python3", [CHECK, ...args], { cwd: dir, encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
}

function fails(files, before = {}) {
  const r = check(repo(before, files));
  assert.equal(r.code, 1, r.out);
  return r.out;
}

function passes(files, before = {}) {
  const r = check(repo(before, files));
  assert.equal(r.code, 0, r.out);
  assert.equal(r.out, "");
}

test("an added line comment fails, with its file, line and the reasons", () => {
  const out = fails({ "src/list.ts": "const a = 1;\n// setTimeout avoids the flicker\nsetTimeout(render, 0);\n" });
  assert.match(out, /src\/list\.ts:2: \/\/ setTimeout avoids the flicker/);
  assert.match(out, /fix the cause/i);
  assert.match(out, /next agent/);
});

test("a trailing comment fails, a // inside a string passes", () => {
  fails({ "a.js": "load(); // quick fix\n" });
  passes({ "a.js": 'const u = "https://example.com//x";\n' });
});

test("hash comments fail in Python, shell and YAML", () => {
  fails({ "a.py": "x = 1  # workaround\n" });
  fails({ "run.sh": "#!/bin/sh\n# never run this twice\necho hi\n" });
  fails({ "ci.yml": "on: push # keep\n" });
});

test("a # that is not a comment passes", () => {
  passes({ "run.sh": 'echo "${#args} items # not a comment"\n' });
  passes({ "a.py": 'COLOR = "#fff"\n' });
});

test("block comments fail, including their middle lines", () => {
  const out = fails({ "a.ts": "/**\n * Retry because the API flakes.\n */\nexport const f = 1;\n" });
  assert.match(out, /a\.ts:2:/);
});

test("comments in SQL and HTML fail", () => {
  fails({ "q.sql": "select 1; -- temporary\n" });
  fails({ "index.html": "<p>hi</p><!-- hack -->\n" });
});

test("disabling a check fails", () => {
  fails({ "a.ts": "// @ts-ignore\nconst x: number = y;\n" });
  fails({ "a.ts": "// eslint-disable-next-line\nuseEffect(f);\n" });
  fails({ "a.py": "import os  # noqa\n" });
});

test("links, license headers and directives pass", () => {
  passes({ "a.ts": "// https://github.com/org/repo/issues/42\nconst x = 1;\n" });
  passes({ "a.go": "// SPDX-License-Identifier: MIT\n//go:build linux\npackage a\n" });
  passes({ "run.sh": "#!/usr/bin/env bash\necho hi\n" });
  passes({ "a.py": "# -*- coding: utf-8 -*-\nx = 1\n" });
});

test("only added lines count: comments already there pass", () => {
  passes({ "a.ts": "// old note\nconst x = 2;\n" }, { "a.ts": "// old note\nconst x = 1;\n" });
});

test("Markdown, JSON and unknown files are not checked", () => {
  passes({ "docs/a.md": "# Heading\n", "a.json": '{"a": "// x"}\n', "notes.txt": "# hi\n" });
});

test("--allow adds a pattern the repository accepts", () => {
  const dir = repo({}, { "a.ts": "// @ts-expect-error upstream types\nf();\n" });
  assert.equal(check(dir).code, 1);
  assert.equal(check(dir, "--allow", "@ts-expect-error").code, 0);
});

test("--base checks the commits since a ref instead of the staged lines", () => {
  const dir = repo({}, {});
  git(dir, "checkout", "-qb", "feature");
  writeFileSync(join(dir, "a.js"), "f(); // hack\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "feature");
  assert.equal(check(dir).code, 0);
  const r = check(dir, "--base", "main");
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /a\.js:1:/);
});

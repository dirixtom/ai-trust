#!/usr/bin/env python3
"""Fail on every comment a change adds. Python 3.9, standard library only.

Usage:
  python3 check_comments.py                 checks the staged lines (pre-commit)
  python3 check_comments.py --base main     checks the commits since main (CI)
  python3 check_comments.py --allow REGEX   also accepts comments matching REGEX
"""
import argparse
import os
import re
import subprocess
import sys

GUIDANCE = """
Comments go stale, people skip them, and the next agent copies what they excuse as the pattern.
- Justifies a workaround ("setTimeout avoids the flicker"): fix the cause, or stop and say what blocks it.
- Warns the next agent ("never import main here"): nothing enforces it. Make it a lint rule or test whose message says what to do instead.
- Restates the code: say it in a name, a type, a smaller function or a test.
- Disables a check (eslint-disable, @ts-ignore, noqa): fix what the check found.
Allowed: a link to the outside spec or bug, a license header, a directive the tooling reads.
Do not reword a comment to get past this check."""

ALLOWED = [
    r"https?://",
    r"SPDX-License-Identifier|Copyright|\bLicen[cs]ed?\b",
    r"^!",
    r"-\*-.*-\*-",
    r"^(go:|\+build|/\s*<reference|@jsx|@license|@preserve|frozen_string_literal|syntax=)",
]

HASH = {"line": ("#",), "block": None, "quotes": "\"'", "hash_after_space": True}
PYTHON = dict(HASH, triple=True)
C = {"line": ("//",), "block": ("/*", "*/"), "quotes": "\"'"}
JS = dict(C, quotes="\"'`", multiline_quote="`")
GO = dict(C, quotes="\"'`", multiline_quote="`")
RUST = dict(C, quotes='"')
CSS = {"line": (), "block": ("/*", "*/"), "quotes": "\"'"}
SQL = {"line": ("--",), "block": ("/*", "*/"), "quotes": "'\""}
DASH = {"line": ("--",), "block": None, "quotes": "'\""}
PHP = dict(C, line=("//", "#"))
HTML = {"line": (), "block": ("<!--", "-->"), "quotes": ""}

LANGS = {".py": PYTHON, ".pyi": PYTHON}
for ext in (".sh", ".bash", ".zsh", ".rb", ".yml", ".yaml", ".toml", ".r", ".pl", ".ps1", ".nix", ".tf"):
    LANGS[ext] = HASH
for ext in (".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts", ".cts"):
    LANGS[ext] = JS
for ext in (".java", ".kt", ".kts", ".c", ".h", ".cc", ".cpp", ".hpp", ".cs", ".swift", ".scala", ".dart", ".groovy"):
    LANGS[ext] = C
for ext in (".css", ".scss", ".less"):
    LANGS[ext] = CSS if ext == ".css" else C
for ext in (".html", ".htm", ".xml", ".vue", ".svelte"):
    LANGS[ext] = HTML
LANGS.update({".go": GO, ".rs": RUST, ".sql": SQL, ".lua": DASH, ".hs": DASH, ".php": PHP})
NAMES = {"Dockerfile": HASH, "Makefile": HASH}


def lang_for(path):
    name = os.path.basename(path)
    return NAMES.get(name) or LANGS.get(os.path.splitext(name)[1].lower())


class Scanner:
    def __init__(self, lang):
        self.lang = lang
        self.block = False
        self.quote = None

    def comments(self, line):
        """Comment texts on one line, carrying block and multi-line string state to the next."""
        lang, found, i, n = self.lang, [], 0, len(line)
        if self.quote and self.quote not in lang.get("multiline_quote", "") and self.quote not in ('"""', "'''"):
            self.quote = None
        if self.block:
            end = line.find(lang["block"][1])
            found.append(line[: end if end >= 0 else n])
            if end < 0:
                return found
            self.block, i = False, end + len(lang["block"][1])
        while i < n:
            if self.quote:
                if line[i] == "\\":
                    i += 2
                    continue
                if line.startswith(self.quote, i):
                    i += len(self.quote)
                    self.quote = None
                else:
                    i += 1
                continue
            if lang.get("triple") and line[i : i + 3] in ('"""', "'''"):
                self.quote, i = line[i : i + 3], i + 3
                continue
            if line[i] in lang["quotes"]:
                self.quote, i = line[i], i + 1
                continue
            block = lang["block"]
            if block and line.startswith(block[0], i):
                end = line.find(block[1], i + len(block[0]))
                found.append(line[i + len(block[0]) : end if end >= 0 else n])
                if end < 0:
                    self.block = True
                    return found
                i = end + len(block[1])
                continue
            for mark in lang["line"]:
                if line.startswith(mark, i):
                    if lang.get("hash_after_space") and i > 0 and not line[i - 1].isspace():
                        break
                    found.append(line[i + len(mark) :])
                    return found
            i += 1
        return found


def diff(base):
    args = ["git", "diff", "--no-color", "--no-ext-diff", "-U3"]
    args += ["%s...HEAD" % base] if base else ["--cached"]
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def findings(text, allowed):
    path, lang, scanner, number = None, None, None, 0
    for line in text.splitlines():
        if line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else None
            lang = lang_for(path) if path else None
            continue
        if line.startswith("@@"):
            number = int(re.search(r"\+(\d+)", line).group(1))
            scanner = Scanner(lang) if lang else None
            continue
        if not scanner or line.startswith(("---", "\\")) or not line:
            continue
        kind, body = line[0], line[1:]
        if kind == "-":
            continue
        for comment in scanner.comments(body):
            text = comment.strip()
            if kind == "+" and not any(re.search(p, text) for p in allowed):
                yield path, number, body.strip()
                break
        number += 1


def main(argv=None):
    parser = argparse.ArgumentParser(description="Fail on every comment a change adds.")
    parser.add_argument("--base", help="check the commits since this ref instead of the staged lines")
    parser.add_argument("--allow", action="append", default=[], help="also accept comments matching this regex")
    args = parser.parse_args(argv)
    found = list(findings(diff(args.base), ALLOWED + args.allow))
    if not found:
        return 0
    for path, number, line in found:
        print("%s:%d: %s" % (path, number, line))
    print(GUIDANCE)
    return 1


if __name__ == "__main__":
    sys.exit(main())

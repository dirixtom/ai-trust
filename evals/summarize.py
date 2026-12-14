#!/usr/bin/env python3
"""Summarise one or more `claude plugin eval --json` results.

Run: python3 evals/summarize.py baseline.json candidate.json
Prints, per file and arm: criteria passed, score, mean seconds, mean cost per
run (judge cost excluded) and mean turns. Cost is the token proxy: the eval
result carries no token counts.
"""
import json
import sys


def arm_stats(runs):
    crit = [g["passed"] for r in runs for g in r["graders"]
            if g.get("scored", True) and g["name"] != "00-fired"]
    fired = [g["passed"] for r in runs for g in r["graders"] if g["name"] == "00-fired"]
    n = len(runs) or 1
    return {
        "passed": sum(crit), "total": len(crit), "fired": sum(fired),
        "secs": sum(r["durationSeconds"] for r in runs) / n,
        "cost": sum(r["costUsd"] - r.get("judgeCostUsd", 0) for r in runs) / n,
        "turns": sum(r["turns"] for r in runs) / n,
        "runs": len(runs),
    }


def main(paths):
    for path in paths:
        data = json.load(open(path))
        print("\n== %s  (plugin %s)" % (path.split("/")[-1], data["suite"]["plugins"][0]["version"]))
        print("%-26s %-8s %9s %7s %7s %8s %6s %6s" % ("case", "arm", "criteria", "score", "secs", "cost$", "turns", "fired"))
        totals = {}
        for case in data["cases"]:
            for arm, runs in case["arms"].items():
                if not runs:
                    continue
                s = arm_stats(runs)
                print("%-26s %-8s %4d/%-4d %6.1f%% %7.1f %8.4f %6.1f %4d/%d" % (
                    case["name"], arm, s["passed"], s["total"],
                    100.0 * s["passed"] / max(s["total"], 1), s["secs"], s["cost"], s["turns"],
                    s["fired"], s["runs"]))
                t = totals.setdefault(arm, {"passed": 0, "total": 0, "secs": 0.0, "cost": 0.0, "turns": 0.0, "runs": 0, "fired": 0})
                t["passed"] += s["passed"]; t["total"] += s["total"]; t["fired"] += s["fired"]
                for k in ("secs", "cost", "turns"):
                    t[k] += s[k] * s["runs"]
                t["runs"] += s["runs"]
        for arm, t in totals.items():
            n = t["runs"] or 1
            print("%-26s %-8s %4d/%-4d %6.1f%% %7.1f %8.4f %6.1f %4d/%d" % (
                "ALL", arm, t["passed"], t["total"], 100.0 * t["passed"] / max(t["total"], 1),
                t["secs"] / n, t["cost"] / n, t["turns"] / n, t["fired"], t["runs"]))


if __name__ == "__main__":
    main(sys.argv[1:])

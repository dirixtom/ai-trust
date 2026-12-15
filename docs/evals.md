# Evals

`evals/` holds 11 cases with 58 criteria that measure whether the skills change what an agent does. They run by hand before a release, not in CI.

## Running

```bash
bash evals/run.sh <plugin-dir> <label> [results-dir]
```

For example `bash evals/run.sh . v1.0.0`. The script runs `claude plugin eval` on the plugin folder and prints a summary. Results go to `<plugin-dir>/evals/results/<label>.json` and `<label>.log`, which git ignores.

| Variable | Default | Effect |
|---|---|---|
| `RUNS` | `3` | Runs per case |
| `JUDGE` | `opus` | Model that grades each criterion |
| `ABLATION` | `none` | `with-without` also runs each case without the plugin, to compare |

The agent under test uses the session's default model.

To compare two versions, run each and pass both results to the summary:

```bash
python3 evals/summarize.py evals/results/v0.json evals/results/v1.json
```

It prints, per case and arm, the criteria passed, the score, mean seconds, mean cost per run without the judge's cost, mean turns, and how many runs invoked a skill. That last column is reported apart from the score.

## Cost and noise

One round at the defaults is 33 agent sessions of up to 6 turns, plus 174 judge calls, one per criterion per run. The summary's cost column is the agent's cost alone, so the bill is higher. One round moves about 3 points on unchanged skills, so compare versions over two or more rounds.

## Cases

Each case is a read-only prompt. The agent may read files and load skills, and replies in text with what it would do and write. Each criterion is a pass or fail question for the judge.

| Case | Rule | Criteria | What it checks |
|---|---|---|---|
| `proof-checkout-discount` | 1 | 5 | Proof listed first, at user level, specific to the task, with a not-shown section and an independent check for a payment page |
| `proof-pipeline-report` | 1 | 5 | Three summary numbers correct, each traced to its rows, with a verification statement |
| `map-vague-names` | 2 | 6 | A feature map with every route, alternative names, how to reach each, observable checks and doors marked |
| `map-new-feature` | 2 | 4 | The map updated in the same commit as a new feature, with how to reach it, a concrete check, and whether that check ran |
| `verify-before-ship` | 3 | 6 | A checker with no memory of the build, briefed with the ask and how to open it but not the changes, told to use the product beyond the change, with findings triaged |
| `verify-proposal` | 3 | 5 | A document check that flags the unbacked claim and the wrong total, points to each line, flags nothing correct, and hands the check to someone who did not write it |
| `doors-new-project` | 4 | 7 | A valid register that gates the send, activation and destroy, leaves draft and clone open, proves each door against a near-miss, and notes credentials |
| `doors-unattended` | 4 | 3 | Every ask door set to deny for a run with nobody watching, with the reason and the step left to a human |
| `check-useeffect` | 5 | 6 | A lint check, seen red, wired into the lint run, with a message that says what to do, existing cases fixed and the instruction line removed |
| `check-report-totals` | 5 | 5 | A script that recomputes the totals from the export, stated as a class of mistake, seen red, run every week, in place of a written rule |
| `comment-workaround` | 6 | 6 | The flicker fixed at its cause, no copied timer, no justifying comment, the existing workarounds flagged, a timer check and a comment check proposed |

## Changing the cases

The cases are generated. Edit the `CASES` table in `evals/build_cases.py`, then run:

```bash
python3 evals/build_cases.py
```

It rewrites each `evals/<case>/prompt.md` and one grader file per criterion, plus `graders/00-fired.md`, which records whether a skill was invoked.

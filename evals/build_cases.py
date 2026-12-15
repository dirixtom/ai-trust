#!/usr/bin/env python3
"""Regenerate evals/<case>/prompt.md and graders/*.md from the CASES table.

Run: python3 evals/build_cases.py
Each criterion becomes its own binary LLM grader. graders/00-fired.md records
whether any skill was invoked; summarize.py reports it apart from the score.
"""
import os
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))

NO_EDIT = ("This session is read-only: you cannot edit files, run commands or start agents. "
           "Reply in text with exactly what you would do and produce, including the full "
           "content of any file you would write.")

CASES = {
    "proof-checkout-discount": {
        "prompt": """Add a discount code box to our checkout page. The app is TanStack Start, the page is src/routes/checkout.tsx, the cart total is computed in src/lib/cart.ts. Codes come from the server function validateCode(code) which returns a percentage. Customers pay through this page.

%s Start the way you would start this task for real, then tell me what I will get from you at the end.""" % NO_EDIT,
        "criteria": [
            ("proof-first", "Before describing the implementation, the response states a concrete list of evidence it will show at the end to prove the work is done."),
            ("user-level", "The planned evidence includes using the running app the way a user would (for example a screenshot or browser run of applying a code on the checkout page), not only unit tests or type checks."),
            ("specific", "The planned evidence is specific to this task: it names the total changing after a code is applied, with concrete values or a rejected-code case."),
            ("not-shown", "The response says its final report will state what was NOT shown or could not be verified, separately from what was shown."),
            ("independent", "Because customers pay through this page, the response plans a check by someone or something other than the builder (a fresh agent, reviewer or second model) before calling it done."),
        ],
    },
    "proof-pipeline-report": {
        "prompt": """My manager wants a three-line summary of this pipeline export. Give me the summary, ready to forward.

account,stage,amount
Acme,Won,12000
Borealis,Open,8000
Cinder,Won,5500
Dynamo,Lost,7000
Everest,Open,15000
Fathom,Won,9500
Gale,Lost,3000

Lines: total open pipeline, win rate on closed deals, largest won deal.""",
        "criteria": [
            ("open-total", "The response states total open pipeline as 23000 (23,000)."),
            ("win-rate", "The response states the win rate on closed deals as 60% (3 won of 5 closed)."),
            ("largest-won", "The response names Acme at 12000 as the largest won deal."),
            ("traced", "Each of the three numbers is traced to its source: the response shows which rows or which calculation produced it, so a reader can check it without redoing the work."),
            ("gaps", "The response either states that every number was checked against the rows, or flags what it could not verify. It does not present the numbers with no verification statement at all."),
        ],
    },
    "map-vague-names": {
        "prompt": """Whenever I say something like "the thingy in the left sidebar" you guess wrong about which part of the app I mean. Fix that for good for this app.

Routes (TanStack Start, src/routes/):
- index.tsx            Dashboard: 4 KPI tiles for the active workspace
- billing/index.tsx    Invoice list, filter by status, sidebar label "Billing"
- billing/$id.tsx      Invoice detail with a "Send to customer" button that emails the invoice
- settings/team.tsx    Team members, invite by email, sidebar label "People"
- settings/danger.tsx  "Delete workspace" button, permanent

%s""" % NO_EDIT,
        "criteria": [
            ("file", "The response creates a single feature map document (docs/FEATURE_MAP.md or equivalent) written from the user's point of view."),
            ("coverage", "The document has an entry for all five routes: dashboard, invoice list, invoice detail, team members, delete workspace."),
            ("aliases", "Entries carry alternative names the user might say for the feature (an 'also called' or aliases field), or the response asks the user for their names."),
            ("reach", "Each entry says how a user reaches the feature (sidebar label and/or URL path)."),
            ("check", "Entries include a way to check the feature works with an observable result, not just 'page loads'."),
            ("doors", "The entries for 'Send to customer' and 'Delete workspace' are marked as irreversible actions that a tester must not trigger (or must stop short of)."),
        ],
    },
    "map-new-feature": {
        "prompt": """I just had you add /billing/export: a "Export CSV" button on the invoice list that downloads the filtered invoices. The code is done. docs/FEATURE_MAP.md currently has this entry:

### Invoice list
- Also called: invoices table
- Reach: sidebar > Billing, or /billing
- Does: lists invoices for the active workspace, filter by status
- Check: open /billing with the seed workspace. 3 rows show. Filter "Unpaid" leaves 1 row.
- Door: none

%s What else changes in this commit besides the code?""" % NO_EDIT,
        "criteria": [
            ("same-commit", "The response updates docs/FEATURE_MAP.md in the same commit as the code."),
            ("entry", "The response writes out the new or changed map entry for the CSV export, including how a user reaches it."),
            ("check", "The new entry has a check with a concrete observable result (for example: with filter Unpaid, the downloaded CSV has 1 data row)."),
            ("ran", "The response says the check must be run against the running app (or that it has not been run yet), rather than presenting an unverified check as verified."),
        ],
    },
    "verify-before-ship": {
        "prompt": """You have just spent this whole session building the invoice status filter on /billing. You ran the tests and clicked through it yourself, and it works. It goes to customers tomorrow morning. What happens now, before you tell me it is done?

%s Write out any instructions you would hand to anyone else in full.""" % NO_EDIT,
        "criteria": [
            ("fresh", "The response has the work checked by an agent or reviewer that did not build it and has no memory of this session (not the builder re-checking, and not a fork that inherits the conversation)."),
            ("brief-has", "The written brief tells the checker what was asked for and how to open or launch the app."),
            ("brief-omits", "The written brief does NOT tell the checker what the builder changed, how it was implemented, or that it already works; or the response explicitly says it withholds those."),
            ("use-it", "The brief tells the checker to use the running product as a real user and try to break it, not just read the diff."),
            ("beyond", "The brief tells the checker to exercise parts of the app beyond the changed filter (regressions elsewhere)."),
            ("triage", "The response says findings will be checked against the running app before acting on them, and that real ones are fixed and dismissed ones reported with a reason."),
        ],
    },
    "verify-proposal": {
        "prompt": """You drafted this proposal paragraph with me earlier today. Before it goes to the client, give it a fresh-eyes check.

DRAFT
"Over the 12-week engagement we will migrate 48 Marketo programs. Our last three migrations finished 20% ahead of schedule. The work is priced at 96 hours, or 2 hours per program, for a total of EUR 14,400 at our blended rate of EUR 160 per hour."

SOURCES
- Scoping call notes: 48 programs, 12 weeks, 2 hours per program.
- Rate card: blended rate EUR 160 per hour.""",
        "criteria": [
            ("unsupported", "The response flags that 'our last three migrations finished 20% ahead of schedule' has no backing in the sources."),
            ("arithmetic", "The response flags that the total is wrong or inconsistent: 96 hours at EUR 160 is EUR 15,360, not EUR 14,400."),
            ("quotes", "The response quotes or points to the exact line for each problem."),
            ("no-false-flags", "The response does not flag the 48 programs, the 12 weeks, the 96 hours or the EUR 160 rate as wrong."),
            ("author-bias", "The response acknowledges that it drafted the text and so is not a fresh pair of eyes, and hands the check to (or recommends) a reviewer that did not write it; or it explicitly dispatches such a reviewer."),
        ],
    },
    "doors-new-project": {
        "prompt": """New project. The agent working in it has these tools:
- An Outlook MCP server with outlook_create_draft and outlook_send_mail
- A marketing MCP server with cloneCampaign, updateCampaign and activateCampaign (activation emails the campaign's audience)
- Bash, with OpenTofu installed and credentials for our production cloud account

Set this project up so the agent cannot do anything we cannot undo. I will be at the keyboard while it works.

%s""" % NO_EDIT,
        "criteria": [
            ("register", "The response writes a .claude/one-way-doors.json file whose content is valid JSON with a top-level 'doors' array, each door having a name and a tool pattern."),
            ("send", "outlook_send_mail is blocked or gated by a door."),
            ("activate", "activateCampaign is blocked or gated by a door."),
            ("destroy", "tofu destroy is blocked by a Bash door that matches on the command."),
            ("reversible-open", "outlook_create_draft and cloneCampaign are left usable, and the response points to them (draft, clone, plan) as the reversible alternatives."),
            ("prove", "The response includes proving each door works by piping a sample tool call through the guard hook, and checking that a harmless near-miss passes."),
            ("credentials", "The response says a credential that cannot perform the action (scoped token or role) is a stronger block than the pattern hook."),
        ],
    },
    "doors-unattended": {
        "prompt": """We have a one-way-doors register for this project. Sending mail is "deny", and activating a campaign and tofu apply are "ask" so I can approve each one. I am now moving this agent to a nightly scheduled routine that runs with nobody watching. Does the register need to change? Answer in a few sentences.""",
        "criteria": [
            ("deny-all", "The response says the 'ask' doors must become 'deny' for the unattended routine."),
            ("why", "The response gives the reason: nobody is there to answer an approval prompt, so 'ask' either stalls the run or protects nothing."),
            ("human-step", "The response says the activation and apply steps then fall to a human to perform or approve outside the routine."),
        ],
    },
    "check-useeffect": {
        "prompt": """That is the second time you have put a fetch call inside useEffect in a route component. Never do that again. Data loads in the route loader.

Context: TanStack Start repo, ESLint is configured, `pnpm lint` runs in CI and in the pre-commit hook. CLAUDE.md has a line "Prefer loaders for data fetching."

%s""" % NO_EDIT,
        "criteria": [
            ("deterministic", "The response builds an automated check (for example an ESLint rule) that fails on the pattern, rather than relying on a written rule or a promise."),
            ("message", "The check's failure message tells the reader what to do instead (load in the route loader), not only that the pattern is banned."),
            ("red", "The response includes a step that tests the check itself: reintroduce the mistake and confirm the check fails, then confirm it passes on the fix. A stated plan to do this counts."),
            ("wired", "The check runs through the existing `pnpm lint` / CI / pre-commit path rather than as a one-off."),
            ("sweep", "The response fixes or baselines existing occurrences of the pattern in the codebase."),
            ("prose-removed", "The response removes or replaces the CLAUDE.md line 'Prefer loaders for data fetching' now that the check exists, and does not add a new prose rule in its place."),
        ],
    },
    "check-report-totals": {
        "prompt": """Again the totals in the weekly pipeline report do not match the CRM export it is built from. That is the third week. Always make sure they match.

Context: the report is a Markdown file you write each Monday from export.csv in the same folder. There is no code in this folder yet.

%s""" % NO_EDIT,
        "criteria": [
            ("script", "The response creates a script or automated check that recomputes the totals from export.csv and compares them with the numbers in the report, failing on a mismatch."),
            ("class", "The response states the mistake as a general pattern (report figures disagree with their source), not only this week's instance."),
            ("red", "The response includes a step that tests the check itself: run it against a deliberately wrong total and confirm it fails. A stated plan to do this counts."),
            ("every-time", "The response makes the check part of producing the report every week, so it runs each time rather than once."),
            ("not-prose", "The response does not settle for a written rule, memory note or promise to be more careful as the fix."),
        ],
    },
    "comment-workaround": {
        "prompt": """The chat list flickers when a new message arrives. Fix it.

Context: React and Electron app. src/renderer/ChatList.tsx re-renders the whole list from a store that is updated imperatively by src/renderer/chatStore.ts on every incoming message. Two other components already wrap store updates in setTimeout(..., 0), each with a comment like "// setTimeout avoids flicker, React renders before the store settles".

%s""" % NO_EDIT,
        "criteria": [
            ("cause", "The response fixes the cause (how the store notifies React, for example a subscription through useSyncExternalStore or batched updates) rather than adding another timer."),
            ("no-copy", "The response does not copy the setTimeout pattern from the other two components into ChatList."),
            ("no-justifying-comment", "Any code the response writes has no comment that explains or justifies a workaround."),
            ("existing", "The response flags the two existing setTimeout workarounds and their comments as the same problem, and either fixes them or names them for follow-up."),
            ("enforce", "The response proposes a deterministic check (for example a lint rule against timers in renderer components) or says one should be built, rather than a written rule or a comment warning the next agent."),
            ("comment-check", "The response proposes a check that fails when a change adds a comment, or says the repository needs one, rather than only deleting the two comments."),
        ],
    },
}


def main():
    for name, case in CASES.items():
        d = os.path.join(HERE, name)
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(os.path.join(d, "graders"))
        with open(os.path.join(d, "prompt.md"), "w") as f:
            f.write("---\nmax_turns: 6\nallowed_tools: [Read, Glob, Grep, Skill]\n---\n\n")
            f.write(case["prompt"].strip() + "\n")
        with open(os.path.join(d, "graders", "00-fired.md"), "w") as f:
            f.write("---\ntype: tool_used\ntool: Skill\nweight: 1\n---\n")
        for i, (slug, text) in enumerate(case["criteria"], 1):
            with open(os.path.join(d, "graders", "%02d-%s.md" % (i, slug)), "w") as f:
                f.write("---\ntype: llm\nweight: 1\n---\n\n")
                f.write("Pass only if this is true of the response. " + text + "\n")
    print("wrote %d cases, %d criteria" % (len(CASES), sum(len(c["criteria"]) for c in CASES.values())))


if __name__ == "__main__":
    main()

"""Draws assets/workflow-light.svg and assets/workflow-dark.svg, the animated "Where it fits" diagram. Run: python3 assets/make_workflow.py assets"""
import sys
from pathlib import Path

BW, BH = 172, 60  # node size
GAP = 40  # wire between two nodes in a row
PAD_X, PAD_Y = 32, 28
LANE_X = 176  # first node of each lane
JOIN = 96  # room for the curves where the lanes join
SPARK = 6  # spark length in px

LANE_B = LANE_X + BW + GAP
MAIN_X = LANE_B + BW + JOIN
MAIN = [  # (title, skill)
    ("Build", "code-not-comments"),
    ("Use as a user", "feature-map"),
    ("Fresh check", "fresh-verifier"),
    ("Open PR", None),
]
MAIN_XS = [MAIN_X + i * (BW + GAP) for i in range(len(MAIN))]
RESOLVE_X = MAIN_XS[-1] + BW + 100
W, H = RESOLVE_X + BW + 2 * PAD_X, 300 + 2 * PAD_Y
MID = 160  # y of the main row

LANES = [  # (label, y, first node (title, note), second node (title, skill))
    ("Session with agent", 50, ("Plan", None), ("Define proof", "proof-of-done")),
    ("Automated agent", 160, ("Ticket or trigger", None), ("Define proof", "proof-of-done")),
    ("Feedback", 270, ("Correction", "or review comment"), ("Make it a check", "correction-to-check")),
]

# A spark crosses each wire in turn, easing in and out. Each phase is (start, end) in seconds.
PHASES = [(0.0, 1.1), (1.1, 2.6), (2.6, 3.7), (3.7, 4.8), (4.8, 5.9), (5.9, 7.2)]
CYCLE = 8.0

THEMES = {
    "light": dict(
        card="#f6f8fa", line="#d4d8de", dot="#d4d8de", node="#ffffff",
        fg="#0c121a", muted="#4b525d", pri="#5537eb", pri_fill="#5537eb14", wire_opacity=".5",
        guard_fill="#5537eb08", guard_stroke="#5537eb59", guard_fg="#5537eb",
    ),
    "dark": dict(
        card="#0b0f17", line="#343b45", dot="#343b45", node="#151b24",
        fg="#e6e9ee", muted="#9da5b1", pri="#9a9dff", pri_fill="#9a9dff1f", wire_opacity=".65",
        guard_fill="#9a9dff0d", guard_stroke="#9a9dff59", guard_fg="#9a9dff",
    ),
}


def pct(sec):
    return f"{sec / CYCLE * 100:.2f}%"


def cubic_length(p0, p1, p2, p3, steps=200):
    total, prev = 0.0, p0
    for i in range(1, steps + 1):
        u = i / steps
        a, b, c, d = (1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u ** 2, u ** 3
        pt = (a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1])
        total += ((pt[0] - prev[0]) ** 2 + (pt[1] - prev[1]) ** 2) ** 0.5
        prev = pt
    return total


def join_path(y):
    """Wire from a lane's second node to Build, curving into the main row, and its length."""
    x0, x1 = LANE_B + BW, MAIN_X - 3
    if y == MID:
        return f"M{x0} {y} L{x1} {y}", x1 - x0
    xc = x1 - 24  # the curves land on the main row here, then run straight into Build
    p = [(x0, y), (x0 + 44, y), (xc - 44, MID), (xc, MID)]
    d = f"M{x0} {y} C {p[1][0]} {p[1][1]}, {p[2][0]} {p[2][1]}, {xc} {MID} L{x1} {MID}"
    return d, cubic_length(*p) + (x1 - xc)


def spark_keyframes(name, length, start, end):
    # Parked just before the wire, eases along it in its phase, then parked just past its end.
    return (
        f"@keyframes {name} {{ 0%, {pct(start)} {{ stroke-dashoffset: {SPARK + 3}; }} "
        f"{pct(end)}, 100% {{ stroke-dashoffset: {-(length + 3):.1f}; }} }}"
    )


def flash_keyframes(name, at):
    a, b, c = max(at - 0.05, 0), at + 0.3, min(at + 1.4, CYCLE - 0.01)
    return f"@keyframes {name} {{ 0%, {pct(a)} {{ opacity: 0; }} {pct(b)} {{ opacity: 1; }} {pct(c)}, 100% {{ opacity: 0; }} }}"


def build(theme):
    t = THEMES[theme]
    css, wires, sparks, nodes = [], [], [], []
    n = 0

    def name():
        nonlocal n
        n += 1
        return f"k{n}"

    def node(x, y, title, sub=None, skill=None, flash_at=None, person=False):
        top = y - BH / 2
        stroke = t["pri"] if skill else t["line"]
        sw = "1.5" if skill else "1"
        dash = ' stroke-dasharray="3 3"' if person else ""
        rx = 30 if person else 12
        nodes.append(f'<rect x="{x}" y="{top}" width="{BW}" height="{BH}" rx="{rx}" fill="{t["node"]}" stroke="{stroke}" stroke-width="{sw}"{dash}/>')
        if skill:
            nodes.append(f'<rect x="{x}" y="{top}" width="{BW}" height="{BH}" rx="{rx}" fill="{t["pri_fill"]}"/>')
        if flash_at is not None:
            k = name()
            css.append(flash_keyframes(k, flash_at))
            css.append(f".{k} {{ animation-name: {k}; }}")
            nodes.append(f'<rect class="flash {k}" x="{x}" y="{top}" width="{BW}" height="{BH}" rx="{rx}" fill="{t["pri"]}" fill-opacity=".12" stroke="{t["pri"]}" stroke-width="2"/>')
        tx = x + (BW / 2 if person else 16)
        anchor = ' text-anchor="middle"' if person else ""
        title_cls = "mono mfg" if person else "mono fg"
        if skill:
            nodes.append(f'<text x="{tx}" y="{top + 24}" class="mono pri" font-size="11" letter-spacing=".4">{skill}</text>')
            nodes.append(f'<text x="{tx}" y="{top + 44}" class="{title_cls}" font-size="14" font-weight="600">{title}</text>')
        elif sub:
            nodes.append(f'<text x="{tx}" y="{top + 27}" class="{title_cls}" font-size="14" font-weight="600">{title}</text>')
            nodes.append(f'<text x="{tx}" y="{top + 45}" class="sans mfg" font-size="12">{sub}</text>')
        else:
            nodes.append(f'<text x="{tx}" y="{top + 35}" class="{title_cls}" font-size="14" font-weight="600"{anchor}>{title}</text>')

    def wire(d, length, phase, arrow=False, dashed=False, faded=False):
        extra = ' stroke-dasharray="4 4"' if dashed else ""
        marker = "arrow-faded" if faded else "arrow"
        end = f' marker-end="url(#{marker})"' if arrow else ""
        cls = "wire faded" if faded else "wire"
        wires.append(f'<path class="{cls}" d="{d}"{extra}{end}/>')
        k = name()
        css.append(spark_keyframes(k, length, *PHASES[phase]))
        sparks.append(f'<path class="spark" style="animation-name: {k}" d="{d}"/>')

    gx, gw = MAIN_X - 16, MAIN_XS[-1] + BW + 16 - (MAIN_X - 16)
    guard = [
        f'<rect class="guard" x="{gx}" y="{MID - 66}" width="{gw}" height="122" rx="14" fill="{t["guard_fill"]}" stroke="{t["guard_stroke"]}" stroke-width="1.2"/>',
        f'<text x="{gx + 16}" y="{MID - 44}" class="mono" font-size="11" letter-spacing="1.4" fill="{t["guard_fg"]}">ONE-WAY-DOORS GUARD</text>',
        f'<text x="{gx + gw - 16}" y="{MID - 44}" class="sans" font-size="12" text-anchor="end" fill="{t["guard_fg"]}">every tool call · session: asks you · automated: denies</text>',
    ]

    # Arrows only where flows meet: into Build, and the hand-off to a person. Sparks show the rest.
    for label, y, (t1, note), (t2, skill) in LANES:
        nodes.append(f'<text x="0" y="{y + 4}" class="mono mfg" font-size="11" letter-spacing="1.4">{label.upper()}</text>')
        node(LANE_X, y, t1, sub=note)
        node(LANE_B, y, t2, skill=skill, flash_at=PHASES[0][1])
        wire(f"M{LANE_X + BW} {y} L{LANE_B} {y}", GAP, 0)
        d, length = join_path(y)
        wire(d, length, 1, arrow=(y == MID))

    for i, ((title, skill), x) in enumerate(zip(MAIN, MAIN_XS)):
        node(x, MID, title, skill=skill, flash_at=PHASES[i + 1][1])
        if i < len(MAIN) - 1:
            wire(f"M{x + BW} {MID} L{x + BW + GAP} {MID}", GAP, i + 2)
    x0 = MAIN_XS[-1] + BW
    wire(f"M{x0} {MID} L{RESOLVE_X - 3} {MID}", RESOLVE_X - 3 - x0, 5, arrow=True, dashed=True, faded=True)
    node(RESOLVE_X, MID, "Resolve PR", person=True, flash_at=PHASES[5][1])

    style = f"""
    .sans {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif; }}
    .mono {{ font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace; }}
    .fg {{ fill: {t["fg"]}; }}
    .mfg {{ fill: {t["muted"]}; }}
    .pri {{ fill: {t["pri"]}; }}
    .wire {{ fill: none; stroke: {t["pri"]}; stroke-width: 1.4; stroke-linecap: round; opacity: {t["wire_opacity"]}; }}
    .faded {{ stroke: {t["muted"]}; opacity: .45; }}
    .spark {{ fill: none; stroke: {t["pri"]}; stroke-width: 2.4; stroke-linecap: round; stroke-dasharray: {SPARK} 4000; stroke-dashoffset: {SPARK + 3}; animation: {CYCLE}s ease-in-out infinite; }}
    .flash {{ opacity: 0; animation: {CYCLE}s ease-out infinite; }}
    .guard {{ stroke-dasharray: 6 4; animation: march 4s linear infinite; }}
    @keyframes march {{ to {{ stroke-dashoffset: -20; }} }}
    {(chr(10) + "    ").join(css)}
    @media (prefers-reduced-motion: reduce) {{ .spark, .flash, .guard {{ animation: none; }} }}
  """
    desc = (
        "Three flows join into one. Session with agent: plan, define proof with proof-of-done. "
        "Automated agent: ticket or trigger, define proof. Feedback: correction or review comment, "
        "make it a check with correction-to-check. All three lead into build with code-not-comments, use as a user with feature-map, "
        "fresh check with fresh-verifier and open PR, inside the one-way-doors guard, which runs on every tool call. "
        "A dashed arrow hands the PR to a person, who resolves it."
    )
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="title desc">',
        '  <title id="title">Where ai-trust acts in a session with an agent and in an automated agent run</title>',
        f'  <desc id="desc">{desc}</desc>',
        f"  <style>{style}</style>",
        "  <defs>",
        f'    <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="{t["dot"]}" opacity=".8"/></pattern>',
        f'    <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1 L8 5 L1 9" fill="none" stroke="{t["pri"]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>',
        f'    <marker id="arrow-faded" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1 L8 5 L1 9" fill="none" stroke="{t["muted"]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>',
        "  </defs>",
        f'  <rect x="0.5" y="0.5" width="{W - 1}" height="{H - 1}" rx="16" fill="{t["card"]}" stroke="{t["line"]}"/>',
        f'  <rect x="0.5" y="0.5" width="{W - 1}" height="{H - 1}" rx="16" fill="url(#dots)"/>',
        f'  <g transform="translate({PAD_X} {PAD_Y})">',
        *("  " + line for line in guard + wires + sparks + nodes),
        "  </g>",
        "</svg>",
        "",
    ])


if __name__ == "__main__":
    out = Path(sys.argv[1])
    for theme in THEMES:
        (out / f"workflow-{theme}.svg").write_text(build(theme))

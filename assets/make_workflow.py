"""Draws assets/workflow-light.svg and assets/workflow-dark.svg, the animated "Where it fits" diagram. Run: python3 assets/make_workflow.py assets"""
import math
import sys
from pathlib import Path

BOX_W, BOX_H = 150, 60
PAD_X, PAD_Y = 28, 26
W, H = 1556 + 2 * PAD_X, 302 + 2 * PAD_Y
JX = 531  # x where the three lanes join
R = 14  # corner radius where the lanes join
SPARK = 6  # spark length in px

# A spark crosses each wire in turn. Each phase is (start, end) in seconds of the cycle.
PHASES = [(0.0, 1.6), (1.6, 3.6), (3.6, 5.2), (5.2, 6.8), (6.8, 8.4), (8.4, 10.4)]
CYCLE = 11.2

THEMES = {
    "light": dict(
        card="#f6f8fa", card_stroke="#d1d9e0", dot="#d1d9e0",
        box="#ffffff", box_stroke="#d1d9e0", fg="#1f2328", muted="#59636e",
        skill="#1a7f37", wire="#818b98", spark="#0969da",
        guard_fill="#fff8c5", guard_stroke="#d4a72c", guard_fg="#7d4e00",
        person="#818b98",
    ),
    "dark": dict(
        card="#0d1117", card_stroke="#3d444d", dot="#2a313c",
        box="#151b23", box_stroke="#3d444d", fg="#e6edf3", muted="#9198a1",
        skill="#3fb950", wire="#6e7681", spark="#4493f8",
        guard_fill="#bb800926", guard_stroke="#9e6a03", guard_fg="#d29922",
        person="#6e7681",
    ),
}

LANES = [  # (label, y center, first box, second box)
    ("Session with agent", 50, ("Plan", None), ("Define proof", "proof-of-done")),
    ("Automated agent", 160, ("Ticket or trigger", None), ("Define proof", "proof-of-done")),
    ("Feedback", 270, ("Correction", "or review comment"), ("Make it a check", "correction-to-check")),
]
MAIN = [  # (x, title, skill)
    (586, "Build", None),
    (772, "Use as a user", "feature-map"),
    (958, "Fresh check", "fresh-verifier"),
    (1144, "Open PR", None),
]


def pct(sec):
    return f"{sec / CYCLE * 100:.2f}%"


def join_path(y):
    """Wire from a lane's second box to Build, and its length."""
    if y == 160:
        return f"M476 160 L583 160", 583 - 476
    r = R if y < 160 else -R
    d = f"M476 {y} L{JX - R} {y} Q{JX} {y} {JX} {y + r} L{JX} {160 - r} Q{JX} 160 {JX + R} 160 L583 160"
    arc = R * math.pi / 2
    return d, (JX - R - 476) + arc + (abs(160 - y) - 2 * R) + arc + (583 - JX - R)


def spark_keyframes(name, length, start, end):
    # Hidden until its phase, eases along the wire like a signal, then hidden until the next cycle.
    return (
        f"@keyframes {name} {{ 0%, {pct(start)} {{ stroke-dashoffset: {SPARK}; opacity: 0; }} "
        f"{pct(start + 0.05)} {{ opacity: 1; }} {pct(end - 0.05)} {{ opacity: 1; }} "
        f"{pct(end)}, 100% {{ stroke-dashoffset: {-length:.1f}; opacity: 0; }} }}"
    )


def flash_keyframes(name, at):
    a, b, c = max(at - 0.1, 0), at + 0.35, min(at + 1.8, CYCLE - 0.01)
    return (
        f"@keyframes {name} {{ 0%, {pct(a)} {{ opacity: 0; }} {pct(b)} {{ opacity: 1; }} "
        f"{pct(c)}, 100% {{ opacity: 0; }} }}"
    )


def box(x, y, title, sub, t, kind, flash=None, rx=8):
    """kind: plain | skill | person"""
    stroke = {"plain": t["box_stroke"], "skill": t["skill"], "person": t["person"]}[kind]
    sw = "1.5" if kind == "skill" else "1"
    dash = ' stroke-dasharray="4 4"' if kind == "person" else ""
    out = [f'<rect x="{x}" y="{y}" width="{BOX_W}" height="{BOX_H}" rx="{rx}" fill="{t["box"]}" stroke="{stroke}" stroke-width="{sw}"{dash}/>']
    if flash:
        color = t["skill"] if kind == "skill" else t["spark"]
        out.append(
            f'<rect class="flash {flash}" x="{x}" y="{y}" width="{BOX_W}" height="{BOX_H}" rx="{rx}" '
            f'fill="{color}" fill-opacity=".1" stroke="{color}" stroke-width="2"/>'
        )
    cx = x + BOX_W / 2
    title_fill = t["person"] if kind == "person" else t["fg"]
    if sub:
        sub_cls, sub_fill = ("m", t["skill"]) if kind == "skill" else ("s", t["muted"])
        out.append(f'<text x="{cx}" y="{y + 26}" class="t" fill="{title_fill}">{title}</text>')
        out.append(f'<text x="{cx}" y="{y + 44}" class="{sub_cls}" fill="{sub_fill}">{sub}</text>')
    else:
        out.append(f'<text x="{cx}" y="{y + 35}" class="t" fill="{title_fill}">{title}</text>')
    return out


def build(theme):
    t = THEMES[theme]
    css, body, sparks = [], [], []
    n = 0

    def wire(d, length, phase, arrow=True, dashed=False, window=None, linear=False):
        nonlocal n
        extra = ' stroke-dasharray="4 4"' if dashed else ""
        end = ' marker-end="url(#a)"' if arrow else ""
        body.append(f'<path d="{d}" fill="none" stroke="{t["wire"]}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"{extra}{end}/>')
        css.append(spark_keyframes(f"k{n}", length, *(window or PHASES[phase])))
        timing = "; animation-timing-function: linear" if linear else ""
        sparks.append(f'<path class="spark" style="animation-name: k{n}{timing}" d="{d}"/>')
        n += 1

    def flash(at):
        nonlocal n
        css.append(flash_keyframes(f"k{n}", at))
        n += 1
        return f"k{n - 1}"

    body.append(f'<rect class="guard" x="572" y="94" width="736" height="110" rx="12" fill="{t["guard_fill"]}" stroke="{t["guard_stroke"]}" stroke-width="1.5"/>')
    body.append(f'<text x="586" y="117" class="g" fill="{t["guard_fg"]}">one-way-doors guard</text>')
    body.append(f'<text x="1294" y="117" class="gs" fill="{t["guard_fg"]}">every tool call · session: asks you · automated: denies</text>')

    for label, y, (t1, s1), (t2, s2) in LANES:
        top = y - BOX_H / 2
        body.append(f'<text x="0" y="{y + 5}" class="l" fill="{t["muted"]}">{label}</text>')
        body += box(140, top, t1, s1, t, "plain")
        body += box(326, top, t2, s2, t, "skill", flash=flash(PHASES[0][1]))
        wire(f"M290 {y} L323 {y}", 33, 0)
        # The joining sparks move at one speed and meet where the lanes join, so the middle one,
        # with the shortest path, sets off last.
        d, length = join_path(y)
        start, end = PHASES[1]
        longest = join_path(50)[1]
        window = (end - (end - start) * length / longest, end)
        wire(d, length, 1, arrow=(y == 160), window=window, linear=True)

    for i, (x, title, skill) in enumerate(MAIN):
        body += box(x, 130, title, skill, t, "skill" if skill else "plain", flash=flash(PHASES[i + 1][1]))
        if i < len(MAIN) - 1:
            wire(f"M{x + BOX_W} 160 L{x + 183} 160", 33, i + 2)
    wire("M1294 160 L1401 160", 107, 5, dashed=True)
    body += box(1404, 130, "Resolve PR", None, t, "person", flash=flash(PHASES[5][1]), rx=30)

    style = f"""
  text {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; text-anchor: middle; }}
  .t {{ font-size: 14px; font-weight: 600; }}
  .m {{ font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace; font-size: 12px; }}
  .s {{ font-size: 12px; }}
  .l, .g {{ font-size: 13px; font-weight: 600; text-anchor: start; }}
  .gs {{ font-size: 12px; text-anchor: end; }}
  .spark {{ fill: none; stroke: {t["spark"]}; stroke-width: 2.4; stroke-linecap: round; stroke-dasharray: {SPARK} 4000; stroke-dashoffset: {SPARK}; opacity: 0; animation-duration: {CYCLE}s; animation-timing-function: ease-in-out; animation-iteration-count: infinite; }}
  .flash {{ opacity: 0; animation-duration: {CYCLE}s; animation-timing-function: ease-out; animation-iteration-count: infinite; }}
  .guard {{ stroke-dasharray: 6 4; animation: march 4s linear infinite; }}
  @keyframes march {{ to {{ stroke-dashoffset: -20; }} }}
  {(chr(10) + "  ").join(css)}
  @media (prefers-reduced-motion: reduce) {{ .spark, .flash, .guard {{ animation: none; }} }}
"""
    desc = (
        "Three flows join into one. Session with agent: plan, define proof with proof-of-done. "
        "Automated agent: ticket or trigger, define proof. Feedback: correction or review comment, "
        "make it a check with correction-to-check. All three lead into build, use as a user with feature-map, "
        "fresh check with fresh-verifier and open PR, inside the one-way-doors guard, which runs on every tool call. "
        "A dashed arrow hands the PR to a person, who resolves it."
    )
    flash_classes = []  # flash rects carry their keyframe name as a class
    for line in body:
        if 'class="flash k' in line:
            name = line.split('class="flash ')[1].split('"')[0]
            flash_classes.append(f"  .{name} {{ animation-name: {name}; }}")
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="title desc">',
        '<title id="title">Where ai-trust acts in a session with an agent and in an automated agent run</title>',
        f'<desc id="desc">{desc}</desc>',
        f"<style>{style}{chr(10).join(flash_classes)}\n</style>",
        "<defs>",
        f'<marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{t["wire"]}"/></marker>',
        f'<pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="{t["dot"]}"/></pattern>',
        "</defs>",
        f'<rect x="0.5" y="0.5" width="{W - 1}" height="{H - 1}" rx="16" fill="{t["card"]}" stroke="{t["card_stroke"]}"/>',
        f'<rect x="0.5" y="0.5" width="{W - 1}" height="{H - 1}" rx="16" fill="url(#dots)"/>',
        f'<g transform="translate({PAD_X} {PAD_Y})">',
        *body,
        *sparks,
        "</g>",
        "</svg>",
        "",
    ])


if __name__ == "__main__":
    out = Path(sys.argv[1])
    for theme in THEMES:
        (out / f"workflow-{theme}.svg").write_text(build(theme))

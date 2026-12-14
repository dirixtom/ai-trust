"""Draws assets/workflow-light.svg and assets/workflow-dark.svg, the animated "Where it fits" diagram. Run: python3 assets/make_workflow.py assets"""
import sys
from pathlib import Path

CYCLE = 7.0  # seconds per loop
BOX_W, BOX_H = 150, 60
PAD_X, PAD_Y = 28, 26
W, H = 1556 + 2 * PAD_X, 302 + 2 * PAD_Y

THEMES = {
    "light": dict(
        card="#f6f8fa", card_stroke="#d1d9e0", dot="#d1d9e0",
        box="#ffffff", box_stroke="#d1d9e0", fg="#1f2328", muted="#59636e",
        skill="#1a7f37", wire="#818b98", spark="#0969da", spark_glow="#0969da",
        guard_fill="#fff8c5", guard_stroke="#d4a72c", guard_fg="#7d4e00",
        person="#818b98",
    ),
    "dark": dict(
        card="#0d1117", card_stroke="#3d444d", dot="#2a313c",
        box="#151b23", box_stroke="#3d444d", fg="#e6edf3", muted="#9198a1",
        skill="#3fb950", wire="#6e7681", spark="#4493f8", spark_glow="#4493f8",
        guard_fill="#bb800926", guard_stroke="#9e6a03", guard_fg="#d29922",
        person="#6e7681",
    ),
}

LANES = [  # (label, y center, first box, second box, skill)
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
JX = 531  # junction x

SPEED = 220.0  # px per second
DASH = 26
R = 14  # corner radius where the lanes join
T_JOIN = 2.2  # seconds into the cycle when every pulse reaches the junction


def pct(sec):
    return f"{sec / CYCLE * 100:.2f}%"


def lane_route(y):
    """Path from the lane's first box to Resolve PR, its length, and the distance at which it reaches x on the main row."""
    if y == 160:
        return "M290 160 L1404 160", 1404 - 290, 290
    r = R if y < 160 else -R
    d = f"M290 {y} L{JX - R} {y} Q{JX} {y} {JX} {y + r} L{JX} {160 - r} Q{JX} 160 {JX + R} 160 L1404 160"
    arc = R * 3.14159 / 2
    before_main = (JX - R - 290) + arc + (abs(160 - y) - 2 * R) + arc  # distance at x = JX + R
    return d, before_main + (1404 - JX - R), (JX + R) - before_main


def spark_keyframes(name, length, t0):
    t1 = t0 + (length + DASH) / SPEED
    return (
        f"@keyframes {name} {{ 0%, {pct(t0)} {{ stroke-dashoffset: {DASH}; opacity: 0; }} "
        f"{pct(t0 + 0.01)} {{ opacity: 1; }} {pct(t1 - 0.01)} {{ opacity: 1; }} "
        f"{pct(t1)}, 100% {{ stroke-dashoffset: {-length:.1f}; opacity: 0; }} }}"
    )


def flash_keyframes(name, at):
    a, b, c = max(at - 0.05, 0), at + 0.2, min(at + 1.0, CYCLE - 0.01)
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
            f'fill="{color}" fill-opacity=".12" stroke="{color}" stroke-width="2"/>'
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


def wire(d, t, arrow=True, dashed=False):
    extra = ' stroke-dasharray="4 4"' if dashed else ""
    end = ' marker-end="url(#a)"' if arrow else ""
    return f'<path d="{d}" fill="none" stroke="{t["wire"]}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"{extra}{end}/>'


def spark(d, cls):
    return f'<path class="spark {cls}" d="{d}" pathLength="100"/>'


def build(theme):
    t = THEMES[theme]
    css, body, sparks, boxes_after = [], [], [], []

    # Guard frame behind the main row.
    body.append(f'<rect class="guard" x="572" y="94" width="736" height="110" rx="12" fill="{t["guard_fill"]}" stroke="{t["guard_stroke"]}" stroke-width="1.5"/>')
    body.append(f'<text x="586" y="117" class="g" fill="{t["guard_fg"]}">one-way-doors guard</text>')
    body.append(f'<text x="1294" y="117" class="gs" fill="{t["guard_fg"]}">every tool call · session: asks you · automated: denies</text>')

    t_main = lambda x: T_JOIN + (x - JX) / SPEED  # when the pulses reach x on the main row
    for i, (label, y, (t1, s1), (t2, s2)) in enumerate(LANES):
        top = y - BOX_H / 2
        d, length, x0 = lane_route(y)
        t0 = t_main(x0)
        css.append(spark_keyframes(f"p{i}", length, t0))
        sparks.append(f'<path class="spark p{i}" d="{d}"/>')
        css.append(flash_keyframes(f"fd{i}", t0 + 36 / SPEED))
        body.append(f'<text x="0" y="{y + 5}" class="l" fill="{t["muted"]}">{label}</text>')
        body += box(140, top, t1, s1, t, "plain")
        boxes_after.extend(box(326, top, t2, s2, t, "skill", flash=f"fd{i}"))
        body.append(wire(f"M290 {y} L323 {y}", t))
        if y == 160:
            body.append(wire(f"M476 {y} L583 {y}", t))
        else:
            r = R if y < 160 else -R
            body.append(wire(f"M476 {y} L{JX - R} {y} Q{JX} {y} {JX} {y + r} L{JX} {160 - r} Q{JX} 160 {JX + R} 160 L583 160", t, arrow=False))
    body.append(f'<circle cx="{JX}" cy="160" r="3" fill="{t["wire"]}"/>')

    for i, (x, title, skill) in enumerate(MAIN):
        css.append(flash_keyframes(f"fm{i}", t_main(x)))
        boxes_after.extend(box(x, 130, title, skill, t, "skill" if skill else "plain", flash=f"fm{i}"))
        if i < len(MAIN) - 1:
            body.append(wire(f"M{x + BOX_W} 160 L{x + 183} 160", t))
    body.append(wire("M1294 160 L1401 160", t, dashed=True))
    css.append(flash_keyframes("fres", t_main(1404)))
    boxes_after.extend(box(1404, 130, "Resolve PR", None, t, "person", flash="fres", rx=30))

    style = f"""
  text {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; text-anchor: middle; }}
  .t {{ font-size: 14px; font-weight: 600; }}
  .m {{ font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace; font-size: 12px; }}
  .s {{ font-size: 12px; }}
  .l, .g {{ font-size: 13px; font-weight: 600; text-anchor: start; }}
  .gs {{ font-size: 12px; text-anchor: end; }}
  .spark {{ fill: none; stroke: {t["spark"]}; stroke-width: 3.5; stroke-linecap: round; stroke-dasharray: {DASH} 4000; stroke-dashoffset: {DASH}; opacity: 0; filter: url(#glow); animation: {CYCLE}s linear infinite; }}
  .p0 {{ animation-name: p0; }} .p1 {{ animation-name: p1; }} .p2 {{ animation-name: p2; }}
  .flash {{ opacity: 0; animation: {CYCLE}s ease-out infinite; }}
  .fd0 {{ animation-name: fd0; }} .fd1 {{ animation-name: fd1; }} .fd2 {{ animation-name: fd2; }}
  .fm0 {{ animation-name: fm0; }} .fm1 {{ animation-name: fm1; }} .fm2 {{ animation-name: fm2; }} .fm3 {{ animation-name: fm3; }}
  .fres {{ animation-name: fres; }}
  .guard {{ stroke-dasharray: 6 4; animation: march 3s linear infinite; }}
  @keyframes march {{ to {{ stroke-dashoffset: -20; }} }}
  {chr(10).join("  " + c for c in css).strip()}
  @media (prefers-reduced-motion: reduce) {{ .spark, .flash, .guard {{ animation: none; }} }}
"""
    desc = (
        "Three flows join into one. Session with agent: plan, define proof with proof-of-done. "
        "Automated agent: ticket or trigger, define proof. Feedback: correction or review comment, "
        "make it a check with correction-to-check. All three lead into build, use as a user with feature-map, "
        "fresh check with fresh-verifier and open PR, inside the one-way-doors guard, which runs on every tool call. "
        "A dashed arrow hands the PR to a person, who resolves it."
    )
    return "\n".join([
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="title desc">',
        '<title id="title">Where ai-trust acts in a session with an agent and in an automated agent run</title>',
        f'<desc id="desc">{desc}</desc>',
        f"<style>{style}</style>",
        "<defs>",
        f'<marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{t["wire"]}"/></marker>',
        f'<pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="{t["dot"]}"/></pattern>',
        '<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
        "</defs>",
        f'<rect x="0.5" y="0.5" width="{W - 1}" height="{H - 1}" rx="16" fill="{t["card"]}" stroke="{t["card_stroke"]}"/>',
        f'<rect x="0.5" y="0.5" width="{W - 1}" height="{H - 1}" rx="16" fill="url(#dots)"/>',
        f'<g transform="translate({PAD_X} {PAD_Y})">',
        *body,
        *sparks,
        *boxes_after,
        "</g>",
        "</svg>",
        "",
    ])


if __name__ == "__main__":
    out = Path(sys.argv[1])
    for theme in THEMES:
        (out / f"workflow-{theme}.svg").write_text(build(theme))

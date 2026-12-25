#!/usr/bin/env python3
"""Writes the Sequence Sonifier logo (light, dark and self-adapting SVG)."""
import math
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / "assets"

LIGHT = {"ink": "#04224a", "paper": "#ffffff", "teal": "#009688", "orange": "#f68b42"}
DARK = {"ink": "#e6efff", "paper": "#0a1424", "teal": "#17b3a3", "orange": "#ff9d57"}

# Treble clef: upper loop and diagonal, lower bowl, stem with tail.
LOOP = ("M410 440C392 405 380 365 380 320C380 230 455 102 545 102C605 102 640 170 640 242"
        "C640 345 560 405 495 462C425 522 370 570 364 640L292 640C292 565 335 515 400 455"
        "C490 375 594 320 594 225C594 175 582 141 560 141C490 141 406 255 406 335"
        "C406 372 416 402 430 426Z")
BOWL = ("M292 632C292 720 364 780 452 780C545 780 610 718 610 640C610 574 566 524 498 524"
        "C430 524 384 578 384 642C384 682 410 712 447 718C430 695 422 668 424 644"
        "C427 602 456 572 496 572C536 572 564 604 564 646C564 704 518 752 456 752"
        "C398 752 362 708 362 650C362 620 372 592 394 566L346 522C310 552 292 590 292 632Z")
WINDOW = "M560 141C490 141 406 255 406 335C406 372 416 402 430 426C505 365 594 310 594 225C594 175 582 141 560 141Z"
STEM = "M456 478L520 772C531 822 535 846 527 872C515 905 480 921 440 920C405 920 374 905 362 882"
BALL = (401, 857, 47)

BEAM = "M808 304L1184 214Q1195 212 1195 223L1196 359L1161 358L1161 260L803 364L806 311Q806 305 808 304Z"
HEAD = "M905 714C905 790 848 850 778 850C735 850 704 823 704 786C704 733 766 685 838 685C878 684 905 692 905 714Z"
HEAD_SHIFT = 291
CUBES_X = (794, 1080)
CUBES = ((370, "A", "teal"), (470, "C", "ink"), (576, "G", "teal"))
CUBE_W, CUBE_H = 116, 96

# White letter strokes, relative to the cube's top-left corner.
LETTERS = {
    "A": "M35 74L58 22L81 74M44 56H72",
    "C": "M79 33C73 24 66 21 58 21C43 21 34 33 34 48C34 63 43 75 58 75C66 75 74 71 79 63",
    "G": "M80 32C74 24 66 21 58 21C43 21 34 33 34 48C34 63 43 75 58 75C68 75 76 71 81 66V50H61",
}

STAFF_Y = (470, 539, 607, 676, 751)


def wave(y, x0=242, x1=1302, amplitude=13, length=360):
    """A sine-shaped staff line, sampled densely enough to look smooth."""
    pts = [(x, y + amplitude * math.sin(2 * math.pi * (x - x0) / length))
           for x in range(x0, x1 + 1, 10)]
    return "M" + "L".join(f"{x} {py:.1f}" for x, py in pts)


def shapes():
    """Every solid part of the logo, used both to draw and to mask the staff."""
    cubes = [(x, y, letter, fill) for x in CUBES_X for y, letter, fill in CUBES]
    return cubes


def body(colour):
    cubes = shapes()
    halo = "".join(f'<path d="{d}"/>' for d in (LOOP, BOWL, WINDOW, STEM, HEAD))
    halo += f'<path d="{HEAD}" transform="translate({HEAD_SHIFT} 0)"/>'
    halo += f'<circle cx="{BALL[0]}" cy="{BALL[1]}" r="{BALL[2]}"/>'
    halo += "".join(f'<rect x="{x}" y="{y}" width="{CUBE_W}" height="{CUBE_H}" rx="17"/>'
                    for x, y, _, _ in cubes)

    out = [
        '<defs>'
        '<mask id="ss-gap" maskUnits="userSpaceOnUse" x="200" y="60" width="1140" height="900">'
        '<rect x="200" y="60" width="1140" height="900" fill="#fff"/>'
        f'<g fill="#000" stroke="#000" stroke-width="28" stroke-linejoin="round">{halo}</g>'
        '</mask>'
        f'<clipPath id="ss-window"><path d="{WINDOW}"/></clipPath>'
        '</defs>'
    ]
    staff = "".join(f'<path d="{wave(y)}"/>' for y in STAFF_Y)
    out.append(f'<g mask="url(#ss-gap)" fill="none" stroke="{colour("ink")}" stroke-width="14" '
               f'stroke-linejoin="round">{staff}</g>')

    rungs = "".join(
        f'<rect x="380" y="{y}" width="240" height="26" fill="{colour(c)}"/>'
        for y, c in ((193, "teal"), (257, "orange"), (322, "teal"), (386, "orange")))
    out.append(f'<g clip-path="url(#ss-window)">{rungs}</g>')

    ink = colour("ink")
    out.append(f'<g fill="{ink}"><path d="{LOOP}"/><path d="{BOWL}"/>'
               f'<circle cx="{BALL[0]}" cy="{BALL[1]}" r="{BALL[2]}"/>'
               f'<path d="{BEAM}"/><path d="{HEAD}"/>'
               f'<path d="{HEAD}" transform="translate({HEAD_SHIFT} 0)"/></g>')
    out.append(f'<path d="{STEM}" fill="none" stroke="{ink}" stroke-width="25"/>')

    for x, y, letter, fill in cubes:
        letter_colour = colour("paper") if fill == "ink" else "#ffffff"
        out.append(f'<rect x="{x}" y="{y}" width="{CUBE_W}" height="{CUBE_H}" rx="17" fill="{colour(fill)}"/>'
                   f'<path d="{LETTERS[letter]}" transform="translate({x} {y})" fill="none" '
                   f'stroke="{letter_colour}" stroke-width="13" stroke-linejoin="round"/>')
    return "".join(out)


def svg(colour, style=""):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="232 84 1088 856" role="img" '
            'aria-label="Sequence Sonifier">'
            f'<title>Sequence Sonifier</title>{style}{body(colour)}</svg>\n')


def adaptive_style():
    def block(palette):
        return ":root{" + "".join(f"--{k}:{v};" for k, v in palette.items()) + "}"
    return f"<style>{block(LIGHT)}@media (prefers-color-scheme:dark){{{block(DARK)}}}</style>"


def main():
    ASSETS.mkdir(exist_ok=True)
    (ASSETS / "logo-light.svg").write_text(svg(LIGHT.__getitem__))
    (ASSETS / "logo-dark.svg").write_text(svg(DARK.__getitem__))
    (ASSETS / "logo.svg").write_text(svg(lambda k: f"var(--{k})", adaptive_style()))


if __name__ == "__main__":
    main()

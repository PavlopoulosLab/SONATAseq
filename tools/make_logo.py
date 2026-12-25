#!/usr/bin/env python3
"""Traces tools/logo-source.webp into the light, dark and self-adapting SVG logos.

Needs Pillow. Run again if the source image changes; if the letter tiles move,
update TILES to match.
"""
import math
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "assets"
SOURCE = HERE / "logo-source.webp"

LIGHT = {"ink": "#02325f", "paper": "#ffffff", "teal": "#059582", "gold": "#f3b337"}
DARK = {"ink": "#e6efff", "paper": "#0a1424", "teal": "#17b3a3", "gold": "#ffc24f"}
NAVY_GREEN, TEAL_GREEN, GOLD_BLUE = 50, 149, 55

# Letter tiles, drawn as exact rounded rectangles: x, y, width, height, colour.
TILES = ((568, 502, 114, 83, "teal"), (568, 597, 114, 83, "ink"),
         (568, 691, 114, 83, "teal"), (568, 785, 114, 82, "ink"))
TILE_RADIUS = 19
CURL_TILE_Y = 597
VIEWBOX = "144 109 964 1019"


def fields(image):
    """Per colour, how much of each pixel that colour covers (0 to 1)."""
    width, height = image.size
    px = image.load()
    out = {name: [[0.0] * width for _ in range(height)] for name in ("ink", "teal", "gold", "letter")}
    for y in range(height):
        for x in range(width):
            tile = next((t for t in TILES if t[0] - 2 <= x <= t[0] + t[2] - 1
                         and t[1] - 2 <= y <= t[1] + t[3] + 1), None)
            r, g, b = px[x, y]
            # The clef's curl runs into the C tile, so let it reach under the tile's edge.
            if tile and tile[1] == CURL_TILE_Y and x > tile[0] + tile[2] - 8 and 612 < y < 660:
                tile = None
            if tile:
                tx, ty, tw, th, _ = tile
                if tx + 7 <= x <= tx + tw - 8 and ty + 7 <= y <= ty + th - 8:
                    out["letter"][y][x] = r / 255
                continue
            if r > 150 and r - b > 50:
                out["gold"][y][x] = min(1.0, (255 - b) / (255 - GOLD_BLUE))
                continue
            cover = (255 - r) / 253
            if cover < 0.08:
                continue
            green = 255 - (255 - g) / cover
            name = "teal" if green > (NAVY_GREEN + TEAL_GREEN) / 2 else "ink"
            out[name][y][x] = min(1.0, cover)
    return out


def contours(field):
    """Closed outlines where coverage crosses one half (marching squares)."""
    height, width = len(field), len(field[0])
    links, points = {}, {}

    def crossing(ax, ay, bx, by):
        key = (ax, ay, bx, by)
        if key not in points:
            a, b = field[ay][ax], field[by][bx]
            t = (0.5 - a) / (b - a)
            points[key] = (ax + (bx - ax) * t + 0.5, ay + (by - ay) * t + 0.5)
        return key

    for y in range(height - 1):
        for x in range(width - 1):
            tl, tr = field[y][x] >= 0.5, field[y][x + 1] >= 0.5
            bl, br = field[y + 1][x] >= 0.5, field[y + 1][x + 1] >= 0.5
            if tl == tr == bl == br:
                continue
            cuts = []
            if tl != tr:
                cuts.append(crossing(x, y, x + 1, y))
            if tr != br:
                cuts.append(crossing(x + 1, y, x + 1, y + 1))
            if bl != br:
                cuts.append(crossing(x, y + 1, x + 1, y + 1))
            if tl != bl:
                cuts.append(crossing(x, y, x, y + 1))
            pairs = [(0, 1), (2, 3)] if len(cuts) == 4 else [(0, 1)]
            if len(cuts) == 4 and not tl:
                pairs = [(0, 3), (1, 2)]
            for i, j in pairs:
                links.setdefault(cuts[i], []).append(cuts[j])
                links.setdefault(cuts[j], []).append(cuts[i])

    seen = set()
    for start in links:
        if start in seen:
            continue
        loop, previous, node = [], None, start
        while node not in seen:
            seen.add(node)
            loop.append(points[node])
            nxt = [n for n in links[node] if n != previous and n not in seen]
            if not nxt:
                break
            previous, node = node, nxt[0]
        if len(loop) > 8 and abs(area(loop)) > 30:
            yield loop


def area(loop):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(loop, loop[1:] + loop[:1])) / 2


def simplify(line, tolerance):
    """Ramer-Douglas-Peucker on an open line."""
    if len(line) < 3:
        return line
    (ax, ay), (bx, by) = line[0], line[-1]
    length = math.hypot(bx - ax, by - ay)

    def off(x, y):
        if length < 1e-6:  # the line returns to where it began
            return math.hypot(x - ax, y - ay)
        return abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length

    far, index = max((off(x, y), i) for i, (x, y) in enumerate(line[1:-1], 1))
    if far <= tolerance:
        return [line[0], line[-1]]
    return simplify(line[:index + 1], tolerance)[:-1] + simplify(line[index:], tolerance)


def corners(loop, span=5, sharp=50):
    """Indexes where the outline turns sharply, looking a few pixels each way."""
    n = len(loop)

    def turn(i):
        (ax, ay), (bx, by), (cx, cy) = loop[i - span], loop[i], loop[(i + span) % n]
        angle = math.atan2(cy - by, cx - bx) - math.atan2(by - ay, bx - ax)
        return abs(math.degrees(math.atan2(math.sin(angle), math.cos(angle))))

    turns = [turn(i) for i in range(n)]
    return [i for i in range(n) if turns[i] > sharp
            and all(turns[i] > turns[(i + k) % n] or (turns[i] == turns[(i + k) % n] and k > 0)
                    for k in range(-span, span + 1) if k)]


def true_corner(loop, i):
    """Where the edges on both sides of a corner would meet; the image rounds it off."""
    n = len(loop)
    (ax, ay), (bx, by) = loop[i - 9], loop[i - 4]
    (cx, cy), (dx, dy) = loop[(i + 9) % n], loop[(i + 4) % n]
    cross = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
    if abs(cross) < 4:
        return loop[i]
    t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / cross
    met = (ax + (bx - ax) * t, ay + (by - ay) * t)
    return met if math.dist(met, loop[i]) < 2.5 else loop[i]


def smooth(line, passes=8):
    """Evens out pixel noise; the two ends stay where they are."""
    for _ in range(passes):
        line = [line[0]] + [tuple((line[i - 1][k] + 2 * line[i][k] + line[i + 1][k]) / 4 for k in (0, 1))
                            for i in range(1, len(line) - 1)] + [line[-1]]
    return line


def unit(a, b):
    d = math.dist(a, b) or 1e-9
    return ((b[0] - a[0]) / d, (b[1] - a[1]) / d)


def curve(pts, closed):
    """Bezier segments through the points. An open line keeps its ends sharp."""
    n = len(pts)

    def tangent(i, toward):
        if closed:
            return unit(pts[(i - 1) % n], pts[(i + 1) % n])
        if 0 < i < n - 1:
            return unit(pts[i - 1], pts[i + 1])
        return toward

    d = ""
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        p, q = pts[i], pts[j]
        if n == 2:
            return f"L{q[0]:.1f} {q[1]:.1f}"
        reach, along = math.dist(p, q) / 3, unit(p, q)
        t, u = tangent(i, along), tangent(j, along)
        d += (f"C{p[0] + t[0] * reach:.1f} {p[1] + t[1] * reach:.1f} "
              f"{q[0] - u[0] * reach:.1f} {q[1] - u[1] * reach:.1f} {q[0]:.1f} {q[1]:.1f}")
    return d


def path(loop):
    """An SVG subpath along the outline: sharp at real corners, smooth between them."""
    n, sharp = len(loop), corners(loop)
    if not sharp:
        far = max(range(n), key=lambda i: math.dist(loop[0], loop[i]))
        ring = smooth(loop[-20:] + loop + loop[:20])[20:-20]
        pts = simplify(ring[:far + 1], 0.35)[:-1] + simplify(ring[far:] + ring[:1], 0.35)[:-1]
        return f"M{pts[0][0]:.1f} {pts[0][1]:.1f}" + curve(pts, True) + "Z"
    # Two corners close together, as on a thin line's end, leave no straight edge to extend.
    alone = {i for i in sharp if all(min((i - j) % n, (j - i) % n) > 9 for j in sharp if j != i)}
    exact = {i: true_corner(loop, i) if i in alone else loop[i] for i in sharp}
    d = "M{:.1f} {:.1f}".format(*exact[sharp[0]])
    for here, following in zip(sharp, sharp[1:] + [sharp[0] + n]):
        line = [loop[i % n] for i in range(here, following + 1)]
        # Pixels right beside a corner are rounded off by the image, so skip them.
        if len(line) > 9:
            line = line[2:-2]
        line = [exact[here]] + line[1:-1] + [exact[following % n]]
        d += curve(simplify(smooth(line), 0.45), False)
    return d + "Z"


def body(paths, colour):
    out = [f'<path d="{paths[name]}" fill="{colour(name)}" fill-rule="evenodd"/>'
           for name in ("ink", "teal", "gold")]
    out += [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{TILE_RADIUS}" fill="{colour(fill)}"/>'
            for x, y, w, h, fill in TILES]
    # Letters are white on every tile, except on the pale navy tiles of the dark theme.
    for x, y, w, h, fill in TILES:
        inside = [loop for loop in paths["letters"] if y < loop[0][1] < y + h]
        letter = colour("paper") if fill == "ink" else "#ffffff"
        out.append(f'<path d="{"".join(path(l) for l in inside)}" fill="{letter}" fill-rule="evenodd"/>')
    return "".join(out)


def svg(paths, colour, style=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VIEWBOX}" role="img" '
            'aria-label="Sequence Sonifier">'
            f'<title>Sequence Sonifier</title>{style}{body(paths, colour)}</svg>\n')


def adaptive_style():
    def block(palette):
        return ":root{" + "".join(f"--{k}:{v};" for k, v in palette.items()) + "}"
    return f"<style>{block(LIGHT)}@media (prefers-color-scheme:dark){{{block(DARK)}}}</style>"


def main():
    covered = fields(Image.open(SOURCE).convert("RGB"))
    paths = {name: "".join(path(l) for l in contours(covered[name])) for name in ("ink", "teal", "gold")}
    paths["letters"] = list(contours(covered["letter"]))
    ASSETS.mkdir(exist_ok=True)
    (ASSETS / "logo-light.svg").write_text(svg(paths, LIGHT.__getitem__))
    (ASSETS / "logo-dark.svg").write_text(svg(paths, DARK.__getitem__))
    (ASSETS / "logo.svg").write_text(svg(paths, lambda k: f"var(--{k})", adaptive_style()))


if __name__ == "__main__":
    main()

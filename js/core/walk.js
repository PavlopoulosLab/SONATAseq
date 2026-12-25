'use strict';
// The path through the alpha carbons of a structure, and the turns that let a viewer follow it.
(() => {
    const SS = globalThis.SS ||= {},
        // Neighbors in a chain are 3.8 angstroms apart. Anything clearly longer has residues missing in between.
        FAR = 4.5,
        apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
        joined = (a, b) => !!a && !!b && apart(a, b) <= FAR;
    // A smooth curve (Catmull-Rom) from residue k to the next one, at t from 0 to 1.
    const curve = (ca, k, t) => {
        const b = ca[k],
            c = ca[k + 1],
            a = joined(ca[k - 1], b) ? ca[k - 1] : b.map((v, i) => 2 * v - c[i]),
            d = joined(c, ca[k + 2]) ? ca[k + 2] : c.map((v, i) => 2 * v - b[i]);
        return b.map((v, i) => v + .5 * t * (c[i] - a[i] + t * (2 * a[i] - 5 * v + 4 * c[i] - d[i] + t * (3 * (v - c[i]) + d[i] - a[i]))))
    };

    // Unbroken pieces of the chain, each a list of { p, at }: a point, and the residue number it stands for.
    SS.chainPath = (ca, steps) => {
        const out = [];
        let piece = null;
        ca.forEach((p, k) => {
            if (!p) return piece = null;
            if (!piece) out.push(piece = [{ p, at: k }]);
            if (!joined(p, ca[k + 1])) return piece = null;
            for (let s = 1; s <= steps; s++) piece.push({ p: s === steps ? ca[k + 1] : curve(ca, k, s / steps), at: k + s / steps })
        });
        return out
    };
    // Where someone walking the chain is at residue `at`, which may lie between two. At a break they wait.
    SS.alongChain = (ca, at) => {
        let k = Math.max(0, Math.min(ca.length - 1, Math.floor(at)));
        if (joined(ca[k], ca[k + 1])) return curve(ca, k, at - k);
        while (k > 0 && !ca[k]) k--;
        return ca[k] ?? ca.find(Boolean) ?? null
    };

    const times = (A, B) => A.map(r => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
    // Turns the view R part of the way (0 to 1) towards showing point p at the front.
    SS.turnTowards = (R, p, part) => {
        const [x, y, z] = R.map(r => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]),
            flat = Math.hypot(x, y);
        if (flat + Math.abs(z) < 1e-9) return R;
        const angle = Math.atan2(flat, z) * part,
            // The axis is at right angles to both the point and the line of sight.
            [u, v] = flat < 1e-9 ? [1, 0] : [y / flat, -x / flat],
            c = Math.cos(angle),
            s = Math.sin(angle);
        return times([
            [c + u * u * (1 - c), u * v * (1 - c), v * s],
            [u * v * (1 - c), c + v * v * (1 - c), -u * s],
            [-v * s, u * s, c]
        ], R)
    };
    // Turns the view sideways and up or down, in radians.
    SS.turn = (R, across, down) => {
        const [a, b, c, d] = [Math.cos(across), Math.sin(across), Math.cos(down), Math.sin(down)];
        return times([[1, 0, 0], [0, c, -d], [0, d, c]], times([[a, 0, b], [0, 1, 0], [-b, 0, a]], R))
    }
})();

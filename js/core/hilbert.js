'use strict';
// A Hilbert curve folds a line into a square. Neighbors on the line stay close in the square.
(() => {
    const SS = globalThis.SS ||= {};
    // One more fold makes four times as many cells. Enough folds for a cell per column.
    SS.hilbertFolds = length => {
        let folds = 1;
        while (4 ** folds < length) folds++;
        return folds
    };

    function turn(n, x, y, rx, ry) {
        if (ry) return [x, y];
        if (rx) [x, y] = [n - 1 - x, n - 1 - y];
        return [y, x]
    }
    // The cell at a step along the curve, and back. Step 0 is the top left corner.
    SS.hilbertCell = (step, folds) => {
        let x = 0,
            y = 0;
        for (let s = 1; s < 2 ** folds; s *= 2) {
            const rx = 1 & step >> 1,
                ry = 1 & (step ^ rx);
            [x, y] = turn(s, x, y, rx, ry);
            x += s * rx;
            y += s * ry;
            step >>= 2
        }
        return [x, y]
    };
    SS.hilbertStep = (x, y, folds) => {
        const n = 2 ** folds;
        let step = 0;
        for (let s = n / 2; s >= 1; s /= 2) {
            const rx = +((x & s) > 0),
                ry = +((y & s) > 0);
            step += s * s * (3 * rx ^ ry);
            [x, y] = turn(n, x, y, rx, ry)
        }
        return step
    };

    // The cells that show columns `from` up to, not including, `to`: first step and the one after the last.
    SS.hilbertSpan = (from, to, cells, length) => {
        const start = Math.min(cells - 1, SS.hilbertStart(from, cells, length)),
            end = to >= length ? cells : SS.hilbertStart(to, cells, length);
        return [start, Math.max(start + 1, end)]
    };
    // The border of a stretch of the curve, as cell edges [[x, y], [x, y]].
    SS.hilbertOutline = (start, end, folds) => {
        const inside = (x, y) => {
                if (x < 0 || y < 0 || x >= 2 ** folds || y >= 2 ** folds) return false;
                const step = SS.hilbertStep(x, y, folds);
                return step >= start && step < end
            },
            edges = [];
        for (let step = start; step < end; step++) {
            const [x, y] = SS.hilbertCell(step, folds);
            if (!inside(x, y - 1)) edges.push([[x, y], [x + 1, y]]);
            if (!inside(x, y + 1)) edges.push([[x, y + 1], [x + 1, y + 1]]);
            if (!inside(x - 1, y)) edges.push([[x, y], [x, y + 1]]);
            if (!inside(x + 1, y)) edges.push([[x + 1, y], [x + 1, y + 1]])
        }
        return edges
    };

    // The alignment is stretched over the whole curve: which column a cell starts with, and where a column starts.
    SS.hilbertColumn = (step, cells, length) => Math.min(length - 1, Math.floor(step * length / cells));
    SS.hilbertStart = (column, cells, length) => cells < length ? Math.min(cells - 1, Math.floor((column + 1) * cells / length - 1e-9)) : Math.ceil(column * cells / length)
})();

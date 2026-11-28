"use strict";
// SVG path data to a small absolute command list (move, line, cubic, close),
// which every painter can draw natively: SVG as `d`, PDF as pdfkit path calls,
// PowerPoint as a custom geometry. Arcs and quadratics become cubics here, so no
// painter needs them. Pure; safe for any runtime.
Object.defineProperty(exports, "__esModule", { value: true });
exports.parsePath = parsePath;
exports.transformPath = transformPath;
exports.pathData = pathData;
const r3 = (v) => Math.round(v * 1000) / 1000 || 0;
function arcToCubics(x1, y1, rxIn, ryIn, phiDeg, large, sweep, x2, y2) {
    if (rxIn === 0 || ryIn === 0 || (x1 === x2 && y1 === y2))
        return [{ op: 'L', x: x2, y: y2 }];
    const phi = (phiDeg * Math.PI) / 180;
    const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
    const dx = (x1 - x2) / 2;
    const dy = (y1 - y2) / 2;
    const xp = cos * dx + sin * dy;
    const yp = -sin * dx + cos * dy;
    let rx = Math.abs(rxIn);
    let ry = Math.abs(ryIn);
    const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
    if (lambda > 1) {
        rx *= Math.sqrt(lambda);
        ry *= Math.sqrt(lambda);
    }
    const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
    const den = rx * rx * yp * yp + ry * ry * xp * xp;
    const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
    const cxp = (coef * rx * yp) / ry;
    const cyp = (-coef * ry * xp) / rx;
    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
    const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
    const angle = (ux, uy, vx, vy) => {
        const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
        return a;
    };
    const t1 = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
    let dt = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
    if (!sweep && dt > 0)
        dt -= 2 * Math.PI;
    if (sweep && dt < 0)
        dt += 2 * Math.PI;
    const segments = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9));
    const step = dt / segments;
    const k = (4 / 3) * Math.tan(step / 4);
    const point = (t) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
    const deriv = (t) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
    const out = [];
    for (let i = 0; i < segments; i += 1) {
        const a = t1 + i * step;
        const b = a + step;
        const [ax, ay] = point(a);
        const [bx, by] = point(b);
        const [dax, day] = deriv(a);
        const [dbx, dby] = deriv(b);
        out.push({ op: 'C', x1: ax + k * dax, y1: ay + k * day, x2: bx - k * dbx, y2: by - k * dby, x: bx, y: by });
    }
    const last = out[out.length - 1];
    last.x = x2;
    last.y = y2;
    return out;
}
/** Parses SVG path data into absolute move / line / cubic / close commands. */
function parsePath(d) {
    const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
    const out = [];
    let i = 0;
    let cmd = '';
    let x = 0;
    let y = 0;
    let sx = 0;
    let sy = 0;
    let prevC = null;
    let prevQ = null;
    const num = () => Number(tokens[i++]);
    const flag = () => {
        // Arc flags may be packed ("011"): take one digit.
        const t = tokens[i];
        if (t.length > 1 && /^[01]/.test(t)) {
            tokens[i] = t.slice(1);
            return t[0] === '1';
        }
        i += 1;
        return t === '1';
    };
    while (i < tokens.length) {
        if (/[a-zA-Z]/.test(tokens[i]))
            cmd = tokens[i++];
        const rel = cmd === cmd.toLowerCase();
        const ox = rel ? x : 0;
        const oy = rel ? y : 0;
        const C = cmd.toUpperCase();
        let nextC = null;
        let nextQ = null;
        switch (C) {
            case 'M':
                x = ox + num();
                y = oy + num();
                sx = x;
                sy = y;
                out.push({ op: 'M', x, y });
                cmd = rel ? 'l' : 'L';
                break;
            case 'L':
                x = ox + num();
                y = oy + num();
                out.push({ op: 'L', x, y });
                break;
            case 'H':
                x = ox + num();
                out.push({ op: 'L', x, y });
                break;
            case 'V':
                y = oy + num();
                out.push({ op: 'L', x, y });
                break;
            case 'C': {
                const [x1, y1, x2, y2, ex, ey] = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()];
                out.push({ op: 'C', x1, y1, x2, y2, x: ex, y: ey });
                nextC = [x2, y2];
                x = ex;
                y = ey;
                break;
            }
            case 'S': {
                const [x1, y1] = prevC ? [2 * x - prevC[0], 2 * y - prevC[1]] : [x, y];
                const [x2, y2, ex, ey] = [ox + num(), oy + num(), ox + num(), oy + num()];
                out.push({ op: 'C', x1, y1, x2, y2, x: ex, y: ey });
                nextC = [x2, y2];
                x = ex;
                y = ey;
                break;
            }
            case 'Q':
            case 'T': {
                let qx = x;
                let qy = y;
                if (C === 'Q') {
                    qx = ox + num();
                    qy = oy + num();
                }
                else if (prevQ) {
                    qx = 2 * x - prevQ[0];
                    qy = 2 * y - prevQ[1];
                }
                const [ex, ey] = [ox + num(), oy + num()];
                out.push({ op: 'C', x1: x + (2 / 3) * (qx - x), y1: y + (2 / 3) * (qy - y), x2: ex + (2 / 3) * (qx - ex), y2: ey + (2 / 3) * (qy - ey), x: ex, y: ey });
                nextQ = [qx, qy];
                x = ex;
                y = ey;
                break;
            }
            case 'A': {
                const [rx, ry, rot] = [num(), num(), num()];
                const large = flag();
                const sweep = flag();
                const [ex, ey] = [ox + num(), oy + num()];
                out.push(...arcToCubics(x, y, rx, ry, rot, large, sweep, ex, ey));
                x = ex;
                y = ey;
                break;
            }
            case 'Z':
                out.push({ op: 'Z' });
                x = sx;
                y = sy;
                break;
            default: throw new Error(`parsePath: unsupported command '${cmd}'`);
        }
        prevC = nextC;
        prevQ = nextQ;
    }
    return out;
}
/** Commands scaled by `s` and moved by (`dx`, `dy`), rounded to 0.001 pt. */
function transformPath(cmds, s, dx, dy, sy = s) {
    const X = (v) => r3(dx + v * s);
    const Y = (v) => r3(dy + v * sy);
    return cmds.map((c) => {
        switch (c.op) {
            case 'Z': return c;
            case 'C': return { op: 'C', x1: X(c.x1), y1: Y(c.y1), x2: X(c.x2), y2: Y(c.y2), x: X(c.x), y: Y(c.y) };
            default: return { op: c.op, x: X(c.x), y: Y(c.y) };
        }
    });
}
/** Commands as SVG path data. */
function pathData(cmds) {
    return cmds.map((c) => {
        switch (c.op) {
            case 'Z': return 'Z';
            case 'C': return `C${r3(c.x1)} ${r3(c.y1)} ${r3(c.x2)} ${r3(c.y2)} ${r3(c.x)} ${r3(c.y)}`;
            default: return `${c.op}${r3(c.x)} ${r3(c.y)}`;
        }
    }).join('');
}
//# sourceMappingURL=path.js.map
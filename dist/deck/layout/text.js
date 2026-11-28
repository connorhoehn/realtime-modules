"use strict";
// Setting text with real metrics: wrapping, the title rule and the body rule.
Object.defineProperty(exports, "__esModule", { value: true });
exports.r2 = exports.EPSILON = void 0;
exports.normalizeText = normalizeText;
exports.wrapLine = wrapLine;
exports.normalizeRuns = normalizeRuns;
exports.setText = setText;
exports.lineCount = lineCount;
exports.fitTitle = fitTitle;
exports.fitBody = fitBody;
exports.reportOverflow = reportOverflow;
exports.label = label;
const rules_1 = require("./rules");
/** Tolerance for "fits": a box that is exactly full fits. */
exports.EPSILON = 1e-6;
/** Rounds to 0.01 pt (and turns -0 into 0) so scenes are stable and readable. */
const r2 = (v) => Math.round(v * 100) / 100 || 0;
exports.r2 = r2;
/** Collapses runs of whitespace: both forms of a paragraph carry exactly this text. */
function normalizeText(text) {
    return text.split(/\s+/).filter(Boolean).join(' ');
}
/** Greedy wrap on spaces; a word wider than the line is broken between characters. */
function wrapLine(width, text, maxWidth) {
    const lines = [];
    let line = '';
    for (const word of text.split(' ').filter(Boolean)) {
        const candidate = line ? `${line} ${word}` : word;
        if (width(candidate) <= maxWidth + exports.EPSILON) {
            line = candidate;
            continue;
        }
        if (line)
            lines.push(line);
        if (width(word) <= maxWidth + exports.EPSILON) {
            line = word;
            continue;
        }
        let rest = Array.from(word);
        while (rest.length > 1 && width(rest.join('')) > maxWidth + exports.EPSILON) {
            let n = rest.length - 1;
            while (n > 1 && width(rest.slice(0, n).join('')) > maxWidth + exports.EPSILON)
                n -= 1;
            lines.push(rest.slice(0, n).join(''));
            rest = rest.slice(n);
        }
        line = rest.join('');
    }
    if (line)
        lines.push(line);
    return lines;
}
/**
 * Runs joined with whitespace collapsed exactly as `normalizeText` collapses
 * it, as one look per character; adjacent characters in the same look merge.
 */
function normalizeRuns(runs) {
    const chars = [];
    const looks = [];
    let pendingSpace = null;
    for (const run of runs) {
        const { text, ...look } = run;
        for (const ch of Array.from(text)) {
            if (/\s/.test(ch)) {
                if (chars.length)
                    pendingSpace = pendingSpace ?? look;
                continue;
            }
            if (pendingSpace) {
                chars.push(' ');
                looks.push(pendingSpace);
                pendingSpace = null;
            }
            chars.push(ch);
            looks.push(look);
        }
    }
    return { text: chars.join(''), looks };
}
const sameLook = (a, b) => a.emphasis === b.emphasis && a.bold === b.bold && a.color === b.color && a.to === b.to
    && a.highlight === b.highlight && a.underline === b.underline && a.outline === b.outline;
/** Cuts characters `[start, end)` into pieces of one look. */
function pieces(chars, looks, start, end) {
    const out = [];
    for (let i = start; i < end; i += 1) {
        const last = out[out.length - 1];
        if (last && sameLook(last, looks[i]))
            last.text += chars[i];
        else
            out.push({ ...looks[i], text: chars[i] });
    }
    return out;
}
const clearLook = (r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== false));
/**
 * Sets paragraphs in a box. The first baseline centres the font's ascent plus
 * descent in the line pitch; every next line is one pitch lower.
 */
function setText(m, spec) {
    const style = spec.style ?? 'regular';
    const letterSpacing = spec.letterSpacing ?? 0;
    const align = spec.align ?? 'left';
    const family = spec.font.embedded;
    const { ascent, descent } = m.vertical(family, style, spec.size);
    const firstBaseline = (spec.lineHeight - (ascent + descent)) / 2 + ascent;
    const width = (s) => m.width(family, style, s, spec.size, letterSpacing);
    let cursor = 0;
    const boldWidth = (s) => m.width(family, 'bold', s, spec.size, letterSpacing);
    const paragraphs = spec.paragraphs.map((p, i) => {
        const styled = p.runs?.length ? normalizeRuns(p.runs) : null;
        const text = styled ? styled.text : normalizeText(p.text);
        const chars = Array.from(text);
        const indent = p.bullet ? rules_1.RULES.bulletIndent : 0;
        const spaceBefore = i > 0 ? spec.gap ?? 0 : 0;
        cursor += spaceBefore;
        // A bold run widens its words: wrap as if the whole paragraph were bold, so a line never runs past the box.
        const wrapWidth = styled && style !== 'bold' && styled.looks.some((l) => l.bold) ? boldWidth : width;
        let at = 0;
        const lines = wrapLine(wrapWidth, text, spec.frame.w - indent).map((t) => {
            let segments;
            let w = width(t);
            if (styled) {
                const start = text.indexOf(t, at);
                const from = start < 0 ? at : start;
                const end = from + Array.from(t).length;
                at = end;
                let x = 0;
                segments = pieces(chars, styled.looks, from, end).map((piece) => {
                    const sw = (piece.bold && style !== 'bold' ? boldWidth : width)(piece.text);
                    const seg = { ...clearLook(piece), dx: (0, exports.r2)(x), width: (0, exports.r2)(sw) };
                    x += sw;
                    return seg;
                });
                w = x;
            }
            const dx = indent + (align === 'center' ? (spec.frame.w - indent - w) / 2 : 0);
            const line = { text: t, dx: (0, exports.r2)(dx), baseline: (0, exports.r2)(cursor + firstBaseline), width: (0, exports.r2)(w), ...(segments ? { segments } : {}) };
            cursor += spec.lineHeight;
            return line;
        });
        return {
            text,
            bullet: p.bullet ? { char: rules_1.RULES.bulletChar, indent } : null,
            spaceBefore,
            lines,
            ...(p.link ? { link: p.link } : {}),
            ...(styled ? { runs: pieces(chars, styled.looks, 0, chars.length).map(clearLook) } : {}),
        };
    });
    return {
        kind: 'text',
        role: spec.role,
        x: (0, exports.r2)(spec.frame.x), y: (0, exports.r2)(spec.frame.y), w: (0, exports.r2)(spec.frame.w), h: (0, exports.r2)(spec.frame.h),
        font: spec.font,
        style,
        size: spec.size,
        color: spec.color,
        lineHeight: (0, exports.r2)(spec.lineHeight),
        letterSpacing,
        align,
        paragraphs,
        usedHeight: (0, exports.r2)(cursor),
    };
}
function lineCount(t) {
    return t.paragraphs.reduce((n, p) => n + p.lines.length, 0);
}
/**
 * The title rule: try each step on one line; if none fits, wrap at the last
 * step. More than `titleMaxLines` lines, or taller than the region, is an
 * overflow finding; the text is kept whole, never cut.
 */
function fitTitle(ctx, base, text, steps) {
    const style = base.style ?? 'bold';
    const clean = normalizeText(text);
    for (const size of steps) {
        if (ctx.m.width(base.font.embedded, style, clean, size) <= base.frame.w + exports.EPSILON) {
            return setText(ctx.m, { ...base, style, size, lineHeight: size * rules_1.RULES.titlePitch, paragraphs: [{ text: clean }] });
        }
    }
    const size = steps[steps.length - 1];
    const box = setText(ctx.m, { ...base, style, size, lineHeight: size * rules_1.RULES.titlePitch, paragraphs: [{ text: clean }] });
    const lines = lineCount(box);
    const over = box.usedHeight - base.frame.h;
    if (lines > rules_1.RULES.titleMaxLines || over > exports.EPSILON) {
        ctx.findings.push({
            slideId: ctx.slideId, kind: 'overflow', region: base.role,
            detail: `${base.role} needs ${lines} lines at ${size}pt (at most ${rules_1.RULES.titleMaxLines}), ${(0, exports.r2)(box.usedHeight)}pt of a ${(0, exports.r2)(base.frame.h)}pt region`,
            ...(over > exports.EPSILON ? { byPoints: (0, exports.r2)(over) } : {}),
        });
    }
    else {
        ctx.findings.push({ slideId: ctx.slideId, kind: 'title-wrapped', region: base.role, detail: `${base.role} wrapped to ${lines} lines at ${size}pt` });
    }
    return box;
}
/**
 * The body rule: text keeps its size and wraps; running past the region is an
 * overflow finding naming the first paragraph that crosses.
 */
function fitBody(ctx, region, spec, noun = 'bullet') {
    const box = setText(ctx.m, spec);
    reportOverflow(ctx, region, box, noun);
    return box;
}
function reportOverflow(ctx, region, box, noun = 'paragraph') {
    const over = box.usedHeight - box.h;
    if (over <= exports.EPSILON)
        return;
    const first = box.paragraphs[0]?.lines[0]?.baseline ?? 0;
    const crossing = box.paragraphs.findIndex((p) => p.lines.some((l) => l.baseline - first + box.lineHeight > box.h + exports.EPSILON));
    ctx.findings.push({
        slideId: ctx.slideId, kind: 'overflow', region,
        detail: `${region}: ${lineCount(box)} lines need ${(0, exports.r2)(box.usedHeight)}pt of a ${(0, exports.r2)(box.h)}pt region; ${noun} ${crossing + 1} is the first to cross`,
        byPoints: (0, exports.r2)(over),
    });
}
/** A one-line label positioned by its baseline and anchor; used for chart text. */
function label(m, o) {
    const w = m.width(o.font.embedded, 'regular', o.text, o.size);
    const left = o.anchor === 'end' ? o.x - w : o.anchor === 'middle' ? o.x - w / 2 : o.x;
    return {
        kind: 'text', role: 'chart-label',
        x: (0, exports.r2)(left), y: (0, exports.r2)(o.baselineY - o.size), w: (0, exports.r2)(w), h: (0, exports.r2)(o.size * 1.2),
        font: o.font, style: 'regular', size: o.size, color: o.color, lineHeight: (0, exports.r2)(o.size * 1.2), letterSpacing: 0, align: 'left',
        paragraphs: [{ text: o.text, bullet: null, spaceBefore: 0, lines: [{ text: o.text, dx: 0, baseline: o.size, width: (0, exports.r2)(w) }] }],
        usedHeight: (0, exports.r2)(o.size * 1.2),
    };
}
//# sourceMappingURL=text.js.map
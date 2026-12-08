"use strict";
// The designed layouts: every layout composed on one grid, in one of three
// styles (bold, editorial, minimal), from the theme's colours and type scale.
//
// Rules every layout follows:
// - one grid: the theme's margin and gutter, a title zone whose title sits on
//   its bottom edge (so one-line and two-line titles share a baseline region),
//   and a body region that runs to the footer;
// - text on a fill takes its colour from `inkOn`, which picks the first
//   preferred colour with WCAG AA contrast on that fill (4.5:1, or 3:1 for text
//   of 24 pt and up) and falls back to black or white;
// - body text never shrinks; hero numbers and titles step down to fit, and
//   anything still too big is an overflow finding.
Object.defineProperty(exports, "__esModule", { value: true });
exports.richSources = exports.RICH_LAYOUTS = exports.BULLET_ROWS = exports.RICH_LAYOUT_GEOMETRY = void 0;
exports.lookOf = lookOf;
exports.inkOn = inkOn;
exports.richTitleZone = richTitleZone;
exports.richBodyFrame = richBodyFrame;
exports.fieldTextFrame = fieldTextFrame;
exports.bodyRegion = bodyRegion;
exports.put = put;
exports.fill = fill;
exports.quoteMark = quoteMark;
exports.card = card;
exports.badge = badge;
exports.placeholder = placeholder;
exports.heading = heading;
exports.bulletRowBase = bulletRowBase;
exports.bulletChip = bulletChip;
exports.bulletTextWidth = bulletTextWidth;
exports.paginateSources = paginateSources;
const chart_1 = require("./chart");
const icons_1 = require("./icons");
const scene_1 = require("./scene");
const rules_1 = require("./rules");
const themes_1 = require("./themes");
const text_1 = require("./text");
/** Grid constants shared with `slideCapacity`, in points. */
exports.RICH_LAYOUT_GEOMETRY = {
    titleTop: 44,
    /** Space between the title zone and the body region. */
    titleGap: 30,
    /** Body region bottom: above the footer row. */
    bodyBottom: rules_1.GEOMETRY.footer.y - 14,
    cardPad: 20,
    badge: 44,
    bulletPitch: 1.4,
    bulletGap: 10,
    labelPitch: 1.3,
    agendaColumns: 2,
};
const RG = exports.RICH_LAYOUT_GEOMETRY;
function lookOf(ctx) {
    const t = ctx.deckTheme;
    const c = t.colors;
    const dark = (0, themes_1.contrastRatio)(c.background, '#000000') < (0, themes_1.contrastRatio)(c.background, '#FFFFFF');
    return {
        style: (0, themes_1.styleComposition)(t.style),
        preset: themes_1.DECK_STYLE_PRESETS[t.style ?? 'bold'],
        margin: t.grid?.margin ?? themes_1.DEFAULT_GRID.margin,
        gutter: t.grid?.gutter ?? themes_1.DEFAULT_GRID.gutter,
        radius: t.cornerRadius,
        font: t.font,
        head: t.headingFont ?? t.font,
        c,
        tint: (0, rules_1.mixHex)(c.accent, c.background, dark ? themes_1.DECK_STYLE_PRESETS[t.style ?? 'bold'].tint - 0.08 : themes_1.DECK_STYLE_PRESETS[t.style ?? 'bold'].tint),
        // The far end moves away from the ink, so the ink holds its contrast across the whole gradient.
        deep: (0, rules_1.mixHex)(c.accent, (0, themes_1.contrastRatio)(c.accentInk, '#FFFFFF') > (0, themes_1.contrastRatio)(c.accentInk, '#000000') ? '#FFFFFF' : '#000000', 0.32),
        dark,
    };
}
/** The first colour in `prefs` that reads on `fill` (4.5:1, or 3:1 when `large`), else black or white. */
function inkOn(fill, prefs, large = false) {
    const need = large ? 3 : 4.5;
    for (const p of prefs)
        if ((0, themes_1.contrastRatio)(p, fill) >= need)
            return p;
    return (0, themes_1.contrastRatio)('#FFFFFF', fill) >= (0, themes_1.contrastRatio)('#111111', fill) ? '#FFFFFF' : '#111111';
}
const f2 = (f) => ({ x: (0, text_1.r2)(f.x), y: (0, text_1.r2)(f.y), w: (0, text_1.r2)(f.w), h: (0, text_1.r2)(f.h) });
/** The title zone of a content slide under `theme`: two title lines tall, on the grid's margins. */
function richTitleZone(theme) {
    const margin = theme.grid?.margin ?? themes_1.DEFAULT_GRID.margin;
    return { x: margin, y: RG.titleTop, w: scene_1.STAGE_WIDTH - 2 * margin, h: 2 * theme.typeScale.title.size * rules_1.RULES.titlePitch };
}
/** The body region of a content slide under `theme`: from under the title zone to above the footer. */
function richBodyFrame(theme) {
    const z = richTitleZone(theme);
    const y = z.y + z.h + RG.titleGap;
    return { x: z.x, y, w: z.w, h: RG.bodyBottom - y };
}
/** Where the words go on a colour-field slide (cover, divider, closing) in each style. */
function fieldTextFrame(styleIn, margin) {
    const style = (0, themes_1.styleComposition)(styleIn);
    const W = scene_1.STAGE_WIDTH;
    const h = scene_1.STAGE_HEIGHT - 96 - 70;
    if (style === 'bold')
        return { x: margin, y: 96, w: W * 0.66 - margin, h };
    if (style === 'editorial')
        return { x: margin, y: 96, w: W - Math.round(W * 0.36) - 2 * margin, h };
    return { x: margin + 16, y: 96, w: W * 0.72 - margin, h };
}
function titleZone(ctx) { return richTitleZone(ctx.deckTheme); }
/** The body region of a content slide. */
function bodyRegion(ctx) { return richBodyFrame(ctx.deckTheme); }
/** Sets text in a frame and reports it when it runs past the frame. */
function put(ctx, region, f, text, o, noun = 'line') {
    const L = lookOf(ctx);
    const items = Array.isArray(text) ? text : [text];
    const box = (0, text_1.setText)(ctx.m, {
        frame: f2(f), role: o.role ?? 'body', font: o.font ?? L.font, style: o.style ?? 'regular', size: o.size, color: o.color,
        lineHeight: o.size * (o.pitch ?? 1.25), align: o.align ?? 'left', letterSpacing: o.letterSpacing ?? 0, gap: o.gap ?? 0,
        paragraphs: items.map((t) => ({ text: t, ...(o.bullets ? { bullet: true } : {}) })),
    });
    (0, text_1.reportOverflow)(ctx, region, box, noun);
    return box;
}
/**
 * Sets text at the largest size from `o.size` up to `max` that fits the frame,
 * then, for lists, opens the gap between items toward `maxGap` while it still
 * fits. Short content grows to fill its region instead of ending high; long
 * content keeps the base size (and reports overflow as `put` does).
 */
function fill(ctx, region, f, text, o, noun = 'line') {
    const L = lookOf(ctx);
    const items = Array.isArray(text) ? text : [text];
    const measure = (size, gap) => (0, text_1.setText)(ctx.m, {
        frame: f2(f), role: o.role ?? 'body', font: o.font ?? L.font, style: o.style ?? 'regular', size, color: o.color,
        lineHeight: size * (o.pitch ?? 1.25), align: o.align ?? 'left', letterSpacing: o.letterSpacing ?? 0, gap,
        paragraphs: items.map((t) => ({ text: t, ...(o.bullets ? { bullet: true } : {}) })),
    }).usedHeight;
    let size = o.size;
    for (let s = Math.floor(o.max); s > o.size; s -= 1)
        if (measure(s, o.gap ?? 0) <= f.h + text_1.EPSILON) {
            size = s;
            break;
        }
    let gap = o.gap ?? 0;
    if (o.maxGap && items.length > 1) {
        const spare = f.h - measure(size, gap);
        if (spare > 0)
            gap = Math.min(o.maxGap, gap + (spare * 0.7) / (items.length - 1));
    }
    return put(ctx, region, f, text, { ...o, size, gap }, noun);
}
/** The height a paragraph of `text` needs at `size` in a column `w` wide. */
function textHeight(ctx, w, text, size, font, style, pitch) {
    return (0, text_1.setText)(ctx.m, { frame: { x: 0, y: 0, w: (0, text_1.r2)(w), h: 1e4 }, role: 'body', font, style, size, color: '#000000', lineHeight: size * pitch, align: 'left', letterSpacing: 0, gap: 0, paragraphs: [{ text }] }).usedHeight;
}
/** The largest scale from `min` to `max` (in 0.05 steps) that `fits` accepts; `min` when none does. */
function growFactor(fits, max, min = 1) {
    for (let k = max; k > min; k = Math.round((k - 0.05) * 100) / 100)
        if (fits(k))
            return k;
    return min;
}
/** True when every word of `text` fits `w` on its own, so the text wraps between words, never inside one. */
function wordsFit(ctx, w, text, size, font, style) {
    return (0, text_1.normalizeText)(text).split(/\s+/).every((word) => ctx.m.width(font.embedded, style, word, size) <= w + text_1.EPSILON);
}
/** The height `text` needs at its fitted size: for sizing a card to its content. */
function needed(box) { return Math.min(box.usedHeight, box.h); }
/** Moves a set box to the vertical middle of `region` when it fits. */
function vcenter(box, region) {
    if (box.usedHeight >= region.h)
        return box;
    return { ...box, y: (0, text_1.r2)(region.y + (region.h - box.usedHeight) / 2), h: (0, text_1.r2)(box.usedHeight) };
}
/** Moves a set box to the bottom of `region` when it fits. */
function vbottom(box, region) {
    if (box.usedHeight >= region.h)
        return box;
    return { ...box, y: (0, text_1.r2)(region.y + region.h - box.usedHeight), h: (0, text_1.r2)(box.usedHeight) };
}
function rect(f, fill, extra = {}) {
    return { kind: 'rect', ...f2(f), fill, stroke: null, ...extra };
}
function ellipse(cx, cy, r, fill, stroke = null, opacity) {
    return { kind: 'ellipse', x: (0, text_1.r2)(cx - r), y: (0, text_1.r2)(cy - r), w: (0, text_1.r2)(2 * r), h: (0, text_1.r2)(2 * r), fill, stroke, ...(opacity !== undefined ? { opacity } : {}) };
}
function shape(points, fill) {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const commands = [
        ...points.map(([x, y], i) => ({ op: i === 0 ? 'M' : 'L', x: (0, text_1.r2)(x), y: (0, text_1.r2)(y) })),
        { op: 'Z' },
    ];
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { kind: 'path', x: (0, text_1.r2)(x), y: (0, text_1.r2)(y), w: (0, text_1.r2)(Math.max(...xs) - x), h: (0, text_1.r2)(Math.max(...ys) - y), commands, fill, stroke: null };
}
/**
 * A big typographic opening quote mark (“), `size` points tall, drawn as two
 * filled paths (a disc with a rising tail each) so every painter draws it the
 * same and pptx keeps it as native geometry.
 */
function quoteMark(_ctx, x, y, size, color) {
    const r = size * 0.2;
    const glyph = (ox) => {
        const cx = ox + r;
        const cy = y + size - r;
        const k = 0.5523 * r;
        const commands = [
            // The disc, clockwise from its left point.
            { op: 'M', x: cx - r, y: cy },
            { op: 'C', x1: cx - r, y1: cy - k, x2: cx - k, y2: cy - r, x: cx, y: cy - r },
            { op: 'C', x1: cx + k, y1: cy - r, x2: cx + r, y2: cy - k, x: cx + r, y: cy },
            { op: 'C', x1: cx + r, y1: cy + k, x2: cx + k, y2: cy + r, x: cx, y: cy + r },
            { op: 'C', x1: cx - k, y1: cy + r, x2: cx - r, y2: cy + k, x: cx - r, y: cy },
            // The tail: up from the disc's left side to a point at the top right, and back down its inside.
            { op: 'C', x1: cx - r, y1: cy - 2.6 * r, x2: cx - 0.2 * r, y2: y + 0.25 * r, x: cx + 1.05 * r, y },
            { op: 'L', x: cx + 1.05 * r, y: y + 0.5 * r },
            { op: 'C', x1: cx + 0.2 * r, y1: y + 0.9 * r, x2: cx - 0.15 * r, y2: cy - 1.8 * r, x: cx - 0.1 * r, y: cy - 0.95 * r },
            { op: 'Z' },
        ].map((c) => Object.fromEntries(Object.entries(c).map(([k2, v]) => [k2, typeof v === 'number' ? (0, text_1.r2)(v) : v])));
        return { kind: 'path', x: (0, text_1.r2)(ox), y: (0, text_1.r2)(y), w: (0, text_1.r2)(2.1 * r), h: (0, text_1.r2)(size), commands, fill: color, stroke: null };
    };
    return [glyph(x), glyph(x + 2.6 * r)];
}
const hline = (x1, x2, y, color, width = 1, dash) => ({ kind: 'line', x1: (0, text_1.r2)(x1), y1: (0, text_1.r2)(y), x2: (0, text_1.r2)(x2), y2: (0, text_1.r2)(y), color, width, ...(dash ? { dash } : {}) });
const vline = (x, y1, y2, color, width = 1) => ({ kind: 'line', x1: (0, text_1.r2)(x), y1: (0, text_1.r2)(y1), x2: (0, text_1.r2)(x), y2: (0, text_1.r2)(y2), color, width });
/** A card in the look's manner; returns its elements and the colour its text sits on. */
function card(ctx, f, emphasis = false) {
    const L = lookOf(ctx);
    const radius = L.radius > 0 ? { radius: L.radius } : {};
    if (emphasis) {
        // Text is inked against the accent end, the gradient's lowest-contrast stop.
        return { elements: [rect(f, L.c.accent, { ...radius, ...(L.preset.gradients ? { gradient: { to: L.deep, angle: 45 } } : {}) })], fill: L.c.accent };
    }
    switch (L.style) {
        case 'bold': return { elements: [rect(f, L.tint, radius)], fill: L.tint };
        case 'editorial': return {
            elements: [rect(f, L.c.background, { ...radius, stroke: { color: L.c.rule, width: 1, dash: false } }), rect({ x: f.x, y: f.y, w: f.w, h: 4 }, L.c.accent)],
            fill: L.c.background,
        };
        case 'minimal': return { elements: [hline(f.x, f.x + f.w, f.y, L.c.text, 1.5)], fill: L.c.background };
    }
}
/** An icon in the look's badge: a filled disc (bold), a ring (editorial) or the bare glyph (minimal). */
function badge(ctx, name, x, y, size, on) {
    if (!name || !(0, icons_1.isIconName)(name))
        return [];
    const L = lookOf(ctx);
    if (L.style === 'minimal')
        return [(0, icons_1.iconElement)(name, (0, text_1.r2)(x), (0, text_1.r2)(y), (0, text_1.r2)(size * 0.8), inkOn(on, [L.c.accent, L.c.text], true))];
    const r = size / 2;
    const cx = x + r;
    const cy = y + r;
    const g = size * 0.52;
    if (L.style === 'bold') {
        const disc = on === L.tint || on === L.c.background || on === L.c.surface ? L.c.accent : L.c.accentInk;
        return [ellipse(cx, cy, r, disc), (0, icons_1.iconElement)(name, (0, text_1.r2)(cx - g / 2), (0, text_1.r2)(cy - g / 2), (0, text_1.r2)(g), inkOn(disc, [disc === L.c.accent ? L.c.accentInk : L.c.accent]))];
    }
    const ring = inkOn(on, [L.c.accent, L.c.text], true);
    return [ellipse(cx, cy, r, null, { color: ring, width: 1.25 }), (0, icons_1.iconElement)(name, (0, text_1.r2)(cx - g / 2), (0, text_1.r2)(cy - g / 2), (0, text_1.r2)(g), ring)];
}
/** Marks an element as painting the spec field at `path`. */
function bound(el, path, kind = 'text') { return { ...el, bind: { path, kind } }; }
/** Marks every element of a group (a badge's disc and glyph, an image slot's placeholder and frame) as one field. */
function boundAll(els, path, kind) { return els.map((e) => bound(e, path, kind)); }
/** Marks each paragraph of a list element as its own field. */
function boundEach(el, paths, kind = 'text') {
    return { ...el, paragraphs: el.paragraphs.map((p, i) => (paths[i] ? { ...p, bind: { path: paths[i], kind } } : p)) };
}
const each = (prefix, n, from = 0) => Array.from({ length: n }, (_v, i) => `${prefix}[${i + from}]`);
/** A tasteful empty image slot: a tint, a diagonal hatch and a centred picture glyph. */
function placeholder(ctx, f, radius = 0) {
    const L = lookOf(ctx);
    const base = (0, rules_1.mixHex)(L.c.surface, L.c.accent, 0.08);
    const hatch = (0, rules_1.mixHex)(base, L.c.accent, 0.14);
    const out = [rect(f, base, radius ? { radius } : {})];
    const step = 18;
    const [x0, y0, x1, y1] = [f.x + radius / 2, f.y + radius / 2, f.x + f.w - radius / 2, f.y + f.h - radius / 2];
    for (let c = x0 - y1 + step; c < x1 - y0; c += step) {
        const sx = Math.max(x0, y0 + c);
        const ex = Math.min(x1, y1 + c);
        if (ex - sx > 1)
            out.push({ kind: 'line', x1: (0, text_1.r2)(sx), y1: (0, text_1.r2)(sx - c), x2: (0, text_1.r2)(ex), y2: (0, text_1.r2)(ex - c), color: hatch, width: 1 });
    }
    const g = Math.min(48, f.w / 3, f.h / 3);
    out.push(ellipse(f.x + f.w / 2, f.y + f.h / 2, g * 0.9, base));
    out.push((0, icons_1.iconElement)('image', (0, text_1.r2)(f.x + f.w / 2 - g / 2), (0, text_1.r2)(f.y + f.h / 2 - g / 2), (0, text_1.r2)(g), inkOn(base, [L.c.muted, L.c.text], true)));
    return out;
}
/** An image slot: the placeholder, then the image frame a painter fills when it has the bytes. */
function imageSlot(ctx, f, img, region = 'image', radius = 0, path = 'image') {
    const out = placeholder(ctx, f, radius);
    const assetId = img?.assetId ?? null;
    if (!assetId && !img?.url) {
        ctx.findings.push({ slideId: ctx.slideId, kind: 'image-missing', region, detail: `${region}: no asset or URL; a placeholder is drawn in its place (${img ? `alt: ${(0, text_1.normalizeText)(img.alt).slice(0, 60)}` : 'no image'})` });
    }
    out.push({ kind: 'image', ...f2(f), assetId, ...(img?.url ? { url: img.url } : {}), alt: (0, text_1.normalizeText)(img?.alt ?? ''), fit: 'cover', ...(radius ? { radius } : {}) });
    return boundAll(out, path, 'image');
}
/** The title zone: eyebrow, title on the zone's bottom edge, and the style's rule. */
function heading(ctx, slide, zone = titleZone(ctx), on) {
    const L = lookOf(ctx);
    const bg = on ?? L.c.background;
    const ts = ctx.deckTheme.typeScale.title;
    const out = [];
    const title = bound(vbottom((0, text_1.fitTitle)(ctx, { frame: f2(zone), role: 'title', font: L.head, style: ts.weight, color: inkOn(bg, [L.c.text]) }, slide.title, (0, themes_1.titleSteps)(ctx.deckTheme.typeScale).content), zone), 'title', 'runs');
    if (slide.eyebrow) {
        const eb = put(ctx, 'eyebrow', { x: zone.x, y: title.y - 22, w: zone.w, h: 16 }, slide.eyebrow.toUpperCase(), {
            size: rules_1.RULES.eyebrowSize, style: 'bold', color: inkOn(bg, [L.c.accent, L.c.text]), letterSpacing: rules_1.RULES.eyebrowLetterSpacing, role: 'eyebrow', pitch: 16 / rules_1.RULES.eyebrowSize,
        });
        out.push(bound(eb, 'eyebrow'));
    }
    out.push(title);
    const ruleY = zone.y + zone.h + 12;
    if (L.style === 'bold')
        out.push(rect({ x: zone.x, y: ruleY, w: 56, h: Math.max(3, ctx.deckTheme.ruleWeight) }, L.c.accent, { radius: 1.5 }));
    else if (L.style === 'editorial') {
        out.push(hline(zone.x, zone.x + zone.w, ruleY + 1, L.c.text, 0.75));
    }
    else
        out.push(hline(zone.x, zone.x + zone.w, ruleY + 1, L.c.rule, 1));
    return out;
}
/** A value set in the largest of its steps that fits the width on one line. */
function hero(ctx, region, f, text, base, color, style, font, align = 'left') {
    const steps = [1, 0.86, 0.74, 0.62, 0.52].map((k) => Math.round(base * k));
    const size = steps.find((s) => ctx.m.width(font.embedded, style, text, s) <= f.w + text_1.EPSILON) ?? steps[steps.length - 1];
    const box = (0, text_1.setText)(ctx.m, { frame: f2({ ...f, h: size * 1.1 }), role: 'title', font, style, size, color, lineHeight: size * 1.1, align, paragraphs: [{ text }] });
    const wide = ctx.m.width(font.embedded, style, (0, text_1.normalizeText)(text), size);
    if (wide > f.w + text_1.EPSILON) {
        ctx.findings.push({ slideId: ctx.slideId, kind: 'overflow', region, byPoints: (0, text_1.r2)(wide - f.w), detail: `${region}: '${text}' does not fit ${(0, text_1.r2)(f.w)}pt on one line at ${size}pt` });
    }
    return box;
}
function numberStyle(ctx) { return ctx.deckTheme.typeScale.number ?? themes_1.DEFAULT_NUMBER_STYLE; }
/** Columns of equal width across a frame. */
function columns(f, n, gap) {
    const w = (f.w - gap * (n - 1)) / n;
    return Array.from({ length: n }, (_v, i) => ({ x: f.x + i * (w + gap), y: f.y, w, h: f.h }));
}
/** The cover's composition: where the colour goes and where the words go. */
function field(ctx, kind) {
    const L = lookOf(ctx);
    const W = scene_1.STAGE_WIDTH;
    const H = scene_1.STAGE_HEIGHT;
    const M = L.margin;
    if (L.style === 'bold') {
        ctx.background = L.c.accent;
        const mid = L.c.accent;
        ctx.footerColor = inkOn(mid, [(0, rules_1.mixHex)(L.c.accentInk, mid, 0.15), L.c.accentInk]);
        const ink = L.c.accentInk;
        const els = [
            rect({ x: 0, y: 0, w: W, h: H }, L.c.accent, L.preset.gradients ? { gradient: { to: L.deep, angle: 45 } } : {}),
            ...(L.preset.fieldOrnaments ? [ellipse(W - 80, 90, 260, ink, null, 0.07), ellipse(W - 10, H - 30, 170, ink, null, 0.06)] : []),
        ];
        if (kind === 'divider')
            els.push(rect({ x: M, y: 170, w: 72, h: 6 }, ink, { radius: 3 }));
        return { elements: els, on: mid, text: fieldTextFrame('bold', M) };
    }
    if (L.style === 'editorial') {
        const panelW = kind === 'quote' ? 0 : Math.round(W * 0.36);
        const panel = L.dark ? L.c.surface : L.c.text;
        const els = [];
        if (panelW) {
            els.push(rect({ x: W - panelW, y: 0, w: panelW, h: H }, panel));
            els.push(rect({ x: W - panelW, y: 0, w: 8, h: H }, L.c.accent));
        }
        els.push(hline(M, W - panelW - M, 64, L.c.text, 0.75));
        return { elements: els, on: L.c.background, text: kind === 'quote' ? { x: M, y: 96, w: W - 2 * M, h: H - 96 - 70 } : fieldTextFrame('editorial', M) };
    }
    const els = [rect({ x: 0, y: 0, w: 14, h: H }, L.c.accent)];
    return { elements: els, on: L.c.background, text: fieldTextFrame('minimal', M) };
}
/** Panel decoration in the editorial style: a large glyph or the deck's section mark on the dark panel. */
function panelGlyph(ctx, icon) {
    const L = lookOf(ctx);
    if (L.style !== 'editorial' || !(0, icons_1.isIconName)(icon))
        return [];
    const W = scene_1.STAGE_WIDTH;
    const panelW = Math.round(W * 0.36);
    const panel = L.dark ? L.c.surface : L.c.text;
    const g = 120;
    return [(0, icons_1.iconElement)(icon, (0, text_1.r2)(W - panelW / 2 - g / 2 + 4), (0, text_1.r2)(scene_1.STAGE_HEIGHT / 2 - g / 2), g, inkOn(panel, [L.c.accent, L.c.background], true))];
}
const cover = (ctx, slide) => {
    const L = lookOf(ctx);
    const F = field(ctx, 'cover');
    const ts = ctx.deckTheme.typeScale;
    const ink = inkOn(F.on, [L.style === 'bold' ? L.c.accentInk : L.c.text]);
    const soft = inkOn(F.on, L.style === 'bold' ? [(0, rules_1.mixHex)(L.c.accentInk, F.on, 0.15), L.c.accentInk] : [L.c.muted, L.c.text]);
    const out = [...F.elements, ...panelGlyph(ctx, 'target')];
    const t = F.text;
    const display = Math.max(ts.display.size, 52);
    const steps = [display, ...(0, themes_1.titleSteps)(ts).title.filter((s) => s < display)];
    const titleBox = (0, text_1.fitTitle)(ctx, { frame: f2({ x: t.x, y: t.y + 96, w: t.w, h: display * 1.1 * 2 }), role: 'title', font: L.head, style: ts.display.weight, color: ink }, slide.title, steps);
    let y = titleBox.y + titleBox.usedHeight + 18;
    if (slide.eyebrow)
        out.push(bound(put(ctx, 'eyebrow', { x: t.x, y: t.y + 64, w: t.w, h: 16 }, slide.eyebrow.toUpperCase(), { size: 12, style: 'bold', color: soft, letterSpacing: 2, role: 'eyebrow', pitch: 16 / 12 }), 'eyebrow'));
    out.push(bound(titleBox, 'title', 'runs'));
    if (ctx.spec.subtitle) {
        const sub = put(ctx, 'subtitle', { x: t.x, y, w: t.w, h: (ts.subtitle.size + 2) * 1.3 * 2 }, ctx.spec.subtitle, { size: ts.subtitle.size + 2, color: soft, role: 'subtitle', pitch: 1.3 });
        out.push(bound(sub, 'deck.subtitle'));
        y += sub.usedHeight + 16;
    }
    if (slide.bullets?.length) {
        out.push(hline(t.x, t.x + 64, y + 4, L.style === 'bold' ? ink : L.c.accent, 2));
        out.push(boundEach(put(ctx, 'standfirst', { x: t.x, y: y + 18, w: t.w, h: t.y + t.h - y - 18 }, slide.bullets, { size: ts.body.size, color: soft, gap: 6, pitch: 1.35 }, 'bullet'), each('bullets', slide.bullets.length), 'runs'));
    }
    return out;
};
const divider = (ctx, slide) => {
    const L = lookOf(ctx);
    const F = field(ctx, 'divider');
    const ts = ctx.deckTheme.typeScale;
    const ink = inkOn(F.on, [L.style === 'bold' ? L.c.accentInk : L.c.text]);
    const soft = inkOn(F.on, L.style === 'bold' ? [(0, rules_1.mixHex)(L.c.accentInk, F.on, 0.15), L.c.accentInk] : [L.c.muted, L.c.text]);
    const out = [...F.elements, ...panelGlyph(ctx, 'layers')];
    const t = F.text;
    if (slide.eyebrow)
        out.push(bound(put(ctx, 'eyebrow', { x: t.x, y: 128, w: t.w, h: 30 }, slide.eyebrow.toUpperCase(), { size: 14, style: 'bold', color: L.style === 'bold' ? soft : inkOn(F.on, [L.c.accent, L.c.text]), letterSpacing: 2.4, role: 'eyebrow', pitch: 30 / 14 }), 'eyebrow'));
    const titleBox = (0, text_1.fitTitle)(ctx, { frame: f2({ x: t.x, y: 196, w: t.w, h: ts.display.size * 1.1 * 2 }), role: 'title', font: L.head, style: ts.display.weight, color: ink }, slide.title, (0, themes_1.titleSteps)(ts).title);
    out.push(bound(titleBox, 'title', 'runs'));
    if (slide.bullets?.length) {
        const y = titleBox.y + titleBox.usedHeight + 20;
        out.push(boundEach(put(ctx, 'standfirst', { x: t.x, y, w: t.w, h: t.y + t.h - y }, slide.bullets, { size: ts.subtitle.size, color: soft, gap: 6, pitch: 1.35 }, 'bullet'), each('bullets', slide.bullets.length), 'runs'));
    }
    return out;
};
const closing = (ctx, slide) => {
    const c = slide.closing;
    const L = lookOf(ctx);
    const F = field(ctx, 'closing');
    const ts = ctx.deckTheme.typeScale;
    const ink = inkOn(F.on, [L.style === 'bold' ? L.c.accentInk : L.c.text]);
    const soft = inkOn(F.on, L.style === 'bold' ? [(0, rules_1.mixHex)(L.c.accentInk, F.on, 0.15), L.c.accentInk] : [L.c.muted, L.c.text]);
    const out = [...F.elements, ...panelGlyph(ctx, 'flag')];
    const t = F.text;
    out.push(bound(put(ctx, 'eyebrow', { x: t.x, y: t.y + 8, w: t.w, h: 16 }, (slide.eyebrow ?? slide.title).toUpperCase(), { size: 12, style: 'bold', color: soft, letterSpacing: 2, role: 'eyebrow', pitch: 16 / 12 }), slide.eyebrow ? 'eyebrow' : 'title', slide.eyebrow ? 'text' : 'runs'));
    if (!c)
        return out;
    const size = Math.max(ts.title.size, 36);
    const line = put(ctx, 'closing line', { x: t.x, y: t.y + 36, w: t.w, h: size * 1.15 * 2 }, c.line, { size, font: L.head, style: ts.display.weight, color: ink, role: 'subtitle', pitch: 1.15 });
    out.push(bound(line, 'closing.line'));
    let y = line.y + Math.min(line.usedHeight, line.h) + 28;
    const contactH = ts.caption.size * 1.5;
    const bottom = t.y + t.h - (c.contact ? contactH + 12 : 0);
    if (c.nextSteps?.length) {
        out.push(put(ctx, 'next steps heading', { x: t.x, y, w: t.w, h: 18 }, 'NEXT STEPS', { size: 11, style: 'bold', color: soft, letterSpacing: 1.6, role: 'caption', pitch: 18 / 11 }));
        y += 28;
        const rowH = Math.min(52, (bottom - y) / c.nextSteps.length);
        c.nextSteps.forEach((step, i) => {
            const ry = y + i * rowH;
            const disc = L.style === 'bold' ? L.c.accentInk : L.c.accent;
            out.push(ellipse(t.x + 14, ry + 14, 14, disc));
            out.push(put(ctx, `next step ${i + 1} number`, { x: t.x, y: ry + 4, w: 28, h: 20 }, String(i + 1), { size: 13, style: 'bold', color: inkOn(disc, [L.style === 'bold' ? L.c.accent : L.c.accentInk]), align: 'center', role: 'caption', pitch: 20 / 13 }));
            out.push(bound(put(ctx, `next step ${i + 1}`, { x: t.x + 44, y: ry + 4, w: t.w - 44, h: rowH - 6 }, step, { size: ts.body.size, color: ink, pitch: 1.3 }), `closing.nextSteps[${i}]`));
        });
    }
    if (c.contact)
        out.push(bound(put(ctx, 'contact', { x: t.x, y: t.y + t.h - contactH, w: t.w, h: contactH }, c.contact, { size: ts.caption.size, color: soft, role: 'caption', pitch: 1.5 }), 'closing.contact'));
    return out;
};
const bigQuote = (ctx, slide) => {
    const L = lookOf(ctx);
    const F = field(ctx, 'quote');
    const q = slide.quote;
    const ink = inkOn(F.on, [L.style === 'bold' ? L.c.accentInk : L.c.text]);
    const soft = inkOn(F.on, L.style === 'bold' ? [(0, rules_1.mixHex)(L.c.accentInk, F.on, 0.15), L.c.accentInk] : [L.c.muted, L.c.text]);
    const M = L.margin;
    const out = [...F.elements];
    const markColor = L.style === 'bold' ? ink : inkOn(F.on, [L.c.accent], true);
    out.push(...quoteMark(ctx, M, 80, 84, markColor));
    if (!q)
        return out;
    const region = { x: M, y: 176, w: scene_1.STAGE_WIDTH - 2 * M - (L.style === 'bold' ? 120 : 60), h: 250 };
    const quoteFont = L.style === 'editorial' ? L.head : L.font;
    const qb = vcenter(fill(ctx, 'quote', region, `${(0, text_1.normalizeText)(q.text)}`, { size: 34, max: 48, font: quoteFont, style: L.style === 'editorial' ? 'italic' : 'regular', color: ink, pitch: 1.25, role: 'quote' }), { ...region, h: region.h - 30 });
    out.push(bound(qb, 'quote.text'));
    const by = Math.min(region.y + region.h, qb.y + qb.usedHeight) + 26;
    out.push(hline(M, M + 40, by, markColor, 2));
    out.push(bound(put(ctx, 'attribution', { x: M + 54, y: by - 11, w: region.w - 54, h: 22 }, q.by, { size: 15, style: 'bold', color: soft, role: 'attribution', pitch: 22 / 15 }), 'quote.by'));
    if (slide.title && L.style !== 'bold')
        out.push(bound(put(ctx, 'eyebrow', { x: M + 100, y: 112, w: region.w - 100, h: 20 }, (slide.eyebrow ?? slide.title).toUpperCase(), { size: 11, style: 'bold', color: inkOn(F.on, [L.c.accent, L.c.text]), letterSpacing: 1.6, role: 'eyebrow', pitch: 20 / 11 }), slide.eyebrow ? 'eyebrow' : 'title', slide.eyebrow ? 'text' : 'runs'));
    return out;
};
// ---------------------------------------------------------------------------
// Content layouts
// ---------------------------------------------------------------------------
/** Bullets that grow (to the subtitle size plus two) and spread to fill their frame when they are few or short. */
function bulletRows(ctx, region, items, f, on, bump = 0, paths = [], kind = 'text') {
    const L = lookOf(ctx);
    const ts = ctx.deckTheme.typeScale;
    const base = ts.body.size + bump;
    return [boundEach(fill(ctx, region, f, items, { size: base, max: Math.max(base, ts.subtitle.size + 6), maxGap: 48, color: inkOn(on, [L.c.text]), bullets: true, gap: RG.bulletGap, pitch: RG.bulletPitch }, 'bullet'), paths, kind)];
}
/** Row geometry of the bullets layout, shared with `slideCapacity`. */
exports.BULLET_ROWS = {
    /** Space between rows (it opens toward `maxGap` when rows have room). */
    gap: 6,
    maxGap: 14,
    /** Space above and below the text in a row. */
    vpad: 6,
    /** Inset of the marker from the row's left edge. */
    inset: 14,
    /** Space between the marker and the text, and the text's right inset. */
    space: 16,
    /** Line pitch of row text. */
    pitch: 1.3,
};
/** The base size of bullet rows: body plus one. */
function bulletRowBase(theme) { return theme.typeScale.body.size + 1; }
/** The marker chip's side for row text at `size`: one line's pitch plus a little. */
function bulletChip(size) { return Math.round(size * exports.BULLET_ROWS.pitch); }
/** The text column of a bullet row in a body `w` wide, for row text at `size`. */
function bulletTextWidth(w, size) { return w - exports.BULLET_ROWS.inset - bulletChip(size) - 2 * exports.BULLET_ROWS.space; }
/**
 * Bullets as designed rows: each item a row with a numbered marker chip, the
 * first (the lead) set larger and emphasised, a colour band on the slide's
 * edge. Bold styles fill the rows (the lead on the accent, the rest in
 * alternating tints; playful chips cycle the series colours); editorial sets
 * serif numerals on rules with a dark band; minimal keeps hairlines and an
 * accent bar on the lead. Rows take the height their text needs, grow
 * together while there is room, and share any space left; when the text does
 * not fit at the base size, rows shrink in proportion and each overflowing
 * row is reported (`bullet n`).
 */
const bulletsLayout = (ctx, slide) => {
    const L = lookOf(ctx);
    const R = exports.BULLET_ROWS;
    const out = [];
    const items = slide.bullets ?? [];
    const bold = L.style === 'bold';
    // The colour band on the slide's left edge, under everything.
    if (items.length && L.style !== 'minimal') {
        const corporate = ctx.deckTheme.style === 'corporate';
        const bandFill = bold ? L.c.accent : L.dark ? L.c.surface : L.c.text;
        out.push(rect({ x: 0, y: 0, w: corporate ? 8 : 14, h: scene_1.STAGE_HEIGHT }, bandFill, bold && L.preset.gradients ? { gradient: { to: L.deep, angle: 90 } } : {}));
    }
    out.push(...heading(ctx, slide));
    if (!items.length)
        return out;
    const B = bodyRegion(ctx);
    const n = items.length;
    const base = bulletRowBase(ctx.deckTheme);
    // Growth is measured in bold, wider than any run a bullet carries, so emphasis never re-wraps a grown row past its frame.
    const textH = (i, size, style = 'regular') => textHeight(ctx, bulletTextWidth(B.w, size), items[i], size, i === 0 && n > 1 ? L.head : L.font, style, R.pitch);
    const need = (i, size, style = 'regular') => Math.max(textH(i, size, style), bulletChip(size)) + 2 * R.vpad;
    const total = (sizes, style = 'regular') => sizes.reduce((a, s, i) => a + need(i, s, style), 0) + (n - 1) * R.gap;
    // Type scale: everything grows together; the lead grows further while it keeps its line count.
    const kmax = n <= 3 ? 1.5 : n <= 5 ? 1.3 : 1.15;
    const leadLines = (size) => Math.round(textH(0, size, 'bold') / (size * R.pitch));
    let sizes = items.map(() => base);
    search: for (let k = kmax; k >= 1 - 1e-9; k = Math.round((k - 0.05) * 100) / 100) {
        const rest = Math.round(base * k);
        // The lead grows first where it keeps its line count; while the rest grow too, it may take a line more.
        const leads = n > 1 ? [[1.35, false], [1.2, false], ...(k > 1 ? [[1.35, true], [1.2, true]] : []), [1, true]] : [[1, true]];
        for (const [lead, wrap] of leads) {
            const first = Math.round(rest * lead);
            if (!wrap && leadLines(first) > leadLines(rest))
                continue;
            const cand = items.map((_t, i) => (i === 0 ? first : rest));
            const grown = cand.some((s) => s !== base);
            if (total(cand, grown ? 'bold' : 'regular') <= B.h + text_1.EPSILON) {
                sizes = cand;
                break search;
            }
        }
    }
    const needs = sizes.map((s, i) => need(i, s));
    const used = total(sizes);
    // Spare height goes to the rows equally (up to a third of the body each); too little scales them down.
    // Spare height first opens the gaps, then goes to the rows equally (up to a third of the body each);
    // too little scales the rows down.
    const spare = B.h - used;
    const gap = spare > 0 && n > 1 ? Math.min(R.maxGap, R.gap + (spare * 0.3) / (n - 1)) : R.gap;
    const left = spare - (gap - R.gap) * (n - 1);
    const heights = spare >= -text_1.EPSILON
        ? needs.map((h) => Math.min(h + left / n, Math.max(h, B.h / 3)))
        : needs.map((h) => (h * (B.h - (n - 1) * R.gap)) / (used - (n - 1) * R.gap));
    const tint2 = (0, rules_1.mixHex)(L.c.accent, L.c.background, Math.min(0.97, L.preset.tint + (1 - L.preset.tint) * 0.45));
    const playful = ctx.deckTheme.style === 'playful';
    const corporate = ctx.deckTheme.style === 'corporate';
    let y = B.y;
    items.forEach((item, i) => {
        const h = heights[i];
        const f = { x: B.x, y, w: B.w, h };
        const size = sizes[i];
        const lead = i === 0 && n > 1;
        const chip = bulletChip(size);
        // The row's ground and the colour its text and marker sit on.
        let on = L.c.background;
        if (bold) {
            on = lead ? L.c.accent : i % 2 === 1 ? L.tint : tint2;
            const r = L.radius > 0 ? { radius: Math.min(L.radius, h / 2) } : {};
            out.push(rect(f, on, { ...r, ...(lead && L.preset.gradients ? { gradient: { to: L.deep, angle: 0 } } : {}) }));
        }
        else if (L.style === 'editorial') {
            if (lead) {
                on = L.tint;
                out.push(rect(f, on), rect({ x: f.x, y: f.y, w: f.w, h: 4 }, L.c.accent));
            }
            else
                out.push(hline(f.x, f.x + f.w, f.y, L.c.rule, 0.75));
        }
        else {
            if (lead)
                out.push(rect({ x: f.x, y: f.y, w: 4, h }, L.c.accent));
            else
                out.push(hline(f.x + R.inset, f.x + f.w, f.y, L.c.rule, 0.75));
        }
        const mx = f.x + R.inset;
        const tx = mx + chip + R.space;
        const region = { x: tx, y: f.y + R.vpad, w: f.x + f.w - R.space - tx, h: Math.max(0, h - 2 * R.vpad) };
        const ink = inkOn(on, lead && bold ? [L.c.accentInk] : [L.c.text]);
        const box = put(ctx, `bullet ${i + 1}`, region, item, { size, font: lead ? L.head : L.font, color: ink, pitch: R.pitch }, 'bullet');
        // Centred in the row, the frame still reaching the row's foot so a run's re-wrap has the slack.
        const room = Math.min((region.h - box.usedHeight) / 2, region.h - textH(i, size, 'bold'));
        const top = room > 0 ? (0, text_1.r2)(region.y + room) : box.y;
        // The marker, centred on the text: a filled chip (bold styles) or a numeral (editorial, minimal).
        const cy = top + Math.min(box.usedHeight, region.h) / 2;
        const label = String(i + 1).padStart(2, '0');
        if (bold) {
            const markSize = Math.round(chip * 0.46);
            const chipFill = lead ? L.c.accentInk : playful ? L.c.series[i % L.c.series.length] : L.c.accent;
            const chipInk = inkOn(chipFill, lead ? [L.c.accent] : [L.c.accentInk, '#FFFFFF', L.c.text], true);
            if (playful)
                out.push(ellipse(mx + chip / 2, cy, chip / 2, chipFill));
            else
                out.push(rect({ x: mx, y: cy - chip / 2, w: chip, h: chip }, chipFill, { radius: corporate ? 2 : Math.round(chip / 4) }));
            out.push(put(ctx, `bullet ${i + 1} marker`, { x: mx, y: cy - (markSize * 1.2) / 2, w: chip, h: markSize * 1.2 }, label, { size: markSize, font: L.head, style: 'bold', color: chipInk, align: 'center', pitch: 1.2, role: 'caption' }));
        }
        else {
            const num = Math.round(chip * 0.78);
            const numColor = inkOn(on, [L.c.accent, L.c.text], true);
            out.push(put(ctx, `bullet ${i + 1} marker`, { x: mx - 2, y: cy - (num * 1.15) / 2, w: chip + R.space - 4, h: num * 1.15 }, label, { size: num, font: L.head, style: L.style === 'editorial' ? 'regular' : 'bold', color: numColor, pitch: 1.15, role: 'caption' }));
        }
        out.push(bound({ ...box, y: top, h: (0, text_1.r2)(region.y + region.h - top) }, `bullets[${i}]`, 'runs'));
        y += h + gap;
    });
    return out;
};
const twoColumn = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const B = bodyRegion(ctx);
    const [left, right] = slide.columns ?? [[], []];
    columns(B, 2, L.gutter).forEach((f, i) => {
        const c = card(ctx, f);
        out.push(...c.elements);
        const pad = L.style === 'minimal' ? 0 : RG.cardPad;
        out.push(...bulletRows(ctx, i === 0 ? 'left column' : 'right column', i === 0 ? left : right, { x: f.x + pad, y: f.y + RG.cardPad + 6, w: f.w - 2 * pad, h: f.h - 2 * RG.cardPad - 6 }, c.fill, 3, each(`columns[${i}]`, (i === 0 ? left : right).length)));
    });
    return out;
};
const chartLayout = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const B = bodyRegion(ctx);
    const takeaway = slide.bullets ?? [];
    const calloutW = takeaway.length ? Math.round(B.w * 0.32) : 0;
    const chartF = { ...B, w: B.w - (calloutW ? calloutW + L.gutter : 0) };
    if (slide.chart)
        out.push(bound((0, chart_1.layoutChart)(ctx, ctx.theme, slide.chart, chartF), 'chart', 'chart'));
    if (calloutW) {
        const f = { x: B.x + B.w - calloutW, y: B.y, w: calloutW, h: B.h };
        const c = card(ctx, f, L.style === 'bold');
        out.push(...c.elements);
        const ink = inkOn(c.fill, [L.style === 'bold' ? L.c.accentInk : L.c.text]);
        const pad = L.style === 'minimal' ? 0 : RG.cardPad;
        out.push(put(ctx, 'takeaway label', { x: f.x + pad, y: f.y + RG.cardPad, w: f.w - 2 * pad, h: 16 }, 'THE TAKEAWAY', { size: 11, style: 'bold', color: inkOn(c.fill, [L.style === 'bold' ? L.c.accentInk : L.c.accent, L.c.text]), letterSpacing: 1.6, role: 'caption', pitch: 16 / 11 }));
        const [first, ...rest] = takeaway;
        const lead = put(ctx, 'chart caption', { x: f.x + pad, y: f.y + RG.cardPad + 28, w: f.w - 2 * pad, h: 22 * 1.25 * 4 }, first, { size: 22, font: L.head, style: 'bold', color: ink, pitch: 1.25 });
        out.push(bound(lead, 'bullets[0]', 'runs'));
        if (rest.length) {
            const y = lead.y + Math.min(lead.usedHeight, lead.h) + 16;
            out.push(boundEach(put(ctx, 'chart caption', { x: f.x + pad, y, w: f.w - 2 * pad, h: f.y + f.h - RG.cardPad - y }, rest, { size: ctx.deckTheme.typeScale.caption.size + 1, color: ink, gap: 8, pitch: 1.35, role: 'caption' }, 'bullet'), each('bullets', rest.length, 1), 'runs'));
        }
    }
    return out;
};
const quoteLayout = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const B = bodyRegion(ctx);
    const q = slide.quote;
    // The quote grows to fill the body (26 to 40 pt); the card is sized to it and centred, so a short quote never sits in an oversized empty card.
    const region = { x: B.x + 96, y: B.y + 32, w: B.w - 128, h: B.h - 32 - 70 };
    const qb = q ? fill(ctx, 'quote', region, `“${(0, text_1.normalizeText)(q.text)}”`, { size: 26, max: 40, font: L.style === 'editorial' ? L.head : L.font, style: 'italic', color: L.c.text, pitch: 1.3, role: 'quote' }) : null;
    const cardH = Math.min(B.h, Math.max(B.h * 0.55, (qb ? needed(qb) : 0) + 32 + 70));
    const f = { ...B, y: B.y + (B.h - cardH) / 2, h: cardH };
    const c = card(ctx, f);
    out.push(...c.elements);
    if (L.style !== 'minimal')
        out.push(rect({ x: f.x, y: f.y + (L.style === 'editorial' ? 4 : 0), w: 6, h: f.h - (L.style === 'editorial' ? 4 : 0) }, L.c.accent, L.style === 'bold' && L.radius ? { radius: 3 } : {}));
    out.push(...quoteMark(ctx, f.x + 28, f.y + 24, 52, inkOn(c.fill, [L.c.accent], true)));
    if (!q || !qb)
        return out;
    const qr = { ...region, y: f.y + 32, h: f.h - 32 - 70 };
    out.push(bound(vcenter({ ...qb, y: qr.y, color: inkOn(c.fill, [L.c.text]) }, qr), 'quote.text'));
    out.push(bound(put(ctx, 'attribution', { x: region.x, y: f.y + f.h - 54, w: region.w, h: 24 }, `— ${q.by}`, { size: 15, style: 'bold', color: inkOn(c.fill, [L.c.muted, L.c.text]), role: 'attribution', pitch: 24 / 15 }), 'quote.by'));
    return out;
};
const imageLayout = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const B = bodyRegion(ctx);
    const capH = 30;
    out.push(...imageSlot(ctx, { ...B, h: B.h - capH }, slide.image, 'image', L.radius));
    if (slide.image)
        out.push(bound(put(ctx, 'image caption', { x: B.x, y: B.y + B.h - capH + 10, w: B.w, h: capH - 10 }, slide.image.alt, { size: ctx.deckTheme.typeScale.caption.size, color: L.c.muted, role: 'caption', pitch: 20 / ctx.deckTheme.typeScale.caption.size }), 'image.alt'));
    return out;
};
/** One figure tile: badge, hero number, label, context and delta. */
function figureTile(ctx, f, fig, i, base, emphasis = false) {
    const L = lookOf(ctx);
    const ts = ctx.deckTheme.typeScale;
    const ns = numberStyle(ctx);
    const c = card(ctx, f, emphasis);
    const out = [...c.elements];
    const pad = L.style === 'minimal' ? 0 : RG.cardPad;
    const inner = { x: f.x + pad, w: f.w - 2 * pad };
    let y = f.y + (L.style === 'minimal' ? 18 : RG.cardPad);
    const hasIcon = !!fig.icon && (0, icons_1.isIconName)(fig.icon);
    const at = `figures[${i}]`;
    if (hasIcon) {
        out.push(...boundAll(badge(ctx, fig.icon, inner.x, y, 36, c.fill), `${at}.icon`, 'icon'));
    }
    if (fig.delta) {
        const fs = 12;
        const w = Math.min(inner.w * 0.6, ctx.m.width(L.font.embedded, 'bold', fig.delta, fs) + 20);
        const pill = emphasis ? L.c.accentInk : L.style === 'bold' ? L.c.background : L.tint;
        out.push(bound(rect({ x: inner.x + inner.w - w, y: y + 6, w, h: 24 }, pill, { radius: 12 }), `${at}.delta`));
        out.push(bound(put(ctx, `figure ${i + 1} delta`, { x: inner.x + inner.w - w, y: y + 6 + 4, w, h: 16 }, fig.delta, { size: fs, style: 'bold', color: inkOn(pill, [L.c.accent, L.c.text]), align: 'center', role: 'caption', pitch: 16 / fs }), `${at}.delta`));
    }
    if (hasIcon || fig.delta)
        y += 52;
    const numColor = inkOn(c.fill, emphasis ? [L.c.accentInk] : [L.c.accent, L.c.text], true);
    const value = hero(ctx, `figure ${i + 1} value`, { ...inner, y, h: base * 1.1 }, fig.value, base, numColor, ns.weight, L.head);
    out.push(bound(value, `${at}.value`, 'figure'));
    y += value.size * 1.1 + 8;
    const ink = inkOn(c.fill, emphasis ? [L.c.accentInk] : [L.c.text]);
    const bottom = f.y + f.h - (L.style === 'minimal' ? 0 : RG.cardPad);
    // The label sits under its number (after the short rule when there is context), the context under the label.
    if (fig.context && L.style !== 'minimal')
        y += 14;
    const label = put(ctx, `figure ${i + 1} label`, { ...inner, y, h: Math.max(ts.body.size * RG.labelPitch, bottom - y) }, fig.label, { size: ts.body.size + 1, style: 'bold', color: ink, pitch: RG.labelPitch });
    out.push(bound(label, `${at}.label`));
    if (fig.context && L.style !== 'minimal')
        out.push(hline(inner.x, inner.x + 32, label.y - 12, numColor, 2));
    let end = label.y + needed(label);
    if (fig.context) {
        const cy = end + 6;
        const box = put(ctx, `figure ${i + 1} context`, { ...inner, y: cy, h: Math.max(ts.caption.size * 1.35, bottom - cy) }, fig.context, { size: ts.caption.size, color: inkOn(c.fill, emphasis ? [L.c.accentInk] : [L.c.muted, L.c.text]), role: 'caption', pitch: 1.35 });
        out.push(bound(box, `${at}.context`));
        end = box.y + needed(box);
    }
    tileEnds.set(out, end);
    return out;
}
/** Where the content of the last tile or card built ended (its foot, before the card's padding). */
const tileEnds = new WeakMap();
/**
 * Lays out a row of tiles sized to their content: each tile is built once in
 * its full column to measure it, then again at the tallest tile's height (at
 * least `minShare` of the column), and the row is centred in the region.
 * Measuring passes leave no findings behind.
 */
function contentRow(ctx, cols, build, footPad, minShare = 0) {
    const mark = ctx.findings.length;
    const ends = cols.map((f, i) => { const els = build(f, i); return els ? (tileEnds.get(els) ?? f.y + f.h) - f.y : 0; });
    ctx.findings.length = mark;
    const region = cols[0];
    const h = Math.min(region.h, Math.max(region.h * minShare, Math.ceil(Math.max(...ends) + footPad)));
    const dy = (region.h - h) / 2;
    return cols.flatMap((f, i) => build({ ...f, y: f.y + dy, h }, i) ?? []);
}
const keyFigures = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const B = bodyRegion(ctx);
    const figs = slide.figures ?? [];
    const n = Math.max(1, figs.length);
    const ns = numberStyle(ctx);
    const base = n >= 4 ? Math.round(ns.size * 0.72) : n === 3 ? Math.round(ns.size * 0.86) : ns.size;
    const pad = L.style === 'minimal' ? 0 : RG.cardPad;
    out.push(...contentRow(ctx, columns(B, n, L.gutter), (f, i) => (figs[i] ? figureTile(ctx, f, figs[i], i, base, L.style === 'bold' && i === 0) : null), pad + 8, 0.6));
    return out;
};
const tableLayout = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    if (!slide.table)
        return out;
    const B = bodyRegion(ctx);
    const grid = [slide.table.header, ...slide.table.rows];
    out.push(bound(themedTable(ctx, L, grid.map((r, i) => r.map((text) => ({ text, style: i === 0 ? 'bold' : 'regular', color: L.c.text }))), shares(ctx, grid), B), 'table'));
    return out;
};
function shares(ctx, rows) {
    const fs = rules_1.RULES.tableFontSize;
    const widths = rows[0].map((_h, j) => Math.max(80, ...rows.map((r, i) => ctx.m.width(ctx.theme.font.embedded, i === 0 ? 'bold' : 'regular', r[j] ?? '', fs) + 2 * rules_1.RULES.tablePadding + 8)));
    const total = widths.reduce((a, b) => a + b, 0);
    return widths.map((w) => w / total);
}
/** A table with a header band and zebra rows, inked for contrast on each band. */
function themedTable(ctx, L, rows, colShares, f, dense = false) {
    const band = L.style === 'minimal' ? L.c.background : L.style === 'editorial' ? (L.dark ? L.c.surface : L.c.text) : L.c.accent;
    const zebra = L.style === 'bold' ? L.tint : (0, rules_1.mixHex)(L.c.surface, L.c.background, 0.4);
    const head = inkOn(band, L.style === 'minimal' ? [L.c.accent, L.c.text] : [L.c.accentInk, L.c.background]);
    const inked = rows.map((r, i) => r.map((c) => ({ ...c, color: i === 0 ? head : inkOn(i % 2 === 0 ? zebra : L.c.background, [c.color, L.c.text]) })));
    const fs = dense ? DENSE_TABLE.size : 15;
    const padding = Math.max(dense ? DENSE_TABLE.padding : 8, Math.min(16, (f.h / rows.length - fs * rules_1.RULES.tablePitch) / 2 - 1));
    return (0, chart_1.layoutTable)(ctx, ctx.theme, inked, colShares, f2(f), band, { zebra: L.style === 'minimal' ? null : zebra, headerRule: L.style === 'minimal' ? L.c.text : null, fontSize: fs, padding });
}
const comparison = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const c = slide.comparison;
    if (!c)
        return out;
    const B = bodyRegion(ctx);
    const ts = ctx.deckTheme.typeScale;
    const verdictH = c.verdict ? 56 : 0;
    const cols = columns({ ...B, h: B.h - (verdictH ? verdictH + 16 : 0) }, 2, L.gutter);
    [[c.left, 'left'], [c.right, 'right']].forEach(([side, name], i) => {
        const f = cols[i];
        const k = card(ctx, f);
        out.push(...k.elements);
        const pad = L.style === 'minimal' ? 0 : RG.cardPad;
        let x = f.x + pad;
        const y = f.y + (L.style === 'minimal' ? 16 : RG.cardPad);
        const icon = side.icon ?? (i === 0 ? 'clock' : 'rocket');
        out.push(...boundAll(badge(ctx, icon, x, y, 40, k.fill), `comparison.${name}.icon`, 'icon'));
        x += 54;
        out.push(bound(vcenter(put(ctx, `${name} heading`, { x, y, w: f.x + f.w - pad - x, h: 40 }, side.title, { size: ts.subtitle.size + 2, font: L.head, style: 'bold', color: inkOn(k.fill, [L.c.text]), role: 'subtitle', pitch: 1.15 }), { x, y, w: 0, h: 40 }), `comparison.${name}.title`));
        const top = y + 40 + 18;
        out.push(...bulletRows(ctx, `${name} points`, side.points, { x: f.x + pad, y: top, w: f.w - 2 * pad, h: f.y + f.h - (L.style === 'minimal' ? 0 : RG.cardPad) - top }, k.fill, 2, each(`comparison.${name}.points`, side.points.length)));
    });
    if (c.verdict) {
        const f = { x: B.x, y: B.y + B.h - verdictH, w: B.w, h: verdictH };
        const fill = L.style === 'bold' ? L.c.accent : L.style === 'editorial' ? L.c.background : L.c.background;
        if (L.style === 'bold')
            out.push(rect(f, fill, L.radius ? { radius: L.radius } : {}));
        else
            out.push(rect({ x: f.x, y: f.y, w: 6, h: f.h }, L.c.accent));
        const box = put(ctx, 'verdict', { x: f.x + 22, y: f.y + 6, w: f.w - 44, h: f.h - 12 }, c.verdict, { size: ts.body.size + 1, font: L.style === 'editorial' ? L.head : L.font, style: L.style === 'editorial' ? 'italic' : 'bold', color: inkOn(fill, [L.style === 'bold' ? L.c.accentInk : L.c.text]), pitch: 1.3 });
        out.push(bound(vcenter(box, { ...f, y: f.y + 6, h: f.h - 12 }), 'comparison.verdict'));
    }
    return out;
};
const timeline = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const steps = slide.timeline ?? [];
    if (!steps.length)
        return out;
    const B = bodyRegion(ctx);
    const ts = ctx.deckTheme.typeScale;
    const slot = B.w / steps.length;
    const w = slot - L.gutter;
    const pad = L.style === 'minimal' ? 0 : 16;
    const head = 82;
    // One type scale for every card, as large as the tallest card allows; the cards are sized to it and the block centred.
    const avail = B.h - head - 2 * 16;
    const cardText = (k) => ({ label: Math.round(ts.body.size * k), detail: Math.round(ts.caption.size * k) });
    const contentH = (k) => Math.max(...steps.map((s) => {
        const z = cardText(k);
        const lh = textHeight(ctx, w - 2 * pad, s.label, z.label, L.head, 'bold', 1.25);
        return lh + (s.detail ? 8 + textHeight(ctx, w - 2 * pad, s.detail, z.detail, L.font, 'regular', 1.35) : 0);
    }));
    // Step labels may also step down (to 80%) so a long word never breaks inside a narrow card.
    const k = growFactor((x) => contentH(x) <= avail && steps.every((s) => wordsFit(ctx, w - 2 * pad, s.label, cardText(x).label, L.head, 'bold')
        && (!s.detail || wordsFit(ctx, w - 2 * pad, s.detail, cardText(x).detail, L.font, 'regular'))), 1.45, 0.8);
    const z = cardText(k);
    const cardH = Math.min(B.h - head, Math.max(contentH(k) + 2 * 16 + 8, (B.h - head) * 0.62));
    const top = B.y + Math.max(0, (B.h - head - cardH) / 2);
    const dateY = top + 4;
    const trackY = top + 52;
    const xs = steps.map((_s, i) => B.x + slot * i + 14);
    out.push(rect({ x: B.x, y: trackY - 2, w: B.w, h: 4 }, L.c.rule, { radius: 2 }));
    out.push(rect({ x: B.x, y: trackY - 2, w: xs[Math.min(steps.length - 1, Math.floor(steps.length / 2))] - B.x, h: 4 }, L.c.accent, { radius: 2 }));
    steps.forEach((s, i) => {
        const x = xs[i];
        out.push(bound(put(ctx, `step ${i + 1} date`, { x: x - 14, y: dateY, w: slot - 8, h: 24 }, s.date.toUpperCase(), { size: 14, style: 'bold', color: inkOn(L.c.background, [L.c.accent, L.c.text]), letterSpacing: 0.6, role: 'caption', pitch: 24 / 14 }), `timeline[${i}].date`));
        out.push(ellipse(x, trackY, 11, L.c.background, { color: L.c.accent, width: 3 }));
        out.push(ellipse(x, trackY, 5, L.c.accent));
        const f = { x: x - 14, y: trackY + 30, w, h: cardH };
        out.push(vline(x, trackY + 12, f.y, L.c.accent, 1.25));
        const c = card(ctx, f);
        out.push(...c.elements);
        const label = put(ctx, `step ${i + 1} label`, { x: f.x + pad, y: f.y + 16, w: f.w - 2 * pad, h: f.h - 32 }, s.label, { size: z.label, font: L.head, style: 'bold', color: inkOn(c.fill, [L.c.text]), pitch: 1.25 });
        out.push(bound({ ...label, h: (0, text_1.r2)(Math.min(label.h, label.usedHeight)) }, `timeline[${i}].label`));
        if (s.detail) {
            const y = label.y + needed(label) + 8;
            out.push(bound(put(ctx, `step ${i + 1} detail`, { x: f.x + pad, y, w: f.w - 2 * pad, h: Math.max(z.detail * 1.35, f.y + f.h - 12 - y) }, s.detail, { size: z.detail, color: inkOn(c.fill, [L.c.muted, L.c.text]), role: 'caption', pitch: 1.35 }), `timeline[${i}].detail`));
        }
    });
    return out;
};
const agenda = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const a = slide.agenda;
    if (!a)
        return out;
    const B = bodyRegion(ctx);
    const ts = ctx.deckTheme.typeScale;
    const n = a.items.length;
    const cols = n > 3 ? RG.agendaColumns : 1;
    const rows = Math.ceil(n / cols);
    const gap = 14;
    const w = (B.w - L.gutter * (cols - 1)) / cols;
    const h = Math.min(96, (B.h - gap * (rows - 1)) / rows);
    a.items.forEach((item, i) => {
        const col = cols === 1 ? 0 : Math.floor(i / rows);
        const row = cols === 1 ? i : i % rows;
        const f = { x: B.x + col * (w + L.gutter), y: B.y + row * (h + gap), w, h };
        const current = a.current === i;
        const k = card(ctx, f, current);
        out.push(...k.elements);
        // Minimal rows keep a small inset so the filled current row's text never touches its edge.
        const pad = L.style === 'minimal' ? 12 : RG.cardPad;
        const numColor = inkOn(k.fill, current ? [L.c.accentInk] : [L.c.accent, L.c.text], true);
        out.push(vcenter(put(ctx, `item ${i + 1} number`, { x: f.x + pad, y: f.y, w: 56, h: f.h }, String(i + 1).padStart(2, '0'), { size: 34, font: L.head, style: 'bold', color: numColor, role: 'caption', pitch: 1.1 }), f));
        const tx = f.x + pad + 68;
        const box = put(ctx, `item ${i + 1}`, { x: tx, y: f.y + 8, w: f.x + f.w - pad - tx, h: f.h - 16 }, item, { size: ts.body.size + 1, style: current ? 'bold' : 'regular', color: inkOn(k.fill, current ? [L.c.accentInk] : [L.c.text]), pitch: 1.3 });
        out.push(bound(vcenter(box, { ...f, y: f.y + 8, h: f.h - 16 }), `agenda.items[${i}]`));
    });
    return out;
};
/** The type sizes of item cards: one scale for a whole row, grown while the tallest card still fits `avail`. */
function itemSizes(ctx, items, w, avail, max = 1.4) {
    const L = lookOf(ctx);
    const ts = ctx.deckTheme.typeScale;
    const at = (k) => ({ title: Math.round((ts.subtitle.size + 3) * Math.min(k, 1.25)), text: Math.round(ts.body.size * k) });
    const h = (k) => Math.max(...items.map((it) => {
        const z = at(k);
        return textHeight(ctx, w, it.title, z.title, L.head, 'bold', 1.2) + (it.text ? 10 + textHeight(ctx, w, it.text, z.text, L.font, 'regular', 1.45) : 0);
    }));
    return at(growFactor((k) => h(k) <= avail && items.every((it) => wordsFit(ctx, w, it.title, at(k).title, L.head, 'bold') && (!it.text || wordsFit(ctx, w, it.text, at(k).text, L.font, 'regular'))), max, 0.8));
}
/** Cards of items with icons: the badge, the title and the text stacked together from the card's top. */
function itemCard(ctx, f, item, region, z, emphasis = false, at = '') {
    const L = lookOf(ctx);
    const k = card(ctx, f, emphasis);
    const out = [...k.elements];
    const pad = L.style === 'minimal' ? 0 : RG.cardPad;
    const top = f.y + (L.style === 'minimal' ? 18 : RG.cardPad);
    const bottom = f.y + f.h - (L.style === 'minimal' ? 0 : RG.cardPad);
    const hasIcon = !!item.icon && (0, icons_1.isIconName)(item.icon);
    if (hasIcon)
        out.push(...boundAll(badge(ctx, item.icon, f.x + pad, top, RG.badge + 8, k.fill), `${at}.icon`, 'icon'));
    const tw = f.w - 2 * pad;
    const titleH = textHeight(ctx, tw, item.title, z.title, L.head, 'bold', 1.2);
    const y = top + (hasIcon ? RG.badge + 8 + 16 : 0);
    const title = put(ctx, `${region} title`, { x: f.x + pad, y, w: tw, h: Math.max(titleH, z.title * 1.2) }, item.title, { size: z.title, font: L.head, style: 'bold', color: inkOn(k.fill, emphasis ? [L.c.accentInk] : [L.c.text]), pitch: 1.2, role: 'subtitle' });
    out.push(bound(title, `${at}.title`));
    let end = title.y + needed(title);
    if (item.text) {
        const ty = end + 10;
        const text = put(ctx, `${region} text`, { x: f.x + pad, y: ty, w: tw, h: Math.max(z.text * 1.45, bottom - ty) }, item.text, { size: z.text, color: inkOn(k.fill, emphasis ? [L.c.accentInk] : [L.c.muted, L.c.text]), pitch: 1.45 });
        out.push(bound(text, `${at}.text`));
        end = text.y + needed(text);
    }
    tileEnds.set(out, end);
    return out;
}
const cards = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const items = slide.items ?? [];
    const cols = columns(bodyRegion(ctx), Math.max(1, items.length), L.gutter);
    if (!items.length)
        return out;
    const pad = L.style === 'minimal' ? 0 : RG.cardPad;
    // Text grows to fill most of the card, but leaves room so the cards keep a little air under the text.
    const z = itemSizes(ctx, items, cols[0].w - 2 * pad, (cols[0].h - 2 * RG.cardPad - RG.badge - 26) * 0.85);
    out.push(...contentRow(ctx, cols, (f, i) => (items[i] ? itemCard(ctx, f, items[i], `card ${i + 1}`, z, false, `items[${i}]`) : null), pad + 12, 0.55));
    return out;
};
const processLayout = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const items = slide.items ?? [];
    if (!items.length)
        return out;
    const B = bodyRegion(ctx);
    const n = items.length;
    const chevH = 64;
    const tip = 22;
    const w = B.w / n;
    const pad0 = L.style === 'minimal' ? 0 : 16;
    const cardAvail = B.h - chevH - 16 - 18 - 12;
    const z = itemSizes(ctx, items, w - 12 - 2 * pad0, cardAvail, 1.45);
    const contentH = Math.max(...items.map((it) => textHeight(ctx, w - 12 - 2 * pad0, it.title, z.title, L.head, 'bold', 1.2) + (it.text ? 10 + textHeight(ctx, w - 12 - 2 * pad0, it.text, z.text, L.font, 'regular', 1.4) : 0)));
    const blockH = Math.min(B.h, chevH + 16 + Math.max(contentH + 18 + 18, cardAvail * 0.62));
    const by = B.y + (B.h - blockH) / 2;
    const Bp = { ...B, y: by, h: blockH };
    items.forEach((item, i) => {
        const x = B.x + i * w;
        const fill = L.style === 'minimal' ? (i === n - 1 ? L.c.accent : (0, rules_1.mixHex)(L.c.accent, L.c.background, 0.75 - (0.6 * i) / Math.max(1, n - 1)))
            : (0, rules_1.mixHex)(L.c.accent, L.deep, n === 1 ? 0 : (i / (n - 1)) * 0.8);
        const notch = i === 0 ? 0 : tip;
        const right = i === n - 1 ? x + w : x + w + tip - 4;
        out.push(shape([[x, Bp.y], [right - (i === n - 1 ? 0 : tip), Bp.y], [right, Bp.y + chevH / 2], [right - (i === n - 1 ? 0 : tip), Bp.y + chevH], [x, Bp.y + chevH], [x + notch, Bp.y + chevH / 2]], fill));
        const ink = inkOn(fill, [L.c.accentInk, L.c.text]);
        const hasIcon = !!item.icon && (0, icons_1.isIconName)(item.icon);
        if (hasIcon)
            out.push(bound((0, icons_1.iconElement)(item.icon, (0, text_1.r2)(x + notch + 14), (0, text_1.r2)(Bp.y + chevH / 2 - 13), 26, ink), `items[${i}].icon`, 'icon'));
        out.push(vcenter(put(ctx, `step ${i + 1} number`, { x: x + notch + (hasIcon ? 50 : 16), y: Bp.y, w: w - notch - tip - (hasIcon ? 50 : 16), h: chevH }, `STEP ${i + 1}`, { size: 13, style: 'bold', color: ink, letterSpacing: 1.4, role: 'caption', pitch: 1.2 }), { x, y: Bp.y, w, h: chevH }));
        const cf = { x: x + (i === 0 ? 0 : 6), y: Bp.y + chevH + 16, w: w - (i === 0 ? 6 : 12) - (i === n - 1 ? 0 : 0), h: Bp.h - chevH - 16 };
        const k = card(ctx, cf);
        out.push(...k.elements);
        const pad = L.style === 'minimal' ? 0 : 16;
        const tx = cf.x + pad;
        const tw = cf.w - 2 * pad;
        const top = cf.y + 18;
        const title = put(ctx, `step ${i + 1} title`, { x: tx, y: top, w: tw, h: Math.max(z.title * 1.2, cf.y + cf.h - 12 - top) }, item.title, { size: z.title, font: L.head, style: 'bold', color: inkOn(k.fill, [L.c.text]), pitch: 1.2, role: 'subtitle' });
        out.push(bound({ ...title, h: (0, text_1.r2)(needed(title)) }, `items[${i}].title`));
        if (item.text) {
            const ty = title.y + needed(title) + 10;
            out.push(bound(put(ctx, `step ${i + 1} text`, { x: tx, y: ty, w: tw, h: Math.max(z.text * 1.4, cf.y + cf.h - 12 - ty) }, item.text, { size: z.text, color: inkOn(k.fill, [L.c.muted, L.c.text]), pitch: 1.4 }), `items[${i}].text`));
        }
    });
    return out;
};
const matrix = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const m = slide.matrix;
    if (!m)
        return out;
    const B = bodyRegion(ctx);
    const ts = ctx.deckTheme.typeScale;
    const axisW = 96;
    const axisH = 26;
    const grid = { x: B.x + axisW, y: B.y, w: B.w - axisW, h: B.h - axisH };
    const gap = 12;
    const qw = (grid.w - gap) / 2;
    const qh = (grid.h - gap) / 2;
    m.quadrants.forEach((q, i) => {
        const f = { x: grid.x + (i % 2) * (qw + gap), y: grid.y + Math.floor(i / 2) * (qh + gap), w: qw, h: qh };
        const emphasis = i === 1;
        const k = card(ctx, f, emphasis);
        out.push(...k.elements);
        const pad = L.style === 'minimal' ? 12 : 18;
        let x = f.x + pad;
        const y = f.y + (L.style === 'minimal' ? 14 : 16);
        const at = `matrix.quadrants[${i}]`;
        if (q.icon && (0, icons_1.isIconName)(q.icon)) {
            out.push(...boundAll(badge(ctx, q.icon, x, y, 34, k.fill), `${at}.icon`, 'icon'));
            x += 46;
        }
        out.push(bound(vcenter(put(ctx, `quadrant ${i + 1} title`, { x, y, w: f.x + f.w - pad - x, h: 34 }, q.title, { size: ts.subtitle.size, font: L.head, style: 'bold', color: inkOn(k.fill, emphasis ? [L.c.accentInk] : [L.c.text]), pitch: 1.15, role: 'subtitle' }), { x, y, w: 0, h: 34 }), `${at}.title`));
        if (q.text)
            out.push(bound(put(ctx, `quadrant ${i + 1} text`, { x: f.x + pad, y: y + 44, w: f.w - 2 * pad, h: f.y + f.h - y - 44 - 10 }, q.text, { size: ts.caption.size + 1, color: inkOn(k.fill, emphasis ? [L.c.accentInk] : [L.c.muted, L.c.text]), pitch: 1.35 }), `${at}.text`));
    });
    // Axes: arrows along the left and bottom, with their low and high ends named.
    const ax = B.x + axisW - 16;
    out.push(vline(ax, grid.y + grid.h, grid.y + 4, L.c.muted, 1.5));
    out.push(shape([[ax - 5, grid.y + 10], [ax, grid.y], [ax + 5, grid.y + 10]], L.c.muted));
    const ay = grid.y + grid.h + 10;
    out.push(hline(grid.x, grid.x + grid.w - 4, ay, L.c.muted, 1.5));
    out.push(shape([[grid.x + grid.w - 10, ay - 5], [grid.x + grid.w, ay], [grid.x + grid.w - 10, ay + 5]], L.c.muted));
    const cap = { size: ts.caption.size, color: L.c.muted, role: 'caption', pitch: 1.25, style: 'bold' };
    out.push(bound(put(ctx, 'y axis high', { x: B.x, y: grid.y, w: axisW - 26, h: 40 }, m.y[1], cap), 'matrix.y[1]'));
    out.push(bound(vbottom(put(ctx, 'y axis low', { x: B.x, y: grid.y + grid.h - 40, w: axisW - 26, h: 40 }, m.y[0], cap), { x: 0, y: grid.y + grid.h - 40, w: 0, h: 40 }), 'matrix.y[0]'));
    out.push(bound(put(ctx, 'x axis low', { x: grid.x, y: ay + 4, w: grid.w / 2, h: 18 }, m.x[0], { ...cap, pitch: 18 / cap.size }), 'matrix.x[0]'));
    const hiW = ctx.m.width(L.font.embedded, 'bold', m.x[1], cap.size) + 2;
    out.push(bound(put(ctx, 'x axis high', { x: grid.x + grid.w - 16 - Math.min(hiW, grid.w / 2), y: ay + 4, w: Math.min(hiW, grid.w / 2), h: 18 }, m.x[1], { ...cap, pitch: 18 / cap.size }), 'matrix.x[1]'));
    return out;
};
const bigNumber = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const B = bodyRegion(ctx);
    const fig = slide.figures?.[0];
    if (!fig)
        return out;
    const ts = ctx.deckTheme.typeScale;
    const ns = numberStyle(ctx);
    const leftW = Math.round(B.w * 0.48);
    const f = { x: B.x, y: B.y, w: leftW, h: B.h };
    const k = card(ctx, f, L.style === 'bold');
    out.push(...k.elements);
    const pad = L.style === 'minimal' ? 0 : 28;
    const numColor = inkOn(k.fill, L.style === 'bold' ? [L.c.accentInk] : [L.c.accent, L.c.text], true);
    const value = hero(ctx, 'figure value', { x: f.x + pad, y: f.y + 40, w: f.w - 2 * pad, h: 0 }, fig.value, Math.round(ns.size * 1.6), numColor, ns.weight, L.head);
    out.push(bound(vcenter(value, { x: 0, y: f.y + 24, w: 0, h: f.h * 0.6 }), 'figures[0].value', 'figure'));
    const ly = f.y + 24 + f.h * 0.6;
    out.push(boundEach(put(ctx, 'figure label', { x: f.x + pad, y: ly, w: f.w - 2 * pad, h: f.y + f.h - 20 - ly }, [fig.label, ...(fig.context ? [fig.context] : [])], { size: ts.body.size + 1, style: 'bold', color: inkOn(k.fill, L.style === 'bold' ? [L.c.accentInk] : [L.c.text]), pitch: 1.3, gap: 4 }), ['figures[0].label', 'figures[0].context']));
    const rx = B.x + leftW + L.gutter + 12;
    const rw = B.x + B.w - rx;
    let y = B.y + 8;
    if (fig.delta) {
        out.push(bound(put(ctx, 'figure delta', { x: rx, y, w: rw, h: 30 }, fig.delta, { size: 24, font: L.head, style: 'bold', color: inkOn(L.c.background, [L.c.accent, L.c.text], true), pitch: 1.25 }), 'figures[0].delta'));
        y += 44;
    }
    out.push(put(ctx, 'story heading', { x: rx, y, w: rw, h: 16 }, 'WHAT IT MEANS', { size: 11, style: 'bold', color: L.c.muted, letterSpacing: 1.6, role: 'caption', pitch: 16 / 11 }));
    y += 30;
    if (slide.bullets?.length)
        out.push(...bulletRows(ctx, 'story', slide.bullets, { x: rx, y, w: rw, h: B.y + B.h - y }, L.c.background, 0, each('bullets', slide.bullets.length), 'runs'));
    return out;
};
const imageText = (ctx, slide) => {
    const L = lookOf(ctx);
    const side = slide.image?.side ?? 'left';
    const W = scene_1.STAGE_WIDTH;
    const imgW = Math.round(W * 0.44);
    const imgF = side === 'left' ? { x: 0, y: 0, w: imgW, h: scene_1.STAGE_HEIGHT } : { x: W - imgW, y: 0, w: imgW, h: scene_1.STAGE_HEIGHT };
    const out = imageSlot(ctx, imgF, slide.image, 'image');
    const tx = side === 'left' ? imgW + L.margin : L.margin;
    const tw = W - imgW - 2 * L.margin;
    const zone = { ...titleZone(ctx), x: tx, w: tw, y: RG.titleTop + 30 };
    out.push(...heading(ctx, slide, zone));
    const y = zone.y + zone.h + RG.titleGap + 6;
    if (slide.bullets?.length)
        out.push(...bulletRows(ctx, 'body', slide.bullets, { x: tx, y, w: tw, h: RG.bodyBottom - y }, L.c.background, 0, each('bullets', slide.bullets.length), 'runs'));
    if (side === 'left')
        ctx.footerFrame = { x: tx, w: tw };
    else
        ctx.footerFrame = { x: L.margin, w: tw };
    return out;
};
const imageFull = (ctx, slide) => {
    const L = lookOf(ctx);
    const ts = ctx.deckTheme.typeScale;
    const out = imageSlot(ctx, { x: 0, y: 0, w: scene_1.STAGE_WIDTH, h: scene_1.STAGE_HEIGHT }, slide.image, 'image');
    // A scrim at 86% of the text colour (or the surface on a dark theme) under the words.
    const scrim = L.dark ? L.c.background : L.c.text;
    const bandY = 300;
    out.push(rect({ x: 0, y: bandY, w: scene_1.STAGE_WIDTH, h: scene_1.STAGE_HEIGHT - bandY }, scrim, { opacity: 0.86 }));
    out.push(rect({ x: L.margin, y: bandY + 34, w: 56, h: 5 }, L.c.accent, { radius: 2.5 }));
    // The ink is checked against the worst case: the scrim over a white or black picture.
    const worst = [(0, rules_1.mixHex)(scrim, '#FFFFFF', 0.14), (0, rules_1.mixHex)(scrim, '#000000', 0.14)];
    const ink = [L.c.background, '#FFFFFF', '#111111'].find((c) => worst.every((w) => (0, themes_1.contrastRatio)(c, w) >= 4.5)) ?? '#FFFFFF';
    const first = out.length;
    if (slide.eyebrow)
        out.push(bound(put(ctx, 'eyebrow', { x: L.margin, y: bandY + 54, w: scene_1.STAGE_WIDTH - 2 * L.margin, h: 16 }, slide.eyebrow.toUpperCase(), { size: 12, style: 'bold', color: ink, letterSpacing: 2, role: 'eyebrow', pitch: 16 / 12 }), 'eyebrow'));
    const tb = (0, text_1.fitTitle)(ctx, { frame: f2({ x: L.margin, y: bandY + 78, w: scene_1.STAGE_WIDTH * 0.78, h: ts.display.size * 1.1 * 2 }), role: 'title', font: L.head, style: ts.display.weight, color: ink }, slide.title, (0, themes_1.titleSteps)(ts).section);
    out.push(bound(tb, 'title', 'runs'));
    if (slide.bullets?.length) {
        const y = tb.y + tb.usedHeight + 10;
        out.push(bound(put(ctx, 'standfirst', { x: L.margin, y, w: scene_1.STAGE_WIDTH * 0.78, h: RG.bodyBottom + 4 - y }, slide.bullets[0], { size: ts.subtitle.size, color: ink, pitch: 1.3 }), 'bullets[0]', 'runs'));
    }
    // A soft shadow lifts the words off the photograph wherever the scrim thins.
    const shadow = { color: L.dark ? '#000000' : (0, rules_1.mixHex)(scrim, '#000000', 0.5), blur: 8, dx: 0, dy: 2, opacity: 0.45 };
    for (let i = first; i < out.length; i += 1) {
        const e = out[i];
        if (e.kind === 'text')
            out[i] = { ...e, shadow };
    }
    ctx.footerColor = ink;
    return out;
};
const people = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const list = slide.people ?? [];
    if (!list.length)
        return out;
    const B = bodyRegion(ctx);
    const ts = ctx.deckTheme.typeScale;
    const perRow = list.length <= 4 ? list.length : Math.ceil(list.length / 2);
    const rows = Math.ceil(list.length / perRow);
    const gap = 16;
    const w = (B.w - L.gutter * (perRow - 1)) / perRow;
    const h = (B.h - gap * (rows - 1)) / rows;
    const avatar = Math.min(rows === 1 ? 120 : 56, w * 0.55);
    const nameSize = ts.body.size + (rows === 1 ? 5 : 3);
    const detailSize = ts.caption.size + (rows === 1 ? 1 : 0);
    list.forEach((p, i) => {
        const f = { x: B.x + (i % perRow) * (w + L.gutter), y: B.y + Math.floor(i / perRow) * (h + gap), w, h };
        const k = card(ctx, f);
        out.push(...k.elements);
        const horizontal = rows > 1;
        const pad = L.style === 'minimal' ? 0 : 16;
        const ax = horizontal ? f.x + pad : f.x + (f.w - avatar) / 2;
        // A single row centres its stack (photo, name, role, detail) in the card instead of hanging it from the top.
        const stackH = avatar + 16 + textHeight(ctx, f.w - 2 * pad, p.name, nameSize, L.head, 'bold', 1.25) + 2 + textHeight(ctx, f.w - 2 * pad, p.role, ts.caption.size, L.font, 'bold', 1.3)
            + (p.detail ? 6 + textHeight(ctx, f.w - 2 * pad, p.detail, detailSize, L.font, 'regular', 1.35) : 0);
        const ay = horizontal ? f.y + (f.h - avatar) / 2 : f.y + Math.max(22, (f.h - stackH) / 2);
        const r = avatar / 2;
        if (p.assetId)
            out.push(...imageSlot(ctx, { x: ax, y: ay, w: avatar, h: avatar }, { alt: p.name, assetId: p.assetId }, `person ${i + 1} photo`, r, `people[${i}].assetId`));
        else {
            const disc = L.style === 'bold' ? L.c.accent : (0, rules_1.mixHex)(L.c.accent, L.c.background, 0.8);
            out.push(ellipse(ax + r, ay + r, r, disc));
            const initials = p.name.split(/\s+/).filter(Boolean).map((s) => s[0].toUpperCase()).slice(0, 2).join('');
            out.push(vcenter(put(ctx, `person ${i + 1} initials`, { x: ax, y: ay, w: avatar, h: avatar }, initials, { size: Math.round(avatar * 0.36), font: L.head, style: 'bold', color: inkOn(disc, [L.style === 'bold' ? L.c.accentInk : L.c.accent, L.c.text], true), align: 'center', pitch: 1.1, role: 'caption' }), { x: ax, y: ay, w: avatar, h: avatar }));
        }
        const tx = horizontal ? ax + avatar + 14 : f.x + pad;
        const tw = horizontal ? f.x + f.w - pad - tx : f.w - 2 * pad;
        const align = horizontal ? 'left' : 'center';
        const ty = horizontal ? f.y + 14 : ay + avatar + 16;
        const name = put(ctx, `person ${i + 1} name`, { x: tx, y: ty, w: tw, h: nameSize * 1.25 * 2 }, p.name, { size: nameSize, font: L.head, style: 'bold', color: inkOn(k.fill, [L.c.text]), align, pitch: 1.25 });
        out.push(bound(name, `people[${i}].name`));
        const ry = name.y + Math.min(name.usedHeight, name.h) + 2;
        const role = put(ctx, `person ${i + 1} role`, { x: tx, y: ry, w: tw, h: ts.caption.size * 1.3 * 2 }, p.role, { size: ts.caption.size, style: 'bold', color: inkOn(k.fill, [L.c.accent, L.c.text]), align, pitch: 1.3, role: 'caption' });
        out.push(bound(role, `people[${i}].role`));
        if (p.detail) {
            const dy = role.y + Math.min(role.usedHeight, role.h) + 6;
            out.push(bound(put(ctx, `person ${i + 1} detail`, { x: tx, y: dy, w: tw, h: f.y + f.h - 10 - dy }, p.detail, { size: detailSize, color: inkOn(k.fill, [L.c.muted, L.c.text]), align, pitch: 1.35, role: 'caption' }), `people[${i}].detail`));
        }
    });
    return out;
};
const funnel = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const stages = slide.funnel ?? [];
    if (!stages.length)
        return out;
    const B = bodyRegion(ctx);
    const ts = ctx.deckTheme.typeScale;
    const n = stages.length;
    const fw = Math.round(B.w * 0.5);
    const gap = 6;
    const h = (B.h - gap * (n - 1)) / n;
    const narrow = 0.34;
    stages.forEach((s, i) => {
        const y = B.y + i * (h + gap);
        const top = fw * (1 - ((1 - narrow) * i) / n);
        const bottom = fw * (1 - ((1 - narrow) * (i + 1)) / n);
        const cx = B.x + fw / 2;
        const fill = (0, rules_1.mixHex)(L.c.accent, L.deep, n === 1 ? 0 : (i / (n - 1)) * 0.75);
        out.push(shape([[cx - top / 2, y], [cx + top / 2, y], [cx + bottom / 2, y + h], [cx - bottom / 2, y + h]], fill));
        const ink = inkOn(fill, [L.c.accentInk, L.c.text], true);
        out.push(bound(vcenter(put(ctx, `stage ${i + 1} value`, { x: cx - bottom / 2 + 6, y, w: bottom - 12, h }, s.value, { size: Math.min(30, h * 0.5), font: L.head, style: 'bold', color: ink, align: 'center', pitch: 1.1 }), { x: 0, y, w: 0, h }), `funnel[${i}].value`));
        const lx = B.x + fw + L.gutter + 16;
        out.push(hline(cx + (top + bottom) / 4 + 8, lx - 8, y + h / 2, L.c.rule, 1, true));
        const lw = B.x + B.w - lx;
        const label = put(ctx, `stage ${i + 1} label`, { x: lx, y, w: lw, h: h }, [s.label, ...(s.detail ? [s.detail] : [])], { size: ts.body.size, style: 'bold', color: L.c.text, pitch: 1.25, gap: 2 });
        // The detail is the second paragraph: set it in the caption style by re-colouring the line block.
        out.push(boundEach(vcenter(label, { x: 0, y, w: 0, h }), [`funnel[${i}].label`, `funnel[${i}].detail`]));
    });
    return out;
};
const kpi = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    const B = bodyRegion(ctx);
    const figs = slide.figures ?? [];
    const tileH = 128;
    const ns = numberStyle(ctx);
    const ts = ctx.deckTheme.typeScale;
    columns({ ...B, h: tileH }, Math.max(1, figs.length), L.gutter).forEach((f, i) => {
        const fig = figs[i];
        if (!fig)
            return;
        const k = card(ctx, f, L.style === 'bold' && i === 0);
        out.push(...k.elements);
        const pad = L.style === 'minimal' ? 0 : 16;
        const emph = L.style === 'bold' && i === 0;
        out.push(bound(put(ctx, `figure ${i + 1} label`, { x: f.x + pad, y: f.y + 14, w: f.w - 2 * pad, h: 18 }, fig.label.toUpperCase(), { size: 11, style: 'bold', color: inkOn(k.fill, emph ? [L.c.accentInk] : [L.c.muted, L.c.text]), letterSpacing: 1, role: 'caption', pitch: 18 / 11 }), `figures[${i}].label`));
        out.push(bound(hero(ctx, `figure ${i + 1} value`, { x: f.x + pad, y: f.y + 38, w: f.w - 2 * pad, h: 0 }, fig.value, Math.round(ns.size * 0.6), inkOn(k.fill, emph ? [L.c.accentInk] : [L.c.accent, L.c.text], true), ns.weight, L.head), `figures[${i}].value`, 'figure'));
        const note = [fig.delta, fig.context].filter(Boolean).join(' · ');
        // The delta and the context share one line; it binds to the context when there is one (the delta then edits on the figure's other views).
        if (note)
            out.push(bound(put(ctx, `figure ${i + 1} context`, { x: f.x + pad, y: f.y + tileH - 34, w: f.w - 2 * pad, h: 20 }, note, { size: ts.caption.size, color: inkOn(k.fill, emph ? [L.c.accentInk] : [L.c.text]), role: 'caption', pitch: 20 / ts.caption.size }), `figures[${i}].${fig.context ? 'context' : 'delta'}`));
    });
    if (slide.chart) {
        const f = { x: B.x, y: B.y + tileH + L.gutter, w: B.w, h: B.h - tileH - L.gutter };
        if (L.style === 'bold')
            out.push(rect(f, L.c.surface === L.c.background ? L.tint : (0, rules_1.mixHex)(L.c.surface, L.c.background, 0.5), L.radius ? { radius: L.radius } : {}));
        else
            out.push(hline(f.x, f.x + f.w, f.y, L.c.rule, 1));
        out.push(bound((0, chart_1.layoutChart)(ctx, ctx.theme, slide.chart, { x: f.x + 16, y: f.y + 12, w: f.w - 32, h: f.h - 20 }), 'chart', 'chart'));
    }
    return out;
};
/** Every layout key, designed. */
exports.RICH_LAYOUTS = {
    title: cover,
    section: divider,
    bullets: bulletsLayout,
    'two-column': twoColumn,
    chart: chartLayout,
    quote: quoteLayout,
    image: imageLayout,
    'key-figures': keyFigures,
    table: tableLayout,
    comparison,
    timeline,
    agenda,
    closing,
    'big-quote': bigQuote,
    process: processLayout,
    cards,
    matrix,
    'big-number': bigNumber,
    'image-text': imageText,
    'image-full': imageFull,
    people,
    funnel,
    kpi,
};
function sourceRows(ctx, L, sources) {
    return [
        [{ text: 'Source', style: 'bold', color: L.c.text }, { text: 'Document', style: 'bold', color: L.c.text }],
        ...sources.map((s) => {
            const link = ctx.options.sourceLink?.(s);
            const ref = `${s.documentId}${s.anchor ? `#${s.anchor}` : ''}`;
            // A document's human label reads as the link; a bare reference is shown, quieter, for the record.
            const doc = s.documentLabel
                ? { text: (0, text_1.normalizeText)(s.documentLabel), style: 'regular', color: link ? inkOn(L.c.background, [L.c.accent, L.c.text]) : L.c.text }
                : { text: (0, text_1.normalizeText)(ref), style: 'italic', color: inkOn(L.c.background, [L.c.muted, L.c.text]) };
            return [{ text: (0, text_1.normalizeText)(s.title), style: 'regular', color: L.c.text }, { ...doc, ...(link ? { link } : {}) }];
        }),
    ];
}
const SOURCE_SHARES = [0.58, 0.42];
/** The dense table of a Sources slide that runs a few rows past one page: caption-sized type, tight rows. */
const DENSE_TABLE = { size: 13, padding: 5 };
/**
 * Splits the deck's sources into Sources pages: as many rows as fit the body
 * region once the table's padding has tightened to its floor, in order.
 */
function paginateSources(ctx, sources, dense = false) {
    const L = lookOf(ctx);
    const B = bodyRegion(ctx);
    const mark = ctx.findings.length;
    const pages = [];
    let page = [];
    for (const s of sources) {
        const next = [...page, s];
        const table = themedTable(ctx, L, sourceRows(ctx, L, next), SOURCE_SHARES, B, dense);
        if (page.length && table.h > B.h + 0.01) {
            pages.push(page);
            page = [s];
        }
        else
            page = next;
    }
    pages.push(page);
    ctx.findings.length = mark;
    return pages;
}
const richSources = (ctx, slide) => {
    const L = lookOf(ctx);
    const out = heading(ctx, slide);
    out.push(themedTable(ctx, L, sourceRows(ctx, L, slide.sources), SOURCE_SHARES, bodyRegion(ctx), slide.dense));
    return out;
};
exports.richSources = richSources;
//# sourceMappingURL=rich.js.map
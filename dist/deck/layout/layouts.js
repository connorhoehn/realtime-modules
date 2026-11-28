"use strict";
// The layouts, each written once: a function from a slide to elements in regions.
Object.defineProperty(exports, "__esModule", { value: true });
exports.LOGO_SIZE = exports.layoutSources = exports.NEW_LAYOUTS = exports.NEW_LAYOUT_GEOMETRY = exports.PLAIN_LAYOUTS = void 0;
exports.panel = panel;
exports.furniture = furniture;
exports.logoFrame = logoFrame;
exports.footerLine = footerLine;
exports.footerElements = footerElements;
exports.footer = footer;
const chart_1 = require("./chart");
const rules_1 = require("./rules");
const themes_1 = require("./themes");
const theme_1 = require("../theme");
const text_1 = require("./text");
const frame = (f) => ({ x: (0, text_1.r2)(f.x), y: (0, text_1.r2)(f.y), w: (0, text_1.r2)(f.w), h: (0, text_1.r2)(f.h) });
/** A panel or card: square unless the theme rounds its corners. */
function panel(ctx, f, fill, stroke = null) {
    const r = ctx.deckTheme.cornerRadius;
    return { kind: 'rect', ...frame(f), fill, stroke, ...(r > 0 ? { radius: r } : {}) };
}
function bulletSpec(ctx, items, f) {
    const body = ctx.deckTheme.typeScale.body;
    return {
        frame: f, role: 'body', font: ctx.theme.font, style: body.weight, size: body.size, color: ctx.theme.text,
        lineHeight: body.size * rules_1.RULES.bulletPitch, gap: rules_1.RULES.bulletGap,
        paragraphs: items.map((text) => ({ text, bullet: true })),
    };
}
/** Bullets in a region, or nothing when there are none. */
function bullets(ctx, region, items, f) {
    if (!items?.length)
        return [];
    return [(0, text_1.fitBody)(ctx, region, bulletSpec(ctx, items, f))];
}
/** Eyebrow, title and accent rule: the master's furniture. */
function furniture(ctx, slide, kind) {
    const { theme } = ctx;
    const elements = [];
    if (slide.eyebrow) {
        const eyebrow = (0, text_1.setText)(ctx.m, {
            frame: frame(rules_1.GEOMETRY.eyebrow), role: 'eyebrow', font: theme.font, style: 'bold', size: rules_1.RULES.eyebrowSize,
            color: theme.accent, lineHeight: rules_1.GEOMETRY.eyebrow.h, letterSpacing: rules_1.RULES.eyebrowLetterSpacing,
            paragraphs: [{ text: slide.eyebrow.toUpperCase() }],
        });
        (0, text_1.reportOverflow)(ctx, 'eyebrow', eyebrow, 'line');
        elements.push(eyebrow);
    }
    const steps = (0, themes_1.titleSteps)(ctx.deckTheme.typeScale)[kind];
    const style = (kind === 'title' ? ctx.deckTheme.typeScale.display : ctx.deckTheme.typeScale.title).weight;
    const title = (0, text_1.fitTitle)(ctx, { frame: frame(rules_1.GEOMETRY.title), role: 'title', font: theme.font, style, color: theme.text }, slide.title, steps);
    elements.push(title);
    elements.push({ kind: 'rect', ...frame({ ...rules_1.GEOMETRY.accent, h: ctx.deckTheme.ruleWeight }), fill: theme.accent, stroke: null });
    return { title, elements };
}
/** Centres a set box vertically in its region (when it fits), keeping it inside the region. */
function centreIn(box, region) {
    if (box.usedHeight >= region.h)
        return box;
    return { ...box, y: (0, text_1.r2)(region.y + (region.h - box.usedHeight) / 2), h: box.usedHeight };
}
const cover = (kind, withSubtitle) => (ctx, slide) => {
    const { elements } = furniture(ctx, slide, kind);
    let standfirstY = rules_1.GEOMETRY.body.y;
    if (withSubtitle && ctx.spec.subtitle) {
        const top = rules_1.GEOMETRY.title.y + rules_1.GEOMETRY.title.h + 0.15 * 72;
        const st = ctx.deckTheme.typeScale.subtitle;
        const sub = (0, text_1.setText)(ctx.m, {
            frame: { x: rules_1.MARGIN, y: top, w: rules_1.CONTENT_WIDTH, h: 2 * st.size * 1.2 }, role: 'subtitle', font: ctx.theme.font, style: st.weight,
            size: st.size, color: ctx.theme.muted, lineHeight: st.size * 1.2, paragraphs: [{ text: ctx.spec.subtitle }],
        });
        (0, text_1.reportOverflow)(ctx, 'subtitle', sub, 'line');
        elements.push(sub);
        standfirstY = Math.max(standfirstY, top + sub.h + 12);
    }
    elements.push(...bullets(ctx, 'standfirst', slide.bullets, { x: rules_1.MARGIN, y: standfirstY, w: rules_1.CONTENT_WIDTH, h: rules_1.RULES.standfirstHeight }));
    return elements;
};
/** The 0.152 layouts (plain furniture, no style), kept for reference; `layoutDeck` uses `RICH_LAYOUTS`. */
exports.PLAIN_LAYOUTS = {
    'key-figures': (ctx, slide) => exports.NEW_LAYOUTS['key-figures'](ctx, slide),
    table: (ctx, slide) => exports.NEW_LAYOUTS.table(ctx, slide),
    comparison: (ctx, slide) => exports.NEW_LAYOUTS.comparison(ctx, slide),
    timeline: (ctx, slide) => exports.NEW_LAYOUTS.timeline(ctx, slide),
    agenda: (ctx, slide) => exports.NEW_LAYOUTS.agenda(ctx, slide),
    closing: (ctx, slide) => exports.NEW_LAYOUTS.closing(ctx, slide),
    title: cover('title', true),
    section: cover('section', false),
    bullets(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        return [...elements, ...bullets(ctx, 'body', slide.bullets, frame(rules_1.GEOMETRY.body))];
    },
    'two-column'(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const w = (rules_1.CONTENT_WIDTH - rules_1.RULES.columnGap) / 2;
        const [left, right] = slide.columns ?? [[], []];
        return [
            ...elements,
            ...bullets(ctx, 'left column', left, { ...rules_1.GEOMETRY.body, w }),
            ...bullets(ctx, 'right column', right, { ...rules_1.GEOMETRY.body, x: rules_1.MARGIN + w + rules_1.RULES.columnGap, w }),
        ];
    },
    chart(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const cap = slide.bullets?.length ? rules_1.RULES.chartCaptionHeight : 0;
        const body = rules_1.GEOMETRY.body;
        if (slide.chart)
            elements.push((0, chart_1.layoutChart)(ctx, ctx.theme, slide.chart, { ...body, h: body.h - cap }));
        if (cap)
            elements.push(...bullets(ctx, 'chart caption', slide.bullets, { ...body, y: body.y + body.h - cap + 8, h: cap - 8 }));
        return elements;
    },
    quote(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const body = rules_1.GEOMETRY.body;
        const inset = rules_1.RULES.panelInset;
        elements.push(panel(ctx, body, ctx.theme.panel));
        if (slide.quote) {
            const region = { x: body.x + inset, y: body.y + inset, w: body.w - 2 * inset, h: body.h - 1.4 * 72 };
            const quote = (0, text_1.setText)(ctx.m, {
                frame: region, role: 'quote', font: ctx.theme.font, style: 'italic', size: rules_1.RULES.quoteSize, color: ctx.theme.text,
                lineHeight: rules_1.RULES.quoteSize * rules_1.RULES.quotePitch, paragraphs: [{ text: `“${(0, text_1.normalizeText)(slide.quote.text)}”` }],
            });
            (0, text_1.reportOverflow)(ctx, 'quote', quote, 'line');
            elements.push(centreIn(quote, region));
            const by = (0, text_1.setText)(ctx.m, {
                frame: { x: region.x, y: body.y + body.h - 0.85 * 72, w: region.w, h: 0.4 * 72 }, role: 'attribution', font: ctx.theme.font,
                size: rules_1.RULES.attributionSize, color: ctx.theme.muted, lineHeight: 0.4 * 72, paragraphs: [{ text: `— ${slide.quote.by}` }],
            });
            (0, text_1.reportOverflow)(ctx, 'attribution', by, 'line');
            elements.push(by);
        }
        return elements;
    },
    image(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const body = rules_1.GEOMETRY.body;
        const inset = rules_1.RULES.panelInset;
        elements.push(panel(ctx, body, ctx.theme.panel, { color: ctx.theme.muted, width: 1, dash: true }));
        if (slide.image) {
            elements.push({ kind: 'image', ...frame(body), assetId: null, alt: (0, text_1.normalizeText)(slide.image.alt), fit: 'contain' });
            const region = { x: body.x + inset, y: body.y + inset, w: body.w - 2 * inset, h: body.h - 2 * inset };
            const alt = (0, text_1.setText)(ctx.m, {
                frame: region, role: 'caption', font: ctx.theme.font, style: ctx.deckTheme.typeScale.caption.weight, size: ctx.deckTheme.typeScale.caption.size, color: ctx.theme.muted,
                lineHeight: ctx.deckTheme.typeScale.caption.size * 1.5, align: 'center', paragraphs: [{ text: slide.image.alt }],
            });
            (0, text_1.reportOverflow)(ctx, 'image caption', alt, 'line');
            elements.push(centreIn(alt, region));
        }
        return elements;
    },
};
/** Sets text and reports it when it runs past its box. */
function boxed(ctx, region, spec, noun = 'line') {
    const box = (0, text_1.setText)(ctx.m, spec);
    (0, text_1.reportOverflow)(ctx, region, box, noun);
    return box;
}
/** Inner geometry of the new layouts, in points, shared with `slideCapacity`. */
exports.NEW_LAYOUT_GEOMETRY = {
    figureGap: 24,
    figureTop: 18,
    figureLabelLines: 3,
    labelPitch: 1.3,
    comparisonHeadPitch: 1.3,
    comparisonHeadGap: 14,
    verdictLines: 2,
    verdictGap: 20,
    timelineDotRadius: 7,
    timelineGap: 16,
    timelineLabelLines: 3,
    agendaRow: 52,
    agendaMarker: 15,
    agendaTextX: 48,
    closingLineLines: 2,
    closingGap: 24,
};
const G = exports.NEW_LAYOUT_GEOMETRY;
/** Column split for a table: each column's share follows its widest cell, at least 80 pt. */
function tableShares(ctx, rows) {
    const fs = rules_1.RULES.tableFontSize;
    const widths = rows[0].map((_h, j) => Math.max(80, ...rows.map((r, i) => ctx.m.width(ctx.theme.font.embedded, i === 0 ? 'bold' : 'regular', r[j] ?? '', fs) + 2 * rules_1.RULES.tablePadding)));
    const total = widths.reduce((a, b) => a + b, 0);
    return widths.map((w) => w / total);
}
exports.NEW_LAYOUTS = {
    'key-figures'(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const figures = slide.figures ?? [];
        const body = rules_1.GEOMETRY.body;
        const { display, body: bodyType, caption } = ctx.deckTheme.typeScale;
        const n = Math.max(1, figures.length);
        const w = (body.w - G.figureGap * (n - 1)) / n;
        const valueH = display.size * 1.15;
        const pitch = bodyType.size * G.labelPitch;
        // The block (rule, value, label, delta) sits centred in the body region.
        const blockH = G.figureTop + valueH + 8 + pitch * G.figureLabelLines + 8 + caption.size * 1.4;
        const top = body.y + Math.max(0, (body.h - blockH) / 2);
        figures.forEach((f, i) => {
            const x = body.x + i * (w + G.figureGap);
            let y = top + G.figureTop;
            // A hairline over each figure instead of a filled card: every text then sits on the background.
            const ruleY = (0, text_1.r2)(top);
            elements.push({ kind: 'line', x1: (0, text_1.r2)(x), y1: ruleY, x2: (0, text_1.r2)(x + w), y2: ruleY, color: ctx.theme.grid, width: 1.5 });
            elements.push(boxed(ctx, `figure ${i + 1} value`, {
                frame: { x, y, w, h: valueH }, role: 'title', font: ctx.theme.font, style: display.weight, size: display.size,
                color: ctx.theme.accent, lineHeight: valueH, paragraphs: [{ text: f.value }],
            }));
            y += valueH + 8;
            elements.push(boxed(ctx, `figure ${i + 1} label`, {
                frame: { x, y, w, h: pitch * G.figureLabelLines }, role: 'body', font: ctx.theme.font, style: bodyType.weight, size: bodyType.size,
                color: ctx.theme.text, lineHeight: pitch, paragraphs: [{ text: f.label }],
            }));
            y += pitch * G.figureLabelLines + 8;
            if (f.delta) {
                elements.push(boxed(ctx, `figure ${i + 1} delta`, {
                    frame: { x, y, w, h: caption.size * 1.4 }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
                    color: ctx.theme.muted, lineHeight: caption.size * 1.4, paragraphs: [{ text: f.delta }],
                }));
            }
        });
        return elements;
    },
    table(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        if (!slide.table)
            return elements;
        const { theme } = ctx;
        const grid = [slide.table.header, ...slide.table.rows];
        const rows = grid.map((r, i) => r.map((text) => ({ text, style: i === 0 ? 'bold' : 'regular', color: theme.text })));
        elements.push((0, chart_1.layoutTable)(ctx, theme, rows, tableShares(ctx, grid), frame(rules_1.GEOMETRY.body), theme.panel));
        return elements;
    },
    comparison(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const c = slide.comparison;
        if (!c)
            return elements;
        const body = rules_1.GEOMETRY.body;
        const { body: bodyType } = ctx.deckTheme.typeScale;
        const verdictH = c.verdict ? bodyType.size * rules_1.RULES.bulletPitch * G.verdictLines : 0;
        const bottom = body.y + body.h - (c.verdict ? verdictH + G.verdictGap : 0);
        const w = (rules_1.CONTENT_WIDTH - rules_1.RULES.columnGap) / 2;
        const headH = bodyType.size * G.comparisonHeadPitch;
        [[c.left, 'left'], [c.right, 'right']].forEach(([side, name], i) => {
            const x = rules_1.MARGIN + i * (w + rules_1.RULES.columnGap);
            elements.push(boxed(ctx, `${name} heading`, {
                frame: { x, y: body.y, w, h: headH }, role: 'subtitle', font: ctx.theme.font, style: 'bold', size: bodyType.size,
                color: ctx.theme.text, lineHeight: headH, paragraphs: [{ text: side.title }],
            }));
            const ruleY = (0, text_1.r2)(body.y + headH + 4);
            elements.push({ kind: 'line', x1: (0, text_1.r2)(x), y1: ruleY, x2: (0, text_1.r2)(x + w), y2: ruleY, color: ctx.theme.accent, width: 1.5 });
            const top = body.y + headH + G.comparisonHeadGap;
            elements.push(...bullets(ctx, `${name} points`, side.points, { x, y: top, w, h: bottom - top }));
        });
        if (c.verdict) {
            const y = body.y + body.h - verdictH;
            elements.push({ kind: 'line', x1: (0, text_1.r2)(rules_1.MARGIN), y1: (0, text_1.r2)(y - G.verdictGap / 2), x2: (0, text_1.r2)(rules_1.MARGIN + rules_1.CONTENT_WIDTH), y2: (0, text_1.r2)(y - G.verdictGap / 2), color: ctx.theme.grid, width: 1 });
            elements.push(boxed(ctx, 'verdict', {
                frame: { x: rules_1.MARGIN, y, w: rules_1.CONTENT_WIDTH, h: verdictH }, role: 'body', font: ctx.theme.font, style: 'bold', size: bodyType.size,
                color: ctx.theme.text, lineHeight: bodyType.size * rules_1.RULES.bulletPitch, paragraphs: [{ text: c.verdict }],
            }));
        }
        return elements;
    },
    timeline(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const steps = slide.timeline ?? [];
        if (!steps.length)
            return elements;
        const body = rules_1.GEOMETRY.body;
        const { body: bodyType, caption } = ctx.deckTheme.typeScale;
        const slot = body.w / steps.length;
        const dateH = caption.size * 1.3;
        const lineY = body.y + 8 + dateH + G.timelineGap;
        const xs = steps.map((_s, i) => body.x + slot * (i + 0.5));
        elements.push({ kind: 'line', x1: (0, text_1.r2)(xs[0]), y1: (0, text_1.r2)(lineY), x2: (0, text_1.r2)(xs.at(-1)), y2: (0, text_1.r2)(lineY), color: ctx.theme.grid, width: 2 });
        const labelPitch = bodyType.size * 1.25;
        const labelTop = lineY + G.timelineDotRadius + G.timelineGap;
        const labels = steps.map((s, i) => boxed(ctx, `step ${i + 1} label`, {
            frame: { x: body.x + slot * i + 8, y: labelTop, w: slot - 16, h: labelPitch * G.timelineLabelLines }, role: 'body', font: ctx.theme.font, style: 'bold', size: bodyType.size,
            color: ctx.theme.text, lineHeight: labelPitch, align: 'center', paragraphs: [{ text: s.label }],
        }));
        // Details start under the tallest label (within its box), so they line up across steps.
        const detailTop = labelTop + Math.min(Math.max(...labels.map((l) => l.usedHeight)), labelPitch * G.timelineLabelLines) + 8;
        steps.forEach((s, i) => {
            const x = body.x + slot * i + 8;
            const w = slot - 16;
            elements.push({ kind: 'circle', cx: (0, text_1.r2)(xs[i]), cy: (0, text_1.r2)(lineY), r: G.timelineDotRadius, fill: ctx.theme.accent });
            elements.push(boxed(ctx, `step ${i + 1} date`, {
                frame: { x, y: body.y + 8, w, h: dateH }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
                color: ctx.theme.accent, lineHeight: dateH, align: 'center', paragraphs: [{ text: s.date }],
            }));
            elements.push({ ...labels[i], h: (0, text_1.r2)(detailTop - 8 - labelTop) });
            if (s.detail) {
                elements.push(boxed(ctx, `step ${i + 1} detail`, {
                    frame: { x, y: detailTop, w, h: body.y + body.h - detailTop }, role: 'caption', font: ctx.theme.font, style: caption.weight, size: caption.size,
                    color: ctx.theme.muted, lineHeight: caption.size * 1.35, align: 'center', paragraphs: [{ text: s.detail }],
                }));
            }
        });
        return elements;
    },
    agenda(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const a = slide.agenda;
        if (!a)
            return elements;
        const body = rules_1.GEOMETRY.body;
        const { body: bodyType, caption } = ctx.deckTheme.typeScale;
        const pitch = bodyType.size * rules_1.RULES.bulletPitch;
        const r = G.agendaMarker;
        a.items.forEach((item, i) => {
            const rowY = body.y + 8 + i * G.agendaRow;
            const cy = rowY + G.agendaRow / 2;
            const current = a.current === i;
            elements.push({ kind: 'circle', cx: (0, text_1.r2)(body.x + r), cy: (0, text_1.r2)(cy), r, fill: current ? ctx.theme.accent : ctx.theme.panel });
            elements.push(boxed(ctx, `item ${i + 1} number`, {
                frame: { x: body.x, y: cy - r, w: 2 * r, h: 2 * r }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
                color: current ? ctx.deckTheme.colors.accentInk : ctx.theme.text, lineHeight: 2 * r, align: 'center', paragraphs: [{ text: String(i + 1) }],
            }));
            const top = cy - pitch / 2;
            elements.push(boxed(ctx, `item ${i + 1}`, {
                frame: { x: body.x + G.agendaTextX, y: top, w: body.w - G.agendaTextX, h: rowY + G.agendaRow - top }, role: 'body', font: ctx.theme.font,
                style: current ? 'bold' : bodyType.weight, size: bodyType.size, color: ctx.theme.text, lineHeight: pitch, paragraphs: [{ text: item }],
            }));
        });
        return elements;
    },
    closing(ctx, slide) {
        const { elements } = furniture(ctx, slide, 'content');
        const c = slide.closing;
        if (!c)
            return elements;
        const body = rules_1.GEOMETRY.body;
        const { title, caption } = ctx.deckTheme.typeScale;
        const linePitch = title.size * 1.2;
        const line = boxed(ctx, 'closing line', {
            frame: { x: body.x, y: body.y, w: body.w, h: linePitch * G.closingLineLines }, role: 'subtitle', font: ctx.theme.font, style: 'regular',
            size: title.size, color: ctx.theme.text, lineHeight: linePitch, paragraphs: [{ text: c.line }],
        });
        elements.push(line);
        const contactH = caption.size * 1.4;
        const contactY = body.y + body.h - contactH;
        if (c.nextSteps?.length) {
            const headY = body.y + linePitch * G.closingLineLines + G.closingGap;
            const headH = caption.size * 1.4;
            elements.push(boxed(ctx, 'next steps heading', {
                frame: { x: body.x, y: headY, w: body.w, h: headH }, role: 'caption', font: ctx.theme.font, style: 'bold', size: caption.size,
                color: ctx.theme.accent, lineHeight: headH, paragraphs: [{ text: 'Next steps' }],
            }));
            const top = headY + headH + 6;
            elements.push(...bullets(ctx, 'next steps', c.nextSteps, { x: body.x, y: top, w: body.w, h: (c.contact ? contactY - 12 : body.y + body.h) - top }));
        }
        if (c.contact) {
            elements.push(boxed(ctx, 'contact', {
                frame: { x: body.x, y: contactY, w: body.w, h: contactH }, role: 'caption', font: ctx.theme.font, style: caption.weight, size: caption.size,
                color: ctx.theme.muted, lineHeight: contactH, paragraphs: [{ text: c.contact }],
            }));
        }
        return elements;
    },
};
/** The Sources slide: the deck saying, on the record, what it stands on. */
const layoutSources = (ctx, slide) => {
    const { elements } = furniture(ctx, slide, 'content');
    const { theme } = ctx;
    const rows = [
        [{ text: 'Source', style: 'bold', color: theme.text }, { text: 'Document', style: 'bold', color: theme.text }],
        ...slide.sources.map((s) => {
            const link = ctx.options.sourceLink?.(s);
            return [
                { text: (0, text_1.normalizeText)(s.title), style: 'regular', color: theme.text },
                { text: (0, text_1.normalizeText)(`${s.documentId}${s.anchor ? `#${s.anchor}` : ''}`), style: 'regular', color: theme.accent, ...(link ? { link } : {}) },
            ];
        }),
    ];
    elements.push((0, chart_1.layoutTable)(ctx, theme, rows, [0.62, 0.38], frame(rules_1.GEOMETRY.body), theme.panel));
    return elements;
};
exports.layoutSources = layoutSources;
/** The logo frame for a placement: a small box above the eyebrow, or at one end of the footer row. */
exports.LOGO_SIZE = { w: 88, h: rules_1.GEOMETRY.footer.h };
function logoFrame(placement) {
    const top = (rules_1.GEOMETRY.eyebrow.y - exports.LOGO_SIZE.h) / 2;
    const left = rules_1.MARGIN;
    const right = rules_1.MARGIN + rules_1.CONTENT_WIDTH - exports.LOGO_SIZE.w;
    switch (placement) {
        case 'top-left': return frame({ x: left, y: top, ...exports.LOGO_SIZE });
        case 'top-right': return frame({ x: right, y: top, ...exports.LOGO_SIZE });
        case 'footer-left': return frame({ x: left, y: rules_1.GEOMETRY.footer.y, ...exports.LOGO_SIZE });
        case 'footer-right': return frame({ x: right, y: rules_1.GEOMETRY.footer.y, ...exports.LOGO_SIZE });
    }
}
/** The footer text a theme asks for: title, page numbers, both or neither (undefined). */
function footerLine(theme, deckTitle, position, total) {
    const { deckTitle: withTitle, pageNumbers } = theme.footer;
    if (withTitle && pageNumbers)
        return (0, theme_1.footerText)(deckTitle, position, total);
    if (withTitle)
        return deckTitle;
    if (pageNumbers)
        return `${position} / ${total}`;
    return undefined;
}
/** The logo (when the theme has one) and the footer, which is always last when present. */
function footerElements(ctx, text) {
    const out = [];
    const logo = ctx.deckTheme.logo;
    let region = ctx.footerFrame ? { ...rules_1.GEOMETRY.footer, ...ctx.footerFrame } : rules_1.GEOMETRY.footer;
    if (logo) {
        const f = logoFrame(logo.placement);
        out.push({ kind: 'image', ...f, assetId: logo.assetId, alt: `${ctx.deckTheme.name} logo`, fit: 'contain' });
        const gap = 12;
        if (logo.placement === 'footer-left')
            region = { ...region, x: region.x + exports.LOGO_SIZE.w + gap, w: region.w - exports.LOGO_SIZE.w - gap };
        if (logo.placement === 'footer-right')
            region = { ...region, w: region.w - exports.LOGO_SIZE.w - gap };
    }
    if (text !== undefined)
        out.push(footer(ctx, text, region));
    return out;
}
/** The footer every slide carries. */
function footer(ctx, text, region = rules_1.GEOMETRY.footer) {
    const box = (0, text_1.setText)(ctx.m, {
        frame: frame(region), role: 'footer', font: ctx.theme.font, size: rules_1.RULES.footerSize, color: ctx.footerColor ?? ctx.theme.muted,
        lineHeight: rules_1.GEOMETRY.footer.h, paragraphs: [{ text }],
    });
    (0, text_1.reportOverflow)(ctx, 'footer', box, 'line');
    return box;
}
//# sourceMappingURL=layouts.js.map
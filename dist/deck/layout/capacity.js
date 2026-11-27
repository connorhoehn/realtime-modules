"use strict";
// What fits on a slide, computed from the same geometry, rules and theme the
// layouts use. Advisory: a host tells a model the real capacity before it
// drafts, so drafts rarely trip the layout's overflow findings. The stored-deck
// caps in DeckSpec stay as they are (8 bullets of 200 characters validate, but
// do not fit); layoutDeck's findings remain the measured truth.
Object.defineProperty(exports, "__esModule", { value: true });
exports.CAPACITY_SAMPLE = void 0;
exports.slideCapacity = slideCapacity;
const layouts_1 = require("./layouts");
const metrics_1 = require("./metrics");
const rules_1 = require("./rules");
/** Ordinary English prose; its mean advance width per character stands in for "a character". */
exports.CAPACITY_SAMPLE = 'The review found that onboarding time for new teams fell after the platform consolidated its build pipelines, while incident volume stayed flat.';
/**
 * What fits in each text region of a layout under `theme`, for the worst case
 * the layout allows (four figures, six timeline steps, a comparison with a
 * verdict, a chart with a caption). `fonts` must cover the theme's embedded family.
 */
function slideCapacity(layout, theme, fonts) {
    const m = new metrics_1.Measurer(fonts);
    const family = theme.font.embedded;
    const { body: bodyType, caption, display, title } = theme.typeScale;
    const perChar = (size, style) => m.width(family, style, exports.CAPACITY_SAMPLE, size) / exports.CAPACITY_SAMPLE.length;
    const region = (name, w, h, size, pitch, o = {}) => {
        const lines = Math.max(0, Math.floor(h / pitch + 1e-9));
        const out = {
            region: name, width: round(w), height: round(h), size, lineHeight: round(pitch), lines,
            charsPerLine: Math.max(0, Math.floor((w - (o.indent ?? 0)) / perChar(size, o.style ?? 'regular'))),
        };
        if (o.gap !== undefined)
            out.items = Math.max(0, Math.floor((h + o.gap) / (pitch + o.gap) + 1e-9));
        return out;
    };
    const bulletPitch = bodyType.size * rules_1.RULES.bulletPitch;
    const list = (name, w, h) => region(name, w, h, bodyType.size, bulletPitch, { style: bodyType.weight, indent: rules_1.RULES.bulletIndent, gap: rules_1.RULES.bulletGap });
    const body = rules_1.GEOMETRY.body;
    const half = (rules_1.CONTENT_WIDTH - rules_1.RULES.columnGap) / 2;
    const regions = [];
    switch (layout) {
        case 'title':
        case 'section':
            regions.push(list('standfirst', rules_1.CONTENT_WIDTH, rules_1.RULES.standfirstHeight));
            break;
        case 'bullets':
            regions.push(list('body', body.w, body.h));
            break;
        case 'two-column':
            regions.push(list('left column', half, body.h), list('right column', half, body.h));
            break;
        case 'chart':
            regions.push(list('chart caption', body.w, rules_1.RULES.chartCaptionHeight - 8));
            break;
        case 'quote': {
            const inset = rules_1.RULES.panelInset;
            regions.push(region('quote', body.w - 2 * inset, body.h - 1.4 * 72, rules_1.RULES.quoteSize, rules_1.RULES.quoteSize * rules_1.RULES.quotePitch));
            break;
        }
        case 'image': {
            const inset = rules_1.RULES.panelInset;
            regions.push(region('image caption', body.w - 2 * inset, body.h - 2 * inset, caption.size, caption.size * 1.5, { style: caption.weight }));
            break;
        }
        case 'key-figures': {
            const w = (body.w - layouts_1.NEW_LAYOUT_GEOMETRY.figureGap * 3) / 4;
            const pitch = bodyType.size * layouts_1.NEW_LAYOUT_GEOMETRY.labelPitch;
            regions.push(region('figure n value', w, display.size * 1.15, display.size, display.size * 1.15, { style: display.weight }), region('figure n label', w, pitch * layouts_1.NEW_LAYOUT_GEOMETRY.figureLabelLines, bodyType.size, pitch, { style: bodyType.weight }), region('figure n delta', w, caption.size * 1.4, caption.size, caption.size * 1.4, { style: 'bold' }));
            break;
        }
        case 'table': {
            const fs = rules_1.RULES.tableFontSize;
            const rowH = fs * rules_1.RULES.tablePitch + 2 * rules_1.RULES.tablePadding;
            const cell = region('table', body.w / 5 - 2 * rules_1.RULES.tablePadding, body.h, fs, fs * rules_1.RULES.tablePitch);
            // Rows of one-line cells, header included.
            regions.push({ ...cell, lines: Math.floor(body.h / rowH + 1e-9), items: Math.floor(body.h / rowH + 1e-9) - 1 });
            break;
        }
        case 'comparison': {
            const verdictH = bulletPitch * layouts_1.NEW_LAYOUT_GEOMETRY.verdictLines;
            const top = bodyType.size * layouts_1.NEW_LAYOUT_GEOMETRY.comparisonHeadPitch + layouts_1.NEW_LAYOUT_GEOMETRY.comparisonHeadGap;
            const h = body.h - verdictH - layouts_1.NEW_LAYOUT_GEOMETRY.verdictGap - top;
            regions.push(region('left heading', half, bodyType.size * layouts_1.NEW_LAYOUT_GEOMETRY.comparisonHeadPitch, bodyType.size, bodyType.size * layouts_1.NEW_LAYOUT_GEOMETRY.comparisonHeadPitch, { style: 'bold' }), list('left points', half, h), list('right points', half, h), region('verdict', rules_1.CONTENT_WIDTH, verdictH, bodyType.size, bulletPitch, { style: 'bold' }));
            break;
        }
        case 'timeline': {
            const w = body.w / 6 - 16;
            const labelPitch = bodyType.size * 1.25;
            const lineY = body.y + 8 + caption.size * 1.3 + layouts_1.NEW_LAYOUT_GEOMETRY.timelineGap;
            const labelTop = lineY + layouts_1.NEW_LAYOUT_GEOMETRY.timelineDotRadius + layouts_1.NEW_LAYOUT_GEOMETRY.timelineGap;
            regions.push(region('step n date', w, caption.size * 1.3, caption.size, caption.size * 1.3, { style: 'bold' }), region('step n label', w, labelPitch * layouts_1.NEW_LAYOUT_GEOMETRY.timelineLabelLines, bodyType.size, labelPitch, { style: 'bold' }), 
            // Under a label of the most lines it may take.
            region('step n detail', w, body.y + body.h - (labelTop + labelPitch * layouts_1.NEW_LAYOUT_GEOMETRY.timelineLabelLines + 8), caption.size, caption.size * 1.35, { style: caption.weight }));
            break;
        }
        case 'agenda':
            regions.push({ ...region('item n', body.w - layouts_1.NEW_LAYOUT_GEOMETRY.agendaTextX, layouts_1.NEW_LAYOUT_GEOMETRY.agendaRow - (layouts_1.NEW_LAYOUT_GEOMETRY.agendaRow - bulletPitch) / 2, bodyType.size, bulletPitch, { style: 'bold' }), items: Math.min(6, Math.floor((body.h - 8) / layouts_1.NEW_LAYOUT_GEOMETRY.agendaRow)) });
            break;
        case 'closing': {
            const linePitch = title.size * 1.2;
            const headY = body.y + linePitch * layouts_1.NEW_LAYOUT_GEOMETRY.closingLineLines + layouts_1.NEW_LAYOUT_GEOMETRY.closingGap;
            const contactY = body.y + body.h - caption.size * 1.4;
            const top = headY + caption.size * 1.4 + 6;
            regions.push(region('closing line', body.w, linePitch * layouts_1.NEW_LAYOUT_GEOMETRY.closingLineLines, title.size, linePitch), list('next steps', body.w, contactY - 12 - top), region('contact', body.w, caption.size * 1.4, caption.size, caption.size * 1.4, { style: caption.weight }));
            break;
        }
    }
    return { layout, regions };
}
const round = (v) => Math.round(v * 100) / 100;
//# sourceMappingURL=capacity.js.map
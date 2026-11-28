#!/usr/bin/env node
// Renders every deck layout in every style variant to PNG, with believable
// content (an operations programme), and audits each scene: layout findings,
// and WCAG contrast of every text element against the fill beneath it.
//
//   npm run build && node scripts/deck-gallery.mjs <out-dir> [theme...]
//
// Writes <out-dir>/<theme>-<style>/<nn>-<layout>.png, a deck .pptx and .pdf per
// variant, and <out-dir>/audit.json. Exit code 1 when a contrast check fails.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const layout = require('../dist/deck/layout/index.js');
const { loadBundledFonts } = require('../dist/deck/fonts.js');
const { paintPng } = require('../dist/deck/paint-png.js');
const { paintPptx } = require('../dist/deck/paint-pptx.js');
const { paintPdf } = require('../dist/deck/paint-pdf.js');
const { validateDeckSpec } = require('../dist/deck/DeckSpec.js');

const out = process.argv[2] ?? 'deck-gallery';
const themes = process.argv.slice(3).length ? process.argv.slice(3) : ['product', 'engineering', 'tokens'];
const src = (title, anchor) => [{ documentId: 'ops-review-q3', title, ...(anchor ? { anchor } : {}) }];

export const GALLERY_DECK = {
  title: 'Fulfilment Network Programme',
  subtitle: 'Q3 operating review for the regional distribution network',
  slides: [
    { id: 'cover', layout: 'title', eyebrow: 'Operations review · Q3', title: [{ text: 'Fewer touches, ' }, { text: 'faster shelves', emphasis: 'gradient' }], bullets: ['Where the network stands after two quarters of the programme, and what we need to finish it.'], sources: src('Q3 operating review') },
    { id: 'agenda', layout: 'agenda', title: 'What we will cover', agenda: { items: ['Where the network stands today', 'What the pilot sites proved', 'The cost of the backlog', 'Rollout plan for the remaining sites', 'Risks and how we contain them', 'Decisions we need from this group'], current: 1 }, sources: src('Q3 operating review') },
    { id: 'divider', layout: 'section', eyebrow: 'Part two', title: [{ text: 'What the pilot sites ' }, { text: 'proved', emphasis: 'outline' }], bullets: ['Three warehouses, twelve weeks, one new pick-and-pack flow.'], sources: src('Pilot close-out report') },
    { id: 'figures', layout: 'key-figures', eyebrow: 'Pilot results', title: 'The pilots beat every target we set', figures: [
      { value: '94%', label: 'Orders shipped same day', delta: '+11 pts', context: 'Up from 83% before the pilot', icon: 'truck' },
      { value: '3.2h', label: 'Dock-to-shelf time', delta: '−41%', context: 'Median across the three sites', icon: 'timer' },
      { value: '$1.4M', label: 'Annualised labour saving', context: 'At current volumes, before overtime', icon: 'dollar-sign' },
    ], sources: src('Pilot close-out report', 'results') },
    { id: 'bignum', layout: 'big-number', eyebrow: 'The backlog', title: 'Every day of backlog costs us a customer', figures: [{ value: '18,400', label: 'Orders waiting more than 48 hours', context: 'Peak on 14 August', delta: '3× the spring level' }], bullets: ['Late orders drive two thirds of our support contacts.', 'Churn among accounts with a late order is double the base rate.', 'Clearing it needs the new flow in the two largest sites first.'], sources: src('Customer operations dashboard') },
    { id: 'chart', layout: 'chart', eyebrow: 'Throughput', title: 'Pilot sites pulled ahead within six weeks', chart: { kind: 'line', labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10', 'W11', 'W12'], series: [{ name: 'Pilot sites', values: [410, 430, 470, 520, 580, 640, 660, 690, 700, 720, 735, 750] }, { name: 'Other sites', values: [400, 405, 410, 400, 415, 420, 418, 425, 430, 428, 432, 436] }] }, bullets: ['Pilot sites now pick 72% more orders per shift than the rest of the network.', 'The gap opened once slotting was re-run in week four.', 'No drop in pick accuracy (99.6%).'], sources: src('Warehouse management system export') },
    { id: 'table', layout: 'table', eyebrow: 'Site readiness', title: 'Readiness of the remaining sites', table: { header: ['Site', 'Volume / day', 'Readiness', 'Go-live'], rows: [['Leeds', '12,800', 'Ready', 'October'], ['Bristol', '9,600', 'Racking works', 'November'], ['Glasgow', '7,200', 'Ready', 'November'], ['Coventry', '15,100', 'Staffing gap', 'January'], ['Belfast', '4,300', 'Ready', 'January'], ['Swindon', '6,900', 'Systems cutover', 'February']] }, sources: src('Site readiness tracker') },
    { id: 'comparison', layout: 'comparison', eyebrow: 'Rollout options', title: 'Phased or big-bang rollout', comparison: { left: { title: 'Phased, two sites a month', icon: 'layers', points: ['Each site learns from the one before', 'Training team stays at its current size', 'Finishes in February'] }, right: { title: 'All six sites in October', icon: 'zap', points: ['Backlog clears six weeks sooner', 'Needs 40 temporary trainers', 'One bad cutover hits every region at once'] }, verdict: 'Phased: the backlog still clears before peak, and a failed cutover stays local.' }, sources: src('Rollout options paper') },
    { id: 'timeline', layout: 'timeline', eyebrow: 'Plan', title: 'Rollout plan to February', timeline: [{ date: 'Oct', label: 'Leeds goes live', detail: 'Largest ready site; clears 40% of the backlog' }, { date: 'Nov', label: 'Bristol and Glasgow', detail: 'Racking works finish in the first week' }, { date: 'Dec', label: 'Peak freeze', detail: 'No cutovers from 1 to 31 December' }, { date: 'Jan', label: 'Coventry and Belfast', detail: 'Coventry needs 22 hires by mid-December' }, { date: 'Feb', label: 'Swindon closes the programme', detail: 'Systems cutover rehearsed in January' }], sources: src('Programme plan') },
    { id: 'process', layout: 'process', eyebrow: 'The new flow', title: 'How an order moves through a converted site', items: [{ title: 'Slot', text: 'Fast movers re-slotted weekly next to pack benches.', icon: 'boxes' }, { title: 'Pick', text: 'Zone picking in waves of 40 orders, batched by carrier.', icon: 'search' }, { title: 'Pack', text: 'Right-size cartons chosen by the system, not the packer.', icon: 'package' }, { title: 'Ship', text: 'Carrier cut-offs moved 90 minutes later in the day.', icon: 'truck' }], sources: src('Process design pack') },
    { id: 'cards', layout: 'cards', eyebrow: 'Why it worked', title: 'Three changes did most of the work', items: [{ title: 'Weekly re-slotting', text: 'Walking distance per pick fell by a third once fast movers sat beside the pack benches.', icon: 'map-pin' }, { title: 'Wave picking', text: 'Batching by carrier removed the end-of-day scramble for the last collection.', icon: 'workflow' }, { title: 'System-chosen cartons', text: 'Fewer void-fill decisions, and 9% less spend on packaging.', icon: 'package' }], sources: src('Pilot close-out report', 'drivers') },
    { id: 'matrix', layout: 'matrix', eyebrow: 'Risks', title: 'Where the rollout risks sit', matrix: { x: ['Less likely', 'More likely'], y: ['Lower impact', 'Higher impact'], quadrants: [{ title: 'Systems outage at cutover', text: 'Rehearsed rollback; cutovers only on Sundays.', icon: 'cpu' }, { title: 'Coventry staffing gap', text: '22 hires needed; agency cover agreed as a fallback.', icon: 'users' }, { title: 'Carrier capacity in peak', text: 'Second carrier contracted for December.', icon: 'truck' }, { title: 'Racking works overrun', text: 'Bristol contractor reports weekly; two weeks of float.', icon: 'wrench' }] }, sources: src('Risk register') },
    { id: 'funnel', layout: 'funnel', eyebrow: 'Where orders wait', title: 'Most of the delay sits before picking', funnel: [{ label: 'Orders received', value: '61,200', detail: 'Daily average, August' }, { label: 'Released to the floor', value: '52,900', detail: '8,300 held for stock checks' }, { label: 'Picked same day', value: '44,100' }, { label: 'Shipped same day', value: '42,800', detail: 'Carrier cut-off missed for 1,300' }], sources: src('Order flow analysis') },
    { id: 'kpi', layout: 'kpi', eyebrow: 'Network health', title: 'Network health this week', figures: [{ value: '87%', label: 'Same-day ship', delta: '+2 pts' }, { value: '99.6%', label: 'Pick accuracy', context: 'flat' }, { value: '18.4k', label: 'Backlog', delta: '−6%' }, { value: '4.1', label: 'Lost-time injuries', context: 'per 1M hours' }], chart: { kind: 'bar', labels: ['Leeds', 'Bristol', 'Glasgow', 'Coventry', 'Belfast', 'Swindon'], series: [{ name: 'Backlog (k orders)', values: [5.2, 3.9, 2.1, 4.8, 0.9, 1.5] }] }, sources: src('Weekly network report') },
    { id: 'people', layout: 'people', eyebrow: 'Who is accountable', title: 'The rollout team', people: [{ name: 'Priya Raman', role: 'Programme director', detail: 'Owns the plan and the budget' }, { name: 'Tom Okafor', role: 'Head of site operations', detail: 'Signs off each go-live' }, { name: 'Elena Vasquez', role: 'Systems lead', detail: 'Runs every cutover rehearsal' }, { name: 'Marcus Lee', role: 'People and training', detail: 'Hiring and floor training' }], sources: src('Programme charter') },
    { id: 'quote', layout: 'big-quote', eyebrow: 'From the floor', title: 'Site manager, Leeds', quote: { text: 'For the first time in three years we finished peak week without a single missed collection.', by: 'Site manager, Leeds pilot' }, sources: src('Pilot interviews') },
    { id: 'pullquote', layout: 'quote', eyebrow: 'Customer view', title: 'What our largest account told us', quote: { text: 'Same-day dispatch is the reason we moved our spring range to you.', by: 'Head of supply chain, a national retailer' }, sources: src('Account review notes') },
    { id: 'imagetext', layout: 'image-text', eyebrow: 'On site', title: 'The pack bench, redesigned', image: { alt: 'A redesigned pack bench with cartons sorted by size', side: 'left' }, bullets: ['Cartons sit in size order at arm’s reach.', 'Scales and printers moved into one station.', 'Packers walk 30% less per shift.'], sources: src('Site photo log') },
    { id: 'imagefull', layout: 'image-full', eyebrow: 'Leeds, week twelve', title: 'One flow, every site, by February', image: { alt: 'The Leeds warehouse floor at the start of a shift' }, bullets: ['Converted sites ship more, with the same people.'], sources: src('Site photo log') },
    { id: 'columns', layout: 'two-column', eyebrow: 'Asks', title: 'What we need from this group', columns: [['Approve the phased rollout plan', 'Release the £2.1M capital for racking', 'Confirm the December freeze'], ['Agency cover for Coventry', 'A named executive sponsor per region', 'A decision on the second carrier by 30 September']], sources: src('Decision paper') },
    { id: 'bullets', layout: 'bullets', eyebrow: 'Lessons', title: 'What we would do differently', bullets: [[{ text: 'Re-slot ' }, { text: 'before go-live', emphasis: 'highlight' }, { text: ', not after: the gains started only in week four.' }], [{ text: 'Train the ' }, { text: 'night shift', emphasis: 'accent' }, { text: ' first; they had the least support in the pilot.' }], [{ text: 'Agree carrier cut-offs with the carriers ' }, { text: 'before', emphasis: 'bold' }, { text: ' announcing ' }, { text: 'them', emphasis: 'underline' }, { text: '.' }]], sources: src('Pilot retrospective') },
    { id: 'image', layout: 'image', eyebrow: 'Layout', title: 'Leeds floor plan after conversion', image: { alt: 'Floor plan: inbound docks, reserve racking, fast-mover zone and pack benches' }, sources: src('Site drawings') },
    { id: 'closing', layout: 'closing', title: 'Decisions today', closing: { line: 'Approve the phased plan and we clear the backlog before peak.', nextSteps: ['Sign off the rollout plan and capital today', 'Name regional sponsors by Friday', 'Leeds go-live readiness review on 2 October'], contact: 'Programme office · fulfilment-programme channel' }, sources: src('Decision paper') },
  ],
};

const TOKENS = { colors: { primary: '#0B6E4F', textPrimary: '#14201B', textSecondary: '#55615B', background: '#FFFFFF', surface: '#EEF5F1', border: '#D5DED9', success: '#2E9E6A', warning: '#D98E04', danger: '#C2410C', info: '#2563EB', textInverse: '#FFFFFF' }, borderRadius: { md: 12 } };

function themeFor(name) {
  if (name === 'tokens') return layout.deckThemeFromTokens(TOKENS, { accent: '#0B6E4F' }).theme;
  return layout.builtinTheme(name);
}

// --- contrast audit -------------------------------------------------------
const within = (t, e) => {
  const cx = t.x + t.w / 2; const cy = t.y + Math.min(t.h, t.usedHeight || t.h) / 2;
  return cx >= e.x && cx <= e.x + e.w && cy >= e.y && cy <= e.y + e.h;
};
function underFills(scene, idx) {
  const t = scene.elements[idx];
  for (let i = idx - 1; i >= 0; i -= 1) {
    const e = scene.elements[i];
    if ((e.kind === 'rect' || e.kind === 'ellipse' || e.kind === 'path') && e.fill && within(t, e)) {
      if (e.opacity !== undefined && e.opacity < 0.5) continue;
      return e.gradient ? [e.fill, e.gradient.to] : [e.fill];
    }
    if (e.kind === 'image' && within(t, e)) continue;
  }
  return [scene.background];
}
function audit(scene, findings) {
  const problems = [];
  scene.elements.forEach((e, i) => {
    if (e.kind !== 'text' || !e.paragraphs.some((p) => p.text.trim())) return;
    const large = e.size >= 24 || (e.style === 'bold' && e.size >= 18.66);
    const need = large ? 3 : 4.5;
    for (const bg of underFills(scene, i)) {
      const got = layout.contrastRatio(e.color, bg);
      if (got < need) problems.push(`${scene.id}: '${e.paragraphs[0].text.slice(0, 30)}' ${e.color} on ${bg} = ${got.toFixed(2)} < ${need}`);
    }
  });
  return [...problems, ...findings.filter((f) => f.slideId === scene.id && f.kind !== 'image-missing' && f.kind !== 'title-wrapped').map((f) => `${f.slideId}: ${f.kind} ${f.detail}`)];
}

const { files, metrics } = loadBundledFonts();
const check = validateDeckSpec(GALLERY_DECK);
if (!check.ok) { console.error(check.errors); process.exit(2); }
const report = {};
let failures = 0;
for (const name of themes) {
  for (const style of layout.DECK_STYLES) {
    const theme = layout.styledTheme(themeFor(name), style);
    const errs = layout.validateDeckTheme(theme);
    if (errs.length) { console.error(name, style, errs); process.exit(2); }
    const deck = layout.layoutDeck(check.spec, theme, metrics);
    const dir = join(out, `${name}-${style}`);
    mkdirSync(dir, { recursive: true });
    const problems = [];
    deck.scenes.forEach((scene, i) => {
      const slide = check.spec.slides[i];
      writeFileSync(join(dir, `${String(i + 1).padStart(2, '0')}-${slide ? slide.layout : 'sources'}.png`), paintPng(scene, { fonts: files, width: 960 }));
      problems.push(...audit(scene, deck.findings));
    });
    writeFileSync(join(dir, 'deck.pptx'), await paintPptx(deck));
    writeFileSync(join(dir, 'deck.pdf'), await paintPdf(deck, { fonts: files, creationDate: new Date(0) }));
    report[`${name}-${style}`] = { problems, missingImages: deck.findings.filter((f) => f.kind === 'image-missing').length };
    failures += problems.length;
    console.log(`${name}-${style}: ${deck.scenes.length} scenes, ${problems.length} problems`);
  }
}
// --- showcase: effects, icons and graphics ---------------------------------
const W = layout.STAGE_WIDTH;
const H = layout.STAGE_HEIGHT;
const font = layout.FONT_PAIRS.calibri;
const tag = (text, x, y, size, color) => ({
  kind: 'text', role: 'caption', x, y, w: 200, h: size * 1.3, font, style: 'regular', size, color, lineHeight: size * 1.3, letterSpacing: 0, align: 'left',
  paragraphs: [{ text, bullet: null, spaceBefore: 0, lines: [{ text, dx: 0, baseline: size, width: 0 }] }], usedHeight: size * 1.3,
});
const sheetScene = (id, title, background, elements) => ({ id, index: 0, title, notes: '', background, elements: [tag(title, 24, 10, 14, layout.contrastRatio(background, '#FFFFFF') > 3 ? '#FFFFFF' : '#111111'), ...elements] });
{
  const base = themeFor('product');
  const dir = join(out, 'showcase-product');
  mkdirSync(dir, { recursive: true });
  const scenes = [];
  const runsDeck = { title: 'Effects', slides: [
    { id: 'effects-cover', layout: 'title', eyebrow: 'Typography effects', title: [{ text: 'Every ' }, { text: 'emphasis', emphasis: 'highlight' }, { text: ' on a ' }, { text: 'field', emphasis: 'outline' }], sources: [{ documentId: 'd', title: 'D' }] },
    { id: 'effects-body', layout: 'bullets', eyebrow: 'Typography effects', title: [{ text: 'Runs that ' }, { text: 'stand out', emphasis: 'gradient' }], bullets: [
      [{ text: 'A ' }, { text: 'highlight', emphasis: 'highlight' }, { text: ' band, an ' }, { text: 'accent', emphasis: 'accent' }, { text: ' colour and a ' }, { text: 'bold', emphasis: 'bold' }, { text: ' word.' }],
      [{ text: 'An ' }, { text: 'underline', emphasis: 'underline' }, { text: ' and a ' }, { text: 'gradient run', emphasis: 'gradient' }, { text: ' in body text.' }],
    ], decoration: { graphic: 'growth' }, sources: [{ documentId: 'd', title: 'D' }] },
    { id: 'effects-photo', layout: 'image-full', eyebrow: 'Shadowed words', title: 'Text over a photograph', image: { alt: 'A placeholder photograph' }, bullets: ['A soft shadow lifts the words where the scrim thins.'], sources: [{ documentId: 'd', title: 'D' }] },
  ] };
  const rc = validateDeckSpec(runsDeck);
  if (!rc.ok) { console.error(rc.errors); process.exit(2); }
  for (const style of ['bold', 'playful', 'corporate']) {
    const d = layout.layoutDeck(rc.spec, layout.styledTheme(base, style), metrics);
    d.scenes.slice(0, 3).forEach((sc) => scenes.push([`effects-${style}-${sc.id}`, sc]));
  }
  const names = layout.ICON_NAMES;
  for (let page = 0; page * 74 < names.length; page += 1) {
    const els = [];
    names.slice(page * 74, page * 74 + 74).forEach((n, i) => {
      const x = 24 + (i % 12) * 77; const y = 40 + Math.floor(i / 12) * 70;
      els.push(layout.iconElement(n, x + 24, y, 28, base.colors.accent), tag(n, x, y + 34, 8, base.colors.text));
    });
    scenes.push([`icons-${page + 1}`, sheetScene(`icons-${page + 1}`, `Icons ${page + 1} of 2 (Lucide 0.460.0, ISC)`, base.colors.background, els)]);
  }
  for (const [key, bg] of [['light', base.colors.background], ['on-accent', base.colors.accent]]) {
    const els = [];
    layout.GRAPHIC_NAMES.forEach((n, i) => {
      const x = 24 + (i % 8) * 116; const y = 40 + Math.floor(i / 8) * 102;
      els.push(...layout.graphicElements(n, { x: x + 8, y, w: 96, h: 76 }, base.colors, { on: bg }), tag(n, x + 8, y + 80, 9, layout.contrastRatio(bg, '#FFFFFF') > 3 ? '#FFFFFF' : base.colors.text));
    });
    scenes.push([`graphics-${key}`, sheetScene(`graphics-${key}`, `Graphics (${key})`, bg, els)]);
  }
  scenes.forEach(([name, sc], i) => writeFileSync(join(dir, `${String(i + 1).padStart(2, '0')}-${name}.png`), paintPng(sc, { fonts: files, width: 960 })));
  console.log(`showcase-product: ${scenes.length} scenes`);
}

writeFileSync(join(out, 'audit.json'), JSON.stringify(report, null, 2));
process.exit(failures ? 1 : 0);

// The deck spike's three test decks in the DeckSpec shape. The short deck also
// carries a section, quote and image slide so every layout is exercised.
import type { DeckSource, DeckSpec } from '../../../src/deck/DeckSpec';

const src = (n: number): DeckSource[] => [{ documentId: `doc-${n}`, title: `Quarterly operating review, part ${n}`, anchor: `s${n}` }];

const WORDS = ('the review found that onboarding time for new engineering teams fell after the platform '
  + 'consolidated its build pipelines, while incident volume stayed flat and the cost per deployment '
  + 'dropped across every region we measured during the third quarter of the year').split(' ');

/** A sentence of exactly `n` characters, built from ordinary words. */
export function sentence(n: number, seed: number): string {
  let s = '';
  let i = seed;
  while (s.length < n) { s += (s ? ' ' : '') + WORDS[i % WORDS.length]; i += 7; }
  s = s.slice(0, n - 1).replace(/\s+\S*$/, '');
  while (s.length < n - 1) s += 'x';
  return (s.charAt(0).toUpperCase() + s.slice(1) + '.').slice(0, n);
}

export const shortDeck: DeckSpec = {
  title: 'Platform review', subtitle: 'What changed this quarter', theme: 'product',
  slides: [
    { id: 's1', layout: 'title', title: 'Platform review, third quarter', sources: src(1) },
    { id: 's2', layout: 'bullets', eyebrow: 'Summary', title: 'Three things changed', bullets: ['Builds are faster', 'Incidents held flat', 'Cost per deploy fell 18%'], sources: src(2) },
    { id: 's3', layout: 'two-column', title: 'Before and after', columns: [['Six pipelines', 'Manual approvals'], ['One pipeline', 'Policy checks']], sources: src(3) },
    { id: 's4', layout: 'chart', title: 'Deploys per week', chart: { kind: 'bar', labels: ['July', 'August', 'September'], series: [{ name: 'Deploys', values: [42, 57, 66] }] }, bullets: ['Weekly deploys rose by half over the quarter.'], sources: src(4) },
    { id: 's5', layout: 'section', title: 'What comes next', bullets: ['Two pipelines left to move'], sources: src(5) },
    { id: 's6', layout: 'quote', title: 'What the teams said', quote: { text: 'We ship on a Tuesday afternoon now and nobody holds their breath.', by: 'An engineering lead' }, notes: 'Read the quote, then pause.', sources: src(6) },
    { id: 's7', layout: 'image', title: 'The new pipeline', image: { alt: 'Diagram of the single build pipeline with its policy checks' }, sources: src(7) },
  ],
};

const longTitle = (k: number): string => sentence(120, k);
export const longDeck: DeckSpec = {
  title: 'Long text stress deck', subtitle: sentence(200, 3), theme: 'product',
  slides: [
    { id: 'l1', layout: 'title', title: longTitle(1), sources: src(1) },
    { id: 'l2', layout: 'bullets', eyebrow: sentence(60, 2), title: longTitle(5), bullets: Array.from({ length: 8 }, (_v, i) => sentence(200, i * 3 + 1)), sources: src(2) },
    { id: 'l3', layout: 'two-column', title: longTitle(9), columns: [Array.from({ length: 4 }, (_v, i) => sentence(200, i + 11)), Array.from({ length: 4 }, (_v, i) => sentence(200, i + 17))], sources: src(3) },
    { id: 'l4', layout: 'bullets', title: 'A title that fits at the first step', bullets: Array.from({ length: 5 }, (_v, i) => sentence(120, i + 23)), sources: src(4) },
    { id: 'l5', layout: 'chart', title: longTitle(13), chart: { kind: 'bar', labels: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: 'Spend', values: [3, 4, 2, 5] }] }, bullets: [sentence(200, 29), sentence(200, 31)], sources: src(5) },
  ],
};

const months = ['January 2026', 'February 2026', 'March 2026', 'April 2026', 'May 2026', 'June 2026', 'July 2026', 'August 2026', 'September 2026', 'October 2026', 'November 2026', 'December 2026'];
const series = [
  { name: 'Deploys', values: [120, 132, 128, 140, 151, 160, 158, 171, 180, 176, 190, 204] },
  { name: 'Incidents', values: [14, 12, 15, 11, 10, 12, 9, 8, 9, 7, 8, 6] },
  { name: 'Rollbacks', values: [22, 20, 25, 18, 17, 19, 15, 14, 16, 12, 13, 11] },
];
export const chartDeck: DeckSpec = {
  title: 'Twelve months, three series', theme: 'plain',
  slides: [
    { id: 'c1', layout: 'title', title: 'Deployment metrics for the year', sources: src(1) },
    { id: 'c2', layout: 'chart', eyebrow: 'Bar', title: 'Deploys, incidents and rollbacks by month', chart: { kind: 'bar', labels: months, series }, sources: src(2) },
    { id: 'c3', layout: 'chart', title: 'The same data as lines', chart: { kind: 'line', labels: months.map((m) => m.slice(0, 3)), series }, bullets: ['Deploys rose 70% while incidents fell by more than half.'], sources: src(3) },
  ],
};

/** Every layout added with themes as data, with realistic content, plus the stacked-bar and pie charts. */
export const layoutsDeck: DeckSpec = {
  title: 'Platform review, layouts', theme: 'product',
  slides: [
    { id: 'n1', layout: 'agenda', title: 'Agenda', agenda: { items: ['Where the quarter landed', 'Build times and cost', 'What the teams said', 'Next quarter'], current: 1 }, sources: src(1) },
    { id: 'n2', layout: 'key-figures', eyebrow: 'Quarter in numbers', title: 'Faster, steadier, cheaper', figures: [
      { value: '-38%', label: 'Median build time across all pipelines', delta: 'from 14 to 9 min' },
      { value: '66', label: 'Deploys in the last week of September', delta: '+57% on July' },
      { value: '0', label: 'Sev-1 incidents caused by a deploy' },
      { value: '$1.2M', label: 'Annual run-rate saving on build compute', delta: '-18% per deploy' },
    ], sources: src(2) },
    { id: 'n3', layout: 'table', title: 'Pipelines by team', table: {
      header: ['Team', 'Pipeline', 'Median build', 'Deploys/week', 'Status'],
      rows: [
        ['Payments', 'Unified', '8 min', '14', 'Moved'],
        ['Search', 'Unified', '9 min', '11', 'Moved'],
        ['Identity', 'Unified', '7 min', '9', 'Moved'],
        ['Mobile', 'Legacy (Jenkins)', '22 min', '4', 'Moving in Q4'],
        ['Data platform', 'Unified', '12 min', '6', 'Moved'],
        ['Notifications', 'Legacy (Travis)', '18 min', '3', 'Moving in Q4'],
      ],
    }, sources: src(3) },
    { id: 'n4', layout: 'comparison', title: 'Six pipelines or one', comparison: {
      left: { title: 'Before: six pipelines', points: ['Each team kept its own build scripts', 'Approvals were manual and slow', 'Costs were spread across five accounts'] },
      right: { title: 'After: one pipeline', points: ['Shared build steps with team overrides', 'Policy checks replace manual approvals', 'One bill, tagged by team'] },
      verdict: 'One pipeline cut build time by a third without adding incidents.',
    }, sources: src(4) },
    { id: 'n5', layout: 'timeline', title: 'How the move went', timeline: [
      { date: 'June', label: 'Design agreed', detail: 'Platform and four teams signed off' },
      { date: 'July', label: 'First team moved', detail: 'Payments, with a two-week overlap' },
      { date: 'August', label: 'Policy checks on', detail: 'Manual approvals retired' },
      { date: 'September', label: 'Four teams live', detail: 'Two legacy pipelines left' },
      { date: 'December', label: 'All teams moved', detail: 'Legacy runners switched off' },
    ], sources: src(5) },
    { id: 'n6', layout: 'chart', title: 'Build minutes by team', chart: { kind: 'stacked-bar', labels: ['July', 'August', 'September'], series: [
      { name: 'Payments', values: [420, 380, 300] }, { name: 'Search', values: [310, 290, 260] }, { name: 'Mobile', values: [520, 510, 500] },
    ] }, sources: src(6) },
    { id: 'n7', layout: 'chart', title: 'Where build spend goes', chart: { kind: 'pie', labels: ['Compute', 'Storage', 'Network', 'Licences'], series: [{ name: 'Spend', values: [62, 18, 12, 8] }] }, sources: src(7) },
    { id: 'n8', layout: 'closing', title: 'Thank you', closing: {
      line: 'The platform is now one pipeline, and it is faster for everyone.',
      nextSteps: ['Move Mobile and Notifications by December', 'Publish per-team build budgets', 'Review policy checks with security in January'],
      contact: 'Questions: the platform team channel',
    }, sources: src(8) },
  ],
};

export const DECKS = { short: shortDeck, long: longDeck, chart: chartDeck, layouts: layoutsDeck };

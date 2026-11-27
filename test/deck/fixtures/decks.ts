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

export const DECKS = { short: shortDeck, long: longDeck, chart: chartDeck };

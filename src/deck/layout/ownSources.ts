// Whether a deck's own Sources slide stands in for the generated pages
// (`LayoutOptions.sourcesPages: 'unless-own'`).

import { deckSources, plainSlide, type DeckSlide, type DeckSource, type DeckSpec } from '../DeckSpec';
import { SOURCES_SLIDE_ID } from '../theme';

/** A title longer than this is named by its first characters: a list row has to cut a 160-character title somewhere. */
const NAMED_BY_CHARS = 120;

const flat = (s: string): string => s.replace(/\s+/g, ' ').trim();
const literal = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

/** What a reader finds on the slide: its body and its speaker notes, not its heading, pictures or `sources` field. */
function said(slide: DeckSlide): string {
  const { id: _id, layout: _l, title: _t, eyebrow: _e, sources: _s, image: _i, chart: _c, decoration: _d, ...body } = plainSlide(slide);
  return strings(body).map(flat).join('\n');
}

/** True when the deck has its own slide `sources` and it names every source the other slides cite. */
export function ownSourcesSlideNamesAll(spec: DeckSpec, optional: (source: DeckSource) => boolean = () => false): boolean {
  const own = spec.slides.find((s) => s.id === SOURCES_SLIDE_ID);
  if (!own) return false;
  const cited = deckSources({ ...spec, slides: spec.slides.filter((s) => s !== own) });
  const names = new Set(cited.filter((s) => !optional(s)).map((s) => flat(s.title)).map((t) => (t.length > NAMED_BY_CHARS ? t.slice(0, NAMED_BY_CHARS).trimEnd() : t)));
  let text = said(own);
  // Longest first, each name struck out once found, so "Q3" is not taken as named by "Q3 review".
  return [...names].sort((a, b) => b.length - a.length).every((name) => {
    const whole = name.length >= NAMED_BY_CHARS - 1 ? '' : '(?![\\p{L}\\p{N}])'; // a cut name may stop inside a word
    const rest = text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal(name)}${whole}`, 'gu'), '\n');
    const found = rest !== text;
    text = rest;
    return found;
  });
}

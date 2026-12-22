// The example in docs/scenario-packs.md is what people and models copy, so it
// has to be a pack that passes.

import * as fs from 'fs';
import * as path from 'path';
import { packFromFiles } from '../../src/scenario';

const page = fs.readFileSync(path.join(__dirname, '../../docs/scenario-packs.md'), 'utf8');
const files = Object.fromEntries([...page.matchAll(/^`([\w.-]+)`\n\n```\w+\n([\s\S]*?)^```$/gm)].map(([, name, content]) => [name, content]));

it('teaches with a pack that passes', () => {
  expect(Object.keys(files)).toEqual(['pack.json', 'brief.md', 'cast.json', 'facts.json', 'events.json', 'flaws.json', 'rubric.json']);
  expect(packFromFiles(files)).toMatchObject({ ok: true, pack: { id: 'late-order' } });
});

it('shows messages the check really gives', () => {
  const shown = page.split('```text\n')[1].split('\n```')[0].split('\n');
  const events = files['events.json'].replace('"who": "rosa"', '"who": "rose"').replace('{ "on": "scenario.fact-answered:opening" }', '{ "at": 25 }');
  const result = packFromFiles({ ...files, 'events.json': events });
  expect(result.ok ? [] : result.problems.map(({ path: place, message }) => `${place}: ${message}`)).toEqual(shown);
});

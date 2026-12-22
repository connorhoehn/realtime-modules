// What a participant is sent. The first test is the one that matters: it plants
// a secret in every object of a pack and looks for any of them on the way out.

import { participantView, reduceScenario, type ScenarioPack } from '../../src/scenario';
import { fixturePack, LEAD, PARTICIPANT, START, TestRound } from './support';

const SECRET = 'SECRET-FIELD';

/** The pack with a field nobody has heard of in every object, as if the pack had grown one. */
function withSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map(withSecrets) as T;
  if (typeof value !== 'object' || value === null) return value;
  return {
    ...Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, withSecrets(inner)])),
    answerKey: `${SECRET}-text`, hidden: { notes: [`${SECRET}-nested`] },
  } as T;
}

function playedOut(pack: ScenarioPack): TestRound {
  const round = new TestRound(pack);
  round.command({ type: 'start' });
  round.append({ kind: 'asset.opened', ref: 'deck', actor: PARTICIPANT });
  round.command({ type: 'answer-fact', factId: 'freeze' });
  round.command({ type: 'deflect', castId: 'ines' });
  round.command({ type: 'hold', eventId: 'close', reason: 'they are doing badly' });
  round.command({ type: 'fire', eventId: 'close' });
  round.play(20);
  round.command({ type: 'fire', eventId: 'cost' });
  return round;
}

it('leaves a field the engine does not know where it is, even when everything has happened', () => {
  const round = playedOut(withSecrets(fixturePack()));
  expect(round.state.events.every(({ status }) => status === 'fired')).toBe(true);
  const sent = JSON.stringify(participantView(round.pack, round.state));
  expect(JSON.stringify(round.pack)).toContain(SECRET);
  expect(sent).not.toContain(SECRET);
});

it('sends exactly these texts and no others when everything has happened', () => {
  const round = playedOut(fixturePack());
  const { pack } = round;
  const texts = (value: unknown): string[] => (
    typeof value === 'string' ? [value] : typeof value === 'object' && value !== null ? Object.values(value).flatMap(texts) : []
  );
  const allowed = [
    pack.id, pack.title, pack.brief, 'running', ...pack.surfaces,
    ...pack.cast.flatMap(({ id, name, role, side, portrait }) => [id, name, role, side, portrait]),
    ...pack.assets.flatMap(({ id, title, kind }) => [id, title, kind]),
    ...pack.events.flatMap(({ id, does, text }) => [id, does, text]),
    ...pack.facts.flatMap(({ id, text }) => [id, text]),
    // The way of not knowing that was said. Ines has another, which nobody has heard.
    pack.cast.find(({ id }) => id === 'ines')!.deflections[0],
  ];
  expect(pack.cast.find(({ id }) => id === 'ines')!.deflections).toHaveLength(2);
  expect(new Set(texts(participantView(pack, round.state)))).toEqual(new Set(allowed));
});

it('says nothing of what is still to come', () => {
  const round = new TestRound(fixturePack());
  round.command({ type: 'start' });
  round.tick();
  const view = participantView(round.pack, round.state);
  expect(view).toMatchObject({ status: 'running', minutes: 30, minutesLeft: 30, facts: [] });
  expect(view.events).toEqual([{ id: 'open', at: START, does: 'say', who: 'ines', text: 'Good morning. We have half an hour.' }]);
  expect(view.assets).toEqual([{ id: 'deck', title: 'Steering deck', kind: 'file', opensIn: 'deck' }]);
  round.play(12);
  expect(participantView(round.pack, round.state).assets.map(({ id }) => id)).toEqual(['deck', 'budget']);
});

it('gives no head start, and hides a hold on one event but not on the round', () => {
  const round = new TestRound(fixturePack());
  expect(participantView(round.pack, round.state)).toEqual({
    id: 'steering-rehearsal', title: 'Rehearse the steering meeting', status: 'waiting', minutes: 30, minutesLeft: 30, at: START,
    surfaces: ['deck', 'notes'], cast: [], assets: [], events: [], facts: [], deflections: [],
    inRoom: [], said: [], introduced: false, releases: [],
  });
  round.command({ type: 'start' });
  const free = participantView(round.pack, round.state);
  round.command({ type: 'hold', eventId: 'budget-lands' }, LEAD);
  expect(participantView(round.pack, round.state)).toEqual(free);
  round.command({ type: 'hold', eventId: 'all' });
  expect(participantView(round.pack, round.state).status).toBe('held');
});

it('counts the time left by the wall clock, and lists events as they happened', () => {
  const round = new TestRound(fixturePack());
  round.command({ type: 'set-pace', factor: 1.5, reason: 'agreed extra time' });
  round.command({ type: 'start' });
  round.command({ type: 'fire', eventId: 'close' });
  round.pass(3).tick();
  const view = participantView(round.pack, reduceScenario(round.pack, round.log, round.now));
  expect(view.minutesLeft).toBe(42);
  expect(view.events.map(({ id }) => id)).toEqual(['close', 'open']);
  expect(participantView(round.pack, round.pass(100).state).minutesLeft).toBe(0);
});

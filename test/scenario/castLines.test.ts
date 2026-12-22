import { castLines, reduceScenario, type CastLine, type ScenarioPack, type SessionLogEntry } from '../../src/scenario';
import { fixturePack, TestRound } from './support';

/** The line an entry of the log makes a character speak, looked up the way a host does. */
function spokenBy(pack: ScenarioPack, { kind, ref, data }: SessionLogEntry): CastLine[] {
  if (kind === 'scenario.event-fired') {
    const event = pack.events.find(({ id }) => id === ref)!;
    return event.who && event.text ? [{ castId: event.who, text: event.text }] : [];
  }
  if (kind === 'scenario.fact-answered') {
    const fact = pack.facts.find(({ id }) => id === ref)!;
    return [{ castId: fact.holder, text: fact.text }];
  }
  if (kind === 'scenario.fact-deflected') {
    const member = pack.cast.find(({ id }) => id === ref)!;
    return [{ castId: member.id, text: member.deflections[data?.index as number] }];
  }
  return [];
}

it('holds every line a round can ask a character to say, and nothing else', () => {
  const pack = fixturePack();
  const round = new TestRound(pack);
  round.command({ type: 'start' });
  for (const { id } of pack.events) expect(round.command({ type: 'fire', eventId: id })).toBeUndefined();
  for (const { id } of pack.facts) expect(round.command({ type: 'answer-fact', factId: id })).toBeUndefined();
  for (const { id, deflections } of pack.cast) {
    // Once more than there are, so the first comes round again.
    for (let time = 0; deflections.length > 0 && time <= deflections.length; time += 1) {
      expect(round.command({ type: 'deflect', castId: id })).toBeUndefined();
    }
  }
  expect(reduceScenario(pack, round.log, round.now).events.every(({ status }) => status === 'fired')).toBe(true);

  const line = ({ castId, text }: CastLine): string => `${castId}: ${text}`;
  const spoken = round.log.flatMap((entry) => spokenBy(pack, entry)).map(line);
  expect(spoken.length).toBeGreaterThan(castLines(pack).length);
  expect(new Set(spoken)).toEqual(new Set(castLines(pack).map(line)));
});

it('lists events, then facts, then ways of not knowing, each text once for a character', () => {
  const pack = fixturePack();
  const greeting = pack.events[0].text!;
  pack.cast[0].deflections.push(greeting);
  pack.cast[1].deflections.push(greeting);
  expect(castLines(pack)).toEqual([
    { castId: 'ines', text: 'Good morning. We have half an hour.' },
    { castId: 'ines', text: 'What does this cost us if it slips a month?' },
    { castId: 'tom', text: 'Finance sent new numbers. They are in the folder.' },
    { castId: 'ines', text: 'So, which number is right?' },
    { castId: 'ines', text: 'Nothing goes live after the tenth. The books close.' },
    { castId: 'ines', text: 'I would have to look that up.' },
    { castId: 'ines', text: 'That is one for your own team, I think.' },
    { castId: 'tom', text: greeting },
  ]);
});

// The rules for a scenario pack, field by field. This is the JSON Schema editors
// and models are given, and the one `validatePack` runs. What a schema cannot
// say (that an id exists, that a chain of events never closes on itself) is in
// `validatePack.ts`.

import type {
  CastMember, PackAgent, PackAgentStep, PackAsset, PackAssistant, PackCheck, PackCompetency, PackDecision, PackEvent, PackFact, PackFlaw, PackGroundwork, PackGroundworkStep,
  PackLiveVoice, PackPoint, PackRelease, PackRubric, PackRun, PackSeen, PackStage, PackVisit, PackWorkspace, ScenarioPack,
} from './ScenarioPack';
import { choice, either, flag, list, number, object, optional, text, type JsonSchema, type Rule } from './schema';

const ID = { title: 'an id: letters, digits, "-" and "_", at most 64 of them', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' };

// A relative path with forward slashes, not blank, and with no empty, "." or ".." part, so it cannot leave its folder.
const INSIDE = '(?=.*\\S)(?!.*(?:^|/)\\.{0,2}(?:/|$))';
const SEGMENTS = '[^\\\\:\\u0000-\\u001f]+$';
const NO_WAY_OUT = 'no "..", no leading "/", no "\\" and no ":"';

const WORKSPACE_PATH = {
  title: `a path inside the workspace, written like "notes/intent.md": ${NO_WAY_OUT}`,
  pattern: `^${INSIDE}${SEGMENTS}`,
};

/**
 * The participant is handed these files, and the same folder holds the flaws,
 * the rubric and the example answers. Only `assets/` is theirs.
 */
const ASSET_PATH = {
  title: `a file in the pack's assets folder, written like "assets/teams.csv": ${NO_WAY_OUT}`,
  pattern: `^${INSIDE}assets/${SEGMENTS}`,
};

/** The check and what it reads are not the participant's, so they stay out of the folder that is. */
const PANEL_PATH = {
  title: `a file in the pack's folder and outside its assets, written like "release/check.py": ${NO_WAY_OUT}`,
  pattern: `^(?!assets/)${INSIDE}${SEGMENTS}`,
};

/** What a character says in one go. Longer than this is a speech, and nobody can answer it. */
export const MAX_LINE_CHARS = 200;
const line = (description: string): Rule<string> => text(description, { maxLength: MAX_LINE_CHARS });

const id = (what: string): Rule<string> => text(`the id of ${what}`, ID);
const assetPath = text('where the file is, in the pack\'s folder', ASSET_PATH);

const competency = object<PackCompetency>('one competency', {
  id: id('this competency'),
  name: text('its name, as the panel reads it'),
});

const castMember = object<CastMember>('one character', {
  id: id('this character'),
  name: text('the name people call them'),
  role: text('what they do, as the participant reads it'),
  side: choice('whose side they are on', { team: 'they work with the participant', client: 'the participant works for them' }),
  portrait: text('the picture on their tile, by a name or path the host knows'),
  voice: object<CastMember['voice']>('the voice their lines are spoken in, for example { "speaker": "Serena" }', {
    speaker: text('the name of a voice the host can speak with'),
    instruct: optional(text('how the voice should sound')),
    live: optional(object<PackLiveVoice>('the voice for words that were not recorded', {
      voice: text('a voice the host\'s speech service has'),
      style: optional(text('how it should sound')),
    })),
  }),
  intro: optional(line('who they are and what they do, in one sentence, for when the team is introduced')),
  deflections: list('stored ways of saying "I don\'t know that", used in turn', text('one of these ways')),
});

const asset = object<PackAsset>('one file for the participant', {
  id: id('this file'),
  title: text('what the participant sees it called'),
  kind: choice('what it is', {
    csv: 'a table', markdown: 'a text', image: 'a picture', notebook: 'a Jupyter notebook', file: 'anything else',
  }),
  path: assetPath,
  from: text('"start", or the id of the event it arrives with', ID),
  opensIn: optional(text('the surface it opens in, one of the pack\'s surfaces', ID)),
});

const fact = object<PackFact>('one thing a character knows', {
  id: id('this fact'),
  holder: id('the character who knows it'),
  topics: list('words that lead to this fact', text('one word or phrase'), { minItems: 1 }),
  text: text('the exact words the character says'),
  flaw: optional(id('the planted flaw it gives away')),
});

const minutes = (description: string): Rule<number> => number(description, { minimum: 0 });

const visit = object<PackVisit>('why they come in, and what they have to raise', {
  title: text('what the panel calls it, in a few words'),
  reason: text('why they want to join, in one line for the lead'),
  needs: optional(choice('what has to have happened first', { release: 'a release has run' })),
  stage: optional(id('the stage it belongs to')),
  opens: line('the stored first line'),
  points: list('what must be said or asked, in order', object<PackPoint>('one point', {
    id: id('this point'),
    title: optional(text('what the panel calls it, in a few words', { maxLength: 40 })),
    point: text('what has to come across'),
    stored: line('stored words that do it'),
    release: optional(choice('what of a release\'s result says it better than the stored words', {
      headline: 'what it did, in one sentence',
      example: 'one of its examples, read out',
    })),
  }), { minItems: 2, maxItems: 4 }),
  closes: line('the stored last line'),
  maxLines: number('how many lines they may say before they leave', { minimum: 3, maximum: 8 }),
});

const event = object<PackEvent>('one event', {
  id: id('this event'),
  when: either(
    'when it comes due',
    'one of { "at": 14 }, { "after": "another-event", "minutes": 5 } or { "on": "asset.opened:teams" }',
    object<{ at: number }>('a time on the round\'s clock', { at: minutes('minutes from the start of the round, or from the end of its groundwork') }),
    object<{ after: string; minutes: number }>('a time after another event', {
      after: id('the event it follows'),
      minutes: minutes('how many minutes later'),
    }),
    object<{ on: string }>('something the participant does', {
      on: text('a kind of log entry, alone or with what it is about: "edit", "asset.opened:teams"'),
    }),
  ),
  who: optional(id('the character who does it')),
  does: choice('what happens', {
    say: 'a character says something', drop: 'a file arrives',
    ask: 'the participant is asked something', checkpoint: 'the participant shows where they are',
    visit: 'a character joins, raises a few points and leaves', change: 'something changes in the workspace',
  }),
  text: optional(text('the exact words')),
  assetId: optional(id('the file that arrives')),
  run: optional(text('the shell command that makes the change')),
  mode: choice('who fires it', { auto: 'the clock', cue: 'the lead, once it is due' }),
  required: flag('whether every round must have it to be compared with the others'),
  visit: optional(visit),
}, {
  does: { say: ['who', 'text'], drop: ['assetId'], ask: ['text'], checkpoint: ['text'], visit: ['who', 'visit'], change: ['run'] },
});

const stage = object<PackStage>('one part of the round', {
  id: id('this stage'),
  title: text('its name, as the panel reads it'),
  at: minutes('the minute it is planned to begin'),
});

const release = object<PackRelease>('what the participant releases, and how it is tried', {
  file: text('the workspace file that is released', WORKSPACE_PATH),
  provides: text('the function it must define', { title: 'a function\'s name', pattern: '^[A-Za-z_][A-Za-z0-9_]*$' }),
  says: text('what the participant is told about it, in one sentence'),
  check: text('the script that tries a release', PANEL_PATH),
  on: list('the files the script reads', text('one file', PANEL_PATH)),
  seconds: number('how long the check may take', { minimum: 1, maximum: 600 }),
});

const agent = object<PackAgent>('the AI agent the participant may use', {
  model: text('the model behind it, by a name the host knows'),
  gate: optional(list('files that must exist before the agent may do anything but write them', text('a path in the workspace', WORKSPACE_PATH))),
  steps: optional(list('or the steps before any code, each a file that the agent drafts and a person accepts', object<PackAgentStep>('one step', {
    file: text('the step\'s file, a path in the workspace', WORKSPACE_PATH),
    title: text('one or two words for it', { maxLength: 30 }),
    by: optional(choice('who writes it, when it is not the agent', { person: 'the people write it themselves' })),
    tasks: optional(flag('the file is a checklist, and ticking a box leaves it accepted')),
  }), { minItems: 1, maxItems: 7 })),
});

const workspace = object<PackWorkspace>('the container behind the workspace surface', {
  image: text('the container image, by a name the host knows'),
  files: list('the files that are there when it opens', object<PackWorkspace['files'][number]>('one file', {
    path: assetPath,
    to: text('where it goes in the workspace', WORKSPACE_PATH),
  })),
  agent: optional(agent),
  app: optional(object<NonNullable<PackWorkspace['app']>>('the app the participants work on, when it shows itself in a browser', {
    port: number('the port it listens on in the container', { minimum: 1024 }),
  })),
  start: optional(text('a shell command that is run when the files are there, and again when the container has been stopped')),
  opens: optional(choice('what it opens in, when not in its files', { terminal: 'one terminal, the same one for everybody' })),
  runs: optional(list('what can be run with one press', object<PackRun>('one command', {
    id: id('this run'),
    title: text('what the button says', { maxLength: 40 }),
    command: text('the shell command'),
    seconds: optional(number('how long it may take', { minimum: 1, maximum: 600 })),
  }), { minItems: 1, maxItems: 6 })),
});

const assistant = object<PackAssistant>('the assistant that is in the round with everybody', {
  participantMayAsk: flag('whether the participant may ask it for small pieces of work; without this only the panel may'),
});

const flaw = object<PackFlaw>('one planted mistake', {
  id: id('this flaw'),
  title: text('its name, in a few words'),
  where: text('where it is: the file, the rows, the sentence'),
  what: text('what is wrong'),
  answer: text('what is true instead, or what to do about it'),
});

const rubric = object<PackRubric>('how to judge one competency', {
  competencyId: id('the competency it judges'),
  lookFor: text('what a strong answer shows, in a sentence or two'),
  anchors: object<PackRubric['anchors']>('what each rating means, 1 the weakest', {
    1: text('what a 1 looks like'), 2: text('what a 2 looks like'), 3: text('what a 3 looks like'), 4: text('what a 4 looks like'),
  }),
  evidence: list('what to look at', text('one thing to look at')),
  strong: list('signs of a strong answer', text('one sign')),
  weak: list('signs of a weak answer', text('one sign')),
});

const seen = (description: string): Rule<PackSeen> => either<[
  { run: string; prints?: string }, { edits: string; by?: 'participant' | 'agent' }, { asks: string }, { opens: string }, { says: string }, { accepts: string },
]>(
  description,
  'one of { "run": "cargo test", "prints": "0 failed" }, { "edits": "src/route.rs" }, { "asks": "a-fact" }, { "opens": "notes.md" }, { "says": "how do you know" } or { "accepts": "spec/intent.md" }',
  object<{ run: string; prints?: string }>('a command that was run', {
    run: text('a pattern the command matches'),
    prints: optional(text('a pattern its output matches')),
  }),
  object<{ edits: string; by?: 'participant' | 'agent' }>('a file that was changed', {
    edits: text('its path in the workspace, or a folder\'s with a "/" at the end'),
    by: optional(choice('who has to have changed it, when that matters', { participant: 'the participant', agent: 'their agent' })),
  }),
  object('a fact that was asked for', { asks: id('the fact') }),
  object('a file that was opened', { opens: text('the id of an asset, a path in the workspace, or a place the host writes down, such as "sheet:teams"') }),
  object('something the participant said', { says: text('a pattern the line matches') }),
  object('a step before code that was accepted', { accepts: text('the file of one of the agent\'s steps') }),
);

const check = object<PackCheck>('something to see the participant do', {
  id: id('this check'),
  text: text('what the list says, in a few words'),
  done: seen('what shows that it was done'),
  before: optional(seen('what it has to come before')),
});

const decision = object<PackDecision>('a question about something the participant just did', {
  id: id('this question'),
  when: seen('what brings it up, the first time it is seen'),
  ask: line('the question, in the lead\'s words'),
  competencyId: id('the competency the answer is evidence for'),
});

const groundwork = object<PackGroundwork>('what the participant does before anybody else speaks', {
  says: line('what the lead says to begin with'),
  atMost: number('the minute it is over at the latest', { minimum: 1 }),
  steps: list('the participant\'s own list, in order', object<PackGroundworkStep>('one step', {
    id: id('this step'),
    text: text('what the participant reads, in a few words', { maxLength: 80 }),
    done: seen('what shows that it was done'),
  }), { minItems: 1, maxItems: 5 }),
});

/** The JSON Schema of a whole pack. For one file of a pack folder, use the part it fills: `properties.cast` for `cast.json`. */
export const SCENARIO_PACK_SCHEMA: JsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Scenario pack',
  ...object<ScenarioPack>('Everything one simulated round needs', {
    id: id('this pack, the same as its folder\'s name'),
    version: text('its version, in quotes: "1", "2026-12"'),
    title: text('its name'),
    minutes: number('how many minutes the round is planned to last', { exclusiveMinimum: 0 }),
    surfaces: list('the tabs the round uses, by the host\'s names', text('a surface', ID), { uniqueItems: true }),
    competencies: list('what the round shows about the participant', competency),
    brief: text('what the participant reads first, as Markdown'),
    cast: list('the characters', castMember),
    assets: list('the files the participant gets', asset),
    facts: list('what the characters know and tell only when asked', fact),
    events: list('what happens, and when', event),
    groundwork: optional(groundwork),
    stages: optional(list('the round\'s parts, in order', stage)),
    workspace: optional(workspace),
    release: optional(release),
    assistant: optional(assistant),
    panelOnly: object<ScenarioPack['panelOnly']>('what only the panel may see', {
      flaws: list('the mistakes planted in the material', flaw),
      rubric: list('how to judge each competency', rubric),
      checks: optional(list('what the session log can show, for a list that fills in by itself', check)),
      decisions: optional(list('questions that come up when the participant does something', decision)),
    }),
  }).schema,
};

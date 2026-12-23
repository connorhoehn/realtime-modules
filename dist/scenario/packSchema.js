"use strict";
// The rules for a scenario pack, field by field. This is the JSON Schema editors
// and models are given, and the one `validatePack` runs. What a schema cannot
// say (that an id exists, that a chain of events never closes on itself) is in
// `validatePack.ts`.
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCENARIO_PACK_SCHEMA = void 0;
const schema_1 = require("./schema");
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
const id = (what) => (0, schema_1.text)(`the id of ${what}`, ID);
const assetPath = (0, schema_1.text)('where the file is, in the pack\'s folder', ASSET_PATH);
const competency = (0, schema_1.object)('one competency', {
    id: id('this competency'),
    name: (0, schema_1.text)('its name, as the panel reads it'),
});
const castMember = (0, schema_1.object)('one character', {
    id: id('this character'),
    name: (0, schema_1.text)('the name people call them'),
    role: (0, schema_1.text)('what they do, as the participant reads it'),
    side: (0, schema_1.choice)('whose side they are on', { team: 'they work with the participant', client: 'the participant works for them' }),
    portrait: (0, schema_1.text)('the picture on their tile, by a name or path the host knows'),
    voice: (0, schema_1.object)('the voice their lines are spoken in, for example { "speaker": "Serena" }', {
        speaker: (0, schema_1.text)('the name of a voice the host can speak with'),
        instruct: (0, schema_1.optional)((0, schema_1.text)('how the voice should sound')),
    }),
    deflections: (0, schema_1.list)('stored ways of saying "I don\'t know that", used in turn', (0, schema_1.text)('one of these ways')),
});
const asset = (0, schema_1.object)('one file for the participant', {
    id: id('this file'),
    title: (0, schema_1.text)('what the participant sees it called'),
    kind: (0, schema_1.choice)('what it is', {
        csv: 'a table', markdown: 'a text', image: 'a picture', notebook: 'a Jupyter notebook', file: 'anything else',
    }),
    path: assetPath,
    from: (0, schema_1.text)('"start", or the id of the event it arrives with', ID),
    opensIn: (0, schema_1.optional)((0, schema_1.text)('the surface it opens in, one of the pack\'s surfaces', ID)),
});
const fact = (0, schema_1.object)('one thing a character knows', {
    id: id('this fact'),
    holder: id('the character who knows it'),
    topics: (0, schema_1.list)('words that lead to this fact', (0, schema_1.text)('one word or phrase'), { minItems: 1 }),
    text: (0, schema_1.text)('the exact words the character says'),
    flaw: (0, schema_1.optional)(id('the planted flaw it gives away')),
});
const minutes = (description) => (0, schema_1.number)(description, { minimum: 0 });
const event = (0, schema_1.object)('one event', {
    id: id('this event'),
    when: (0, schema_1.either)('when it comes due', 'one of { "at": 14 }, { "after": "another-event", "minutes": 5 } or { "on": "asset.opened:teams" }', (0, schema_1.object)('a time on the round\'s clock', { at: minutes('minutes from the start of the round') }), (0, schema_1.object)('a time after another event', {
        after: id('the event it follows'),
        minutes: minutes('how many minutes later'),
    }), (0, schema_1.object)('something the participant does', {
        on: (0, schema_1.text)('a kind of log entry, alone or with what it is about: "edit", "asset.opened:teams"'),
    })),
    who: (0, schema_1.optional)(id('the character who does it')),
    does: (0, schema_1.choice)('what happens', {
        say: 'a character says something', drop: 'a file arrives',
        ask: 'the participant is asked something', checkpoint: 'the participant shows where they are',
    }),
    text: (0, schema_1.optional)((0, schema_1.text)('the exact words')),
    assetId: (0, schema_1.optional)(id('the file that arrives')),
    mode: (0, schema_1.choice)('who fires it', { auto: 'the clock', cue: 'the lead, once it is due' }),
    required: (0, schema_1.flag)('whether every round must have it to be compared with the others'),
}, {
    does: { say: ['who', 'text'], drop: ['assetId'], ask: ['text'], checkpoint: ['text'] },
});
const agent = (0, schema_1.object)('the AI agent the participant may use', {
    model: (0, schema_1.text)('the model behind it, by a name the host knows'),
    gate: (0, schema_1.optional)((0, schema_1.list)('files that must exist before the agent may do anything but write them', (0, schema_1.text)('a path in the workspace', WORKSPACE_PATH))),
});
const workspace = (0, schema_1.object)('the container behind the workspace surface', {
    image: (0, schema_1.text)('the container image, by a name the host knows'),
    files: (0, schema_1.list)('the files that are there when it opens', (0, schema_1.object)('one file', {
        path: assetPath,
        to: (0, schema_1.text)('where it goes in the workspace', WORKSPACE_PATH),
    })),
    agent: (0, schema_1.optional)(agent),
    app: (0, schema_1.optional)((0, schema_1.object)('the app the participants work on, when it shows itself in a browser', {
        port: (0, schema_1.number)('the port it listens on in the container', { minimum: 1024 }),
    })),
});
const assistant = (0, schema_1.object)('the assistant that is in the round with everybody', {
    participantMayAsk: (0, schema_1.flag)('whether the participant may ask it for small pieces of work; without this only the panel may'),
});
const flaw = (0, schema_1.object)('one planted mistake', {
    id: id('this flaw'),
    title: (0, schema_1.text)('its name, in a few words'),
    where: (0, schema_1.text)('where it is: the file, the rows, the sentence'),
    what: (0, schema_1.text)('what is wrong'),
    answer: (0, schema_1.text)('what is true instead, or what to do about it'),
});
const rubric = (0, schema_1.object)('how to judge one competency', {
    competencyId: id('the competency it judges'),
    lookFor: (0, schema_1.text)('what a strong answer shows, in a sentence or two'),
    anchors: (0, schema_1.object)('what each rating means, 1 the weakest', {
        1: (0, schema_1.text)('what a 1 looks like'), 2: (0, schema_1.text)('what a 2 looks like'), 3: (0, schema_1.text)('what a 3 looks like'), 4: (0, schema_1.text)('what a 4 looks like'),
    }),
    evidence: (0, schema_1.list)('what to look at', (0, schema_1.text)('one thing to look at')),
    strong: (0, schema_1.list)('signs of a strong answer', (0, schema_1.text)('one sign')),
    weak: (0, schema_1.list)('signs of a weak answer', (0, schema_1.text)('one sign')),
});
const seen = (description) => (0, schema_1.either)(description, 'one of { "run": "cargo test", "prints": "0 failed" }, { "edits": "src/route.rs" }, { "asks": "a-fact" }, { "opens": "notes.md" } or { "says": "how do you know" }', (0, schema_1.object)('a command that was run', {
    run: (0, schema_1.text)('a pattern the command matches'),
    prints: (0, schema_1.optional)((0, schema_1.text)('a pattern its output matches')),
}), (0, schema_1.object)('a file that was changed', { edits: (0, schema_1.text)('its path in the workspace, or a folder\'s with a "/" at the end') }), (0, schema_1.object)('a fact that was asked for', { asks: id('the fact') }), (0, schema_1.object)('a file that was opened', { opens: (0, schema_1.text)('the id of an asset, or a path in the workspace') }), (0, schema_1.object)('something the participant said', { says: (0, schema_1.text)('a pattern the line matches') }));
const check = (0, schema_1.object)('something to see the participant do', {
    id: id('this check'),
    text: (0, schema_1.text)('what the list says, in a few words'),
    done: seen('what shows that it was done'),
    before: (0, schema_1.optional)(seen('what it has to come before')),
});
/** The JSON Schema of a whole pack. For one file of a pack folder, use the part it fills: `properties.cast` for `cast.json`. */
exports.SCENARIO_PACK_SCHEMA = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Scenario pack',
    ...(0, schema_1.object)('Everything one simulated round needs', {
        id: id('this pack, the same as its folder\'s name'),
        version: (0, schema_1.text)('its version, in quotes: "1", "2026-12"'),
        title: (0, schema_1.text)('its name'),
        minutes: (0, schema_1.number)('how many minutes the round is planned to last', { exclusiveMinimum: 0 }),
        surfaces: (0, schema_1.list)('the tabs the round uses, by the host\'s names', (0, schema_1.text)('a surface', ID), { uniqueItems: true }),
        competencies: (0, schema_1.list)('what the round shows about the participant', competency),
        brief: (0, schema_1.text)('what the participant reads first, as Markdown'),
        cast: (0, schema_1.list)('the characters', castMember),
        assets: (0, schema_1.list)('the files the participant gets', asset),
        facts: (0, schema_1.list)('what the characters know and tell only when asked', fact),
        events: (0, schema_1.list)('what happens, and when', event),
        workspace: (0, schema_1.optional)(workspace),
        assistant: (0, schema_1.optional)(assistant),
        panelOnly: (0, schema_1.object)('what only the panel may see', {
            flaws: (0, schema_1.list)('the mistakes planted in the material', flaw),
            rubric: (0, schema_1.list)('how to judge each competency', rubric),
            checks: (0, schema_1.optional)((0, schema_1.list)('what the session log can show, for a list that fills in by itself', check)),
        }),
    }).schema,
};
//# sourceMappingURL=packSchema.js.map
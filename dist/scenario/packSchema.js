"use strict";
// The rules for a scenario pack, field by field. This is the JSON Schema editors
// and models are given, and the one `validatePack` runs. What a schema cannot
// say (that an id exists, that a chain of events never closes on itself) is in
// `validatePack.ts`.
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCENARIO_PACK_SCHEMA = exports.MAX_LINE_CHARS = void 0;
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
/** The check and what it reads are not the participant's, so they stay out of the folder that is. */
const PANEL_PATH = {
    title: `a file in the pack's folder and outside its assets, written like "release/check.py": ${NO_WAY_OUT}`,
    pattern: `^(?!assets/)${INSIDE}${SEGMENTS}`,
};
/** What a character says in one go. Longer than this is a speech, and nobody can answer it. */
exports.MAX_LINE_CHARS = 200;
const line = (description) => (0, schema_1.text)(description, { maxLength: exports.MAX_LINE_CHARS });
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
        live: (0, schema_1.optional)((0, schema_1.object)('the voice for words that were not recorded', {
            voice: (0, schema_1.text)('a voice the host\'s speech service has'),
            style: (0, schema_1.optional)((0, schema_1.text)('how it should sound')),
        })),
    }),
    intro: (0, schema_1.optional)(line('who they are and what they do, in one sentence, for when the team is introduced')),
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
const visit = (0, schema_1.object)('why they come in, and what they have to raise', {
    title: (0, schema_1.text)('what the panel calls it, in a few words'),
    reason: (0, schema_1.text)('why they want to join, in one line for the lead'),
    needs: (0, schema_1.optional)((0, schema_1.choice)('what has to have happened first', { release: 'a release has run' })),
    stage: (0, schema_1.optional)(id('the stage it belongs to')),
    opens: line('the stored first line'),
    points: (0, schema_1.list)('what must be said or asked, in order', (0, schema_1.object)('one point', {
        id: id('this point'),
        title: (0, schema_1.optional)((0, schema_1.text)('what the panel calls it, in a few words', { maxLength: 40 })),
        point: (0, schema_1.text)('what has to come across'),
        stored: line('stored words that do it'),
        release: (0, schema_1.optional)((0, schema_1.choice)('what of a release\'s result says it better than the stored words', {
            headline: 'what it did, in one sentence',
            example: 'one of its examples, read out',
        })),
    }), { minItems: 2, maxItems: 4 }),
    closes: line('the stored last line'),
    maxLines: (0, schema_1.number)('how many lines they may say before they leave', { minimum: 3, maximum: 8 }),
});
const event = (0, schema_1.object)('one event', {
    id: id('this event'),
    when: (0, schema_1.either)('when it comes due', 'one of { "at": 14 }, { "after": "another-event", "minutes": 5 } or { "on": "asset.opened:teams" }', (0, schema_1.object)('a time on the round\'s clock', { at: minutes('minutes from the start of the round, or from the end of its groundwork') }), (0, schema_1.object)('a time after another event', {
        after: id('the event it follows'),
        minutes: minutes('how many minutes later'),
    }), (0, schema_1.object)('something the participant does', {
        on: (0, schema_1.text)('a kind of log entry, alone or with what it is about: "edit", "asset.opened:teams"'),
    })),
    who: (0, schema_1.optional)(id('the character who does it')),
    does: (0, schema_1.choice)('what happens', {
        say: 'a character says something', drop: 'a file arrives',
        ask: 'the participant is asked something', checkpoint: 'the participant shows where they are',
        visit: 'a character joins, raises a few points and leaves', change: 'something changes in the workspace',
    }),
    text: (0, schema_1.optional)((0, schema_1.text)('the exact words')),
    assetId: (0, schema_1.optional)(id('the file that arrives')),
    run: (0, schema_1.optional)((0, schema_1.text)('the shell command that makes the change')),
    mode: (0, schema_1.choice)('who fires it', { auto: 'the clock', cue: 'the lead, once it is due' }),
    required: (0, schema_1.flag)('whether every round must have it to be compared with the others'),
    visit: (0, schema_1.optional)(visit),
}, {
    does: { say: ['who', 'text'], drop: ['assetId'], ask: ['text'], checkpoint: ['text'], visit: ['who', 'visit'], change: ['run'] },
});
const stage = (0, schema_1.object)('one part of the round', {
    id: id('this stage'),
    title: (0, schema_1.text)('its name, as the panel reads it'),
    at: minutes('the minute it is planned to begin'),
});
const release = (0, schema_1.object)('what the participant releases, and how it is tried', {
    file: (0, schema_1.text)('the workspace file that is released', WORKSPACE_PATH),
    provides: (0, schema_1.text)('the function it must define', { title: 'a function\'s name', pattern: '^[A-Za-z_][A-Za-z0-9_]*$' }),
    says: (0, schema_1.text)('what the participant is told about it, in one sentence'),
    check: (0, schema_1.text)('the script that tries a release', PANEL_PATH),
    on: (0, schema_1.list)('the files the script reads', (0, schema_1.text)('one file', PANEL_PATH)),
    seconds: (0, schema_1.number)('how long the check may take', { minimum: 1, maximum: 600 }),
});
const agent = (0, schema_1.object)('the AI agent the participant may use', {
    model: (0, schema_1.text)('the model behind it, by a name the host knows'),
    gate: (0, schema_1.optional)((0, schema_1.list)('files that must exist before the agent may do anything but write them', (0, schema_1.text)('a path in the workspace', WORKSPACE_PATH))),
    steps: (0, schema_1.optional)((0, schema_1.list)('or the steps before any code, each a file that the agent drafts and a person accepts', (0, schema_1.object)('one step', {
        file: (0, schema_1.text)('the step\'s file, a path in the workspace', WORKSPACE_PATH),
        title: (0, schema_1.text)('one or two words for it', { maxLength: 30 }),
        by: (0, schema_1.optional)((0, schema_1.choice)('who writes it, when it is not the agent', { person: 'the people write it themselves' })),
        tasks: (0, schema_1.optional)((0, schema_1.flag)('the file is a checklist, and ticking a box leaves it accepted')),
    }), { minItems: 1, maxItems: 7 })),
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
    start: (0, schema_1.optional)((0, schema_1.text)('a shell command that is run when the files are there, and again when the container has been stopped')),
    opens: (0, schema_1.optional)((0, schema_1.choice)('what it opens in, when not in its files', { terminal: 'one terminal, the same one for everybody' })),
    runs: (0, schema_1.optional)((0, schema_1.list)('what can be run with one press', (0, schema_1.object)('one command', {
        id: id('this run'),
        title: (0, schema_1.text)('what the button says', { maxLength: 40 }),
        command: (0, schema_1.text)('the shell command'),
        seconds: (0, schema_1.optional)((0, schema_1.number)('how long it may take', { minimum: 1, maximum: 600 })),
    }), { minItems: 1, maxItems: 6 })),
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
const seen = (description) => (0, schema_1.either)(description, 'one of { "run": "cargo test", "prints": "0 failed" }, { "edits": "src/route.rs" }, { "asks": "a-fact" }, { "opens": "notes.md" }, { "says": "how do you know" } or { "accepts": "spec/intent.md" }', (0, schema_1.object)('a command that was run', {
    run: (0, schema_1.text)('a pattern the command matches'),
    prints: (0, schema_1.optional)((0, schema_1.text)('a pattern its output matches')),
}), (0, schema_1.object)('a file that was changed', {
    edits: (0, schema_1.text)('its path in the workspace, or a folder\'s with a "/" at the end'),
    by: (0, schema_1.optional)((0, schema_1.choice)('who has to have changed it, when that matters', { participant: 'the participant', agent: 'their agent' })),
}), (0, schema_1.object)('a fact that was asked for', { asks: id('the fact') }), (0, schema_1.object)('a file that was opened', { opens: (0, schema_1.text)('the id of an asset, a path in the workspace, or a place the host writes down, such as "sheet:teams"') }), (0, schema_1.object)('something the participant said', { says: (0, schema_1.text)('a pattern the line matches') }), (0, schema_1.object)('a step before code that was accepted', { accepts: (0, schema_1.text)('the file of one of the agent\'s steps') }));
const check = (0, schema_1.object)('something to see the participant do', {
    id: id('this check'),
    text: (0, schema_1.text)('what the list says, in a few words'),
    done: seen('what shows that it was done'),
    before: (0, schema_1.optional)(seen('what it has to come before')),
});
const decision = (0, schema_1.object)('a question about something the participant just did', {
    id: id('this question'),
    when: seen('what brings it up, the first time it is seen'),
    ask: line('the question, in the lead\'s words'),
    competencyId: id('the competency the answer is evidence for'),
});
const groundwork = (0, schema_1.object)('what the participant does before anybody else speaks', {
    says: line('what the lead says to begin with'),
    atMost: (0, schema_1.number)('the minute it is over at the latest', { minimum: 1 }),
    steps: (0, schema_1.list)('the participant\'s own list, in order', (0, schema_1.object)('one step', {
        id: id('this step'),
        text: (0, schema_1.text)('what the participant reads, in a few words', { maxLength: 80 }),
        done: seen('what shows that it was done'),
    }), { minItems: 1, maxItems: 5 }),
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
        groundwork: (0, schema_1.optional)(groundwork),
        stages: (0, schema_1.optional)((0, schema_1.list)('the round\'s parts, in order', stage)),
        workspace: (0, schema_1.optional)(workspace),
        release: (0, schema_1.optional)(release),
        assistant: (0, schema_1.optional)(assistant),
        panelOnly: (0, schema_1.object)('what only the panel may see', {
            flaws: (0, schema_1.list)('the mistakes planted in the material', flaw),
            rubric: (0, schema_1.list)('how to judge each competency', rubric),
            checks: (0, schema_1.optional)((0, schema_1.list)('what the session log can show, for a list that fills in by itself', check)),
            decisions: (0, schema_1.optional)((0, schema_1.list)('questions that come up when the participant does something', decision)),
        }),
    }).schema,
};
//# sourceMappingURL=packSchema.js.map
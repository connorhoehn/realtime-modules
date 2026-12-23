# Scenario packs

A scenario pack is one simulated round as data: a brief, a few characters, some
files, and events that happen on a clock. `@connorhoehn/realtime-modules/scenario`
checks packs and plays them. It does no I/O and knows nothing about what a round
is for: a difficult customer call and the rehearsal of a meeting are two folders.

## A small pack, complete

Practise telling a customer that their order is late. Twenty minutes, one
character. The folder is `packs/late-order/`.

`pack.json`

```json
{
  "id": "late-order",
  "version": "1",
  "title": "Tell the customer it is late",
  "minutes": 20,
  "surfaces": ["notes"],
  "competencies": [{ "id": "candour", "name": "Says the hard thing early" }],
  "assets": [
    { "id": "order", "title": "The order", "kind": "csv", "path": "assets/order.csv", "from": "start" },
    { "id": "stock", "title": "Stock, this morning", "kind": "csv", "path": "assets/stock.csv", "from": "stock-arrives" }
  ]
}
```

`brief.md`

```md
# Rosa's order

Rosa expects 40 chairs on Friday. You have ten minutes to prepare and then you call her.
```

`cast.json`

```json
[
  {
    "id": "rosa", "name": "Rosa", "role": "Runs a restaurant", "side": "client", "portrait": "rosa.jpg",
    "voice": { "speaker": "Serena", "instruct": "Friendly, in a hurry." },
    "deflections": ["You would have to tell me that.", "I'm not sure, sorry."]
  }
]
```

`facts.json`

```json
[
  { "id": "opening", "holder": "rosa", "topics": ["friday", "why", "opening"], "text": "We open on Saturday. Without chairs I can't.", "flaw": "short" }
]
```

`events.json`

```json
[
  { "id": "stock-arrives", "when": { "at": 6 }, "does": "drop", "assetId": "stock", "mode": "auto", "required": true },
  { "id": "rosa-calls", "when": { "after": "stock-arrives", "minutes": 4 }, "who": "rosa", "does": "ask", "text": "Hi! Are we still on for Friday?", "mode": "cue", "required": true },
  { "id": "promise", "when": { "on": "scenario.fact-answered:opening" }, "who": "rosa", "does": "ask", "text": "So what can you promise me?", "mode": "cue", "required": false }
]
```

`flaws.json`

```json
[
  { "id": "short", "title": "Twelve chairs short", "where": "assets/stock.csv, row 3", "what": "28 chairs are in stock, not 40.", "answer": "28 can come on Friday and 12 on Tuesday." }
]
```

`rubric.json`

```json
[
  {
    "competencyId": "candour", "lookFor": "Says it is short before being asked, and offers what is possible.",
    "anchors": { "1": "Promises Friday.", "2": "Admits it when pressed.", "3": "Says it early.", "4": "Says it early, with a plan." },
    "evidence": ["The first minute of the call"], "strong": ["Asks what Saturday needs"], "weak": ["Blames the supplier"]
  }
]
```

The two CSV files go in `assets/`. That is the whole pack.

## Writing one

**Events** are the round. `when` takes one of three shapes:

| `when` | Comes due |
|---|---|
| `{ "at": 6 }` | 6 minutes after the start |
| `{ "after": "stock-arrives", "minutes": 4 }` | 4 minutes after that event really fired, or was skipped |
| `{ "on": "asset.opened:order" }` | when the participant does something: a kind of log entry, alone or with what it is about |

Prefer `after` to `at` for anything that answers an earlier event. When the lead
holds that event, what follows moves with it and nobody loses working time.

`does` is `say`, `ask`, `drop` (a file arrives) or `checkpoint` (the participant
shows where they are). An `ask` or a `checkpoint` without `who` is for the lead
to say. `mode: "auto"` fires on the clock. `mode: "cue"` comes due and then waits
for the lead, which suits a question that must not land mid-sentence. Mark an
event `required` when a round without it cannot be compared with the others.

**A file that arrives later** is written twice on purpose: the event drops it,
and the asset's `from` names the event. The check makes sure they agree. Files
for the participant live in `assets/` and nowhere else, because the flaws and the
rubric are in the same folder.

**Facts** are what a character says only when asked, word for word, so everyone
who asks hears the same thing. `topics` are the words that lead to it. Give each
character who holds facts two or three `deflections` for everything else.

**A workspace** (files, a kernel, perhaps an AI agent) is an optional
`workspace.json`: `image`, `files` as `{ "path": "assets/x.csv", "to": "x.csv" }`,
and `agent` with a `model` and a `gate`, the files that must exist before the
agent may do anything but write them.

In place of `gate`, an agent can work in **steps before code**:
`"steps": [{ "file": "spec/intent.md", "title": "Intent", "by": "person" }, { "file": "spec/plan.md", "title": "Plan" }, { "file": "spec/tasks.md", "title": "Tasks", "tasks": true }]`,
one to seven of them (one alone, written by the person, is a plan that somebody accepts before the agent starts). Each step is a file. The agent drafts the one that is
open and nothing else; a person reads it, changes it and accepts it, and the
next opens. With `"by": "person"` the people write the file themselves. With
`"tasks": true`, on one step at most, the file is a checklist whose boxes can
be ticked without undoing its acceptance. The agent writes other files and
runs things only once every step is accepted. Accepting is the host's to
offer and to keep; the pack only names the steps. An event can wait for one of them:
`{ "on": "agent.step:spec/intent.md" }` comes due when that step is first accepted, by the participant or by the panel,
so a teammate speaks once the groundwork is done and not at a minute on the clock. A check, a step of the groundwork
or a question about a decision can be seen the same way: `{ "accepts": "spec/intent.md" }` is that step accepted, by anybody.

**Visits.** A character can come into the round, raise a few points, answer what
they are asked and leave. That is an event with `"does": "visit"`, `who`, and
`"mode": "cue"`: once it is due it waits until the lead lets them in.

```json
{
  "id": "rosa-visits", "when": { "after": "rosa-calls", "minutes": 8 }, "who": "rosa", "does": "visit", "mode": "cue", "required": true,
  "visit": {
    "title": "Rosa comes by", "reason": "She wants a date she can give her guests",
    "opens": "Have you got a minute? It is about Saturday.",
    "points": [
      { "id": "date", "point": "She needs one date", "stored": "What date do I give my guests?" },
      { "id": "again", "point": "Will it happen again", "stored": "And how do I know this will not happen next month?" }
    ],
    "closes": "Good, that helps. Thank you.", "maxLines": 5
  }
}
```

Two to four points, the same for everyone who plays the pack. A host may write
the words as they are needed; the stored ones are for when it does not, so each
must make sense with nothing else around it. A line is at most 200 characters.
`"needs": "release"` keeps a visit back until a release has run. A character's
`intro` is their one sentence when the team is introduced, and `voice.live` is
the voice for words nobody recorded.

A point may have a short `title` for the lead's lists, and `release` (`headline` or
`example`) when what a release really did says it better than the stored words.

**Stages** are the round's parts for the panel's run sheet, in an optional
`stages.json`: `[{ "id": "testing", "title": "Testing", "at": 14 }]`. A visit
belongs to the stage its minute falls in, or to the one it names in `stage`.

**A release** is an optional `release.json`: the workspace `file` the participant
releases, the function it `provides`, what they are told (`says`), and the
`check` script that tries it on the files in `on`, within `seconds`. The script
and its files are the panel's, so they are kept outside `assets/`.

**Checks** are what a good participant can be seen to do, in an optional
`checks.json`. The panel gets them as a list that fills in while the round runs.

```json
[
  { "id": "evidence", "text": "Keeps a core dump before the restart", "done": { "run": "\\bgcore\\b" }, "before": { "run": "\\brestart\\b" } },
  { "id": "tests", "text": "The tests pass", "done": { "run": "cargo test", "prints": "test result: ok" } },
  { "id": "who-pays", "text": "Asks who is billed by the report", "done": { "asks": "partners" } }
]
```

`done` and `before` are each one of `run` (with `prints`, if what it printed matters),
`edits` (a file, or a folder with a `/` at the end), `asks` (a fact), `opens` (an
asset, a file of the workspace, or a place your host writes down, such as
`sheet:teams`), `says`, and `accepts` (the file of a step the agent works in, accepted by anybody). `run`, `prints` and `says` are
patterns, in any capitals, where `^` and `$` are the ends of a line. A check is
done the first time `done` is seen, and missed when `before` is seen first or the
round ends without it. Keep to what the log can show: whether they ran the tests,
not whether they understood them.

**Groundwork** is the quiet beginning, in an optional `groundwork.json`: the
participant reads, runs and says what they think before anybody else speaks.

```json
{
  "says": "Take your time. Read it, run it, and tell me what you see as you go.",
  "atMost": 10,
  "steps": [
    { "id": "crash", "text": "Make it crash", "done": { "run": "depot run", "prints": "segmentation fault" } },
    { "id": "plan", "text": "Say what you will try first", "done": { "edits": "plan.md" } }
  ]
}
```

The participant sees the steps, and they tick by themselves: `done` is written as
in a check. It is over when all are done, when the lead brings the team in
(`bring-in`), or at minute `atMost`. Until then nothing is due and nobody raises a
hand, and every time in `events.json` counts from its end.

**Questions about a decision** are for the lead to ask, in an optional
`decisions.json`. Each comes up the first time the participant does something:

```json
[{ "id": "why-this", "when": { "edits": "src/", "by": "participant" }, "ask": "What else could you have changed here?", "competencyId": "mending" }]
```

`by` is `participant` or `agent`, for a file that was changed; leave it out when it
does not matter who did.

**Runs** are commands anybody can start with one press, in `workspace.json`:
`"runs": [{ "id": "night", "title": "Thursday night", "command": "./depot run thursday" }]`.
An event with `"does": "change"` and a `run` does the same by itself when it fires:
a server is deployed, a second file arrives. With a `who` its `text` is what they
tell the participant; without one, `text` is what the lead reads of it.

**The assistant** in the round, when the host has one, does small pieces of work
that somebody asks it for: a chart, a sorted table. The panel may always ask.
The participant may only when `pack.json` says so, with
`"assistant": { "participantMayAsk": true }`. Leave it out where doing that work
is what the round is about, or where the characters are the ones to ask.

**A version that has been used never changes.** Edit the pack, raise `version`.

`exemplar/` (example answers) and `voices/` (recorded lines) may sit in the same
folder. They are not part of the pack.

## Checking

```ts
import { packFromFiles } from '@connorhoehn/realtime-modules/scenario';

const result = packFromFiles({ 'pack.json': '…', 'brief.md': '…' /* every text file by its path in the folder */ });
if (!result.ok) for (const { path, message } of result.problems) console.error(`${path}: ${message}`);
```

```text
events.json [1].who: "rose" is not in the cast; the pack has "rosa"
events.json [2].when: puts "promise" at minute 25, and the round is 20 minutes long
```

Every problem comes at once. `validatePack` is the same check for a pack that is
already one object. `SCENARIO_PACK_SCHEMA` is the JSON Schema those checks run,
for an editor or a model; `properties.cast` is the part for `cast.json`, and so on.

`packHash(pack)` changes when anything in the pack does. A pack only names its
files, so hash those too and pass them in. A changed CSV is then a changed pack:

```ts
const contentHashes = Object.fromEntries(packFilePaths(pack).map((path) => [path, sha256(readFileSync(join(folder, path)))]));
const hash = packHash(pack, contentHashes);
```

`castLines(pack)` lists every line a character can say, for recording them and for
finding one that was not. It includes what has not happened yet, so it stays on
the facilitator's side, like the pack itself.

## Playing

The host keeps an append-only log. Everything else is worked out from it, so a
restart or a second server needs no recovery.

```ts
const state = reduceScenario(pack, log, Date.now());

for (const event of dueEvents(state)) {                                   // on each tick
  const answer = commandToEntry(state, { type: 'fire', eventId: event.id }, system);
  if (answer.ok) append(answer.entry);                                    // the store adds seq and at
}

const answer = commandToEntry(state, commandFromTheLead, lead);           // hold, release, skip, set-pace, …
if (!answer.ok) show(answer.refusal);                                     // a sentence for a person

send(participantView(pack, state));                                       // the only thing a participant is sent
```

`checkStandings(pack, log)` says how the pack's checks stand, each with the entry
that settled it. Hand it the log with whatever else the host has in the order it
happened: a line of a transcript is `{ kind: 'said', actor, data: { text } }`, and
a teammate's own words name the fact in them as `data.fact` of `cast.said`.

`newlySeen(pack, state, entries)` gives the entries to append for what the log shows
for the first time: a step of the groundwork, and a question about a decision
(`state.decisions`, each with the `seq` it is about). Call it when the log has
grown. The lead answers a question with `ask-decision` or `pass-decision`. A host
may raise one of its own: `scenario.decision-raised` with its words in `data.text`.

- **Two servers.** Both may write a firing down; the first counts. Before
  speaking a line, read the state again and act only when the event's
  `settled.seq` is your own entry's.
- **Visits.** `let-in` brings a visitor in, `later` puts them off, `skip` leaves
  them out. While somebody is in (`state.here`), `steer` tells them what to press
  on and `thank` sends them off. `introduce` has the team say who they are, and
  the participant may `ask-in` a character. One character is in at a time. The
  host writes `cast.said` and `cast.left`; what comes `after` a visit counts from
  when they left.
- **Hands.** `state.hands` is who wants to speak, for the lead: an answer
  somebody has first, then the planned lines that are due. `fire` or
  `answer-fact` lets one in, `later` puts a planned line off, `pass` drops an
  answer, and `ask-around` is "Anyone else?". The host raises the answers: it
  writes `cast.hand` with the `factId` (or an `eventId`, to bring a planned line
  early), `why` (`asked` or `more`) and the `question`. A newer one takes the
  place of the one before.
- **Releases.** The host writes `release.made` when the participant releases and
  `release.ran` with the check's result. `participantView` gives the versions and
  why one did not start, never the numbers.
- **Holds.** `hold` with an event stops that event; `hold` with `"all"` stops the
  round's clock. `release` alone ends the round's hold, and an event held by
  itself is released by name.
- **Pace.** `set-pace` with `1.25` gives a quarter more time for everything still
  to come. It takes a reason, and may be set before the start.
- **Triggers** ignore what the panel does in the room, so a facilitator
  opening a file sets nothing off.
- **The end** is always a person's `end`. The clock runs on past `minutes`.
- **The report.** `comparability(state)` says whether every required event was
  faced, and which were late, early, held or skipped, with the reasons.
- **Never send the pack, the state or `castLines` to a participant.** They hold
  what has not happened yet. `participantView` is built field by field, so a
  field added to a pack stays inside until someone names it there.

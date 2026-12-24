# Changelog

## Unreleased

- **MediaStore** (`./fileupload`, additive): a content-addressed store for media and model files. `FolderMediaStore` is its folder backend: `put` (stream or buffer, hashed while streaming, one object per sha256, optional `maxBytes` and MIME `type`), `stat`, `open` with an inclusive byte range, `url` (the host's route, `/media/<sha256>` by default; the interface allows a signed URL later), `list` by logical-key prefix, `link` and `resolve` (logical key to sha256). `createMediaHandler(store)` is a framework-free `(req, res, sha256?)` handler serving GET/HEAD with `Range` (200, 206, 416), `Accept-Ranges`, the stored `Content-Type`, an ETag of the sha256 and an immutable cache header. No cloud backend ships (no cloud SDK); the interface comment maps one. `FileBlobStore` and `FileUploadService` are unchanged.

## 0.173.0 — 2026-12-23

- **`./scenario`: an agent that works in steps before code.** `PackAgent.steps` (`PackAgentStep`: `file`, `title`, `by: 'person'`, `tasks`) names one to seven files, in order, that an agent drafts one at a time and a person accepts before any code is written; with `tasks` a file is a checklist whose ticks leave it accepted. In `workspace.json`, in place of `gate`. The pack check refuses `gate` beside `steps`, a file named twice and a second checklist. Accepting, and holding the agent to it, is the host's.
- **`./scenario`: an event can wait for a step.** The log kind `agent.step` (its `ref` is the step's file, `data.action` is `accepted` or `reopened`) joins `SESSION_LOG_KINDS`, so `{ "on": "agent.step:spec/intent.md" }` is a time an event can have; `validatePack` holds the file to the pack's own steps, and the panel accepting a step counts as much as the participant doing it.
- **`PackSeen`: `accepts`.** `{ "accepts": "spec/intent.md" }` is seen when that step is accepted, so a check, a groundwork step or a question about a decision can hang on it; `validatePack` holds the file to the pack's steps.

## 0.172.0 — 2026-12-23

- **`./scenario`: a round can begin quietly.** An optional `groundwork.json` (`ScenarioPack.groundwork`): what the lead says, the participant's own steps, and the minute it is over at the latest. Until then no event is due and no hand goes up, and every `at` counts from its end. The new command `bring-in` ends it. `ScenarioState.groundwork` and `participantView(...).groundwork` say how it stands; what shows a step stays with the panel.
- **`./scenario`: questions about what the participant just did.** An optional `decisions.json` (`panelOnly.decisions`), `ScenarioState.decisions`, and the commands `ask-decision` and `pass-decision`. `newlySeen(pack, state, entries)` gives a host the entries to append. A host may raise a question with words of its own.
- **`./scenario`: runs and changes.** `PackWorkspace.runs` are commands with a button; an event that `does: "change"` runs its `run` in the workspace. The engine runs nothing itself.
- **`PackSeen`: `edits` takes `by`**, `participant` or `agent`.
- **`./scenario`: a director can propose.** Somebody besides the pack, such as a model, may put up a hand (`cast.hand` with `by`, and with `words` of its own), a question (`scenario.decision-raised` with `text` and `by`) or a change of the pack's (`scenario.change-offered`). All of it waits for the lead, who has the commands `let-say`, `pass-change`, and `pass` with a `handId`.
- `ScenarioState` has a new field that is always there, `decisions`. A page that builds a state by hand adds it. A pack without the new files plays as before.

## 0.170.0 — 2026-12-23

- **`./scenario`: whoever wants to speak raises a hand.** `ScenarioState.hands` is the queue a lead looks at: who, the words, why (`asked`, `planned` or `more`), and whether it waits for the lead. A planned line that is due is a hand by itself; a host raises an answer with the new entry `cast.hand`. New commands: `pass` drops an answer, `ask-around` is "Anyone else?" (`ScenarioState.askedAround` says whether somebody had something), and `later` now also puts off a planned line that is no visit. New entries: `cast.hand`, `cast.passed`, `scenario.asked-around`. The participant's view has none of it.

## 0.169.0 — 2026-12-22

- **`./scenario`: a pack can say what the panel should see a participant do, and the list fills in by itself.** An optional `checks.json` (`ScenarioPack.panelOnly.checks?: PackCheck[]`): each check has a `text`, what shows that it is `done`, and what it has to come `before`, by a command and its output, an edited or opened file, a fact that was asked for, or something said. `checkStandings(pack, log)` answers `done`, `missed` or `open`, with the entry that settled it. `validatePack` refuses a pattern that does not compile and a fact or an asset that does not exist. A pack without the file has the hash it had.
- **`./scenario`: a workspace can begin with something running, and open in a terminal.** `PackWorkspace.start?: string` is a shell command the host runs once the files are there and again after the container was stopped; `PackWorkspace.opens?: 'terminal'` asks for one terminal instead of the files. Both optional, checked by `validatePack` and in `SCENARIO_PACK_SCHEMA`.

## 0.168.0 — 2026-12-22

- **`./scenario`: characters who come in.** An event can be a `visit`: a character joins, raises two to four points, answers and leaves. It waits for the lead (`let-in`, `later`, `skip`, `steer`, `thank`), and one character is in the room at a time. `introduce` has the team say who they are, and the participant may `ask-in` a character. New log entries `cast.introduced`, `cast.joined`, `cast.said`, `cast.left`, `scenario.event-later`, `scenario.steered` and `scenario.thanked`; new in `ScenarioState`: `here`, `said`, `steers`, `introduced`, `introductions`, and `visit` on an event, whose status is then `pending`, `waiting`, `in`, `left` or `skipped`.
- **`./scenario`: stages and releases.** Optional `stages.json` and `release.json`. `release.made` and `release.ran` are entries, `ScenarioState.releases` has what came of them, and `releaseResult` reads what a check script printed. `packFilePaths` lists every file a pack names, the check's included; `packHash` now asks for the hashes of those.
- **`participantView`** gains `inRoom`, `said`, `introduced`, `release` and `releases`, and holds no visit, point or number. Pages that build it by hand add the new fields. A pack without any of this plays, and hashes, as before.

## 0.167.0 — 2026-12-22

- **`./scenario`: a pack can say that its workspace has an app to look at.** `PackWorkspace.app?: { port: number }`, 1024 or more, checked by `validatePack` and in `SCENARIO_PACK_SCHEMA`. A host can show what answers on that port beside the workspace's files.

## 0.166.2 — 2026-12-22

- **A page call outlives the rejoin grace of whoever dropped.** When one of two people lost their connection and did not come back within the grace, the call was ended for the other one too, though the same person pressing Leave would have left them in it. A lobby where one person may be alone (a page call nobody was rung for, a `room:`) now keeps its call, and the one who dropped can join it again. A direct call, and a call that rang somebody, end as before.
- **The end of a grace is told.** People still in the call were told the dropped person was reconnecting (`user-status: left` with `rejoinGraceMs`) and then nothing, so they read "reconnecting" from then on. They now get `user-status: left` without it, `reason: 'rejoin-grace-expired'`, also when somebody else's arrival had ended the grace early.

## 0.166.1 — 2026-12-22

- **`join` after everyone dropped at once gives each person their seat.** The last connection to go is held on the call's roster for the rejoin grace, so the call's record survives. That held connection counted as the person being in the call elsewhere, so pressing Join again was answered `answered-elsewhere`, and the call then ended for whoever had come back. `join` and `accepted` now treat a held seat as free, as `participant-state` did.

## 0.166.0 — 2026-12-22

- **`./scenario`: a teammate who does not know is on the record.** `ScenarioState.deflections` lists each time somebody said they do not know, with its moment, and `participantView(...).deflections` gives the participant the words that were said to them. Before, only the voice said it, so without one it reached nobody. Pages that build either object by hand add the new list.

## 0.165.0 — 2026-12-22

- **`collabDocs({ onDocumentEdited })`** tells the host who edited a document, once for each update that changed it, with the context the connection was admitted with and Yjs's transaction. A host can keep a record of who worked on what without asking the client. A failing hook never fails the edit.
- **`./sheet`: `editedSheets(transaction)`** names the sheets somebody changed. A sheet filled from its file by whoever opened it first is not counted as their edit.

## 0.164.0 — 2026-12-22

- **`./scenario`: a pack says whether the participant may ask the assistant for work.** `ScenarioPack.assistant?: { participantMayAsk: boolean }` (`PackAssistant`), checked by `validatePack` and `packFromFiles`, in `SCENARIO_PACK_SCHEMA`, and explained in `docs/scenario-packs.md`. A pack that leaves it out does not allow it, and its hash is what it was.
- **`./agent-streaming`: `textMessageStart(id, role, name?)`** says who wrote a message, as AG-UI's optional `name` on `TEXT_MESSAGE_START`, for a conversation several people share.

## 0.163.0 — 2026-12-22

**New subpath `./scenario`**: simulated rounds as data. A scenario pack is a folder (brief, cast, files, facts, timed events, what the panel looks for), and the engine checks it and plays it. Pure and browser-safe: no I/O, timers or React.

- **Packs**: `packFromFiles` puts a folder's text files together and `validatePack` checks a pack object; both give every problem at once, with its path, in plain words. `SCENARIO_PACK_SCHEMA` is the JSON Schema those checks run. `packHash` pins a pack's content, and its files' when given their hashes (`packContentPaths` lists them). `castLines` lists every line a character can say.
- **Rounds**: `reduceScenario(pack, log, now)` works the round out from the session log every time; `dueEvents` says what to fire; `commandToEntry` turns a command (start, hold, release, fire, skip, answer-fact, deflect, set-pace, end) into a log entry or a sentence saying why not. `comparability` reports which required events were faced and which were late, early, held or skipped.
- **Participants**: `participantView` is the only thing to send them. It is built by naming its fields, so a field added to a pack does not leak.
- `docs/scenario-packs.md` teaches pack writing with one small complete pack, which the tests check.

**New subpaths `./sheet` and `./sheet/client`**: a spreadsheet several people work in at once.

- **`./sheet`**: a shared sheet in a Y.Doc, with no React and no socket. `openSheet(ydoc, name?)` gives snapshots, ops, an observer and an undo of your own changes; `seedSheet` fills an empty sheet and is safe to run twice at once. Rows and columns have stable ids, so concurrent edits, inserts, deletes and sorts for everyone converge without losing or moving a value. `evaluate` works out formulas (arithmetic, comparisons, `SUM AVERAGE COUNT COUNTIF MIN MAX IF`, a column by title, this row's cell in square brackets); a mistake or a cycle is a value with a plain sentence, never an exception. `viewRows` is one person's own sort, filter and search. `sheetFromCsv` guesses column types; `sheetToCsv` makes text that starts a formula safe. Limits: 5,000 rows, 60 columns.
- **`./sheet/client`**: `useSharedSheet({ ydoc, awareness, name?, actor })`, with the person's own undo and view, `applyViewForEveryone`, the other people's active cells and the cells they changed last. Recipe: `docs/recipes/shared-sheet.md`.
- Presence over a shared document (publish throttled, heartbeat, drop a closed tab) moved out of `useCollaborativeDiagram` into one internal hook that the diagram and the sheet share. The diagram behaves as before.

A host can mount the hooks with no socket, and a deck that carries its own Sources slide shows its sources once (agent-portal D-17, D-18). Additive: a deck looks the same as before unless the host sets the new `sourcesPages` option.

- **`inertGateway`** (D-17), exported from `./client` and `./client/ws`: the gateway context for a host with no realtime deployment. `connectionState` stays `disconnected`, every outbound call does nothing, no message ever arrives and `rest` is null. Mount it with `<GatewayContext.Provider value={inertGateway}>`; it is one frozen object, so `useGatewayOptional() === inertGateway` tells "not configured" from "down".
- **`layoutDeck` option `sourcesPages: 'unless-own'`** (D-18): the generated Sources pages are left out when the deck has its own slide with id `sources` that names, in its body or speaker notes, the title of every source the other slides cite; footers then count only the deck's slides. A missing source brings the pages back. `optionalSource` exempts sources the slide need not name (examples, placeholders). The default, `always`, adds the pages as before.
- **No repeated slide id** (D-18): a generated page whose id a slide of the deck already has takes the lowest free `sources-N` (`sourcesPageIds`), in `layoutDeck` and `renderDeckPreview`. This applies without the option, and only to decks that have a slide called `sources` (or `sources-N`); the drawing is unchanged. A host that looked for a second scene with id `sources` finds `sources-1`.
- Tests: `test/client/inertGateway.test.tsx` reads the hooks from what the `./client*` subpaths export and mounts each one under the inert gateway, so a new hook fails until it has a row there and mounts; `test/deck/ownSourcesSlide.test.ts`.

- **CI install**: `npm ci` (in `.github/actions/install`) runs with install scripts off and is retried with backoff. 0.161.0's "Typecheck, lint and contract" job failed inside `npm ci`: preparing the github: dependency distributed-core ran a nested `npm install` that compiled its devDependency lz4 with node-gyp, and the compile failed on the Node 22.23.5 headers ("'StackTrace' has not been declared") in that one job while the seven other jobs of the same run, on the same Node, passed. So it was flaky rather than a broken dependency, but nothing here needs lz4. `npm_config_ignore_scripts` is set in the step's environment because only the environment reaches npm's nested git-dependency installs. It also means no package's install script runs while the dependency token is in the git config. The github: dependencies track their `dist/`, so skipping their `prepare` loses nothing.
- **Breaking-change notes added** to 0.160.0 and 0.160.1 below: they changed what `userId`, `localParticipantId` and `activeSpeakerId` on the dock props mean.
- **A viewer on two devices** (G-R3): since 0.160.1 both seats of one person carry the same `userId`, and `localParticipantId` is that user id. `conversationCallDockProps` passes both seats through with `isLocal` true only on this device's seat (new test: "the viewer seated on two devices", `conversationCallDockProps.test.tsx`). ui-components' `CallDock` before 2.562.1 dropped every seat whose `userId` matched `localParticipantId` except the first, so the viewer's other device had no tile. Use ui-components 2.562.1 or later with 0.160.1 or later.

## 0.162.0 — 2026-12-08

Bullets slides look designed in every deck style, and a Sources list a few rows past one page stays on one slide (ledger K-1, W-13).

- A bullets slide used to be a plain numbered list on the background. Each bullet is now a row with a numbered marker, and the first bullet leads: it is set larger (in the headline face) and emphasised. Bold fills every row (the lead on the accent with a gradient, the rest in two alternating tints) with accent chips and an accent band down the slide's left edge; playful rounds the rows, uses round chips and cycles them through the series colours; corporate keeps square chips, near-square rows and a narrow solid band; editorial sets serif numerals on hairline rules, the lead in a tinted panel under an accent rule, with a dark band on the left edge; minimal keeps hairlines and puts an accent bar beside the lead.
- Rows take the height their text needs, grow together (and the lead further) while there is room, then open the gaps and share what is left. Growth is measured in bold, so styled runs never re-wrap a grown row past its frame. When the text does not fit at the base size, rows shrink in proportion and each overflowing row is still reported as `bullet n`. Eight one-line bullets fit, as before; `slideCapacity('bullets')` reports the new row geometry, and `BULLET_ROWS`, `bulletRowBase`, `bulletChip` and `bulletTextWidth` are exported from `./deck/layout`.
- A Sources slide that runs past one page first tries the same rows in a denser table (13 pt type, tighter rows; `SourcesSlide.dense`), which holds about twelve rows, before collapsing sources by conversation and only then paginating. A deck citing nine separate records (the Work status deck) now has one Sources slide instead of eight rows plus one.
- Same layout output for SVG, PNG, PDF and .pptx; no painter changes. Tests: `test/deck/designedBullets.test.ts`; layout and region snapshots recaptured.

## 0.161.0 — 2026-12-08

A deck that quotes many messages keeps one Sources slide (ledger CO-7). The Sources slide paginated at about eight one-line rows, so a deck citing more than that spilled onto "Sources (2 of 2)". Now, when one row per source would overflow the page, the slide compacts: sources of the same conversation collapse into one row reading "12 citations from Ana, Ben, Chen +2 more" with the conversation's name in the document cell. Twenty-four messages from three conversations fit one slide in every style. Decks whose rows already fit render unchanged; the speaker notes still list every source.

- `DeckSource` gains two optional fields: `group` (the conversation or collection the document belongs to, by a human name, at most 160 characters) and `author` (at most 80). Sources without a `group` collapse by `documentId`, so several anchors of one document share a row.
- `groupDeckSources(sources)` returns the compact rows with the sources each stands for; `sourcesSlideRows(sources)` and `SOURCES_ROWS_PER_SLIDE` (8) give the rows a single-slide renderer shows.
- `layoutDeck` tries the compact rows before paginating, and paginates them only if they still overflow. `renderSlideSvg` (and so the preview) and `renderPptx` show the compact rows past eight sources; the .pptx notes keep the full list.
- Tests: `test/deck/compactSources.test.ts` (grouping, the one-slide layout in every style, SVG and .pptx, validation). `polish.test.ts`'s pagination fixture now cites distinct documents so it still paginates.

## 0.160.1 — 2026-12-08

**BREAKING (in a patch release):** `ConversationCallDockProps.localParticipantId` is now the viewer's user id, not the viewer's media participant id, and `activeSpeakerId` is the speaker's user id, not their media participant id. A host that compares either with `participants[].id` (the seat id) or with a media id no longer matches anything. Compare them with `participants[].userId` instead, and find the viewer's own seat with `participants[].isLocal` (one person on two devices has two seats with the same `userId`). A dock from ui-components needs 2.562.1 or later to draw both of those seats.

The viewer's own tile reads "You" again. 0.160.0 moved a dock tile's `userId` to the person's user id, but `localParticipantId` stayed the media id; ui-components' tile row picks "You" as the tile whose `userId` equals `localParticipantId` and draws every other tile as remote, so in a call with media the viewer's tile showed as a remote "Vera Green, muted" (found by the portal's meeting-assistant walk, step G1).

- `conversationCallDockProps`: `localParticipantId` is the viewer's user id, and `activeSpeakerId` goes out as the speaker's user id (a speaker measured by media id maps to its person), still never the viewer.
- Tests: `conversationCallDockProps.test.tsx` gains "a three-person gallery marks exactly the viewer's tile local, matched by user id (G1)" (with M-10's ring placeholder still matched by user id) and a speaker-by-media-id case; the hook test expects `localParticipantId: 'u-alice'`.

## 0.160.0 — 2026-12-08

**BREAKING (in a minor release):** `ConversationCallDockParticipant.userId` is now the person's user id; it was the media participant id (`<userId>-<stamp>`). A host that read the media id from `userId` must read the new `mediaParticipantId` instead; one that passed `userId` to a `*For(userId)` lookup keyed by user id now gets matches. This release left `localParticipantId` as the media id, so ui-components drew the viewer's own tile as a remote person; skip 0.160.0 and take 0.160.1 or later, which carries the second half of this change.

A dock tile's `userId` is the person's user id, and a call whose last two sockets drop together waits for them; the client hook learns after a reconnect whether its call is still on. From the agent-portal ledger (M-10, D-9).

- `conversationCallDockProps` (M-10): a tile's `userId` was the media participant id (`<userId>-<stamp>`), so every `*For(userId)` hook on the dock (`highlightFor`, `handFor`, `accessFor`) saw media ids and never matched a user. It is now `ConversationCallParticipant.userId`; the media id rides in the new optional `mediaParticipantId` field (optional so hosts that build their own tiles keep compiling). `id` (the tile key) is unchanged.
- `CallService` (D-9): when a call's last socket drops while a rejoin grace is already running (the other person dropped moments before, on this node or another), the call joins that grace instead of ending at once. The held client stays on the state store's roster so a rejoin on any node still finds the call; the grace timer never counts it and purges it when it decides. One person back is not enough: the grace keeps running until a second one returns, and ends the call as before if nobody does. Disconnects of one call are serialized, so two sockets closing together read each other's departure. `status` and the lobby watch keep listing a held call while nobody's socket is up.
- `useConversationCall` (D-9): after a reconnect it asks after the call it held. The first `active-call` / `lobby-occupancy` answer for its lobby that does not list that call, or a `not-in-call` refusal of its re-announce, ends the call with reason `call-gone` (nobody sends a dropped socket its call's `ended`). Later snapshots stay discovery only.
- Tests: `test/call/call-service-rejoin.test.ts` gains "the last two sockets dropping together (D-9)" over no store, the in-memory store and the Redis double; `call-service-on-call-started.test.ts` and `test/server/calls-socket-close.test.ts` now expect the joint drop to be held, then end once at the grace's end; `useConversationCall.test.tsx` gains three reconnect cases; the dock tests check `userId` and `mediaParticipantId`.

## 0.159.1 — 2026-12-02

Guest aliasing reads only named id fields. Found by the portal's interview walk: a host frame carrying `from: 'milo'` made the word `milo` an "id", and its alias then replaced `milo` inside other fields and keys of later frames, so the guest's page no longer recognised the assistant's lines.

- An id is a value under a named id key (`userId`, `callerId`, `participantId`, `hostUserId`, `removedBy`, any key ending in `userId(s)`, ...) or a key of `invites` / `readBy`. The generic words `from`, `to`, `user`, `host`, `owner`, `caller`, `actor`, `author`, `presenter`, `sender` no longer count; `by` counts only in the call module's own frames (`type: 'call'`).
- A known id is replaced inside id-bearing fields only (id keys, keys ending in `id`/`ids`, `channel`, `lobbyName`, `room`), whole or inside a compound media id. Free text (a message body, a display name) and ordinary object keys are never rewritten.
- Tests: `test/server/guest-aliases.test.ts` gains "words that are not ids stay as they are".

## 0.159.0 — 2026-12-02

Guest aliasing: a guest's socket reads opaque participant ids, never a real user id. Additive: nothing changes unless a host wires the two hooks.

- **`createGuestAliasing({ store, scopeOf, keep? })`** (`/server`) returns `filterClientMessage(inner?)` and `transformInbound`. For a socket whose auth context `scopeOf(ctx)` names a guest scope, the last-mile filter swaps every real user id in every frame (call invite / join / accepted / declined / cancelled / ended / participant-state / user-status / status / active-call / lobby-occupancy / call-meta / invite-expired / mute / remove / transfer-host, chat, presence, reactions: id fields, any key ending in `userId(s)`, compound media ids such as `<userId>-<stamp>:screen`, and the keys of id-keyed maps such as `invites`) for an alias `p_` + 22 base64url characters. The guest's own id stays. `transformInbound` reverses the aliases in the guest's frames before any service reads them, so services see real ids as before. Sockets that are not guests pass through untouched; the host's own filter runs first and its refusal stands.
- **`GuestAliasStore`**: `InMemoryGuestAliasStore` and `RedisGuestAliasStore(redis, ttlSeconds = 12 h)`. The Redis store mints with HSETNX, so every node agrees on one alias per (scope, real id); aliases are random, never derived from the real id, and stable while the scope lives. `aliasFor(scope, realId)` also serves a host's REST answers (e.g. naming the lead's tile).
- **`transformInbound`** is a new `WsHandlerOptions` / `attachRealtime` option: rewrite or drop (null, throw) a parsed frame before its service reads it, in the connection's frame order.
- Tests: `test/server/guest-aliases.test.ts` (every outbound frame type, one alias per person, non-guests unchanged, two nodes over one Redis, and a guest in a real call over sockets addressing staff by alias).

## 0.158.0 — 2026-12-02

Moderation and channel ownership for chat, and well-formed deck text. Additive: nothing changes unless a host turns it on or calls it.

- **Moderator removal of a message.** `ChatService.removeMessageAsModerator(channel, messageId, { removedBy, reason? }): Promise<ChatModerationResult>` (`{ ok: true, message }` or `{ ok: false, code: 'bad-request' | 'not-found' | 'store-failed' }`) is for server code that has already decided. It marks the message deleted exactly as the author's delete does (text blanked, metadata replaced so its attachments go, `deletedAt` set, `onMessageChanged` fires with kind `deleted`), keeps `metadata.moderation = { removedBy, removedAt, reason? }` (reason trimmed and cut to `MAX_MODERATION_REASON_LENGTH`, 500), persists first, and sends everyone on the channel `messageDeleted` carrying the same `moderation`. A message already deleted is answered as it stands. A client may send `{ action: 'removeMessage', channel, messageId, reason? }`; it is refused (`forbidden`) unless the new host option **`authorizeModeration(request: ChatModerationRequest)`** answers true for that connection and message (a throw is a no, and absent means always refused). The router check for the frame is `subscribe`, since a moderator need not be able to post. `ChatModeration` and `messageModeration(message)` are exported from `./chat`; on the client, **`useChat().removeMessage(messageId, reason?)`**, `ChatModeration` and **`removedByModerator(message)`** (null for an author's own delete), and `useChat` keeps the frame's `moderation` on the deleted message's metadata.
- **Channel ownership guards.** The host option **`protectLastOwner`** (off by default) makes `removeMember` refuse removing, or the leaving of, a closed channel's last active owner with the new `last-owner` error code. **`ChatService.transferOwnership(channel, fromUserId, toUserId, { keepOwnership?, name?, actorName?, clientId? }): Promise<ChatOwnershipTransferResult>`** and the frame `{ action: 'transferOwnership', channel, userId, keepOwnership?, name? }` (from an active owner, to another active member) make the target an owner and, unless `keepOwnership`, the giver a plain member; the thread gets a stored membership line with `event: 'ownershipTransferred'` and `keptOwnership`, and everyone gets `membersUpdated`. On the client, **`useChatMembers().transferOwnership(userId, { keepOwnership?, name? })`**.
- **Deck text is well formed.** `validateDeckSpec` strips C0 control characters other than tab, line feed and carriage return, DEL, unpaired surrogates and U+FFFE / U+FFFF from every string in the spec before any other rule runs, so a valid spec always exports as well-formed XML and a text made only of them is refused as empty. The caller's object is not changed. **`stripControlCharacters(text)`** is exported from `./deck`. The deck engine reports no version of its own, so nothing else moves.
- Docs: `docs/recipes/chat.md` "Moderation and channel ownership".
- Tests: `test/chat/ChatService.moderation.test.ts` (removal by the server verb and by the frame, the host check refusing, throwing and absent, not-found, a store failure, the author's delete carrying no record, the last-owner guard off and on, transfer by frame and by server code, refusals), `test/deck/controlCharacters.test.ts` (stripping, every field, the empty case, the exported .pptx), and additions to `test/client/useChat.test.tsx` and `test/client/useChatMembers.test.tsx`.

## 0.157.1 — 2026-12-01

Pins move: service-runtime 0.7.3 to 0.8.1 (b4dcec13), distributed-core 0.51.2 to 0.52.0 (db7d7299), and the dev pin on event-catalog 0.10.7 to 0.10.9 (2b7bcc30). No code change.

## 0.157.0 — 2026-12-01

A running call is joinable by anyone who may read its conversation, and it ends cleanly. Additive except the two behaviour changes below, which only open or close calls the old rules left stuck.

- **Joining a call that rang people.** `CallService` now admits `accepted` from someone who was not rung, on a call that rang people, when the lobby is not a direct message, the frame names the call's own lobby, and the host's `authorize` hook (and `lobbyGuard`) passed the frame. Before, only a call that rang nobody (a page huddle) was open, so a third person on the conversation got "Not in this call" and their client hung on "Connecting…". A DM's call stays closed to outsiders. Refusals of `accepted` and `join` (unauthorized as well as `not-in-call`) now carry `action`, `callId` and `lobbyName`, and `useConversationCall` ends a refused join in phase `failed` with `error: { message, code }` (`code` is `not-in-call` or `join-refused`) instead of hanging.
- **Ending at one seat.** A call that rang people now closes when an explicit leave (`ended`, `cancelled`) leaves it one seat, on this node or across the cluster, as a DM already did. A page huddle and a `room:` lobby (a meeting room) may still hold one person. A dropped connection already closed it at one seat after the rejoin grace; that is now covered by a test. On the client, when the last other person leaves, `useConversationCall` sends `ended` (targeted at yourself) before ending locally, so the gateway never keeps a one-person "live" call that your next call walks back into.
- **`CallService.lobbyOccupancy(lobbyName): Promise<CallLobbyOccupancy>`**: the public form of what `status` / `watch` answer (who is in a lobby's call, cluster-wide when there is a state store). **`CallService.liveLobbies(): string[]`**: the lobbies with a call this node is tracking, sorted, without expired unanswered rings. Hosts that read the private `buildLobbyOccupancy` / `activeCalls` should move to these.
- **Ring titles.** `useConversationCall().start(targets, { title })` sends `title` on the invite (for a page call, the page's name). The server trims it, removes control characters, caps it at 200 characters and drops anything that is not a string; replayed rings keep it. `IncomingConversationCall.title?` carries it to the people rung, and `CallInvite.title?` is typed.
- Tests: `test/call/call-join-running.test.ts` (with and without a state store: an authorized outsider joins a rung group call and all three seats see each other; an outsider in a DM lobby is refused; a frame naming another lobby is refused; an `authorize` refusal names the call; the call closes at one seat by leave and by dropped connection; a page huddle keeps one person; ring titles), `test/client/conversation-calls/joinRunningCall.test.tsx` (the peer-left `ended`, a refused join is `failed`, an incoming ring's title).

## 0.156.0 — 2026-11-28

Editable regions say how their text is painted, and the engine draws picker artwork, so a host's in-place editor and graphic picker can look like the slide. Additive; scenes are unchanged.

- **`EditableRegion.text?: RegionTextStyle`** on text fields (`text`, `runs` and `figure` kinds; icons, charts, images and graphics have none): `{ fontFamily, officeFamily, fontSize, fontWeight, italic?, color, align, lineHeight, letterSpacing?, uppercase?, background? }`, taken from the painted element. `fontFamily` is the open family the previews paint (`Carlito`, `Liberation Sans`, `Gelasio`) and `officeFamily` the metric-compatible family the PowerPoint file names (`Calibri`, `Arial`, `Georgia`). `fontSize`, `lineHeight` (baseline to baseline) and `letterSpacing` are stage points on the 960 x 540 stage, so a host scales them by its rendered stage width / 960. `fontWeight` is 400 or 700. `uppercase` is set where the slide paints capitals (eyebrows, timeline dates) while the value keeps its case. `background` is the solid colour painted behind the text (the topmost opaque rect under its centre, a table row's fill, else the slide background), absent over a photograph, so an editor can cover the old text in the slide's own colour. Table cells carry their cell's weight and colour, left aligned at 1.2 line pitch.
- **`graphicSvg(name, colors, { on?, background?, step? })`** returns a standalone `<svg viewBox="0 0 W H">` string of a graphic in its authoring box, tinted from the theme colours (`background`, `text`, `accent`, `accentInk`) exactly as `graphicElements` tints it, with no width or height so it fills any tile. Transparent unless `background: true`. Throws on an unknown name.
- **`iconSvg(name, { color?, strokeWidth? })`** returns a standalone 24 x 24 `<svg>` of an icon, stroked in `currentColor` by default. `ICON_PATHS[name]` stays the raw path data for hosts drawing their own `<svg>`.
- Both are browser-safe and exported from `@connorhoehn/realtime-modules/deck/layout`, with `RegionTextStyle`, `GraphicSvgOptions` and `IconSvgOptions`.
- Tests: `test/deck/regions.test.ts` checks every text region in all five styles has a style and no other kind does, the title's style is its element's, eyebrows and timeline dates are marked uppercase with values in their own case, backgrounds are the slide's or a fill's, and table cells are styled; `test/deck/artwork.test.ts` draws every graphic and icon.

## 0.155.0 — 2026-11-28

A polish release of the deck engine, from building the portal's sample decks. Scenes change shape on the affected layouts; no API is removed.

- **Cards** stack their content from the top: the badge, then the title, then the text, together. Cards are sized to the tallest card's content (at least 55% of the body) and the row is centred, instead of a full-height card with the badge at the top and the words anchored to the foot.
- **Key figures** keep a figure and its label together: the label sits under the number (after the short rule when there is context) and the context under the label, in every style. Tiles are sized to their content (at least 60% of the body) and centred; minimal's label is no longer pinned to the foot and playful's tiles lose the gap under each value.
- **Corner decorations** bleed off the top-right only for one continuous shape (`CORNER_BLEEDS`: `blob`, `blob-pair`, `corner-rings`, `corner-arcs`, `half-circle`). Scattered pieces such as playful's `confetti` and the `squiggle` now sit inside the stage, so no piece is cut on title and closing slides.
- **The Sources slide paginates.** Rows fill the body region at the table's tightest padding, then continue on `sources-2`, `sources-3`, ...; with more than one page the titles read "Sources (1 of 2)". Each page's notes list its own sources, the footer counts every page, and the pages carry no bindings (`editableRegions` returns `[]`). `paginateSources` is exported from the layout module.
- **`DeckSource.documentLabel`** (optional, at most 160 characters): a human name for the cited document. The Sources slide's Document column shows it (as the link when `sourceLink` gives one) in place of the raw `documentId#anchor`; without one, the reference is shown in italic muted ink. Speaker notes keep both: `title — label (reference)`.
- **Emphasis runs apply only to the fields written as runs.** A run-styled title or bullet is restyled where it is painted (`title`, `bullets[i]`), not wherever its text repeats: an agenda entry naming a slide's styled title is plain text.
- **The `timeline` illustration** is redrawn as three milestone flags on stems over a baseline, so it reads at the 72 pt a title decoration gets instead of blurring into a blob.
- **Line charts fit their value axis.** `axisIncludesZero(kind, values)`: bars, stacked bars and pies keep zero, because a bar's length is its value. A line reads by its shape, so when its values all sit on one side of zero and their spread is under half the largest magnitude, the axis is fitted to them, with half the spread of margin below and a quarter above (never past zero) and steps of 1, 2 or 5; a QBR line of 104 to 109 lays out on 100 to 115 instead of a flat band on 0 to 125. `niceAxis(values, { zero })` takes the option; the .pptx chart writes the same range.
- Tests: `test/deck/polish.test.ts` covers Sources pagination in all five styles (pages fit the body, every source once in order, no bindings or regions, notes per page, footer totals), document labels and their validation, plain agenda entries, decoration bounds for every corner graphic and the gallery deck, the axis rule, and card and figure spacing. The layout and regions snapshots were recaptured.

## 0.154.0 — 2026-11-28

Editable regions: every laid-out slide says where each editable field sits and which spec field it came from, so an editor can let a person click a title, a card's text, an icon or a figure on the slide and edit it in place. Painters ignore the new fields; scenes only gain `bind`.

- **Bindings.** Scene elements carry an optional `bind: { path, kind }` (`Bind`, `BindKind`: `text`, `runs`, `icon`, `graphic`, `chart`, `image`, `figure`), and `TextParagraph` an optional `bind` where one element paints a list of fields. All 23 layouts bind every element that shows spec content; decorative shapes, generated labels (row numbers, `STEP n`, `THE TAKEAWAY`, initials) and the Sources slide have none, and the slide's decoration binds to `decoration`. Emphasis runs keep the bindings.
- **Path grammar.** `name ( '.' name | '[' index ']' )*` over the DeckSpec slide: `title`, `eyebrow`, `bullets[2]`, `columns[1][0]`, `items[1].title`, `items[1].icon`, `figures[0].value`, `matrix.quadrants[3].text`, `matrix.x[0]`, `people[2].name`, `funnel[1].value`, `table.rows[0][2]`, `comparison.left.points[1]`, `closing.nextSteps[0]`, `quote.by`, `chart`, `image`, `decoration`; `deck.subtitle` is the deck's subtitle on the cover; `notes` is never a path. `EDITABLE_PATHS` lists each layout's paths (`[]` for any index); `isEditablePath`, `parseFieldPath` and `pathKind` check them.
- **`editableRegions(scene, { slide?, spec?, pad? })`** returns `EditableRegion[]` (`{ path, kind, box: { x, y, w, h }, value? }`): one region per path, boxes merged when a field paints as several elements (a badge's disc and glyph, an image slot), in reading order (rows top to bottom, left to right, a card's fields together), padded by `REGION_PAD` (4 pt) and clamped to the stage, in the stage's points (960 x 540, as `DeckLayout.stage`). With the slide, `value` is the spec value (runs stay runs); without it, the painted text. `regionText(region)` gives it as a plain string.
- **`getAtPath(slide, path, spec?)`, `setAtPath(slide, path, value)` and `setInDeck(spec, slideId, path, value)`** read and write a field immutably; `setAtPath` throws on a malformed path, a path the slide's layout does not paint, `deck.subtitle` (use `setInDeck`), an index past the end, or a value of the wrong shape (a string, runs, an icon name). Re-run `validateDeckSpec` before laying the result out.
- On a `kpi` tile the delta and context share one line, which binds to the context when there is one.
- Tests: for every layout in all five styles, each bound path is a field the layout paints and resolves to the painted text, no painted spec text is unbound, regions within a card do not overlap unless nested, and the order is stable; a snapshot of the gallery deck's regions; the path helpers' reads, writes and refusals.

## 0.153.0 — 2026-11-28

The deck engine's design overhaul: designed layouts in five styles, rich text, icons and a graphics library. `./deck` (`renderPptx`, `renderSlideSvg`, the preview) keeps working on every deck; the new fields only change what `./deck/layout` and its painters draw.

- **New layouts.** `big-quote`, `process`, `cards`, `matrix`, `big-number`, `image-text`, `image-full`, `people`, `funnel` and `kpi`; `section` is redesigned as a section divider. Every layout is drawn by `RICH_LAYOUTS` (the older ones stay as `PLAIN_LAYOUTS`/`NEW_LAYOUTS`).
- **New slide fields.** `items` (`{ title, text?, icon? }`: 3 to 4 cards, 3 to 5 process steps), `matrix` (`{ x: [low, high], y: [low, high], quadrants: [four items] }`), `people` (`{ name, role, detail?, assetId? }`), `funnel` (`{ label, value, detail? }` stages), `decoration` (below). `figures` gain `context` and `icon`; comparison sides gain `icon`; `image` gains `assetId`, `url` and `side`. Icons are checked against `ICON_NAMES`; multi-owner fields go through one OWNERS table, with new error wording.
- **Rich text runs.** A slide `title` and each `bullets[i]` is a string or runs: `DeckText = string | DeckRun[]`, `DeckRun = { text, emphasis?: 'highlight' | 'accent' | 'bold' | 'underline' | 'outline' | 'gradient' }`. Runs join with no separator; caps apply to the joined text; `plainText(t)`, `textRuns(t)`, `plainSlide(slide)` and `PlainSlide` help readers that want strings. Layout resolves each emphasis against the fill under the text: an accent or gradient that fails contrast (4.5:1, 3:1 for large text) becomes bold ink, a highlight band is skipped if the ink fails on it, outline applies to large text only. Scenes carry `TextParagraph.runs` and `TextLine.segments` (`RunLook`: `bold`, `color`, `to`, `highlight`, `underline`, `outline`). PowerPoint gets native runs: `b`, `u="sng"`, `<a:highlight>`, an `<a:ln>` outline with no fill, and a `<a:gradFill>` inside the run; SVG draws tspans with a user-space gradient; PDF draws each segment.
- **Text effects.** `TextElement.shadow` (`{ color, blur, dx, dy, opacity }`): image-full's words carry a soft shadow (pptx outer shadow, SVG `feDropShadow`, PDF an offset copy). Eyebrows are tracked at about 0.14 em.
- **Icons.** 148 Lucide 0.460.0 icons (ISC, attributed in the README; licence in `assets/icons/LUCIDE-LICENSE`) and `ICON_CATALOGUE` (`{ name, label, category, keywords }`), `ICON_CATEGORIES`, `ICON_NAMES`, `iconElement`, `isIconName`. PowerPoint gets custom geometry named `Icon <name>`.
- **Graphics library.** `GRAPHICS_CATALOGUE` (`{ name, label, category, keywords }`) over shapes (`blob`, `blob-pair`, `wave`, `waves`, `corner-rings`, `corner-arcs`, `corner-bracket`, `half-circle`, `squiggle`, `confetti`), patterns (`dots`, `grid`, `diagonals`), dividers (`divider-dot`, `divider-wave`, `divider-dashes`), badges (`badge-pill`, `badge-seal`, `badge-ribbon`, `tag`), arrows (`arrow-straight`, `arrow-curved`, `arrow-loop`, `connector-elbow`) and eight spot illustrations (`growth`, `team`, `security`, `timeline`, `target`, `rocket`, `idea`, `globe`), drawn as paths tinted from the theme (`graphicElements`, `graphicTones`). PowerPoint gets custom geometry named `Graphic <name>` with transparency.
- **Decorations.** `slide.decoration`: `'none'` or `{ graphic, placement?: 'corner' | 'background' | 'title' }` (default placement: background for patterns and waves, title for illustrations, badges, dividers and arrows, corner for shapes; `title` is skipped when the title leaves no room). A slide without one takes its style's motif; photo layouts get none by default.
- **Styles.** `DeckStyle` is `bold`, `editorial`, `minimal`, `playful` or `corporate`. `DECK_STYLE_PRESETS` bundles each style's composition, type pairing and weights, corner radius, gradients, field ornaments, card tint and motif; `styledTheme(theme, style)` applies one; `styleComposition(style)` names the composition it lays out as. Playful: rounded 20 pt cards, a stronger tint, confetti covers and blob corners. Corporate: Arial/Liberation Sans, 2 pt corners, flat accent fields, diagonal-line covers and arc corners. Editorial covers carry a corner bracket.
- **Themes.** `DeckThemeSpec` gains optional `style`, `headingFont`, `grid { margin, gutter }` and `typeScale.number`; `FONT_PAIRS.georgia` is Georgia/Gelasio (Gelasio bundled in `assets/fonts`); built-ins are display 48, title 34, subtitle 20, body 17, caption 13, number 72, radius 10; `plain` is minimal; `deckThemeFromTokens(tokens, { ..., style })`.
- **Scene primitives.** Rect `gradient` (two stops at 0, 45 or 90 degrees) and `opacity`; `ellipse`; `path` (move, line, cubic, close; `icon`, `graphic`, `opacity`); line `dash`; image `url` and `radius`; the finding kind `image-missing`. `parsePath`, `transformPath` (now with an optional y scale) and `pathData` are exported.
- **Painter option `images`.** `paintSvg`, `paintPng`, `paintPdf` and `paintPptx` take `images: { [assetIdOrUrl]: { type, data } }` (PNG or JPEG bytes) and draw them cropped to cover their slot; without bytes the layout's placeholder shows and no `href` is written.
- Deck layouts size to their content. Short text grows above the type scale's base size (never below it) and lists open their gaps to fill the region; timeline, process and people blocks are sized to their tallest card and centred; item cards anchor their title and text to the card's foot; a short quote sits in a card sized to it. Narrow timeline and card text steps down to 80% rather than break inside a word. A pull-quote mark is drawn as two filled paths, so it is native geometry in every painter.
- `slideCapacity` reads the designed layouts' grid (`richBodyFrame`, `richTitleZone`, `fieldTextFrame`, all exported) and answers for all 23 layouts at their base sizes.
- The .pptx is native, checked by unzipping the gallery deck (product theme, bold style): every icon is an `<a:custGeom>` shape named `Icon <name>` (19 icon shapes over 8 slides, plus the drawn arrows, chevrons and quote marks as custom geometry), every gradient is an `<a:gradFill>` (covers, dividers, the emphasised cards and the closing slide), and both charts are native chart parts (`ppt/charts/chart1.xml`, `chart2.xml`, referenced by `<c:chart>`), not pictures; the deck holds no `<p:pic>` until an image slot is given bytes. `test/deck/rich.test.ts` asserts the same.

## 0.152.0 — 2026-11-28

A deck layout model and four painters over it. Additive: `./deck` (`renderPptx`, `renderSlideSvg`, `renderDeckPreview`, the validator and the limits) is unchanged, and nothing switches to the new model yet.

- **`./deck/layout`** (browser-safe). `layoutDeck(spec, theme, fonts, options?)` returns `{ stage, scenes, findings }`: one scene per slide plus the Sources slide on a 960 x 540 point stage, with elements from a closed union (`text`, `rect`, `line`, `polyline`, `circle`, `image`, `chart`, `table`). A text element carries each paragraph unbroken (for PowerPoint) and as measured lines with baselines (for SVG and PDF). Pure and deterministic; font metrics come from the caller (`FontMetrics`, or `metricsFromTables` for plain data). `layoutTheme(name)` gives the existing palettes with a font pair (`Calibri`/`Carlito`, `Arial`/`Liberation Sans`; `engineering` uses the Arial pair until a monospace pair is bundled). Findings `{ slideId, kind: 'overflow' | 'title-wrapped' | 'crowded', region, detail, byPoints? }`: titles shrink through fixed steps then wrap; body text keeps its size and overflow is reported, never shrunk. The Sources slide is now a table (Source, Document); `options.sourceLink` can link its rows. See `src/deck/layout/README.md`.
- **`./deck/fonts`** (Node only). Carlito 1.104 and Liberation Sans 2.1.5 (regular, bold, italic; SIL Open Font License 1.1, licences in `assets/fonts/`) and `loadBundledFonts()` / `loadFontMetrics(files)` with fontkit.
- **Painters** (Node only, one subpath each): `./deck/paint-pptx` `paintPptx(layout)` (native charts and tables, explicit sizes, zero insets, exact line pitch, office font family, `kern="100"` on every run, `fit: shrink` as a safety net); `./deck/paint-svg` `paintSvg(layout)` / `paintSceneSvg(scene)` (points as user units, inert: no `href` or `src`); `./deck/paint-pdf` `paintPdf(layout, { fonts })` (pdfkit, embedded subset fonts, selectable text, a bookmark per slide, vector charts); `./deck/paint-png` `paintPng(scene, { fonts, width })` (resvg with explicit font files; throws, without calling resvg, on a family or style it was not given, since resvg kills the process otherwise).
- **Themes as data** (`./deck/layout`, browser-safe). `DeckThemeSpec`: colour roles (`background`, `surface`, `text`, `muted`, `accent`, `accentInk`, `rule`, six to eight `series`), a type scale by role (`display`, `title`, `subtitle`, `body`, `caption`, each `{ size, weight }`), a bundled font pair, an optional `logo` (`{ assetId, placement }`, laid out as an `image` element; no bytes fetched), `ruleWeight`, `cornerRadius` and `footer` (`{ deckTitle, pageNumbers }`). `PRODUCT_THEME`, `ENGINEERING_THEME`, `PLAIN_THEME` (`BUILTIN_THEMES`, `builtinTheme(name)`) carry exactly the old values, so old decks lay out the same. `layoutDeck` takes a `DeckThemeSpec` or the old `LayoutTheme` (derived from the spec in one place, `layoutThemeOf`). `validateDeckTheme(theme)` returns every problem: `#RRGGBB` only, size bounds, a bundled font pair, and WCAG contrast (`relativeLuminance`, `contrastRatio`): 4.5:1 for body roles, 3:1 when only display and title roles use a pair; the accent also sets the eyebrow and links, so it is held to 4.5:1. `deckThemeFromTokens(tokens, brand?)` derives a valid theme from plain design-token values (flat preset or `{ colors, borderRadius }`) plus an optional brand accent, ink and logo, moving any failing colour toward black or white in 5% steps and listing each change in `adjustments`; the engine does not import the design-system package.
- **Theme by reference.** `DeckSpec.theme` also accepts `{ ref }`, a theme id the host resolves and passes to `layoutDeck`; the validator refuses any other key (colours above all). `DECK_THEME_RULE` is the sentence for a model's instructions: pick a built-in name or one of the theme ids you were given, never write colours. `paletteFor` and `layoutTheme` (and so the old renderers) draw a reference as `product`.
- **Six layouts and two chart kinds.** `key-figures` (`figures`: two to four `{ value, label, delta? }`), `table` (`table`: `{ header, rows }`, up to 5 columns and 8 rows of short text, a native table in PowerPoint), `comparison` (`comparison`: two `{ title, points }` and an optional `verdict`), `timeline` (`timeline`: three to six `{ date, label, detail? }`), `agenda` (`agenda`: up to six `items`, an optional `current`), `closing` (`closing`: `{ line, nextSteps?, contact? }`), and chart kinds `stacked-bar` and `pie` (one series of non-negative values, at most six slices). Each has validator limits, reports overflow as a finding instead of shrinking, and keeps the per-slide sources rule. The scene gains a `polygon` drawn element (pie wedges, inside a chart's `parts` only), an optional `radius` on `rect`, and `pointColors` on a pie chart; the PowerPoint, SVG and PDF painters draw them. The old `renderPptx` and `renderSlideSvg` do not know the new layouts.
- **`slideCapacity(layout, theme, fonts)`.** What each text region of a layout holds under a theme (lines, one-line items, characters of prose per line), from the same geometry the layouts use, so a host can tell a model the real capacity. The stored-deck caps are unchanged; `layoutDeck`'s findings stay the measured truth.
- **Dependencies.** `pdfkit` 0.21.0, `fontkit` 3.0.0, `@resvg/resvg-js` 2.6.2 and `jszip` 3.10.2 (moved from devDependencies) are `optionalDependencies`. fontkit is ES-module only, so the fonts, PDF and PNG subpaths need a Node with `require(esm)` (20.19+ or 22.12+); jest turns those packages into CommonJS with `test/jest-esm-transform.cjs`. `package-lock.json` is not updated yet: run `npm install` once before a release.

## 0.151.0 — 2026-11-19

An interview recording that starts mid-call shows to the candidate. Additive.

- **`useConversationCall` follows a recording decision that is still open.** platform-api now answers `recording.pending: true` while a session's decision may change mid-call (an interview started before the candidate answered consent). The hook keeps `pending` on `recording` and, while it is set, reads `POST /api/video/sessions/:id/recording-state { lobbyName }` every `recordingRecheckMs` (default 10000) and takes its `recording`, so a recording platform-api starts mid-call turns the consent notice on for everyone already in the call, the interview guest included (the route is open to a guest for its own lobby). 401, 403 and 404 end the looking; any other failure backs off (doubling, up to 60 s) and tries again; a settled decision is never looked at again. Needs platform-api with that route. Additive: a server that never says `pending` behaves exactly as before.
- **`useLVSHangout` keeps a remote participant id that holds a colon whole.** Remote media was keyed by `fullPid.split(':')[0]`, so an interview guest's media id (`guest:<inviteId>-<stamp>`) became `guest`: two guests shared one entry and the tile lost its name and app user id. The hook now strips only the known `:screen` suffix (`basePidOf`, `src/client/video/lib/basePid.ts`), so a guest keeps its own tile and its screen share joins it. Hank's `hank` and `hank:screen` behave as before.

## 0.150.0 — 2026-11-19

Who has a hands-free call assistant's ear, pushed instead of polled. Additive.

- **`useAssistantFloor({ channel, read?, gateway?, enabled? })`** (`./client`). Reads the floor once with `read` (the app's REST read; per-viewer fields such as `mayHold` ride it), then applies every `assistant-floor` frame for `channel`, and reads again after the socket reconnects. It never polls. Returns `{ view, refresh, apply }`: `view` is `{ handsfree, floor: { userId, name, via, phase } | null, mayHold? }`; `apply(body)` takes a floor body the app already holds (a hold action's answer). The socket is the `gateway` option or the nearest `GatewayContext`.
- **Frame.** `{ type: 'assistant-floor', channel, handsfree, floor }`, sent by the server on the call's chat channel whenever the floor changes; it reaches only sockets the channel guard admitted. Helpers: `assistantFloorFrame(channel, view)` (build), `floorFromFrame(frame, channel)`, `parseAssistantFloor(body)`, `ASSISTANT_FLOOR_FRAME`, `NO_ASSISTANT_FLOOR`.

## 0.149.0 — 2026-11-11

Local notifications and the subject-scoped work graph (ai-3d-storymaker T22 gaps G3a–G3c). Additive; existing scopes, stores and frames behave as before.

This change first shipped to one application as a build numbered 0.147.0 (a number main later gave to the fail-closed authorization release); it is released here as 0.149.0.


- **`NotificationStore` interface + `InMemoryNotificationStore`** (`/notification`). `NotificationService({ store })` and `notifications({ store })` take any store with `append`, `list`, `listUnread`, `markRead`, `markAllRead` and an optional `remove`, instead of the concrete `RedisNotificationStore` (which now declares `implements NotificationStore`, behaviour unchanged). The in-memory store is per user, capped at 200, replaces a re-appended id, and has `remove` and `clear`. A local app with no Redis gets persistence and `replayOnConnect`.
- **`NotificationService.resolve(userId, key)` and `resolveMany`.** An answered need leaves every open inbox: the record is removed from the store (a store without `remove` marks it read), then a `notification:resolved` frame (`payload: { id }`) goes to every live tab. `useNotifications` drops the item and its read mark. Idempotent. The hook also replaces an entry when a `notification:new` repeats its id, instead of listing it twice.
- **Work-graph subject scope.** `WorkGraphQueryScope`, `WorkGraphQueryV2`, `WorkGraphStreamScope` and the client scope gain `subject` (`show:<id>`): a graph about one thing with no day window. The shape is `{ personId: subject, subject, day: '', timezone: '' }` (`workGraphSubjectScope`, `isWorkGraphSubjectScope`, `WORK_GRAPH_NO_DAY`); validators accept exactly that shape. A v2 subject query takes any `windowStart < windowEnd`, and its event buckets (`bucketWorkEvents`, now given the window) are bounded by the window. The stream accepts `scope: { subject }` on subscribe and hands `channelFor` the full subject scope; `createWorkGraphGatewayTransport` sends `{ subject }`. `useWorkGraph({ scope: { viewerId, subject } })` expands it (`normalizeWorkGraphClientScope`).
- **`subject` node kind.** `WorkNodeKind` gains `'subject'`, and `ViewerWorkNode` gains `subjectKind` (the host's label: `character`, `location`, …; `^[a-z][a-z0-9-]{0,63}$`). Required on a `subject` node, refused on any other kind. A renderer with an exhaustive `switch` / `Record<WorkNodeKind, …>` needs a `subject` case.
- **`createSnapshotDiffSource({ snapshot })`** (`/work-graph/server`): the generic `WorkGraphSource` lifted from aws-agentcore's `lib/work-graph/stream.ts`. Per subscription it rebuilds the viewer's snapshot, diffs it against the graph that subscription holds and emits one delta (v2 readers get the view attached); catch-up on subscribe adopts a matching cursor or a `served` snapshot, else sends `reset-required: gap` (a repeat within 30 s is adopted, so readers cannot loop); a refusal (`WorkGraphSnapshotRefused`, or `status` 401/403) or a moved policy revision sends `invalidate: policy-changed`; `null` or a foreign scope sends `reset-required: scope-changed`. Also `diffWorkGraphSnapshots(base, fresh)`. Options: `concerns`, `isRefusal`, `served`, `cursorFor`, `maxPerClient`, `maxBaselines`, `gapWindowMs`, `now`; `forgetClient(clientId)` and `stats()` on the result.

## 0.148.0 — 2026-11-10

Publish control (LVS revoke / grant) and final stage closes in the call hooks. Every addition is optional; nothing existing changes shape. Behaviour follows live-video-streaming `docs/adopting-lvs.md` ("Participants and publish control", "Stage socket close codes"), which lvs-client 0.6 / lvs-react implement; this package keeps its own transport and does not depend on either.

- **`useLVSHangout`** (and `useLVSHangoutShared`, which passes it through). New result fields `canPublish`, `publishRevoked`, `publishRevokedReason`, `startPublishing(opts?)`, `terminated`. A `participant.publish-revoked` frame for us (by participant id, the token's `participantId`, or the token's `sub` as `userId`) stops and releases the camera, microphone and screen, closes both publishers without a WHIP DELETE, and keeps the call joined as a viewer (`isJoined`, `connectionState: 'connected'`); device actions do nothing while revoked and nothing republishes. A WHIP refused with `403 publish_revoked` is the same state, never an error, never retried. A grant sets `canPublish` and starts nothing; `startPublishing()` captures and publishes, and its first WHIP calls `getAuthToken({ forceRefresh: true, reason: 'publish-granted' })` (a rejection fails that publish and the next one asks again). A subscriber token (`role: 'subscriber'`) joins as a viewer without capture. Close 4410 (kicked) / 4403 (refused) end the session: no reconnect, media released, `terminated: { outcome, code, reason }`, `connectionState: 'failed'`, `error` set. `HangoutParticipant` gains `publishRevoked` and `attributes` (token attributes from `producer.added` / the `subscribed` snapshot; the local one from the token). `getAuthToken` is typed `LVSAuthTokenResolver` (`(request?) => string | Promise<string>`); existing zero-argument resolvers still fit.
- **`useLVSPublisher`.** New `publishRevoked` (the last publish was refused as revoked: `phase: 'idle'`, `error: null`, the reconnect loop stops); `stop({ notifyServer: false })` releases locally without the DELETE.
- **Transport.** `LVSApiError` gains `reason`, `code` and `final`; `whipPublish` sets `code: 'LVS_PUBLISH_REVOKED'`, `final: true` on `403 { reason: 'publish_revoked' }`.
- **`useDocumentCall`.** `DocumentCallMediaBinding` gains `canPublish`, `publishRevoked`, `publishRevokedReason`, `startPublishing()`; `DocumentCallMediaMember` gains `publishRevoked`, `attributes`. The result gains `canPublish`, `publishRevoked`, `publishRevokedReason`, `startPublishing()` (turns `self` on and announces it when the session publishes) and host-only `revokePublish(userId, { reason })` / `grantPublish(userId)`, which call platform-api `POST /api/video/sessions/:id/participants/:participantId/revoke-publish | grant-publish` (body `{ lobbyName, documentId, reason? }`; a refusal rejects with `status`). Made view-only, `self` turns off and is announced; turning a device on is ignored until a grant. `DocumentCallParticipant` gains `publishRevoked` (the host's last change until the member agrees, else the member's flag) and `participantId` (media member, else the `participant-state` frame).
- **`useConversationCall`.** The result gains `canPublish`, `publishRevoked`, `publishRevokedReason`, `startPublishing()`; the media token resolver answers a forced refresh with platform-api `POST /api/video/sessions/:id/refresh-token` and serves the new token from then on. View-only turns `self` off and the toggles do nothing. `ConversationCallParticipant` gains `publishRevoked`, `attributes`.
- **`conversationCallDockProps`.** `ConversationCallDockState` takes optional `canPublish` / `publishRevoked`; while you may not publish, mic, camera and share carry `disabledReason` ("The host made you view-only" / "You joined as a viewer"). The device-control mirror gains `disabledReason` (ui-components' `DeviceToggleSelectProps` already has it).
- **New exports from `./client/video`**: `LVS_PUBLISH_REVOKED`, `EMPTY_PUBLISH_STATE`, `reducePublishState`, `isPublishRevokedError`, `parsePublishControlFrame`, `stageTermination`, `terminationMessage`, `tokenAttributes`, `STAGE_CLOSE_FORBIDDEN`, `STAGE_CLOSE_KICKED`, and types `LVSAuthTokenRequest`, `LVSAuthTokenResolver`, `HangoutTermination`, `PublishControlFrame`, `PublishPermissionAction`, `PublishPermissionState`.
- Tests: `test/client/publishPermission.test.ts`, `test/client/document-calls/publishControl.test.tsx`, `test/client/conversation-calls/publishControl.test.tsx`, and new cases in `useLVSHangout.test.tsx`, `useLVSPublisher.test.tsx`, `transport.test.ts`.

## 0.147.1 — 2026-11-09

Fix: `./proxy-client` is browser-safe again. Since 0.146.4 its compiled module required `@connorhoehn/service-runtime` at load time; that package is Node-only (`async_hooks`), so any browser app importing the subpath threw `AsyncLocalStorage is not a constructor` at boot and rendered blank once its bundler cache was rebuilt.

- **Proxy client** (lane: browser-safe). `GatewayProxyClient` loads service-runtime only when `serviceAuthSecret` is configured, through a require bundlers do not follow; a client without a secret never touches it. A secret in a runtime where service-runtime cannot load now throws at construction with a message naming the server entry. The options and the signed request-bound envelope are unchanged for Node callers.
- **New `./proxy-client/server`** (lane: browser-safe). The same exports with service-runtime imported statically, for server code that is bundled (an esbuild Lambda bundle does not follow the lazy require). Node only.
- **Guard** (lane: browser-safe). `scripts/verify-browser-safe.mjs` (`npm run verify:browser-safe`, part of `verify:exports` and so `build`; CI runs `npm run build`) bundles every client-facing subpath with esbuild `platform: 'browser'` and fails on a Node builtin, service-runtime, `ws`, `express`, `@aws-sdk/*` or Redis client. Client-facing: `./client`, `./client/ws`, `./client/video`, `./client/voice`, `./client/media-effects`, `./client/hangout-rooms`, `./client/meeting`, `./client/pipelines`, `./client/documents`, `./adapters/tiptap`, `./adapters/excalidraw`, `./agent-streaming/client`, `./proxy-client`, `./call`, `./room`, `./meeting`, `./hangout-rooms`, `./deck`, `./typed-documents`, `./work-graph`; every other subpath is listed as server-only with its reason, and an unclassified new subpath fails the run. `test/proxy-client/browserSafe.test.ts` runs it against the sources and checks that the client without a secret never loads service-runtime. esbuild 0.28.2 is a new dev dependency.

## 0.147.0 — 2026-11-09

Breaking default: every authorization hook is required. A constructor or attach point whose hook is missing throws at startup instead of allowing everything. The one shared opt-out is `insecureAllowAll: true`, for local development only: it logs one warning the first time it is accepted and throws when `NODE_ENV=production`.

- **Routers** (lane: fail-closed). `LocalRealtimeRouter`, `RedisRealtimeRouter` and `attachRealtime` (local router) throw without `authorize`. A router built under the opt-out reports `insecureAllowAll: true`, and services attached to it inherit the opt-out.
- **Sockets** (lane: fail-closed). `createWsHandler` (and so `attachRealtime`) throws without `auth`. New `allowedOrigins`: exact origins; an upgrade whose `Origin` header is not listed gets 403, and a missing or empty list refuses every browser origin (requests without an `Origin` header are not affected). A predicate `(origin, req) => boolean` is accepted for rules that depend on the request (a throw refuses). A context without a numeric `exp` is now treated as expired (401 at upgrade); closing at `exp` stays. Under the opt-out, no `auth`, any origin when no list is given, and no `exp` are accepted.
- **Calls** (lane: fail-closed). `CallService` throws without `config.authorize`; `calls()` throws unless it has a `lobbyGuard` or `config.authorize`.
- **Presence, cursor, reactions, uploads** (lane: fail-closed). `PresenceService`, `CursorService`, `ReactionService` (`authorizeChannel`) and `FileUploadService` (`authz`) throw unless they have their own hook or a router whose channel check enforces (a router with `authorize`). Without its own `authz`, `FileUploadService` now asks the router's `checkChannel('publish', …)` instead of allowing.
- **Notifications** (lane: fail-closed). `NotificationService` and `notifications()` throw without `authorize` and without `admit`. A router without `getUserIdForClient` no longer lets the frame's `userId` pick the inbox (except under the opt-out).
- **Routers without `checkChannel`** (lane: fail-closed). `RoomService` and `MeetingService` throw instead of warning; the shared channel check (`routerPermits`, used by chat, cursor, reactions, presence, activity, documents and uploads) refuses instead of allowing, unless a service accepted that router under the opt-out. `createMeetingLoopback`'s in-memory router now has a `checkChannel` (it admits: one process, no tenants).
- **Chat sender** (lane: fail-closed). The sender is always the authenticated principal (router auth context or `identityResolver`); a send from a connection without one is refused with `CHAT_UNAUTHENTICATED` and nothing is stored or broadcast. The frame's `userId` / `displayName` / `avatarUrl` are always replaced on send and dropped on edit; `trustFrameSender` is deprecated and ignored.
- **Documents** (lane: fail-closed). `CRDTService`'s existing `insecureAllowAll` follows the shared rule (one warning, refused in production) and is inherited from `attachRealtime({ insecureAllowAll })`.
- **`createRealtimeServer`** (lane: fail-closed) has no authorization seam, so it runs only with `insecureAllowAll: true`; production hosts use `attachRealtime`.
- New test `test/server-ws/fail-closed-hooks.test.ts`: per hook, construction throws without it and the opt-out is refused in production; plus origins, `exp`, the router check and the chat sender. Existing tests, the demo and the smoke scripts pass real hooks or the opt-out. `RELEASE.md` pushes to `origin` only.

**MIGRATION.** Newly required, each with `insecureAllowAll: true` as the development-only opt-out:
1. `attachRealtime({ authorize })` / `new LocalRealtimeRouter({ authorize })` / `new RedisRealtimeRouter({ authorize })`.
2. `attachRealtime({ auth })` / `createWsHandler({ auth })`, returning the token's `exp` in seconds since the epoch; plus `allowedOrigins: ['https://your.app']` (or a predicate) for browser clients; a host that checks origins inside `auth` (for example `bearerSubprotocolAuth({ allowOrigin })`) must pass the same rule here, or every browser upgrade gets 403.
3. `calls({ lobbyGuard })` or `calls({ config: { authorize } })`; `new CallService({ config: { authorize } })`.
4. `presence` / `cursor` / `reactions` `authorizeChannel` and `fileUploads({ authz })` — only when the router has no `authorize`.
5. `notifications({ authorize, admit })` / `new NotificationService({ authorize, admit })`.
6. A custom router passed to `RoomService`, `MeetingService` or any service using the shared channel check needs `checkChannel`.
7. Chat clients must connect with an authenticated user to send; a sender name belongs in the auth context (`displayName` / `name`), not the frame.
8. `createRealtimeServer(..., { insecureAllowAll: true })`, or move to `attachRealtime`.

## 0.146.6 — 2026-11-08

- event-catalog pin moves from 0.8.7 to 0.10.7 (a045aca3), whose client signs audience-bound service auth. No code change.

## 0.146.5 — 2026-11-08

- The agent-streaming manifest and docs name the renamed `@connorhoehn/ui-components` (was `@connorhoehnslalom/ui-components`). No code change.

## 0.146.4 — 2026-11-07

- **`GatewayProxyClient` signs request-bound envelopes.** It now uses service-runtime 0.7.3's `createServiceRequestHeaders` (audience `realtime-gateway`), so the MAC covers method, path and body. The gateway refuses body-only envelopes since realtime-examples 0.2.8, so every earlier client got 401. The hand-rolled signer is removed; the constructor options are unchanged. service-runtime pin moves to 6fb67add.

## 0.146.3 — 2026-11-07

- **distributed-core 0.51.2.** Pin moves from 682b71a9 to the full-sha 5ff83f5c. 0.51.1 shipped a stale dist/ (0.50.1 code); 0.51.2 carries the real 0.51.x behaviour. dist/ rebuilt, byte-identical.

## 0.146.2 — 2026-11-07

- **distributed-core 0.51.1.** Pin moves from eea5c874 (0.50.1) to 682b71a9 (0.51.1: signed cluster messages, secure-by-default clusters, webhook address pinning). No source change; typecheck and the full suite pass unchanged. Hosts running a secured cluster must run 0.51.1 on every node.

## 0.146.1 — 2026-11-07

- **`useLVSViewerCount` authenticates its channel read.** LVS now requires a credential for `GET /api/channels/:arn/viewers`; the hook sends `playbackToken` (or the `LVSProvider` `getAuthToken()` result) as `Authorization: Bearer`, never in the query string. With no token it makes no request and logs one console warning, leaving the count `null`.
- **Chat's DM membership gate resolves the sender with the frame.** Join, history (including the history sent on join and the final delivery recheck), members, read and receipts now pass the frame to `resolveSender`, as send, edit and status already did. Before, a host whose `resolveSender` picks a per-frame persona (aws-agentcore's identity clones) had its own DM refused on join and history, which forced `enforceDmMembership: false`; that host can turn enforcement back on. The `CHAT_DM_FORBIDDEN` error frame now carries the `channel` name.

## 0.146.0 — 2026-11-07

Security fixes from the November 2026 review (aws-agentcore `docs/next-steps.md`, section 8, packages 7 and 8, and the `SharedTextEditor` line of package 11). Almost every item changes a default from open to closed, so hosts pinning this library (aws-agentcore, realtime-examples) must read the **Adopting** list before bumping.

**Attachments (package 7).**
- **`useAttachmentSrc` sends the bearer token only to the gateway's download route**: a bare `/api/uploads/<id>` path, or a URL on the page's origin whose path ends in `/api/uploads/<id>`. Any other URL is fetched with no `Authorization` header and `credentials: 'omit'`. Before, any image attachment URL a sender wrote received every viewer's token. New option `trustedOrigins` for a gateway on another origin (still upload paths only); new export `mayCarryAttachmentToken(url, trustedOrigins?)`.
- **Chat attachments are upload ids; the server writes the URL.** `metadata.attachments[]` must be `{ id, … }`; the server sets `url` from the id (`attachmentUrlFor`, default `${FILEUPLOAD_PUBLIC_BASE}/api/uploads/<id>`; under `attachRealtime` the attached `fileUploads()` service's `uploadUrlFor`). A frame whose attachment carries any other URL — or no id — is refused with `CHAT_BAD_ATTACHMENT` on send and on edit; a frame that already carries the issued URL for that id (older clients) is accepted. Unknown attachment keys are dropped, names and types clipped, and a `preview` that is not an inline `data:image/` URI (≤ 16 KiB) is dropped. New exports `normalizeChatAttachments`, `defaultAttachmentUrlFor`, `MAX_CHAT_ATTACHMENTS` (chat) and `uploadUrlFor`, `normalizeUploadBase`, `defaultUploadBase` (fileupload).

**Fail-closed hooks (package 8).**
- **Documents.** `CRDTService` / `collabDocs()` throw at startup without an `authz` hook; `insecureAllowAll: true` is the explicit single-user escape. Every document action also asks the router's channel check (`subscribe` for reads, `publish` for writes). A frame whose `documentId` and `channel` name different documents is refused, and channel actions run on the channel that was authorised. `createDocument` with `meta.channel` needs `publish` on that channel. `documentCreated` / `documentDeleted` / `documentMetaUpdated` go only to connections that may read the document, and each `documents:presence` push lists only documents its recipient may read; a router without `supportsScopedBroadcast` gets none of them. The `doc.created` activity event no longer goes to `activity:broadcast` (new option `activityChannelFor`, default none).
- **Calls.** `allowUntargetedInvites` now defaults false on `CallService` too, and `refuseEmptyTargets` defaults to `!allowUntargetedInvites` (an untargeted room walk-in invite is refused unless the host opts in). Every non-invite verb reaches only the call's members (seated connections; caller, invited, rung and seated users), narrowed by `targetUserIds`, and a sender who is not a member gets `not-in-call`; before, an untargeted signal went to every socket in every tenant. Room walk-ins without a registered call are tracked per `room:` lobby (a `participant-state` enters). `accepted` on a call that rang nobody still joins it. Document-call host powers (mute, remove, transfer host, end for everyone) and the call→room bridge use the socket's authenticated user, never `payload.userId` / `callerId`. An invite's and a join's `callerId` and `callerName` are taken from the auth context (`userId`, `displayName` ?? `name`, clamped to 80 characters; the frame's name is dropped when the context has none), so an invitee never sees a name the caller typed; a connection with no authenticated user keeps the frame's values, name clamped. `status`, `join` and `watch` on a DM lobby answer members only (`not-a-member`); new `CallConfig.resolveDmGroupMembers` for `dmg` lobbies, which are closed without it.
- **Rooms.** Every room action asks the router about `room:<slug>` (`subscribe` to watch, `publish` to join/leave/announce), and every member, occupancy and lifecycle frame is re-checked per recipient, so the index is scoped to what each connection may read. `join` records the socket's `userId` / `displayName` and refuses a socket without a `userId`; the frame's identity fields are ignored.
- **Chat DMs.** A DM is any channel with a `dm` or `dmg` segment (`chat:acme:dm:a:b`, `acme:dm:a:b`, `chat:acme:dmg:<hash>`), not only `chat:dm:` / `chat:dmg:`. `enforceDmMembership` defaults true (it was true only with an `identityResolver`). A `dmg` channel is refused unless the new `resolveDmGroupMembers` returns its members; a malformed DM name is refused. `isDmChatChannel` / `dmChannelMembers` follow the new rule; new `dmChannelKind`.
- **Sockets.** `inboundRateLimit` is on by default (50 frames/s, burst 100; `false` turns it off). `DEFAULT_WS_MAX_PAYLOAD` is 1 MiB (was 16 MiB). New `maxQueueDepth` (default 256 in-flight frames per connection; past it `QUEUE_FULL` and close 1008). New `tokenExpiryGraceMs` (default 1000): the handler reads `exp` (seconds) from the `auth` context, refuses an upgrade already past it with 401, and closes a live socket at `exp` + grace with `TOKEN_EXPIRED` and code 4001. New `attachRealtime({ maxChannelsPerSocket })` / `LocalRealtimeRouter({ maxChannelsPerClient })` (default 256, `DEFAULT_MAX_CHANNELS_PER_SOCKET`): a subscribe past it is refused with `CHANNEL_LIMIT`.
- **Router.** `broadcastToAll(message, exclude?, { readersOf?, perRecipient? })` on `LocalRealtimeRouter` and `RedisRealtimeRouter` (`readersOf` travels to peers; `perRecipient` is local only), flagged by `supportsScopedBroadcast`. New type `ScopedBroadcastOptions`. **Cluster deployments:** with `RedisRealtimeRouter` the `documents:presence` push now stays on the node that holds the presence (it is filtered per recipient, which cannot run on a peer); before, each node broadcast its own map to every node. Document lifecycle frames still cross nodes, judged on each peer by its `authorize` (`readersOf`) but not by the document `authz` hook.
- **Routers without `checkChannel`.** Rooms and documents ask the router's `checkChannel` on every action; a router without one is still trusted (nothing is refused), and `RoomService` / `CRDTService` now log a warning once at construction so a host that expected a tenant rule notices.

**Editor (package 11, this repo's line).** `SharedTextEditor` renders shared content as text, never HTML: remote content is set as `textContent`, local edits are sent as text, pasting is plain text where supported, and the formatting toolbar is removed. DOMPurify is not a dependency here, so this is the escape-to-text option; documents holding HTML from older versions show the markup literally. Use the Tiptap adapter for rich text.

**Adopting.**
1. Pass `collabDocs({ authz })` (or `insecureAllowAll: true` in a demo) and make `attachRealtime({ authorize })` admit the document channels your users read and write. This covers `DocumentMetadataService`'s activity events too: `doc.created` is published only to the channel `activityChannelFor` returns, so a host that showed it on `activity:broadcast` must name a tenant-scoped channel there.
2. Stop writing attachment URLs; send `{ id: transferId, name, size, contentType, preview? }`. A gateway on another origin than the app: pass `useAttachmentSrc({ trustedOrigins })`.
3. Room walk-ins that relied on untargeted invites: announce with `participant-state` on the `room:` lobby, or pass `calls({ refuseEmptyTargets: false })`.
4. Hashed group DMs (`dmg`): supply `chat({ resolveDmGroupMembers })` and `calls({ config: { resolveDmGroupMembers } })` from your conversations index.
5. Return the token's `exp` from `auth` as a number of seconds since the epoch (the JWT claim as-is; a string or a millisecond value is not read, or reads as far in the future) and reconnect clients with a fresh token on close code 4001; raise `maxPayload` if you send CRDT snapshots or seeds over 1 MiB on the socket; a page with more than 256 subscriptions per socket needs `maxChannelsPerSocket`.
6. Clients that put a display name in an invite should put it in the auth context instead (`displayName` or `name`); the frame's is ignored.
7. Not done here: rooms' own subscription maps have no per-socket cap (the router's cap covers router subscriptions).

## 0.145.0 — 2026-11-04

A reusable "live refresh": a frame is a hint that re-reads the record, and polling covers a socket that is down or a channel the server refused. Ported from the aws-agentcore portal's tested `flowRunFollower` / `pollSchedule`, for Storymaker Studio's five hand-rolled variants (shell re-read on `studio.work.changed`, the 15 s poll while disconnected, and the per-page 1–2 s polls).

- **New `useLiveRefresh(read, opts?)`** → `{ data, error, loading, live, connectionState, channelState, refresh }`, and the framework-free **`createLiveRefresh({ read, isHint, coalesceMs, livePollMs, pollMs, maxBackoff, now, timers })`** → `{ hint, refresh, setLive, setHidden, dispose, … }`. Hints coalesce over `coalesceMs` with at most one read in flight and one queued; becoming live reads once (catch-up); `livePollMs` (default 30 000, 0 = off) while live and `pollMs` (default 5 000, 0 = off) while not; failed reads back off ×2 per failure up to `maxBackoff` (≤ 5, default 5); polling pauses while the document is hidden; dispose/unmount aborts the read in flight and clears every timer. `live` = socket connected AND the optional `channel`'s subscribe acknowledged in this session, so a refused channel (e.g. `studio:project:<id>`) or one never answered stays on polling, and a reconnect re-reads once the new session acks. The channel is held through the shared transport (refcounted). Also `liveRefreshDelay`, `DEFAULT_LIVE_REFRESH_POLL_MS`, `DEFAULT_LIVE_REFRESH_LIVE_POLL_MS`, `MAX_LIVE_REFRESH_BACKOFF`.
- **New `SharedSocketProvider` / `useSharedSocket()`** → `{ transport, connectionState, live, sessionEpoch? } | null`. Modes: `options` (owns a `useSharedWebSocket`), `socket` + `transport` (host-owned), `fromGateway` (bridges the nearest `GatewaySocketProvider`). The transport is the same object while disconnected; consumers need not null it. Precedence: `useLiveRefresh` reads its `socket` option, else the nearest `SharedSocketProvider`, and never `GatewaySocketProvider` directly; the feature hooks keep reading `GatewaySocketProvider`. See `docs/recipes/shared-socket.md#live-refresh`.
- **Shared transport tracks each held channel's answer:** `transport.channelState(channel)` (`'unheld' | 'pending' | 'subscribed' | 'refused'`) and `transport.onChannelState(fn)`, read from the acks (`action: 'subscribed'`) and subscribe refusals (`PIPELINE_CHANNEL_REFUSED`, `AUTHZ_CHANNEL_DENIED` with `kind: 'subscribe'`) passed to `deliver`. A new session epoch, or a re-sent subscribe, puts a channel back to `'pending'`. New type `SharedChannelState`.
- **`useDocumentHidden()` / `isDocumentHidden()` exported** (was private to `usePipelineRunStatus`, which now uses the shared one).
- All of it from `./client`, `./client/ws` and `./client/pipelines`.

## 0.144.0 — 2026-11-04

One host-owned socket shared by several consumers, found adopting the pipeline hooks in Storymaker Studio, which hand-rolled all of this over its own `/events` socket.

- **New `createSharedSocketTransport(options)`** (framework-free) and React bindings **`useSharedSocketTransport(socket, options?)`** and **`useSharedWebSocket(wsOptions, transportOptions?)`**, exported from `./client`, `./client/ws` and `./client/pipelines`. The transport fans every inbound frame (`deliver(frame)`) out to each `onMessage(handler)`; reference-counts channels (`subscribe(channel, { service? }) => release`: the first hold sends `{ service, action: 'subscribe', channel }`, the last release sends the unsubscribe, coalesced to the end of the tick so a release and re-hold sends nothing); and re-sends every held channel once per new `sessionEpoch` (`0` holds without sending). `pipeline:*` channels default to the `pipeline` service, others to `subscribe`. Adapters: `asPipelineRunTransport()` (the `{ send, onMessage }` that `usePipelineRunStatus` / `usePipelineCatalog` take; their subscribe/unsubscribe frames become holds) and `asChannelTransport()` (the `{ subscribe, unsubscribe }` of ui-components' `EventStreamChannelTransport`, stable identity). An adapter drops an unsubscribe for a channel it never held. Recipe: `docs/recipes/shared-socket.md`.
- **`GatewaySocketProvider` accepts `autoResubscribe` and `maxRetries`** and forwards them to `useWebSocket`. Defaults unchanged (`false`, unlimited).
- **Behaviour change: `usePipelineRunStatus({ subscribeFirehose: true })` releases `pipeline:all` on cleanup.** It never sent the unsubscribe before. The hold is refcounted with `usePipelineCatalog`'s on the same `send` (`acquireChannelSubscription`), so one unmounting does not cut the other's firehose.
- **distributed-core pinned to v0.50.1** (`eea5c87`, was 0.48.0 `077d759`). `@connorhoehn/service-runtime` and `@connorhoehn/event-catalog` keep their own nested 0.48.0 pins.

## 0.143.0 — 2026-11-04

Fixes found adopting `attachRealtime({ features: [pipeline()] })` as Storymaker Studio's `/events` socket. (0.142.0 is the ICE-server release below, published from another machine; this is the next version after it.)

- **`usePipelineRunStatus` re-subscribes after a (re)connect.** It reads `sessionEpoch` from the gateway context, or a new `sessionEpoch` option for a host-owned `transport`, as `usePipelineCatalog` does. Each new epoch re-sends the run subscriptions, and after the first epoch the hook saw it re-reads the snapshot of each unsettled run once. Epoch `0` (no session yet) subscribes nothing. Without an epoch it behaves as before.
- **`handle.services.pipeline` is typed** (`KnownRealtimeServices.pipeline?: PipelineWsRouter`), so `emitEvent` needs no cast. New `handle.publishPipelineEvent(runId, eventType, payload, envelope?)` and `PipelineWsRouter.publishRunEvent(...)` emit on `pipeline:run:<runId>`, and on `pipeline:all` when `firehoses.all` is on. Without a `pipeline()` feature, `publishPipelineEvent` rejects. Identity channels only: with `channelFor`, emit the mapped channel through `emitEvent`.
- **`PipelineWsRouter` releases its per-client tracker on disconnect.** It now has the `onClientDisconnect` hook that `createWsHandler` calls (an alias of `handleDisconnect`). Before this, every connection's tracked subscriptions stayed in memory forever.
- **`createWsHandler` / `attachRealtime` option `rejectUnmatched`** (default false). With `path` set, an upgrade on any other path gets `404` and the socket is destroyed, instead of hanging when nothing else answers. Use it only when this is the server's sole WebSocket endpoint.
- **Behaviour change: the `session` frame is sent before `onConnect` runs.** Frames that `onConnect` sends now reach the client after the handshake rather than ahead of it. Registration, service connect hooks and the order of client frames are unchanged.
- **Behaviour change: the generic `subscribe` service defers `pipeline:` channels to the `pipeline()` feature** when that feature is attached. `{ service: 'subscribe', channel: 'pipeline:all' }` could previously open a firehose the feature refuses. It now meets the same gate (firehoses, `channelFor`, `authorize`) and gets the feature's ack (`{ type: 'pipeline', action: 'subscribed' }`) or `PIPELINE_CHANNEL_REFUSED`, not a `subscribe` ack. Other channels, and every channel when no `pipeline()` feature is attached, are unchanged. New `SubscribeServiceOptions.delegates` / `SubscribeDelegate` (the second argument to `createSubscribeService`).

## 0.142.0 — 2026-11-03

- The video client authenticates its ICE-server fetch: `GET <base>/api/ice-servers` now carries `Authorization: Bearer <stage token>` (the same token sent on WHIP/WHEP) from `useLVSPublisher`, `useLVSSubscriber` and `useLVSHangout`, so the SFU can hand TURN credentials only to holders of a valid stage token. `useLVSSubscriber` resolves its token before the ICE fetch instead of after ICE gathering; it still resolves it once per start and sends the same token on WHEP.
- The SFU's `iceTransportPolicy` is honoured: every peer connection is built with `{ iceServers, iceTransportPolicy }`, `'relay'` when the SFU says so and `'all'` otherwise.
- New `fetchIceConfig({ baseUrl, authToken, fetchImpl })` returns `{ iceServers, iceTransportPolicy }`. `fetchIceServers(baseUrl, fetchImpl, authToken?)` keeps its return type and gains an optional third argument; without a token both send no header and call fetch exactly as before. An empty `iceServers` list stays authoritative; public STUN (policy `'all'`) is still only the fallback when the endpoint is unreachable or answers something that is not a config.
- 0.141.0 (`85417b5`) shipped `useCallMediaEffects`: camera effects shared between previews and live calls.

## 0.140.0 — 2026-10-27

- Two people who join the same lobby's page huddle at the same moment now share one call. Each client mints its own call id before it knows of the other; the gateway's live-call check missed a call that was not registered yet, so both registered separate one-seat calls and neither seat was ever accepted (the deployed social room's "Accepted call seat required" on both legs). An atomic per-lobby claim (`CallStateStore.claimLobbyHuddle` / `releaseLobbyHuddle`, optional; in-memory and Redis implementations) now picks one id and the other joiner adopts it through the existing `active-call` path. The claim covers only the gap until the winner's call is registered, is released then, and a claim whose call is not live is taken over after 5 s.
- Stores without the methods behave as before.

## 0.139.0 — 2026-10-26

- Validate the full feature graph and explicit adapter capabilities before startup; resolve dependency aliases and reject unknown legacy features.
- Roll back partial startup, expose awaited cleanup on `RealtimeStartupError`, and dispose once in reverse dependency order. Drain registration rollback and refuse late authenticated upgrades before closing services.
- Publish the framework-free `hangout-rooms` contract and REST client; validate saved layouts once, reject version overflow and unwrap room-update responses. Preserve existing client type paths and direct factory callers.
- Verified all 216 runnable suites across the full run and targeted reruns (five suites remain gated), build/contract/lint checks, 54 focused Node 20 checks, and packed Node 20/25 consumers including browser-isolated and ESM imports.

## 0.138.0 — 2026-10-25

- `useConversationCall().rejoin({ audioOnly: true })` honors a hangout's camera-off entry setting when joining a discovered live call. Existing active-call device preferences remain intact on retry.
- Concurrent returns from breakout rooms retry only the known main-lobby claim conflict, up to three total attempts. Leaving cancels further attempts; authorization failures and unrelated conflicts are not retried.
- Verified by 91 conversation-call and meeting integration tests, lint and all 35 built export checks, plus the AgentCore two-person local media journey.

## 0.137.0 — 2026-10-16

### Added

- **`useConversationCall().recording`**: whether the media session this client
  sits in records — platform-api's decision (`{ enabled, reason }`) when the
  session is found or created, with its `sessionId` so a consent notice can
  remember a dismissal per session. Null outside a call, before the session
  answers, or from a server that does not say. Hosts show recording consent
  from it (aws-agentcore meeting goal U3).

## 0.136.0 — 2026-10-16

### Fixed

- **Breakout tiles show the room only.** Inside a room (`mediaLobby` is a
  breakout of the call's lobby) `useConversationCall` no longer pads the tiles
  with everyone the call's signalling knows; the room's media session is the
  room. Outside rooms nothing changes.
- **`useConversationCall({ nameFor })`**: the host's directory names a person
  (and their picture) before a tile falls back to the raw user id; a page
  huddle rings nobody, so its roster often carries ids only.


### Added

- **Lobby occupancy: a page sees a huddle go live and end without a refresh**
  (lane L9 of aws-agentcore `docs/meeting-rooms-app-goal.md`). Before, a page
  learned of a live call only from one `status` query on mount or reconnect,
  so a huddle started after the page loaded stayed invisible until a refresh.
  - `CallService` verbs `watch { lobbyName }` and `unwatch { lobbyName }`
    (`./call`). `watch` runs the host's channel authority on
    `callLobbyChannel(lobbyName)`: `router.subscribeToChannel` when the router
    has it, else `router.checkChannel('subscribe', clientId, channel)`. A
    refusal sends `{ type: 'error', service: 'call', code: 'watch-denied',
    action: 'watch', lobbyName }` and subscribes nothing. Otherwise the sender
    alone gets a `lobby-occupancy` snapshot. The `authorize` hook and
    `lobbyGuard` gate both verbs like every other verb. Watchers are
    unsubscribed when their socket closes. A watch grants no seat.
  - New server→client frame `{ type: 'call', action: 'lobby-occupancy', data:
    { lobbyName, active, callId, participantUserIds, participantCount,
    startedAt, callerId?, callerName?, pageHuddle? } }`, typed as
    `CallLobbyOccupancy`. It counts distinct users, not connections, and an
    ended call is `active: false, callId: null, participantUserIds: [],
    participantCount: 0, startedAt: null`. It is published on the lobby
    channel after anyone is seated, after every removal (hang-up, decline,
    disconnect, document-call leave, moderation removal), when the rejoin grace
    runs out, on a departure heard from another node, and when the call ends
    or is forgotten. Publishes are debounced 250 ms per lobby
    (`CallService.LOBBY_OCCUPANCY_DEBOUNCE_MS`), and `dispose()` drops pending
    ones. The frame has its own action name: `active-call` stays the answer to
    `status` and `join`, which an in-call page huddle re-announces on.
  - `CallMessageRouter` gains optional `subscribeToChannel`,
    `unsubscribeFromChannel`, `sendToChannel` and `checkChannel`, the same
    slice `MeetingService` uses. A router without `sendToChannel` publishes
    nothing; a watcher still gets its snapshot. `ActiveCallState` gains an
    optional `createdAt`. `CallManifest.channels` is now `['call-lobby:*']`.
  - `CALL_LOBBY_CHANNEL_PREFIX` (`'call-lobby:'`), `callLobbyChannel(lobby)`
    and `lobbyForCallLobbyChannel(channel)` are exported from `./call` and
    `./client/video`. A host's channel `authorize` hook receives
    `call-lobby:<lobby>`. `baseChannel` does not unwrap it, so a tenant rule
    should judge `lobbyForCallLobbyChannel(channel)`.
  - `useLobbyCall(lobbyName, { enabled?, socket? })` (`./client/video`)
    returns `{ live, callId, participantUserIds, count, startedAt }`. It sends
    `watch` on mount and again after every reconnect (`sessionEpoch`), and
    `unwatch` on unmount or lobby change. Frames for another lobby are
    ignored. `parseLobbyOccupancy` and the `UseLobbyCallOptions` and
    `UseLobbyCallResult` types are exported with it.
  - `useConversationCall` discovery now uses `watch` instead of `status`, so
    there is one subscription per lobby. A `lobby-occupancy` frame for another
    call in the lobby offers it (`call` while idle, `rejoin()` joins it), and
    `active: false` clears the offer. Frames for the call you are in are
    ignored and never re-announce you. A reconnect re-watches and
    re-announces as before. `active-call` frames are still handled. This needs
    a gateway on this release: an older one refuses `watch` as an unknown
    action, and nothing is discovered.
- **`useMeeting(meetingId, { roleKey })`** (`./client/meeting`): pass whatever
  the host's organizer rule reads (for example the caller's call id and phase)
  as one key. When it changes, the hook subscribes again and gets a fresh
  snapshot with `you.organizer`, without resetting anything. Before, a page
  that subscribed before its call started kept `isOrganizer: false` after
  starting the call.

## 0.135.0 — 2026-10-16

### Added

- **`MeetingService.resetMeeting(meetingId)`** (lane L8 of aws-agentcore
  `docs/meeting-rooms-app-goal.md`): wipe a meeting when its call ends —
  hands down, rooms gone, announcements cleared, timer stopped (the creator
  stays). A host calls it from its call-ended hook; without it a new call in
  the same lobby inherited the last call's rooms and announcement history.
  The state is rewritten with a newer version rather than deleted, so a
  client still subscribed applies the cleared frames. Idempotent; a meeting
  nobody opened is left alone.

## 0.134.0 — 2026-10-16

### Added

- **The conversation call changes media lobby in place (lane L1)**:
  `useConversationCall({ lobbyName, mediaLobby })` (`./client/video`).
  `mediaLobby` defaults to `lobbyName` and names the lobby whose LVS session the
  media joins. Hand it `useMeeting().activeLobby` and a breakout moves your
  media to `<lobby>~breakout~<roomId>` and back. On a change mid-call the hook
  leaves the media, ends its participant in the old session, then creates and
  joins the new lobby's session and media. The call keeps its `callId`, its
  signalling on `lobbyName` and its roster, and no call frame is sent. Moves are
  serialized and the latest target wins. A failed join keeps the call and sets
  `error`. `leave()` and `rejoin()` use the current media lobby. The result
  gains `mediaLobby` (optional in the type). Recording binding reports
  `unavailable` inside a breakout. Without `mediaLobby` nothing changes.
- **Breakout chat channels under a host's own chat naming (lane L3)**:
  `breakoutChannel(base, roomId)` gives `<base>~breakout~<roomId>`, and
  `parseBreakoutChannel(name)` returns `{ base, roomId } | null`. Both are
  exported from `./meeting` and `./client/meeting`, with the
  `ParsedBreakoutChannel` type. `useMeeting(meetingId, { chatChannel })` makes
  `activeChat` that channel in the main meeting and its breakout channel inside
  a room, e.g. `orgiq:huddle:<callId>~breakout~r1`. Without `chatChannel`,
  `activeChat` is `meetingChatChannel` as before.

## 0.133.0 — 2026-10-16

### Changed

- **`useMeeting` sends only frames the event catalog declares**: the
  `@connorhoehn/event-catalog` dev pin moves to 0.8.7 (`meeting@1.1.0`) and
  every outbound meeting frame is type-checked against it (a misspelt or
  mistyped field no longer compiles). Type-only: nothing changes at runtime,
  and the published declarations do not reference the catalog.

## 0.132.0 — 2026-10-16

### Added

- **Rate limit on meeting writes** (`./meeting`): a token bucket per person
  per meeting, `meeting({ rateLimit: { burst, perSecond } })`, default 20 at
  once refilled at 5 per second; `rateLimit: false` turns it off. Over it, a
  write is refused with the new error code `RATE_LIMITED` and nothing is
  broadcast, so a client stuck in a loop cannot flood the meeting's channel.
  Subscribing is never limited.

## 0.131.0 — 2026-10-16

### Changed

- **`breakout.configure` refuses malformed fields** (`./meeting`) with
  `INVALID_PAYLOAD` instead of ignoring them, matching the event-catalog
  `meeting@1.0.0` schema: a `mode` other than `assigned`/`self-select`, a
  non-boolean `allowReturnToMain`, a room draft that is not an object, a
  non-string room `name`, or `members` that are not an array of userIds.
  Absent fields still keep their current values. A misspelled mode used to
  leave the old mode in place silently.

## 0.130.0 — 2026-10-16

### Added

- **Announcement history** (`./meeting`). `BreakoutState.announcements`
  keeps the last `MAX_ANNOUNCEMENT_HISTORY` (20) announcements, oldest first,
  across sessions like chat; the snapshot carries them, so a late joiner or a
  reload sees the history rather than only the latest. `announcement` stays
  the latest for older clients. The field is optional: older servers and
  stored state read as `[]`.

## 0.129.0 — 2026-10-16

### Added

- **`useMeeting().clockOffsetMs`** (`./client/meeting`): the server clock
  minus this device's, from the `timestamp` every meeting frame already
  carries. Countdowns to `breakout.endsAt` should read
  `Date.now() + clockOffsetMs`; a device whose clock is off by 40 s otherwise
  shows a timer 40 s off. ui-components' banner and rooms pane take it.

## 0.128.0 — 2026-10-16

### Added

- **`createMeetingLoopback(config?)`** (`./meeting`): a whole meeting in one
  process with no gateway. A real `MeetingService` behind an in-memory router,
  plus `socketFor(clientId, userId, displayName?)` shaped for
  `useMeeting(meetingId, { socket })`, `disconnect(clientId)` and `dispose()`.
  Frames arrive on a microtask and each connection's frames are handled in
  the order it sent them, as over a socket. Browser-safe: for Storybook
  stages, app tests and demos that need the real authority, ordering and
  timers.

## 0.127.0 — 2026-10-16

### Fixed

- **The organizer is recognised on every replica by the synchronous lobby
  guard** (`./meeting`). `admitsBreakoutLobbySync` used to admit an organizer
  to a room they were not assigned to only on a replica where they had already
  subscribed or acted, so with `RedisMeetingStateStore` an organizer visiting
  a room through another replica was refused. Without an `isOrganizer` hook
  the organizer is the meeting's creator, which the mirrored state carries, so
  every replica following the meeting now answers. With a hook the verdict is
  still known only where it ran; use the async `admitsBreakoutLobby` there.

## 0.126.0 — 2026-10-16

### Added

- **A chat channel per breakout room** (`./meeting`, `./client/meeting`).
  `meetingChatChannel(meetingId, roomId?)` names the main meeting's chat (the
  meeting id) or a room's, and `activeMeetingChat(meetingId, breakout,
  userId)` is the one a participant should read now. A room's chat is named
  exactly like its media lobby, so the guard a host runs for breakout lobbies
  (`admitsBreakoutLobby` / `admitsBreakoutLobbySync`) also decides who reads
  and posts in the room's chat. `useMeeting` returns `activeChat` beside
  `activeLobby`.

## 0.125.0 — 2026-10-16

### Added

- **Shared meeting state for multi-replica gateways** (`./meeting`).
  `RedisMeetingStateStore(redis, { prefix?, ttlSeconds?, subscriber? })` keeps
  one JSON value per meeting and writes it with a Lua compare-and-set on
  `version` (`MEETING_CAS_SCRIPT`) that also publishes the committed state.
  The client is injected (node-redis `sendCommand`, ioredis `call`/`eval`, or a
  `command` adapter), like the room and call stores. `MeetingStateStore` gains
  three optional members: `putIfVersion` (the in-memory store implements it),
  `shared` and `watch`.

### Changed

- `MeetingService` writes through `putIfVersion` when the store has it and
  re-reads and re-applies a mutation whose write lost the race (up to five
  times, then `CONFLICT`), so two replicas raising hands at once both land.
  On a `shared` store it no longer deletes idle meetings (another replica may
  still serve them, and a restarted version would make their clients drop
  every frame); the store's expiry reaps them. With `watch`, a replica's
  lobby mirror follows remote writes and it arms the breakout timer too: the
  first replica to close wins and the rest find the rooms closed, so the timer
  survives the replica that set it. Stores without these members behave as
  before.

## 0.124.0 — 2026-10-16

### Added

- **Closing grace for breakout rooms** (`meeting({ closingGraceMs })`, default
  0, clamped to 5 minutes). When an organizer closes all rooms or ends the
  session while rooms are open, rooms stay open for the grace: the breakout
  slice carries `closing: true` and `endsAt` is the deadline (an earlier
  running timer keeps its own), new joins are refused with `CONFLICT`, and the
  server's timer closes everything when it runs out. A second close/end, or
  `immediate: true`, closes at once; opening rooms cancels the countdown and
  setting a timer replaces it; closing rooms by id keeps it running. Clients
  older than this see an ordinary timer counting down. `useMeeting`:
  `closeRooms(roomIds?, { immediate })` and `endBreakouts({ immediate })`.

## 0.123.0 — 2026-10-16

### Added

- **Add and rename breakout rooms while they are open** (`./meeting`,
  `./client/meeting`). New organizer verbs `breakout.addRoom { id?, name? }`
  and `breakout.rename { roomId, name }` work in any phase, as in Teams:
  an added room starts closed (open it with `openRooms([id])`) and takes the
  first free `Room N` name when none is given; open rooms, placements and the
  timer are untouched. Names are trimmed and must be 1–80 characters (refused,
  not truncated), ids follow the room id pattern and must be unique, and the
  `maxRooms` cap holds (`CONFLICT`). `useMeeting` gains `addRoom(opts?)` and
  `renameRoom(roomId, name)`.

## 0.122.1 — 2026-10-16

### Fixed

- **`useFollowMeetingLobby` no longer rejoins a call for someone who left.**
  Unmounting the hook (the user navigated away) or setting `enabled: false`
  while a move was in flight still ran `join` once `leave` settled, putting the
  person back into the meeting. The loop now re-checks both before every move
  and after the leave. Found by the meeting audit loop (review question C).

## 0.122.0 — 2026-10-16

### Added

- **`useFollowMeetingLobby(activeLobby, { currentLobby, leave, join, debounceMs?, enabled? })`**
  (`./client/meeting`): keeps a participant's media in the lobby
  `useMeeting().activeLobby` names. Moves only while `currentLobby` belongs to
  the same meeting (never out of an unrelated call, never into a call you have
  not joined); leave settles before join; one move at a time, a target that
  changes mid-move is honoured after it settles (latest wins); bursts are
  debounced (300 ms); a failed move is reported in `error` and stops
  following until the target changes; a host whose `currentLobby` lags after
  a join does not trigger a second move. Returns `{ moving, target, error }`.
  Also `meetingOfLobby(lobby)`.

## 0.121.1 — 2026-10-15

Audit sweep of the meeting feature (`docs/design/meeting-rooms-audit.md`).

### Fixed

- **A late `meeting.snapshot` no longer rolls back newer state.** The server
  resolves organizer status between reading the snapshot and sending it, so a
  change frame could arrive first; `meetingReducer` now keeps the newer slices
  and takes only `you` and readiness from an older snapshot.
- **Idle meetings are released.** `MeetingService` drops a meeting's state
  (store, sync mirror, organizer verdicts, timer) when its last subscriber
  leaves and no hand is up and no rooms exist. Meetings with rooms are kept so
  a reconnecting organizer finds them.
- **A meetingId containing `~breakout~` is refused**, since
  `parseBreakoutLobby` would read it as another meeting's breakout lobby.

### Added

- `docs/design/meeting-rooms-audit.md`: the audit checklist, findings log and
  backlog for the feature.

## 0.121.0 — 2026-10-15

Meetings: raised hands and breakout rooms for a call already running on LVS
(the reference is a Teams meeting with the Rooms pane open). Additive: two new
subpaths, nothing existing changes. Design: `docs/design/meeting-rooms.md`;
recipe: `docs/recipes/meetings.md`.

### Added

- **`./meeting` — `MeetingService` and the `meeting()` feature** for
  `attachRealtime` (wire key `meeting`, channel `meeting:<meetingId>`, where the
  meetingId is the main call's lobby). Verbs: `subscribe`/`unsubscribe`,
  `hand.raise`/`hand.lower`/`hand.lowerAll`, and `breakout.configure`,
  `.assign`, `.autoAssign`, `.open`, `.close`, `.timer`, `.broadcast`, `.join`,
  `.leave`, `.end`. Every change frame carries the whole slice
  (`hands.changed`, `breakout.changed`) with a `version`; `meeting.snapshot` is
  per client and says whether you are an organizer. Organizer authority is
  `meeting({ isOrganizer })`; without it the first subscriber organizes. The
  timer closes every room when it runs out (also lazily on the next read). A
  user's last connection leaving lowers their hand. Writes to one meeting are
  serialised.
- **`MeetingService.admitsBreakoutLobby(userId, lobby)`** for a host's LVS lobby
  guard: `null` for a non-breakout lobby, otherwise whether the user may sit in
  that room now. **`admitsBreakoutLobbySync`** gives the same answer from the
  process's last-known state, for `calls({ lobbyGuard })`, which is synchronous.
- **`breakoutLobbyName` / `parseBreakoutLobby` / `activeMeetingLobby`** — a
  breakout room is an ordinary hangout at `<meetingId>~breakout~<roomId>`.
- **`InMemoryMeetingStateStore`** behind the async `MeetingStateStore` interface.
- **`./client/meeting` — `useMeeting(meetingId, opts)`**: hands, queue position,
  breakout state, `myRoom`, `activeLobby` (the lobby your media should be in),
  the organizer and participant verbs, the standing announcement, and errors.
  Provider-optional like `useReactions` (`socket`), resubscribes on
  `sessionEpoch`, and tolerates an inline socket object. Pure `meetingReducer`
  and selectors `handPosition`, `breakoutRemainingMs`, `unassignedUsers`.

## 0.120.1 — 2026-10-14

### Added (lane R5)

- **`chat({ unread: { channels } })`.** `channels(channel) => boolean` opts a
  channel in to unread items. For a channel it refuses (a DM, a Social
  channel with no cursor holders) a send does no unread work: no read-receipts
  read, no inbox read, and no clearing on receipt. Omitted: every channel, as
  before. A throwing predicate counts as false.

## 0.120.0 — 2026-10-14

Capacity and backpressure (lane R6 of the 2026-10-14 upstream refinement
plan). Everything is opt-in: with none of the new options set, behaviour is
unchanged apart from `stats()` reporting more.

### Added (lane R6)

- **`attachRealtime({ inboundRateLimit })` / `createWsHandler({ inboundRateLimit })`.**
  A per-connection token bucket (`framesPerSecond`, default 50; `burst`,
  default twice the rate; `true` for both defaults). A frame arriving with the
  bucket empty is dropped before it is parsed or queued; the client gets one
  `{ type: 'error', code: 'RATE_LIMITED', retryAfterMs, windowMs }` per
  `windowMs` (default 1 s) however many frames it lost; the socket stays open.
  `onLimited(clientId, { droppedInWindow, droppedTotal })` observes drops.
- **`attachRealtime({ authorityCache: { epoch, maxAgeMs?, maxEntries?, kinds? } })`
  and `withAuthorityCache(authorize, opts, authorizeBatch?)`.** Caches
  POSITIVE channel verdicts per (connection, auth context, kind, channel,
  directory epoch); contract V1–V7 in `src/server/authority/verdictCache.ts`.
  `epoch(ctx)` is read on every check: a different epoch misses and drops
  every verdict of that connection. Refusals are never cached. Principal
  revalidation (`principal`) still runs on every check, hits included, and a
  refusal drops the connection's verdicts (`withPrincipalRevalidation`'s new
  third argument, `{ onStale }`). Membership events go to
  `handle.authorityCache.invalidateChannel(channel)` (all service prefixes of
  the base channel), `invalidateUser`, `invalidateConnection` or `clear`; a
  verdict whose host call was in flight during a matching invalidation is not
  stored. Entries expire after `maxAgeMs` (default 5 s) and are dropped on
  disconnect. `RedisRealtimeRouter({ authorityCache })` invalidates on every
  membership event it sees (local committed writes and peer hints) when
  `membershipStore` is set. With a custom router, attachRealtime ignores the
  option: wrap that router's hooks with `withAuthorityCache` yourself.
- **`attachRealtime({ authorizeBatch })` / `ChannelAuthorizeBatch`** (also on
  `LocalRealtimeRouter` and `RedisRealtimeRouter`). A channel fan-out asks the
  host once for every local recipient instead of one `authorize` per
  recipient. A wrong-length result, a throw or a rejection refuses every
  recipient (fail closed); the connection-context and subscription-token
  fences still run per recipient. Without it, the per-recipient path is
  unchanged. Composes under the verdict cache (hits never reach the host) and
  the principal fence (each recipient revalidated before and after).
- **`stats({ reset? })`** on `createWsHandler`, and folded into 0.119's
  `attachRealtime(...).stats()` (whose fields are unchanged; `onStats` ticks now reset with `reset: true`):
  `connections`, `queueDepth` (inbound frames accepted and not finished),
  `maxConnectionQueueDepth`, `peakQueueDepth`, `inbound.{accepted, dropped,
  limitNotices, limitedConnections}`, `eventLoop.{p50Ms, p99Ms, maxMs, meanMs}`
  (perf_hooks histogram), plus `authorityCache` counters and the router's own
  queues (`RedisRealtimeRouter.stats()`: `pendingRequests`, `activeDeliveries`,
  `peerOperations`). `WsHandlerHandle.stats` is optional in the type, so
  hand-written handles still compile.

### Measured (in-process harness, `bench/authority-load.cjs`, not shipped)

400 sockets in DM groups of 4, 5 chat sends each at once plus one presence
set, host `authorize` modelled on the OrgIQ BFF (one membership query =
250 µs CPU + 3 ms I/O, shared per operation through `scope.share`, principal
revalidation on). Member queries per send 1.40 → 0.40 with `authorityCache`;
burst chat p95 880–1,012 ms → 337–349 ms; server CPU per burst ~1.15 s →
~0.53 s. `authorizeBatch` alone cut host `authorize` calls per send 10 → 5.4
but not member queries (the host already shares the read per operation), so
no latency change in that model. A 4,600 frames/s flooding socket with
`inboundRateLimit` on: ~4,000 of ~7,400 frames dropped per second, peak queue
depth ~4,500 → ~2,450.
## 0.119.0 — 2026-10-14

Typed seams for hosts (lane R4) and upstream client defects plus a `/testing`
subpath (lane R7) of the 2026-10-14 upstream refinement plan.

### Added

- **Typed service accessors (lane R4).** `handle.services.chat`,
  `.notification` and `.call` are typed (`ChatService`, `NotificationService`,
  `CallService`; `undefined` when the feature is not attached). Other names
  stay `WsService`. Types: `RealtimeServices`, `KnownRealtimeServices`.
- **`router.liveUsersOn(channel, userIds, { scope })` (lane R4).** Which of the
  users hold a readable subscription to the channel, peer-aware on
  `RedisRealtimeRouter`, sharing the send's scope proof. Also exported as
  `liveUsersOnChannel(router, ...)` for custom routers.
- **`handle.stats()` / `handle.onStats(listener, { intervalMs })` (lane R4).**
  Sockets, calls this process holds (`CallService.activeCallCount()`),
  event-loop delay p99/max, RSS. `dispose()` stops subscriptions.
- **`ChatService.appendServerMessage(channel, message, { persist? })` (lane R4).**
  Caches, optionally persists, and broadcasts a server-originated message
  through the router, so plugins (`onMessage`, `clientId: 'server'`) and live
  subscribers see it as they see a socket send.
- **`parseChatPluginMessage(input, { resolveUserId? })` from `/chat` (lane R4).**
  Reads a plugin's chat frame and returns null unless the stamped sender
  equals the authenticated publisher.
- **`./testing` subpath (lane R7).** `createRowsChatBackend` (rows-backed
  `ChatStore` and read receipts over resettable row getters),
  `FakeClusterRedis` (in-memory Redis for `RedisRealtimeRouter` with `hold`
  stall injection, `port().lose()` and BoundedRedis connections; was the
  repo's test helper) and `TestIdentityDirectory` (epoch-scoped identity
  clones with a `principal()` revalidator). Test code only.

### Changed

- **`ChatService` default `maxChannelNameLength` is 256 (was 50) (lane R4).**
  Tenant- and team-prefixed names exceed 50; hosts that pass an explicit
  value are unaffected.

### Fixed

- **`GatewayProxyClient` called `fetch` with the client as `this` (lane R7)**,
  which a browser rejects ("Illegal invocation"). The injected or global fetch
  is now invoked unbound. `useAgentStream` does the same.
- **`useAgentStream` had no in-flight guard (lane R7).** A second
  `sendMessage` while a stream was open orphaned the first abort handle and
  interleaved two assistants; it is now ignored until the stream settles or
  `reset()` runs. A superseded stream no longer clears the newer stream's
  handle.
- **`archiveRoom` (lane R7):** already `POST /api/rooms/:slug/archive`, the
  route platform-api serves (fixed in 0.99.2; the consumer queue entry is
  stale). Pinned by `test/client/hangout-rooms/archiveRoom.test.ts`.

## 0.118.0 — 2026-10-14

The chat read model owns its "new messages" notification, and the
notifications service replays the inbox on connect, both behind a read
admission rule (lane R5 of the 2026-10-14 upstream refinement plan). Additive:
nothing changes unless `unread`, `admit` or `replayOnConnect` is passed.

### Added (lane R5)

- **`chat({ unread: { notify?, itemId, describe, live?, window?, isItem? } })`.**
  `ChatService` now creates the per-cursor-holder "new messages" item and
  clears it on read receipt. One path for every post: a client send and a
  server-side post (`postSystemMessage`) both reach `broadcastMessage`, which
  calls the new public `noteMessagePosted(channel, message, { sender?, scope? })`;
  a host that writes a message straight into its store calls that method itself.
  A holder is skipped if they sent it, `live` names them, or they are not a
  reader NOW. One item per stretch since the cursor (`itemId(channel, readAt)`);
  an existing item with that id is kept. The item carries
  `payload.chatUnread = <channel>`; `isItem` overrides how items are recognised
  when clearing. `notify` defaults to the `notifications()` service attached
  beside `chat()` (new `FeatureContext.service(name)`), or takes any object with
  `notifyUser`/`listForUser`/`markReadForUser`. `currentReaders` now receives
  the send's `AuthorityScope` as a third argument, and `listReadReceipts` takes
  an optional scope.
- **`notifications({ replayOnConnect: true })`.** The service implements
  `onClientConnect`/`onClientDisconnect`: each new connection gets its unread
  set as one `notification:bulk-update`, once per connection. A host `onConnect`
  that calls `replayUnreadForUser` is no longer needed.
- **`notifications({ admit })` / `NotificationServiceOpts.admit(userId, record)`.**
  See below.

### Read admission (design note for review)

Rule: an unread item, a live notification, a replay or a history reply reaches
a user only if the host's read authority admits that user for that record at
delivery time.

1. **Creation.** `noteMessagePosted` lists cursor holders through
   `currentReaders` (or the member roster), then asks `currentReaders` AGAIN for
   each recipient immediately before making that recipient's item. The listing
   is never the verdict. A throwing or rejecting `currentReaders` creates
   nothing (fail closed).
2. **Delivery.** `NotificationService` asks `admit(userId, record)` for every
   record on every delivery path: `notifyUser` fan-out, connect replay and
   `getHistory`. No verdict is cached or stored; a refusal, throw or rejection
   withholds the record from that delivery only. The record stays in the
   inbox, so a later delivery asks again (a re-admitted reader sees it; a
   revoked one never does, replay included). Without `admit` behaviour is
   unchanged.
3. **Session epoch.** With `attachRealtime({ principal })` the service checks
   the connection's principal before delivering to each connection, and again
   after admission I/O when `recheckAfterIo` is set. A principal that went
   stale (epoch bump, revoked session) while the host was deciding gets
   nothing: no frame, not a partial replay.
4. **Clearing is not gated.** Marking an item read needs no admission; it only
   removes state, and the echo carries an id, not content.

Residual, by design: the item's text (a message snippet) is built from the
triggering message before the final reader check; it is discarded if the check
fails and is never stored for a refused recipient. A user admitted at creation
and revoked before they connect still has the stored record, but `admit` keeps
it from every later delivery.

## 0.117.0 — 2026-10-14

`RedisRealtimeRouter` rebuilt on distributed-core 0.48.0's fenced lease
(`distributed-core/cluster/leases`), lane R3 of the 2026-10-14 upstream
refinement plan. Routing behaviour, wire frames and Redis key layout are
unchanged; every existing router contract (fake and native Redis) passes
unmodified apart from the native suite's renew-script matcher.

### Changed

- **Ownership is a `FencedLease`.** The router's own `RENEW` script, deadline
  bookkeeping and `fence()` are gone. The lease's owner is the router's boot
  `instance` and its key is the same `realtime:<ns>:node:<nodeId>`. Current
  client registrations (and their `user:` index as companions) are the
  lease's `attached` keys, renewed in the same atomic script only while the
  owner key and each registration are still this router's. Register, remove
  and prune keep the router's scripts, guarded by `lease.owner`. Peer owner
  checks use `FencedLease.isHeldBy`.
- **Renewal starts at acquire**, not after subscriptions, so a slow startup
  stays owned; a startup whose lease lapses still fails `start()`.
- **Renewal replies are bounded by the lease deadline** even on a port with
  no deadline of its own, and the lease fences on a timer at the deadline
  rather than only when next read.
- **Acquire is `SET NX PX` plus a fencing token** in one script. The token is
  one never-expiring counter per namespace (`realtime:<ns>:lease-fence`), not
  one per node id. Rolling upgrades are compatible: an 0.116 router and an
  0.117 router read and refuse each other's owner keys the same way.
- `onUnavailable` is subscribed by the lease (once), not by the router.

### Added

- `leaseGroup` option: any distributed-core `LeaseGroup`. The router joins
  after acquire; the first member to fence fences (`reason: 'sibling'`) and
  releases every sibling, so a half-fenced node cannot keep serving one socket
  path. Joining a retired group fails `start()`. `shutdown()` leaves the group
  before releasing, so a deliberate shutdown does not retire siblings.
- `router.isLive()`, `router.onFence(handler)`, `router.lease` (a
  `FencedOwner`) and `router.fencingToken`. The router is a `ReadinessGate`
  owner as-is.
- `membershipStore` (`{ invalidate(channel), onCommittedWrite(observer) }`),
  `membershipEventTopic` (default `chat:membership`) and
  `acceptMembershipChannel`: the router publishes committed membership writes
  as peer events and invalidates peers' caches. Channels over 512 bytes,
  non-strings and unparseable payloads are dropped; a fenced router publishes
  nothing.
- `./server` re-exports `FencedLease`, `LeaseGroup`, `ReadinessGate`,
  `RedisPeerRegistry`, `BoundedRedis`, `createBoundedRedis`, `LeaseHeldError`,
  `LeaseFencedError`, `RedisDeadlineError` and their types from the
  distributed-core copy the router uses. `BoundedRedis` satisfies
  `RealtimeClusterRedis` without an adapter.
- Contracts: `test/server/redis-router.lease.test.ts` (19, in-memory Redis
  that runs the real scripts, default suite) covers acquire/refuse/token,
  attached renewal, late renew reply stays fenced, connection loss, peer
  `isHeldBy`, slow startup, LeaseGroup retirement and join-after-retire,
  shutdown without sibling retirement, ReadinessGate latching, stalled
  command and publish replies on `BoundedRedis`, and membership
  invalidation. Two native contracts (LeaseGroup retirement with a
  ReadinessGate; membership invalidation) join the opt-in
  `REAL_ROUTER_REDIS=1` suite, which now deletes each test namespace's fencing
  counter.

### Migration (hosts)

No change is required: the constructor, `start()`, `isReady()` and
`shutdown()` keep their contracts. What a host can now delete (aws-agentcore
paths):

- `middleware/src/lib/realtime-node-ownership.ts` (`linkNodeOwnership`): pass
  one `LeaseGroup` as `leaseGroup` to the `/ws` and cookie `/realtime`
  routers. Retirement is event-driven instead of a 250 ms poll, and the
  sibling's key is handed back instead of a full `shutdown()`.
- `middleware/src/lib/gateway-redis.ts` (`GatewayRedis`): use
  `createBoundedRedis(url, { timeoutMs })` per router. It keeps the separate
  command/publisher/subscriber connections and the post-write deadline, and
  adds `lockClient()`, `evalClient()` and `pubSubClient()` for the
  distributed-core lock, semaphore and pub/sub consumers. Keep the host's own
  error logging through `onError`.
- The fleet half of `middleware/src/lib/replica-fleet.ts` (heartbeat sorted
  set, alone/peers): `RedisPeerRegistry`, whose `survey()` answers
  `unknown` when Redis is unreachable; treat `unknown` like `peers`. The
  mutex half stays.
- `/health` composition of router `isReady()`s: a `ReadinessGate` with each
  router added as an owner and `setListening(true)` once the listener is up.
- The `onCommittedWrite` → `peerEvents` membership wiring in
  `realtime-gateway.ts`: pass `membershipStore`, with
  `membershipEventTopic: 'social:membership'` and an
  `acceptMembershipChannel` that requires the `social:` prefix to stay
  wire-compatible with replicas still on the hand-written glue.

Hosts importing the lease primitives should take them from
`@connorhoehn/realtime-modules/server` (or the same distributed-core 0.48.0
copy) so `LeaseGroup` and the router share one module instance; the router
only relies on the structural `RealtimeLeaseGroup` shape, so another copy
also works. The single-gateway CDK safeguard stays until two-node
contracts pass in the cloud.

## 0.116.1 — 2026-10-14

Release hygiene (lane R1 of the 2026-10-14 upstream refinement plan). No
runtime behaviour changes.

- **Tags.** `v0.100.0` … `v0.115.0` (every release commit, including the
  `.x` patch releases in between) are now annotated tags on both remotes.
  Tagging is a mandatory step in `RELEASE.md`.
- **Export checks run on publish.** New `prepack` runs `verify:exports` and
  `check:contract`; `prepublishOnly` runs build, both checks, the suite and
  the new `verify:packed`.
- **`verify:packed`** (`scripts/verify-packed-consumer.mjs`): packs the
  tarball, installs it in a scratch project under a different dependency
  key, and loads every `exports` subpath from there.
- **distributed-core 0.45.6 -> 0.48.0** (`077d7594`, full sha). It ships
  `typesVersions` and optional OpenTelemetry peers, so the two
  `distributed-core/*` `paths` mappings in `tsconfig.json` are gone.
- **Deprecated, not removed** (remove no earlier than the next minor):
  - the root `.` barrel (mixes React and server code; use a subpath);
  - the duplicate `./server-ws` re-exports in `./server`
    (`WsAuthContext`, `WsAuthFn`, `AuthSender`, `ResolveSender`,
    `splitServiceChannel`, `baseChannel`, `SERVICE_CHANNEL_PREFIXES`,
    `ServiceChannelPrefix`, `ChannelAccessKind`, `createAuthorityScope`,
    `publishProofKey`, `revokePublishProofs`, `PUBLISH_PROOF_SKEW_MS`,
    `AuthorityScope`, `DEFAULT_WS_MAX_PAYLOAD`,
    `DEFAULT_INDEPENDENT_SERVICES`): import from `./server-ws`;
  - the `WorkGraphStreamService` export path and its types in `./server`:
    import from `./work-graph/server`.
  `./ingest` and `./server-ws` are untouched.
- README no longer says it powers `websocket-gateway` (now
  `realtime-examples`).

## 0.116.0 — 2026-10-14

The authority primitives every multi-tenant host wrote by hand. The library
now owns the MECHANISM (how a name is read against a family table, when the
principal is reloaded, where a call frame is verified); the host keeps the
DATA and the business rules (its family table, its directory, its policy,
its membership rows) as callbacks. Fail closed throughout, nothing settles:
no verdict is cached between calls. Parity: the 104 cases of aws-agentcore's
`authority-facade.test.ts` (its "88 contracts") run against these primitives in
`test/server/authority/authority-facade-parity.test.ts` and give the same
verdict for every row.

- **`defineChannelFamilies(families, opts)`** (`/server`) → `{ guard,
  lobbyGuard, familyOf, serviceOf, authorityFor, lobbyFamily,
  isProducerChannel, namespaceOf, partitions }`. A family is `{ id, tenant,
  pattern, services, lobby?, lobbyResource?, channelResource?, read, write }`
  where `read`/`write` are the host's own authority values (the library never
  reads them). Default deny: under a governed partition only a listed family,
  only for the services it offers (ephemeral `presence`/`typing`/`cursor`
  publish under `read`), and call lobbies only where `lobby: true`. Host
  `namespaces` (a server-push feed, a call's own chat) and `rules` (team
  rosters, a membership mirror) slot in before the table.
- **`partitionGuard({ tenantsOf, orgOf, userIdOf, dm, next })`**: the first
  name segment must be the caller's org or one of its tenants, and a
  member-addressed DM (`<p>:dm:<a>:<b>…`) admits only its listed ids. Built on
  the new **`dmLobbyAdmits(lobby, userId, { prefix })`** (`/call`, `/server`),
  the one DM admission rule next to `dmLobbyName`/`parseDmLobby`.
- **`createChannelAuthority({ families, principal: { load, auth }, holds,
  meets, resource, channelSteps, callSteps, namespaces })`** →
  `{ authorizeChannel, authorizeCall, authorizeCallRecipient,
  authorizeLobby(ctx, name, 'read' | 'join'), holdsFamily, current }`. Order,
  every call: shape → `principal.load` (fresh) → host steps → the family's
  `holds` and `resource` → `principal.load` again after that I/O
  (`recheckAfterIo`, default on) → every step's recheck and `meets` → the
  shape on the reloaded identity. `authorizeLobby` answers the four-way
  `'ok' | 'not-a-lobby' | 'gone' | 'denied'`. `authorizeCall` verifies
  `callerId` on invite (`verifyCaller`, default on), normalises the nested
  envelope, refuses renaming a stored call into another lobby, and needs a
  lobby for a recipient check.
- **Principal revalidation: `attachRealtime({ principal: { revalidate(ctx),
  recheckAfterIo } })`** (opt-in). `revalidate` is the host's directory read
  (epoch, grants, actor); false/throw refuses. Run at upgrade (after `auth`,
  401), before every local-router `authorize` and recipient filter and again
  after the host's decision, and before/after the `calls()` and
  `notifications()` hooks (`FeatureContext.principal`). A host with its own
  router wraps that router's hooks with **`withPrincipalRevalidation(hooks,
  principal)`**. A stale socket is sent nothing at all, refusals included.
- **`bearerSubprotocolAuth({ verify, allowOrigin, protocol })`** and
  **`tokenFromSubprotocol(header)`**: the server half of the
  `Sec-WebSocket-Protocol: bearer-token-v1, <token>` the client already sends
  — exactly two entries, the marker first; no query/cookie fallback;
  verification is the host's (an HS256 realtime token, a service-runtime JWT).
  A verified identity without a non-empty `userId` is refused. Typed
  **`RealtimeAuthContext`** (`userId`, `org`, `tenants`, `role`, `epoch`,
  `sessionIat`, `act`, …).
- **Call defaults.** `calls({ verifyCaller })`, default **on**: an `invite`
  must name the connection's authenticated user as `callerId` (the library
  used to trust it, so a client could ring as someone else and own the call).
  `calls({ refuseEmptyTargets })`, default **on** unless
  `allowUntargetedInvites` is set: an invite with no targets is refused for
  room lobbies too (`allowUntargetedInvites: false` still let `room:` walk-ins
  broadcast to every connected client); document-call invites are unaffected.
  `onCallMissed` now carries **`targetUserIds`** (the union of every invite's
  targets on this node, caller excluded) and **`channel`** (the invite's
  conversation), which retires a host-side invite ledger.
- **`npm run lint`**: `tsc -p tsconfig.lint.json` (unused locals, implicit
  returns, switch fallthrough, `override`). Five pre-existing findings fixed
  (three unused imports, a `protected` logger, an `override` on
  `ProxyClientError.cause`).

### Migration (0.115 → 0.116)

Breaking defaults, both in `calls()` under `attachRealtime` (a bare
`new CallService()` keeps the old behaviour):

1. **`verifyCaller`.** An `invite` whose `callerId` is not the socket's
   authenticated `userId` — or any invite from a socket without one — is
   refused (`Not authorized for call action: invite`). Clients that already
   send their own id see no change. Anonymous demos pass
   `calls({ verifyCaller: false })`.
2. **`refuseEmptyTargets`.** A targetless room walk-in (`room:x`,
   `<tenant>:room:x`) is now refused with `code: 'untargeted-invite'`. A host
   whose rooms rely on that broadcast passes `calls({ refuseEmptyTargets:
   false })`; `allowUntargetedInvites: true` keeps implying it.

Everything else is additive and opt-in: existing `authorize` / `lobbyGuard` /
`filterClientMessage` hooks keep working unchanged.

Adopting the authority kit (the aws-agentcore shape, one release with both
paths live and a dev parity assertion before deleting the host copies):

- Keep the family TABLE as host data; pass it to `defineChannelFamilies` with
  `partitions` (the default-deny tenants), `namespaces` (host-only names with
  their shape rule) and `rules` (rosters/mirrors). Replace hand-written
  `channelGuard`/`lobbyGuard`/`channelService`/`channelAuthorityFor`/
  `tenantChannelFamily` with the returned functions.
- Hand the directory read to `createChannelAuthority({ principal: { load,
  auth }, holds, meets, resource })`; partition-specific async checks (a
  Social action + membership proof) become `channelSteps`/`callSteps` that
  return `{ recheck, dispose }`; a per-row page read (a deck row) becomes the
  family's `channelResource`. The router's `authorize` is
  `authority.authorizeChannel`; `calls({ config: { authorize } })` is
  `authority.authorizeCall`; a lobby REST read is `authorizeLobby(ctx, name,
  'read')`.
- Pass `principal: { revalidate }` to `attachRealtime` (or
  `withPrincipalRevalidation` around a custom router's hooks) instead of
  calling the directory inside `auth` and every feature hook.
- Replace a hand-parsed `Sec-WebSocket-Protocol` with
  `bearerSubprotocolAuth({ verify })`.
- Drop a host invite ledger: read `targetUserIds`/`channel` off
  `onCallMissed`. Drop a host `canCall: targets.length > 0`: it is the
  default.

## 0.115.0 — 2026-10-07

- **Read cursors on open page discussions (`chat({ cursorMode, currentReaders })`).**
  Receipts were kept only where a roster is nameable (dms, closed channels), so
  a page discussion — open, admitted per request by the host's page read gate —
  had no cursor and no unread divider (`enabled:false, reason:'open-channel'`).
  `cursorMode(channel) => 'readers'` keeps a cursor per (user, channel) on such
  an OPEN channel without inventing members: `read` is admitted by the router's
  `subscribe` authority on every frame (a cursor is reader state, not content)
  and asked again after the store write, so a reader revoked mid-session stores
  or broadcasts nothing; the `readReceipt` frame fans out with no publisher, so
  the router's per-recipient check limits it to current readers; listed cursors
  pass through `currentReaders(channel, userIds)` (fail closed), so someone who
  lost access is never reported as "seen by". The `receipts` frame says
  `mode:'readers'`; there is no member cap. Default `'members'` is unchanged, a
  channel with membership rows keeps the members rule, dms never change.
- **`NotificationService.markReadForUser(userId, ids)` and `listForUser(userId)`.**
  A host can clear an item server-side (a "new messages" item once its thread is
  read) with the same persist + per-tab `notification:read` echo as a tab's own
  `markRead`, and read a user's stored inbox.

## 0.114.0 — 2026-10-07

- **Cursor identity is the server's, not the frame's.** `CursorService` copied
  the client's `metadata` straight into every broadcast, so any socket could
  show a cursor under another person's name and colour. As 0.98.5 did for chat
  senders, an authenticated connection's cursor now carries `userId`,
  `displayName`, derived initials and a colour derived from the user id, all
  taken from the socket's auth context (`cursor({ resolveIdentity })` maps the
  context like `chat({ resolveSender })`); the frame's copies and every other
  metadata key are dropped unless listed in `cursor({ metadataAllowlist })`
  (list `userColor` to let clients choose their own). `trustFrameMetadata: true`
  restores the old behaviour; anonymous connections are unchanged. Behaviour
  change for authenticated connections: arbitrary client metadata no longer
  rides cursors by default.

## 0.113.0 — 2026-10-07

- **One page huddle per lobby; one leaver never ends it for the rest.** A page
  huddle's second joiner usually minted its own call id (its `status` query
  predated the first `join`), so the lobby ended up with two calls and no
  signalling mesh: people who had not heard of each other tore the huddle
  down when the first one left. Now `join` into a lobby whose page huddle is
  live adopts that call (one atomic seat in the existing id), seated peers get
  `user-status: in-call`, and the joiner gets an `active-call` naming the real
  id and who is there (`pageHuddle: true` marks such calls in every
  `active-call`). `useConversationCall` marks its call a page huddle
  (`start([])`, or `rejoin()` of a `pageHuddle` discovery, which now sends
  `join`), adopts the id from that `active-call`, announces itself to everyone
  listed, and no longer ends the huddle when its last other peer leaves.
  Leaving is unchanged and already participant-grain: `ended` aimed at
  yourself releases only your seat, the last seat out ends the call, DM/ring
  calls behave as before, and a re-join takes a fresh seat. Additive.

## 0.112.0 — 2026-10-06

- **New server-side subpath `./deck` — the deck engine, extracted.** Moved
  unchanged from the vendored copy in aws-agentcore `middleware/src/lib/deck/`
  (originally platform-api `src/deck` at 34d17f7): the `DeckSpec` types and
  strict `validateDeckSpec`, `deckConstraints` (`parseConstraints`,
  `checkConstraints`), themes, `renderDeckPreview` / `renderAllSlideSvgs`, and
  `renderPptx` / `PPTX_CONTENT_TYPE`. Symbol names are unchanged. `pptxgenjs`
  is an optional peer used only by `renderPptx`. Its tests moved to
  `test/deck`, plus a check that slide XML matches the vendored output.
  Additive.

## 0.111.0 — 2026-10-06

- **Page huddles are registered calls (`join`).** A lobby call nobody is rung
  for (a footer Huddle on a team, run or initiative page) used to send no
  gateway frame, so the gateway knew no call and no seats. `useConversationCall`
  `start([])` now sends `{ service: 'call', action: 'join', callId, lobbyName }`
  and `CallService` seats the sender without ringing or fanning out: the first
  join registers the call (the joiner is its caller), later joins (by `join`,
  or `accepted` after `status` discovery) take an atomic accepted seat
  (`claimAcceptedSeat`, as 0.105), so one person holds one seat across tabs and
  nodes. `calls({ lobbyGuard })` / `authorize` decide admission as for every
  verb; leaving is the terminal `ended` aimed at yourself. A call-scoped
  consumer can admit exactly the seated participants. New `CallAction`
  `'join'`; additive.

## 0.110.0 — 2026-10-06

Two opt-in changes that cut DynamoDB/authority round trips per chat send;
defaults are unchanged.

- **Peer operation scopes (opt-in).** `new RedisRealtimeRouter({ peerOperationLingerMs })`
  (0-2000, default 0). A cross-node chat send reached each peer as two frames,
  the notify plugin's readable-subscription probe (`subscription-check`) and
  the fan-out (`channel`), and the peer opened a separate authority scope for
  each, so a host that shares one membership read per scope read the same
  rows twice for one recipient. Opted in, the origin stamps both frames with
  its operation's scope id (`op`, one number) and the peer runs every frame
  of one (origin instance, op) under one scope, closed at most
  `peerOperationLingerMs` after its last frame (or immediately on fence or
  shutdown). Every check still calls `authorize`; recipient checks are never
  memoized by the router; a host's shared proof must stay revocable for the
  scope's life (point 2). Off: no `op` on the wire, per-frame scopes as
  before. Contract P6 in `src/server-ws/authorityScope.ts`.
- **Transactional conversations-index writes (opt-in).**
  `new DynamoChatStore({ messageIndexWrites: 'transaction' })` /
  `new DynamoConversationsStore({ messageIndexWrites })`: `recordMessage`
  sends the same per-member UpdateItems as one `TransactWriteItems` request
  per 100 members (duplicates collapse) instead of one request per member. A
  failed transaction (a concurrent write to the same row, a throttle) is
  logged and retried as per-member writes. Default `'each'`: unchanged.

## 0.109.0 — 2026-10-06

- **Publish proofs (opt-in).** `attachRealtime({ publishProofMaxAgeMs })`,
  `new LocalRealtimeRouter({ publishProofMaxAgeMs })` and
  `new RedisRealtimeRouter({ publishProofMaxAgeMs })`: with a value > 0 the
  router asks the host's `authorize` for a sender-side `publish` decision
  once per (client, channel) per `AuthorityScope` and reuses it for the
  operation's other publish checks while it is younger than that many ms
  (measured from when the authorize call started) and bound to the same
  connection context. One chat send on a two-node cluster asked the publish
  check 7 times on its origin and once on the peer; it now asks once in
  total. `subscribe` checks are never shared: every recipient on every node
  is still authorized fresh. Hosts must call the new
  `revokePublishProofs(scope[, channel])` when they observe a revocation
  during an operation; the next recheck (chat's post-persist recheck, the
  cluster router's post-local check) then asks fresh. Rejected decisions are
  never kept. Off by default (0): unchanged behaviour. The cluster router
  carries one content-free number to peers (`publisher.proofAt`, the proof's
  start time); a peer whose own `publishProofMaxAgeMs` is > 0 skips only the
  redundant publisher re-check while that time is fresh (and at most
  `PUBLISH_PROOF_SKEW_MS` = 250 ms in its future), still requiring the
  publisher's live registration and generation and its own recipient checks.
  Contract P1-P5 in `src/server-ws/authorityScope.ts`. New exports:
  `publishProofKey`, `revokePublishProofs`, `PUBLISH_PROOF_SKEW_MS`
  (`/server`, `/server-ws`).
- **`parseDmLobby(lobby, { prefix })` and `dmLobbyPrefix({ prefix, group })`**
  (`/call`, `/client/video`). `parseDmLobby` returns
  `{ kind: 'dm', prefix, members }` or `{ kind: 'dmg', prefix, hash }`, or
  null for rooms, other tenants (with an explicit prefix the name must start
  with exactly `<prefix>dm:` / `<prefix>dmg:`), fewer than two members, empty
  member segments and malformed hashes. Without `prefix` it reads the tenant
  prefix with `lobbyConversationKind`'s segment rule. `dmLobbyPrefix` is the
  prefix `dmLobbyName` writes, so hosts stop deriving it by slicing a sample
  name.
- **Presence frames keep their own per-connection lane.** `createWsHandler`
  (and so `attachRealtime`) still serialises one connection's frames in
  arrival order, but services named in the new `independentServices` option
  (default `DEFAULT_INDEPENDENT_SERVICES` = `['presence']`, exported from
  `/server` and `/server-ws`) serialise on a lane of their own. A slow
  presence `set` (authorize, shared store, fan-out per channel) no longer
  holds the same socket's next chat `send`: in aws-agentcore's two-node soak
  the send's queue wait fell from 2.9–3.2 s to 1.3–1.4 s p95. Order within
  each lane is unchanged, chat/call/other frames still share one lane, a
  close still drains every lane before `onClientDisconnect`, and
  `independentServices: []` restores the single lane.

## 0.108.0 — 2026-10-06

- **Plugin authority scope.** Router `FeaturePlugin.onMessage` receives the
  fan-out's `scope` (for a chat send, the send's own scope) and `onConnect`
  receives the subscribe's scope when the service passed one. A plugin's
  membership reads (`listMembers(channel, { scope })`) and readable-
  subscription probes (`isClientSubscribed(id, channel, { scope })`) then
  share the one proof per channel the send's authorize checks resolved. The
  router retains the scope while the hook's promise is pending and releases
  it when it settles or after `PLUGIN_SCOPE_RETAIN_MAX_MS` (30 s, exported
  from `/server`); after release reads are fresh. The 0.107 contract is
  unchanged: one operation, revocable proofs, no settled cache. Plugins that
  ignore `scope` keep per-recipient reads.
- **`workGraph()` server feature** (`/server`; `WorkGraphStreamService` also
  under `/work-graph/server`): the stream `useWorkGraph` expects. Subscribe
  `{ subscriptionGeneration, scope: { personId, day, timezone }, cursor |
  awaitAccess: 1, activity?, viewPatch?, baseViewHash? }`; the host's
  `channelFor(scope, ctx)` maps it to a router channel (absent/null/throw
  refuses — default deny, no firehose), which `router.subscribeToChannel`
  and `authorize` judge. A router without channel authorize is refused
  unless `allowUnenforcedRouter`. Server-publish only:
  `service.publish(channel, change)` asks the host `WorkGraphSource.frames(sub,
  trigger, { scope })` for each subscriber's own messages from its own
  cursor (the change is never sent), under one AuthorityScope per publish,
  with readability rechecked before and after the source runs. Catch-up on
  subscribe, content-free `invalidate: policy-changed` on revocation,
  `reset-required: source-unavailable` on a source failure, and
  `signalAccess(channel)` answers `awaitAccess` placeholders with
  `access-restored` once the router admits them. Node-local: call
  `publish` / `signalAccess` on every replica.
- `/client`: `createWorkGraphGatewayTransport({ gateway, fetchSnapshot })`
  implements `WorkGraphClientTransport.openWebSocket` over the realtime
  socket (`useGateway()` satisfies `gateway`). `useWorkGraph` and its
  reducers are unchanged.
- Chat `typing` runs the dm/channel membership gates and fans out with the
  typist as `publisherClientId`, inside the action's scope, so a member
  removed while still subscribed cannot announce typing and the router
  rechecks `publish` at delivery.

## 0.107.0 — 2026-10-05

- **Per-operation authority scope.** `ChannelAuthorize` receives an optional
  `scope` (`AuthorityScope`, exported from `/server` with
  `createAuthorityScope`). One scope covers one fan-out (the publisher check
  and every recipient check, locally and on each Redis peer) or one inbound
  chat action (router pre-check, membership gate, the three post-persist
  publish rechecks, fan-out, join history checks, the unread-recipient list
  and the `onDmMessage` / `onChannelMessage` tail). `ChatMembershipStore.listMembers`
  receives `{ scope }`, `sendToChannel` accepts `opts.scope`, and
  `isClientSubscribed(clientId, channel, { scope })` lets unread probes join
  the send's operation. A host may resolve one proof per channel per
  operation with `scope.share(key, compute)`. The scope closes when the
  operation ends (it is never a settled cache); a memoizing host must keep
  each proof revocable for the rest of the operation (observe writes/peer
  hints from before the read; on a signal, `scope.invalidate(key)` or answer
  deny). Hosts that ignore `scope` keep the previous per-check behaviour.
  The final history-authority read on join/history stays outside any scope.
- **Breaking defaults, `activity()`:** client `publish` is refused
  (`ACTIVITY_PUBLISH_DISABLED`) unless `allowClientPublish`; connections are
  not auto-subscribed to `activity:broadcast` unless `autoSubscribeBroadcast`;
  `getHistory` (including the default broadcast history) is answered only when
  the router's `checkChannel('subscribe')` admits the channel and is empty
  when the router has no `checkChannel`. New server-side
  `ActivityService.publish(channel, event)` writes per-channel history and
  delivers `{ type: 'activity:event', channel, payload }`; client broadcast
  frames carry `channel` too.
- **Breaking defaults, `pipeline()`:** `pipeline:all` and `pipeline:approvals`
  are refused (`PIPELINE_CHANNEL_REFUSED`) unless enabled with
  `firehoses: { all, approvals }`. New `channelFor(wire, { clientId, runId,
  userContext })` maps a wire channel to the router channel subscribed and
  authorized; unsubscribe/disconnect reuse the recorded mapping.
  `usePipelineRunStatus` subscribes `pipeline:all` only with
  `subscribeFirehose: true` (the snapshot read covers early frames).
  `usePipelineCatalog` / work-list hooks are unchanged.
- `/server`: `baseChannel(name)` strips the presence/reactions/cursor wrapper
  and the `chat:` form `channelForLobby` puts around a dm lobby
  (`chat:social:dm:a:b` → `social:dm:a:b`); other namespaces such as
  `activity:broadcast` are left alone. `SERVICE_CHANNEL_PREFIXES` is unchanged.
- `/call`: exports `dmLobbyName` (React-free; `/client/video` re-exports the
  same function) and `lobbyForChatLobbyChannel`. `dmLobbyMembers(lobby,
  { resolveGroup })` can resolve hashed `dmg:` lobbies through a host roster;
  without a resolver it still returns null.
- `/client`: `useNotifications({ syncReads: true })` sends
  `{ service: 'notification', action: 'markRead', id }` / `markAllRead` while
  connected. Default unchanged (local only).

## 0.106.0 — 2026-10-05

- Expose `RealtimeRouter.isClientSubscribed` to check an actual readable
  subscription locally or on its leased peer owner. Quiet checks retain the
  exact connection/admission token across pending authorization, reject
  retired membership/epochs and bounded missing receipts, and do not send
  client-visible errors. Consumers can suppress unread alerts for people
  already reading on another replica without inspecting private router maps.
- Add native peer, stale-admission, actor replacement and missing-receipt
  coverage. Transport/data delivery contracts remain unchanged.

## 0.105.0 — 2026-10-05

- Claim an authenticated person's accepted call seat atomically in shared
  Redis, so simultaneous accepts from tabs on different nodes admit one
  winner. The losing tab receives `answered-elsewhere` and cannot bypass the
  claim through participant-state recovery while the winner is still live.
- Add optional `CallStateStore.claimAcceptedSeat` to the memory and Redis
  adapters. Claims require an existing call and matching lobby, maintain the
  roster and reverse indexes, and permit replacement only for the exact
  participant proved dead by the router. Existing custom stores retain their
  local behavior until they implement this shared admission contract.
- Reproduce the pre-fix race with native WebSockets and Redis, and cover
  concurrent claims, independent group seats, missing/foreign calls,
  current-winner recovery and stale replacement proofs.

## 0.100.3 — 2026-10-03

- Await asynchronous `ChannelAuthorize` and `CallConfig.authorize` decisions,
  treating false, throws and rejected promises as refusal. Synchronous local
  channel predicates retain synchronous check/subscribe results.
- Recheck every channel recipient's read authority, including server-origin
  updates. Pending joins and fanout are fenced against disconnect, actor
  replacement and unsubscribe/resubscribe. Custom routers must implement the
  same recipient checks; this does not add cross-node routing.
- Reauthorize chat join/history/member/receipt replies after asynchronous
  reads, refilter history when a leave/rejoin tightens its boundary, and fence
  direct chat/presence replies and pending sends against changed connections.
- Make user and system chat sends durable-first: failed writes return an
  explicit author error (or null for a system send), with no cache entry,
  message fanout or successful receipt. This replaces the previous live-only
  delivery on storage failure. Generic sends still have no retry deduplication.
- Strongly read Dynamo membership rows and every base-table query page, so a
  completed removal cannot be revived by an eventual authority read.

## 0.100.2 — 2026-10-03

- Preserve accepted ordinary calls through a fixed service-start recovery
  grace. A cold `status` with no live sockets reports inactive without
  deleting remembered seats before the client's `participant-state` arrives.
- Add atomic `CallStateStore.resumeParticipant` and
  `forgetCallIfUnchanged` contracts to the memory and Redis adapters. Resume
  checks the existing hash, authenticated prior seat and stored lobby without
  creating a missing call; conditional pruning cannot delete a newer roster.
  Redis executes both mutations with Lua. Custom stores must implement atomic
  resume before cold recovery is allowed.
- Rehydrate the original caller name/start time and retire provably dead
  client IDs during restart recovery, so old sockets cannot keep a ghost call
  alive after the returning user leaves.
- Add cold-cache, authorization, terminal-race and stale-prune regressions,
  plus opt-in real Redis Lua tests through `CALL_TEST_REDIS_URL`. Lua dispatch
  prefers node-redis `sendCommand` and ioredis `call` over minimal adapters'
  `command`, which node-redis also exposes for unrelated introspection.

## 0.100.1 — 2026-10-01

- Add optional `ChatStore.getMessage(channel, messageId)` with direct lookups
  in the memory and Dynamo adapters. Dynamo uses a consistent keyed read and
  hides expired rows before asynchronous TTL deletion, so hosts can validate
  a pin against its actual message without a recent-history limit.
- Ignore pin/unpin settlements from a conversation the reader has left; an
  older success cannot clear a newer write error, even after returning to the
  original channel.

## 0.100.0 — 2026-10-01

- Add `ChatPinsStore` and `MemoryChatPinsStore` under `/chat`, plus
  `DynamoChatPinsStore` under `/server/stores/dynamo`, extracted from the
  realtime-examples pin index. Pins are independent channel state with
  authenticated attribution supplied by the host, bounded previews, optional
  original send times, idempotent writes and 90-day retention. Dynamo reads
  follow all pages, filter expired rows and reconcile consistently.
- Share the existing client `PinnedMessage` type with the server store without
  importing React into the server entry.

## 0.99.4 — 2026-10-01

From the aws-agentcore capacity review for 100 simultaneous calls
(2026-10-01) and its signalling load test, whose `churn` scenario reproduced
the first item twice.

- **Calls: a dropped socket takes its seat back when it reconnects.**
  useConversationCall re-announces on every reconnect (`status`, then
  `participant-state`) and never sends `accepted` again, but only `invite` and
  `accepted` registered a socket on a conversation call. The fresh socket was
  never on the roster: a group call lost the person, and a two-party call
  ended with `ended { reason: 'rejoin-grace-expired' }` exactly one grace after
  the drop however soon they came back — so one socket blip, or one gateway
  deploy, ended every 1:1 call 30 s later. A `participant-state` from a socket
  not on the roster now re-seats it (and cancels the grace) when the sender's
  authenticated user held a seat in that call (caller or acceptor; this node's
  record, else the store's per-user index, so it works across nodes and with
  `RedisCallStateStore`), the frame names the call's own lobby (so
  `config.authorize` / `lobbyGuard` judged it), and the call is still live.
  Strangers, people only rung, and frames without the lobby or naming another
  lobby are forwarded as before and seat nobody. A seat still held on an older
  socket of the same person moves to the new one, so a half-open socket that
  closes later does not announce a false `left`. `status` stays a query.
  Document calls already re-seated on `participant-state` and are unchanged.
- **Calls client: a peer's socket drop no longer ends a two-party call on the
  side that stayed.** `user-status: left` with `rejoinGraceMs` (the server
  holding the seat) now marks that person `reconnecting`; it used to remove
  them and tear the call down locally at once.
- **Socket: jittered reconnect backoff.** `useWebSocket` waited exactly
  1/2/4/8… s, so every client of a restarted gateway came back in the same
  instant. Each wait is now uniform in `[(1 - j) * d, d]` — never longer than
  before — with `reconnectJitter` (`j`, default 0.5; 0 restores the old
  timing). `reconnectDelayMs` is exported from `useWebSocket`'s module.
- **Server: `maxPayload` on `createWsHandler` / `attachRealtime`.** The
  WebSocketServer had no limit (ws allows 100 MiB), so one client could push
  a process toward OOM. Default 16 MiB (`DEFAULT_WS_MAX_PAYLOAD`, exported
  from `./server` and `./server-ws`); a larger frame closes that socket with
  1009 before it reaches a service.
- **Server: `calls({ crossNodePubSub })` is forwarded** to CallService. It was
  silently dropped, so a multi-node gateway built with attachRealtime never
  relayed departures. It relays departures only — not a cross-node router.
- **`dmLobbyName` throws on an id containing `:`**, the member separator:
  `['a', 'b:c']` and `['a:b', 'c']` named the same lobby.

## 0.99.3 — 2026-09-30

Tenant-prefixed DM and group lobbies retain their private membership checks;
outsiders knock instead of joining directly.

## 0.99.2 — 2026-09-30

Four findings from a live walk of room calls against the local SFU
(live-video-streaming :3901) and platform-api.

- **Video: leaving a call no longer DELETEs against the page's origin.** The
  SFU answers WHIP/WHEP with a relative `Location`; `whipPublish` /
  `whepPublish` returned it as-is, so `whipTeardown` / `whepTeardown` sent
  `DELETE /api/channels/<arn>/whip|whep/<id>` to the app (404, two console
  errors per Leave) and the SFU kept the legs until it timed them out. The
  `location` they return is now resolved against the endpoint that answered
  (`new URL(location, responseUrl || endpointUrl)`); an absolute `Location`
  is kept, and a same-origin endpoint (no `baseUrl`) keeps a relative one,
  which was already correct. New export `resolveResourceLocation`.
  lvs-client already resolved it (`resolveResourceUrl`).
- **Video: a second participant appears in ~0.15 s, not ~3 s.**
  `fetchIceServers` replaced the SFU's explicit `{ iceServers: [] }` with
  Google STUN, and every WHIP/WHEP offer waits for ICE gathering (no trickle)
  capped at 3 s. In a headed Chrome with VPN/virtual interfaces STUN
  gathering never completes, so each leg paid the full cap. Measured through
  the library's own path (fetchIceServers → offer → waitForIceGather) against
  the SFU: 3016–3224 ms before, 135–150 ms after. The SFU's answer is now
  authoritative, empty list included; public STUN is only the fallback when
  the endpoint is unreachable or answers no config. Discovery itself was
  already push (the stage WS `producer.added`); there was no poll to replace.
- **Video: remote tiles carry the person's name.** `useLVSHangout` dropped
  the `displayName` and `userId` the SFU stamps on `producer.added` (live and
  replayed) and on the `subscribed` snapshot, and labelled every remote with
  its SFU participant id. Remotes now carry `displayName` from the token
  (falling back to the id when the SFU sends none) and a new `appUserId`.
  `useConversationCall` uses `appUserId` to pair a media tile with a person
  the call already knows (roster, accepted, invited, discovered), so a room
  call — which rings and broadcasts to nobody — names its tiles.
- **Rooms: `archiveRoom` calls the served route.** It sent
  `DELETE /api/rooms/:slug`, which platform-api does not serve (404); it now
  sends `POST /api/rooms/:slug/archive` (owner or admin).

## 0.99.1 — 2026-09-29

- **Calls: one person, one seat — the first of a callee's sockets to accept
  takes the call.** Every socket of the callee rings; until now each of them
  could also accept, so two tabs answering at once (or one answering after
  the other had) put the callee in the DM twice, the caller got two
  `accepted` frames and `status` counted three participants. An `accepted`
  from a socket whose person already has a live socket in the call is now
  refused: that socket alone gets `ended { callId, reason:
  'answered-elsewhere', userId, lobbyName }` (useConversationCall clears the
  ring or tears down its half-joined call on it), nothing reaches the caller,
  and the call is not registered for it. The check and the registration run
  with no await between them, so two accepts racing on one node cannot both
  pass. A socket the router reports closed (`isClientLive` false) does not
  count, so a refresh whose old socket is still closing rejoins as before.
  Document calls keep their own bookkeeping.
- **Reported, not reproduced: a DM ring that did not reach the callee while
  the caller had a second socket open.** Over attachRealtime sockets and a
  CallService built directly on a gateway-shaped router (async
  `getClientsByUserId` returning `{ clientId, userId, nodeId }`, optional
  `excludeClientId`, sync `getUserIdForClient`, three-state `isClientLive`,
  the gateway's callerId `authorize`), with the in-memory store and
  RedisCallStateStore, the callee rings whether the caller's other socket
  opened before or after the ringing one, asked for `status` or sat idle, or
  closed mid-ring; the caller's other socket is not rung and gets `accepted`
  and `ended`. Nothing in CallService keys ringing on the caller's other
  sockets.
- Docs: `docs/recipes/calls.md` states the multi-socket rule for both sides.
- Tests: `test/server/calls-multi-socket.test.ts` (both harnesses × both
  stores: caller with a second socket, before/after, idle/closing; callee
  with two sockets — both ring, first accept wins, a late accept and a
  simultaneous accept are refused, the refused socket does not keep the call
  alive, a refresh still rejoins).

## 0.99.0 — 2026-09-29

- **New export `@connorhoehn/realtime-modules/server/stores/dynamo` —
  `DynamoChatStore`, durable chat over DynamoDB.** A faithful extraction of
  realtime-examples' chat persistence (`DdbChatStore`,
  `DdbConversationsStore`, `DdbChatMembershipStore`,
  `DdbChatReadReceiptsStore` and the conversations-index maintenance its
  `server.ts` wires on ChatService), so that gateway and aws-agentcore's
  middleware share one implementation. Same tables (`chat-messages`,
  `chat-conversations` + GSI `channel-index`, `chat-members`, `chat-reads`;
  names configurable, `tablePrefix` like `DDB_TABLE_PREFIX`), same keys, same
  item shapes, same 90-day `ttl` — realtime-examples can switch with no data
  migration. `new DynamoChatStore({ client, tables?, tablePrefix?,
  channelIndexName?, ttlSeconds?, logger? })` is a `ChatStore`
  (`chat({ chatStore: store })`); `store.chatOptions(extra?)` adds
  `membershipStore` / `readReceiptStore` and the hooks that keep the
  conversations index current — a DM edit, delete or a card patched with
  `updateSystemMessage` re-indexes BOTH members with the pair as `peers` (the
  0.98.x rule), a delete previews "Message deleted", joins seed the audience,
  `channelAudience` reads the GSI. `store.conversations` also has
  `recordSystemMessage` (for `postSystemMessage` cards, which fire no hook),
  `listForUser`, the per-person `setPinned` / `setMuted` / `setUnreadFrom` /
  `setSection`, and `mutedMembers`. The AWS SDK v3 is an optional peer
  (`@aws-sdk/client-dynamodb`); the consumer injects a `DynamoDBClient` or a
  `DynamoDBDocumentClient`. Documented in `docs/recipes/chat.md`, with
  `typesVersions` for node10 resolution.
- **`FeaturePlugin.onMessage` and `onConnect` carry `userId`** — the
  authenticated user behind the publishing (or subscribing) connection, from
  its auth context, on `attachRealtime`'s router and `createRealtimeServer`'s.
  Plugins no longer read a chat-shaped `metadata.userId`, and presence and
  reaction publishes name their sender too. `undefined` for a
  server-originated publish (`clientId: 'server'`) and for a connection
  without an authenticated user. Documented under Plugins in
  `docs/recipes/README.md`.
- **`reactions({ onReaction })` receives the sender's `org`** from the auth
  context (or `resolveSender`), so a durable capture can file a call reaction
  under the sender's org rather than the reader's. Only the tap's copy
  carries it; the broadcast reaction does not. (realtime-examples'
  `call:reaction.recorded` payload is built in its own `server.ts` and has to
  forward `reaction.org` to use it.)
- Tests: `test/stores/dynamo/` — the stores against a DynamoDB double
  (commands, TTL, round trips, index maintenance on a real ChatService), a
  parity test that runs one scenario against realtime-examples' repositories
  (a committed transcript, plus live when the sibling checkout exists) and
  requires identical commands and results, and an integration test against
  DynamoDB Local (`localhost:18000`, skipped when down; throwaway tables,
  both client kinds); `test/server/plugin-sender.test.ts`.

## 0.98.8 — 2026-09-29

- **`useDocumentCall` with no document makes no document reads.** A host
  that mounts the hook app-wide before any document is open passes
  `documentId: ''`; the hook still read `GET /api/video/sessions/document/`
  (a 400 from platform-api on every page load of realtime-examples'
  `/documents` and inbox) and sent `call` `status` with an empty
  `lobbyName`. Now an empty id means none yet: no listing read, no call
  read without a lobby, no `status` (mount, `refresh()`, the discovery poll,
  or reconnect — reconnect still re-announces a joined call's own lobby)
  until an id arrives, and then the usual read + `status` go out.
- Tests: `useDocumentCall.test.tsx` (no document → no PA read and no
  `status`, including after `refresh()`; the id arriving sends both).

## 0.98.7 — 2026-09-29

- **Security — presence `get` by `targetClientId` is scoped by channel
  authz.** 0.98.6 checked `authorize` per channel, but a targeted `get`
  names no channel, so any client that knew another tenant's clientId read
  its whole entry (status, identity, metadata, channel list). Now the entry
  comes back only if the caller passes `authorize({ kind: 'subscribe' })` on
  `presence:<channel>` — and `presence({ authorizeChannel })`, if set — for
  at least one channel the target is in, and it lists only those channels. A
  target in no readable channel (or in none at all) gets the same `Client not
  found` reply as an unknown clientId, and the checks send no
  `AUTHZ_CHANNEL_DENIED` frame, so the reply does not reveal that the target
  exists. Reading yourself, and deployments with no `authorize` and no
  `authorizeChannel`, are unchanged.
- **`ChannelAccessOpts.silent`** — `router.checkChannel(…, { silent: true })`
  refuses without sending the error frame. **`router.hasChannelAuthorize()`**
  (optional on custom routers) says whether channel authz is configured; a
  router with `checkChannel` and without it is treated as enforcing.
- Cursor and reactions have no by-id reads (`get` / `getAvailable` are
  channel-scoped or static); no change there.

## 0.98.6 — 2026-09-29

- **Security / behaviour change — `attachRealtime({ authorize })` is enforced
  by every feature, not only at the router's fan-out.** Reported by
  aws-agentcore against 0.98.5 with a tenant-scoping `authorize`: a refused
  presence subscribe still got the channel's roster (PresenceService ignored
  `subscribeToChannel`'s `false` and sent `subscribed` + roster); a presence
  `set` naming another tenant's channel wrote the sender into that roster and
  fanned out (the broadcast named no publisher, so the publish check never
  ran); presence `get` read any roster. Reactions tracked the subscriber
  locally before asking the router and replayed stored reactions regardless;
  `send` / `remove` wrote the store and fanned out unchecked. Cursor sent
  `subscribed` + cursors regardless, and `update` / `get` were unchecked.
  Chat's `history`, `members` and `receipts` never asked, and a `send` by a
  subscriber without publish rights was stored and acked before the fan-out
  dropped it. Now the router is the one enforcement point:
  `subscribeToChannel` runs `authorize({ kind: 'subscribe' })` and every
  service honours `false`; the new `router.checkChannel(kind, clientId,
  channel)` runs the same hook before each read (`subscribe`) and each write
  (`publish`: presence `set` per channel, reaction `send`/`remove`, cursor
  `update`, chat `send`/`edit`/`delete`/`typing`/`read`/`addMembers`/
  `removeMember`) — before any state changes. A refusal changes nothing and
  sends the client `{ type: 'error', service, code: 'AUTHZ_CHANNEL_DENIED',
  kind, channel, message, error: { code, message, timestamp } }` (also on a
  refused generic `subscribe`, which still gets no ack). A presence `set`
  keeps the sender's own status and leaves the refused channels out.
- **activity, social, ingest, pipeline, typed-documents** honour a refused
  subscribe too (no `subscribed` ack, no local tracking).
- **`presence|reactions|cursor({ authorizeChannel })`** now also gate the
  writes and reads (presence `set`/`get`, reaction `send`/`remove`, cursor
  `update`/`get`), and compose with `authorize` — both must pass.
- **`splitServiceChannel(name) → { service, channel }`** (from `/server` and
  `/server-ws`) strips the prefix presence, reactions and cursor wrap
  channels in (`presence:<channel>`, `reactions:<channel>`,
  `cursor:<channel>`); chat channels arrive unprefixed. `ChannelAuthorize`'s
  JSDoc and `docs/recipes/channel-authorization.md` list every kind, action
  and prefix, with a tenant rule.
- **repo:** 0.98.5 committed a `node_modules` symlink (a worktree's link to
  the main checkout, not matched by the `node_modules/` ignore rule); checking
  it out replaced the real directory with a self-referencing link. Removed,
  and `.gitignore` now ignores `node_modules` as a file or a directory.

## 0.98.5 — 2026-09-29

- **Behaviour change — chat: the server names the sender, not the frame.**
  ChatService merged its identity into `metadata` only where the frame left
  a key out ("sender-provided metadata wins"), and attachRealtime's default
  resolver supplied only a `userId` — so any socket could post, or edit its
  own message into, somebody else's `displayName` / `avatarUrl`, while the
  gateway's auth context already knew who the connection was. For an
  authenticated connection (auth context with a `userId`, or an
  `identityResolver` userId) `send` and `edit` now drop the frame's
  `metadata.userId` / `displayName` / `avatarUrl` and stamp the server's;
  `message.userId`, typing and read receipts carry the same identity, and the
  name now comes from the auth context (`displayName` or `name`, `avatarUrl`
  or `picture`). Frames' sender fields are advisory. Edit/delete were already
  limited to the message's own server-side `userId`; tests now pin that a
  frame naming the author does not change it. Connections with no auth
  context (no `auth`, dev mode) keep today's behaviour.
- **chat: `resolveSender(ctx, frame)`** maps the auth context to `{ userId,
  displayName?, avatarUrl? }` for consumers whose identity is shaped
  differently; **`trustFrameSender`** (default false) restores the old
  frame-wins rule for names.
- **presence: same fix.** A `set` frame's metadata was stored and broadcast
  verbatim, so a socket could appear online as anyone. For an authenticated
  connection the entry now carries `userId` and its metadata's
  `userId` / `displayName` / `avatarUrl` come from the auth context.
  `presence({ resolveSender, trustFrameSender })`.
- **reactions: same fix.** `reaction.userId` / `displayName` were already
  server-side (from `identityResolver`), but the frame's `metadata` rode
  through verbatim and attachRealtime supplied no `displayName`. Both are now
  from the auth context. `reactions({ resolveSender, trustFrameSender })`.
- **types: `/server` (and every subpath) resolves under `moduleResolution:
  "node"`.** node10 resolution ignores `exports`, so
  `@connorhoehn/realtime-modules/server` resolved to nothing and a consumer
  that masks TS2307 (ts-jest `ignoreCodes`) got `any` for `ChannelAuthorize`
  and everything else. package.json now carries `typesVersions` mirroring
  `exports` (checked by `verify:exports`), and `/server` also exports
  `WsAuthContext`, `WsAuthFn`, `ResolveSender` and `AuthSender`. A type test
  compiles a consumer against the built package under node10 and node16 and
  asserts the imports are not `any`.

## 0.98.4 — 2026-09-29

- **call: no ghost participant after both sockets close under
  attachRealtime.** A DM where one person hung up and then both sockets closed
  still answered `status` with `active: true, participantCount: 1`. Two holes:
  the socket close never reached CallService (attachRealtime's socket handler
  calls `onClientDisconnect`; CallService only had `handleDisconnect`, which
  the realtime-examples gateway calls itself), and "a DM ends when either
  party hangs up" matched only a bare `dm:` lobby, never a tenant-prefixed
  `acme:dm:…` one (`dmLobbyName(ids, { prefix })`). CallService now has
  `onClientDisconnect`, the DM rule reads past a prefix (new
  `lobbyConversationKind`: `dm` / `room` / null), and `LocalRealtimeRouter`
  answers `isClientLive`, so `status` never counts a closed socket. Same code
  path for the in-memory and Redis stores (tested against both, and a real
  Redis when one answers).
- **call: `status` lists who the call is waiting for.** While a dropped
  person is in the rejoin grace, `active-call` carries `reconnecting: [{
  userId, graceUntil }]` beside the live `participantUserIds` /
  `participantCount` (from the replica that saw the drop). After the grace:
  `{ lobbyName, active: false }`, `onCallEnded` once.
- **call: a departure under attachRealtime is named.** The router forgets a
  closed socket before the service hears of it, so the survivor's `user-status
  left` said `userId: null`; CallService now remembers each participant's
  user from registration.
- **server: `calls({ allowUntargetedInvites })`, default false.** An `invite`
  with no `targetUserIds` was broadcast to every connected socket, every
  tenant's. It is now refused with `{ type: 'error', service: 'call', code:
  'untargeted-invite', action, callId, lobbyName, message }`. Room walk-ins
  (`room:` / `<tenant>:room:`) and document-call invites are never refused. A
  directly-built `CallService` keeps the old default (`config.allowUntargetedInvites`).
- **server: `calls({ rejoinGraceMs })`** passes the rejoin grace through.

## 0.98.3 — 2026-09-29

- **call: the caller's replica never ends an answered call as unanswered.**
  Its invite sweep, 60 s after the ring, asked "did anyone answer?" of its own
  memory and the store roster; an accept on another replica never reaches that
  memory, and while the callee is away in the rejoin grace the roster holds
  only the caller — so the answered call was forgotten as `no-answer` (record
  deleted, the survivor never told). The sweep now reads the cluster's accept
  marker first (`CallStateStore.isAccepted`, in-memory and Redis). This, not
  the store race 0.98.2 describes, is why the survivor on another replica got
  no `ended` in the live two-pod check; 0.98.2's roster on the terminal
  publish stays as a guard against that race.

## 0.98.2 — 2026-09-29

- **call: the grace-expiry end of a DM reaches a survivor on another replica
  every time.** The end is published just before the origin forgets the call
  (store included); a receiver whose replica held no local copy read the store
  after that, found nobody, and sent no `ended` — 1 run in 2 on two gateway
  pods. The publish now carries the roster the origin read at expiry.

## 0.98.1 — 2026-09-29

- **call: a DM drop on another replica is told once, by name.** When the
  dropped person's replica held no local state for the call, the survivor's
  replica sent `user-status {status: 'left', userId: null}` without
  `rejoinGraceMs` (a client can do nothing with an anonymous departure), and
  the grace-expiry end arrived as `ended {reason: 'peer-disconnected'}`. On one
  replica the survivor got the named notice AND an anonymous copy (the origin
  heard its own cross-node publish). The cross-node departure now carries
  `departedUserId`, `rejoinGraceMs`, the terminal `reason` and the clients the
  origin already told; receivers name the person, keep the grace, end with
  `rejoin-grace-expired`, and skip anyone already told. Found live by the
  realtime-examples chat call shelf audit (C3, two gateway pods).

## 0.98.0 — 2026-09-28

- **client/video: conversation calls.** The DM / room call docked above a chat
  composer, until now app code in realtime-examples, is library:
  - `useConversationCall({ lobbyName, channel?, self, platformApi: { baseUrl,
    getIdToken }, gateway?, devices?, onCallStarted?, onCallEnded?,
    onCallMissed? })` — ring (`start`), `accept(ring?)`, `decline`, `leave`,
    `rejoin`, with `phase` (`idle · calling · ringing · connecting · live ·
    reconnecting · ended · failed`), `call` (participants merged from the
    gateway roster and the media members, `participantCount`), `incoming`,
    `callingTo`, `self` + `toggleMic / toggleCamera / toggleScreenShare`,
    `media` (useLVSHangout), `devices`, `elapsedMs`. platform-api is reached
    through props (`getIdToken` per request, never env); the lobby name is used
    verbatim (tenant prefixes are the host's). Every frame it sends is
    targeted — never the server's broadcast fallback.
  - `useIncomingConversationCalls({ gateway?, self })` — every ring addressed
    to you (FIFO, TTL as missed, replay-anchored, knock admissions), for the
    app-wide toast; answering in one hook clears the ring in the others on the
    page.
  - `conversationCallDockProps(state, ui)` — the pure mapping onto
    ui-components' `CallDock` (realtime-examples' HangoutShelfDock), typed as a
    structural mirror since RM does not depend on ui-components.
  - `useDevicePreferences`, `readDevicePreferences`, `deviceConstraints`
    (`call-device-preferences`), `dmLobbyName(userIds, { prefix })`, and
    `channelForLobby` / `lobbyForChannel` / `isDmLobby` re-exported here.
- **server: `calls({ lobbyGuard: (auth, lobbyName) => boolean })`** refuses a
  call frame whose lobby the sender may not use (e.g. not their `org`'s
  prefix), from the gateway `auth` result, before any routing. Default: allow.
- **client/video (fix): `useLVSHangout` can leave twice.** `leave()` was
  once per hook instance, so a second call from the same surface could never
  be left and kept its camera. A new session (the token or participant id
  changes, including through null) resets it.
- docs/recipes/calls.md rewritten around the hooks.

## 0.97.12 — 2026-09-25

- **call (fix): ghost DM calls.** A disconnect that deferred teardown (rejoin
  grace) dropped the client from its reverse index but not from the call's
  roster in the store, so when two people closed their tabs together the
  grace timer re-read a roster of two, took it for a rejoin, and the call
  lived on with nobody in it. Both halves are removed now.
- **call (fix): a DM ends when either party hangs up.** The other side's
  client shows "call ended" (it is sent `cancelled`) but never says so back,
  so the server kept the call alive until that socket closed. `onCallEnded`
  now fires at the hang-up.
- **call: `onCallEnded` after a rejoin grace is dated when the last person
  dropped,** not when the grace ran out.
- **call: the end is announced from whichever node saw the last person
  leave.** `CallStateStore.takeAccepted(callId)` (Redis: DEL of the accept
  marker; true once per call cluster-wide) is the once-guard, so a two-node
  DM whose accept landed on the other node is still recorded as ended — and
  never as missed. `onCallMissed` fires only when no node registered anyone
  but the caller.

## 0.97.11 — 2026-09-25

- **client/video (fix): `useDocumentCall` reads a session with its lobby.**
  `GET /api/video/sessions/:id` is keyed by lobby and platform-api answers
  400 without `?lobbyName=`, so every invitee's read of the ringing call (and
  the read after joining a call this page had no record of) failed and fell
  through to the document listing. The read now carries the lobby it knows
  (the join's, the record's, else the page's document).

## 0.97.10 — 2026-09-25

- **call: `onCallStarted` and `onCallMissed` hooks** beside `onCallEnded`.
  `onCallStarted` fires once when a call becomes a call — the first
  `accepted` on a DM/group invite, or the first member into a room — so a
  conversation can show a LIVE card while there is something to join.
  `onCallMissed` fires once for an invite that never became a call
  (`cancelled` / `declined` / `no-answer`). `onCallEnded.startedAt` (and so
  `durationMs`) now measures from the accept, not the invite.
- **chat: `ChatService.updateSystemMessage(channel, messageId, patch)`** —
  changes a server-posted message in place (text and merged metadata),
  persists the patch, and sends the channel the same `messageUpdated` frame
  an author's edit produces. No `editedAt`.

## 0.97.8 — 2026-09-25

- **client/video (fix): `useDocumentCall` status echo.** An `active-call`
  that did not match the platform-api record called `refresh()`, which read
  platform-api AND sent another `status`, whose reply was another
  `active-call` — 300–1,400 `status` frames per run for a joiner (lane C),
  enough to exhaust the gateway's per-client call budget and get their
  `accepted` refused. Now `active-call` only triggers the platform-api read,
  single-flight per call id with a 5 s cooldown, and never sends `status`;
  `status` goes out on mount / document change, reconnect, the discovery
  poll, and an explicit `refresh()`.
- **call:** someone invited (ringing or notified) may read the call's `meta`.
  A joiner's `meta` could overtake their own `accepted` and was refused with
  "Not a participant".

## 0.97.7 — 2026-09-25

- **client/media-effects (fix): Apply None showed a black (chroma-0) picture
  for the rest of the call — so did B&W.** Measured live (lane D/E sequence,
  Playwright probe on the stack): the engine's filter did go back to `none`,
  but its input, the raw camera track, had been `stop()`ped at Apply B&W. The
  stack: LVS `replaceLocalVideoTrack` → `prev.stop()`. The app republishes the
  engine's output whenever it changes, including the raw camera while effects
  are off; LVS recorded that raw track as a "transformed" one (its raw check
  only knows its own local stream) and stopped it when the canvas track
  replaced it. The engine then drew a dead camera. Now the pipeline reads its
  OWN clone of the source (`cloneSource`, overridable), so a publisher
  stopping the original cannot starve it; previews clone the live pipeline
  input (`getLiveSource()`), not a possibly-dead original. When a consumer
  stops the engine's canvas output (a call ending), the next frame tears the
  pipeline down and stops the clone, so the camera does not stay on.
  Verified in Chromium: a clone of a stopped camera or canvas track keeps
  delivering frames.

## 0.97.6 — 2026-09-25

- **client/media-effects (fix): back to None no longer sends black.** On the
  active→inactive edge the engine tore its canvas pipeline down and stopped the
  canvas track, expecting every consumer to re-publish the raw camera on
  `onOutputChange`; a call (docked or overlay) that had published the canvas
  track kept sending a stopped track. The pipeline now stays up as a
  passthrough — plain camera frames, same track — until the source changes,
  ends, or the engine is disposed. `new MediaEffectsEngine({
  passthroughAfterUse: false })` keeps the old behaviour.
- **call + client/video (fix): rings end on the server's clock.** Document
  invites carry `invitedAt` and `expiresInMs` (replays: the time left);
  `useIncomingDocumentCalls` ends the ring from `expiresInMs` (skew-free), else
  from `invitedAt` with the client's clock skew bounded to 5 s
  (`MAX_CLOCK_SKEW_MS`), and closes it on `invite-expired` for itself — which
  the sweep now sends to the expired person as well as the inviter. A
  late-delivered invite no longer outlives its ring.
- **client/video (fix): "Declined" / "Didn't answer" stick on the caller's
  row.** `useDocumentCall` dropped a `declined` / `invite-expired` that arrived
  before the invite was in its meta, and a `call-meta` read before the change
  but delivered after it put the row back to "Ringing…". Outcomes are now kept
  per call and person and win over any older ring (`inviteAt`, sent with both
  frames); a newer ring (Ring again) supersedes them.
- **call (fix): a document call's first `participant-state` went to every
  connected client.** The hook sends it right after `invite`; the gateway
  handles a socket's frames concurrently, so it could overtake the invite
  before the meta existed and fall back to broadcast. The hook tags it
  `kind: 'document-review'` and the server routes such a frame to the call's
  members only.
- event-catalog 0.8.4: `ws.call.invite-expired` gains `inviteAt`.
- (follow-up commit, tests only) two expiry assertions updated for the
  new `invite-expired` audience and `inviteAt`; the 0.97.6 release commit
  had shipped with them failing. No code or `dist/` change.

## 0.97.5 — 2026-09-25

- **call (fix): someone being rung now sees who is in the call, live.** The
  roster itself was right (Redis held every accepted connection, the meta
  mapped them to people), but a ringing invitee is not in the call, so no
  roster frame reached them; their one `status` came right after the ring,
  before anyone else had accepted, and the popover read "1 person in the call"
  for good (reproduced on the live stack with the 05 scene: every `active-call`
  Alice got arrived within 0.4 s of her ring, all before Frank and Bob joined).
  The server now pushes a fresh `active-call` to every invitee still `ringing`
  whenever a document call's roster changes — join, rejoin, leave, disconnect,
  removal, dead-client prune — not on mic/camera toggles.
- **client/video:** `useIncomingDocumentCalls` updates a queued ring's
  `participantCount` (and new `participantUserIds`) from those pushes, so the
  popover count is live on any page. `useDocumentCall` already took them.

## 0.97.4 — 2026-09-25

- **client/video:** `useDocumentCall` lists invitees whose invite is
  `notified` (invited while offline; they got a notification with the link) as
  participants with `state: 'notified'` — the "Offline · notified" row of the
  People list — instead of leaving them out. Every invite-derived row now
  carries `inviteState`. Not counted in `inCallCount`.
- **call (fix):** a document-call target whose only connection in the user
  index is dead (its replica is gone — the gateway's `isClientAlive` says so)
  is `notified`, not `ringing`; before, a stale index entry made the People
  list show "Ringing…" for someone nobody could ring.
- **client/media-effects:** catalogue matches mockup 04. Face sprite labels are
  sentence case without the glyph (`Sunglasses`, `Dog ears`, `Disguise`,
  `Party hat`, `Crown`; the emoji moves to a new `icon` field), and Sunglasses
  and Dog ears lead the list. Filters run None · B&W · Warm · Cool · Sepia ·
  … ("High contrast"). The built-in backgrounds are Dusk · Ocean · Forest —
  Slate is gone; someone who had picked it keeps it (the stored value is its
  own data URI).

## 0.97.3 — 2026-09-25

- **client/video (fix): accepted participants were missing from the call
  roster.** `useDocumentCall.join()` sent `accepted` with the HOST as
  `callerId`, and a non-host's `leave()` sent `ended` the same way;
  `useIncomingDocumentCalls.decline()` sent the caller as `callerId`. A gateway
  that refuses a `callerId` other than the sender's own user (the
  realtime-examples anti-spoofing `authorize`) dropped all three with only an
  error frame. So a joiner had a dock (platform-api let them in) but never
  reached the call's roster, and `status` listed only the host. These frames no
  longer carry a foreign `callerId`.
- **call:** for document calls, non-invite verbs take the host from the meta
  when `callerId` is absent, and register under the host document's lobby
  (not whatever page the sender was on).

## 0.97.2 — 2026-09-25

- **call (fix): `status` no longer answers with a call whose state is gone.**
  It took the first local match (the oldest call this replica had seen) without
  checking the call still existed cluster-wide, and counted sockets on other
  replicas as alive, so after a call's Redis state was deleted under live
  sockets (a test-harness reset) both replicas kept offering the old call, "1
  person", while a newer call ran on the same document. Now it collects
  candidates from this node's memory and the `call:lobby:<name>` index, drops
  (and forgets) any the store no longer has — unless this node registered it so
  recently that its write has not landed — checks non-local sockets with
  `isClientAlive` when wired, and ranks document calls with live meta first,
  then the newest.
- **call:** a new document call prunes lobby-index entries whose call state is
  gone. Live calls are left alone.

## 0.97.1 — 2026-09-25

- **client/video (fix):** `useDocumentCall` counted a call you are not in from
  `participantCount`, and ignored the `participantUserIds` the `active-call`
  reply carries, so "Join · N" / "3 people in the call" was wrong. The count is
  now the distinct `participantUserIds` (falling back to `participantCount` only
  when a reply has no ids), kept live by `participant-state` / `user-status` /
  `accepted` frames for that call, and re-asked with `status` every
  `discoveryPollMs` (default 15 s) while you watch it. New `inCallUserIds`
  (the people behind the count, joined or not).
- **call (fix):** a `status` reply built from the local cache listed only this
  replica's sockets; it now unions the cluster roster. For document calls the
  user ids come from the meta's connection map, so people on other replicas are
  named instead of falling back to "caller + every invitee", and
  `participantCount` counts people rather than tabs.

## 0.97.0 — 2026-09-24

Document-call host moderation (mockup 06 person menu).

- **call:** host-only actions `mute-participant`, `remove-participant`,
  `transfer-host` (`{ callId, userId }`; refused for non-hosts, for the host
  themself, and for people not in the call). Mute sends
  `mute-participant { callId, userId, by }` to every connection of the target
  only; their participant-state carries the change to the rest. Remove sends
  `remove-participant` to the target, marks their invite `removed`, drops their
  connections from the roster on every replica (store + cross-node departure),
  clears their presentation, and sends everyone else `user-status: left`
  (reason `removed`) and `call-meta`; `accepted` / `participant-state` from a
  removed person are refused until a new invite. Transfer patches `hostUserId`
  (the old host stays an accepted participant) and broadcasts `call-meta`.
  `DocumentCallInviteState` gains `removed`.
- **client/video:** `useDocumentCall` gains `muteParticipant(userId)`,
  `removeParticipant(userId)`, `transferHost(userId)`, the local-only
  `setMutedForMe(userId, muted)` (reflected as `participant.mutedForMe`), and
  `moderation` (`{ kind: 'muted' | 'removed', by, at }`). When muted by the host
  the hook turns the mic off through `media.setMicEnabled(false)`; when removed
  it leaves without sending `ended` (phase `ended`, reason `removed`) and
  releases its platform-api seat.
- event-catalog 0.8.3 declares the frames (`document-calls@1.1.0`).

## 0.96.1 — 2026-09-24

- **server (documents):** `DocumentMeta.editors?: string[]` — the user ids a
  document is shared with. `_toWire` passes it on `documentList` /
  `documentUpdated` / single reads when non-empty, so readers can show who a
  document is shared with ("Document collaborators" in the document-call start
  panel). `handleUpdateDocumentMeta` now carries it through its whole-row
  `putDocument`; before, a rename un-shared the document in any store that
  persists it. Never taken from a client payload.

## 0.96.0 — 2026-09-24

Document calls: a call that belongs to a document review (realtime-examples
`docs/design/document-calls/SPEC.md` §4–5).

- **call (fix): ring expiry is per target.** The invite sweep used to forget
  the whole call once `inviteExpiresAt` passed, so one unanswered invitee in a
  group call — or an unanswered mid-call invite — ended the call for everyone,
  and on two replicas an accept on the other node never counted. A call
  someone answered is now never forgotten by the sweep (checked locally and in
  the state store); only the expired target's replay entry is dropped. An
  unanswered legacy 1:1 ring still ends as a missed call. The replay path
  follows the same rule. The tick body is now `runInviteSweep(now?)`.
- **call:** `DocumentCallMeta` + `DocumentCallMetaStore`, with
  `InMemoryDocumentCallMetaStore` and `RedisDocumentCallMetaStore`
  (`call:meta:<callId>` hash, TTL 4 h, one field per invited person so two
  replicas never overwrite each other's marks, presenter written then read
  back; `call:meta-index` set for the sweep). New `CallServiceOptions`:
  `metaStore`, `onOfflineInvite(target, invite)`, `isClientAlive(clientId)`.
- **call:** new actions `meta` (reply `call-meta` to the asker),
  `set-documents` (any participant), `present` (presenter or host may replace a
  presenter; only review documents), `set-title` (host); server-only
  `call-meta` and `invite-expired`; `user-status` gains `reconnecting`.
- **call:** a `kind:'document-review'` invite writes the meta on the call's
  first invite and marks each target `ringing` (online) or `notified` (no
  connected client, or `ring:false` — `onOfflineInvite` runs). Document calls
  never broadcast to every client: signalling with no targets goes to the
  call's participants. `ended` with `forEveryone` is host-only and ends the call
  on every node; plain `ended` is one person leaving (`user-status: left`), the
  last one out ends it. A dropped socket is `reconnecting` for the rejoin grace,
  then `left`; a lone participant refreshing keeps the call. The sweep leader
  expires rings per person (`missed`, `invite-expired` to the inviter) and,
  with `isClientAlive`, prunes roster entries whose replica died.
- **client/video:** `useMediaDevices`, `useAudioVideoSettings` (stored under
  `call-device-preferences`, compatible with the older DevicePreferences
  shape), `useDocumentCall` (PA session create/join/end + `activeCallSessionId`,
  signalling, roster, follow-the-presenter with `onNavigate`, reconnect
  re-sends; the consumer mounts `LVSHangoutSessionProvider` with `lvs` and
  passes the session back as `media`) and `useIncomingDocumentCalls` (FIFO
  rings, 60 s TTL, `accept` / `decline(reason)` / `dismiss`).
- event-catalog 0.8.2 declares the new frames (`document-calls` bundle).

## 0.95.11 — 2026-09-25

- **server/crdt:** `copyDocument` claims the new document's channel for the
  requester's node (as `seedDocument` does) before writing its snapshot, and
  releases it after — an owner-gated snapshot store refused the write
  otherwise, so every copy on the gateway failed with `copy_failed`.

## 0.95.10 — 2026-09-25

- **server/crdt:** `copyDocument { documentId, requestId, title? }` — needs
  `read` on the source and `create`; makes a new document (source type, icon,
  description, conversation; title `<source> (copy)` unless given; owned by the
  verified actor) with a clone of the source's CRDT content (meta `id`/`title`
  rewritten, `importSourceRevision` dropped), snapshotted before it is
  announced. Answers `documentCopied { requestId, sourceId, document }` or
  `documentCopyFailed { requestId, sourceId, error, code }` (code
  `invalid_request | unauthenticated | forbidden | not_found | copy_failed`);
  broadcasts `documentCreated` and does not announce in a conversation. A
  failure after the row was written deletes it.
- **client/documents:** `useDocumentFolders` soft-delete trash — placements
  carry `trashedAt?`/`trashedBy?`; trashed documents are counted nowhere
  (folder counts, tree, `unfiled`, `totalCount`); new `trashed` (newest first),
  `isTrashed(id)`, `trashDocuments(ids)` and `restoreDocuments(ids)`
  (optimistic, rolled back on refusal) over the gateway's `document-folders`
  `trashDocuments`/`restoreDocuments`.

## 0.95.9 — 2026-09-25

- **client/documents:** `useDocumentSearch` asks for `fresh=1` on a
  `refreshKey` change or `refresh()`, so a document the host just created is in
  the answer (the server otherwise answers from a 10 s row cache).

## 0.95.8 — 2026-09-25

- **client/documents:** `useDocumentSearch({ apiBaseUrl, idToken, query, sort,
  filters })` over platform-api `GET /api/document-search` — ranked (title >
  summary > body, recency tiebreak), paged by cursor (`loadMore`), scoped to
  documents the viewer may read. The words are debounced (200 ms), every new
  request aborts the one in flight, `refreshKey` re-reads the first page. Plus
  `fetchDocumentSearch`, `documentSearchUrl` and the normalizers
  (realtime-examples NFR #230).

## 0.95.7 — 2026-09-25

- **client/documents:** `useLinkedDocumentWork(ids, opts)` — the work rows of
  the documents an item links to, kept live on each linked `doc-work:<id>`
  (re-reads only the signalled row). A 403/404 read lands in `restricted` and is
  never subscribed, so a viewer learns neither the title nor the status of an
  item they cannot read (realtime-examples NFR #137, Loop 37 activity).

## 0.95.5 — 2026-09-24

- **client/deck revise:** a `waiting-for-model` phase, labelled "Waiting for a
  model slot" — the platform's revise waits its turn when every fleet-wide
  model slot is taken (realtime-examples Loop 35 ppt).
- **client/pipelines:** `pipeline.step.waiting` (reason `model-slot`) reads as
  the running step "· Waiting for a model slot" with its place in line
  ("Next in line", "3 in line"); `state: 'granted'` returns to the plain step
  label.

## 0.95.4 — 2026-09-24

- **server/crdt:** `createDocument` with `meta.announce: false` files the
  document in `meta.channel` (that conversation's members can open it) without
  calling `onDocumentCreated`, so no card is posted in the conversation. Omitted
  or `true` keeps today's behaviour. (realtime-examples Loop 33: the deck
  preview script shares a test deck with #general without posting there.)

## 0.95.3 — 2026-09-24

- **client:** `usePresentationRevisions({ apiBaseUrl, documentId, idToken,
  focusRevisionId?, pageSize?, transport?, fetchImpl? })` — a deck's revisions
  a page at a time (`GET …/revisions?limit&before`, newest first; the head
  alone with its slides), `olderCount` / `loadOlder`, a focused revision read
  on its own. One module cache per (api, deck, signed-in person): every view
  of a deck reads the head page once between them. A revision written while
  open (`revision-written`, NFR #15) is prepended with one
  `GET …/revisions/:rev`; a gap re-reads the head page. Moved from the
  realtime-examples frontend (`usePresentationDocument`). Also
  `mergePresentationRevisions`, `releasePresentationRevisions`,
  `PRESENTATION_REVISION_PAGE_SIZE`.

## 0.95.1 — 2026-09-23

- **client/pipelines:** a run's steps follow its pipeline's order, without the
  trigger. `stepsFromSnapshot` orders by the definition (edges, node order for
  ties) when one is known — the run's own `pipelineDefinitionSnapshot`, or the
  new `StepLabelTables.definitions` — and by `startedAt` otherwise; trigger
  nodes are dropped. `usePipelineRunStatus` reads `GET /api/pipelines/:id`
  once per pipeline, only when a snapshot leaves the order a guess
  (`snapshotNeedsStepOrder`: a step without a start time and no definition on
  the run), and re-orders the card when it lands. New exports
  `orderStepsByDefinition`, `snapshotNeedsStepOrder`,
  `PipelineStepOrderDefinition`. realtime-examples NFR #158: a deck-revise
  run card read "Composer edit, Check the edit, Read the deck…".

## 0.95.0 — 2026-09-23

- **client/pipelines:** `usePipelineRunStatus` stops polling what its frames
  already carry. With a live transport a running run is re-read every
  `livePollMs` (new, default 30 s; never faster than `pollMs`) instead of every
  1.5 s; with none, `pollMs` as before. Nothing is re-read while the tab is
  hidden (one read on coming back), and a settled run never is. A snapshot's
  new `executorRunId` (an /agent loop's accept-time row pointing at the run
  that executes it) subscribes that run's `pipeline:run:<id>` channel too and
  lands its frames on the card that asked. realtime-examples NFR #136: an idle
  chat with six old loops made 104 reads in 20 s.

## 0.93.0 — 2026-09-23

- **client/documents:** `useRunDraft` returns `startNew()` and `history`.
  `startNew()` clears the shown draft (`phase: 'none'`) and mints a fresh
  requestId, so the Run draft pane can start a second draft after one was
  dispatched. The draft that was showing moves to `history` (newest first); its
  `doc:run_draft_updated` signals keep that entry current, and list re-reads
  (reconnect, other drafts' signals) never bring it — or anything older — back
  as the current draft. Refused while a dispatch is in flight. Additive.

## 0.92.0 — 2026-09-23

- **work-graph (NFR #126):** `ViewerWorkActivityDetail.pause?: WorkRunPause`
  (`{ reason: 'awaiting_approval' | 'paused_at_breakpoint'; step?: string }`)
  — why a `waiting` run is waiting, so a card can say "Needs approval" or
  "Paused at write" instead of a bare "Waiting". Optional and additive;
  `validateWorkGraphSnapshotV2` accepts it only on a run/agent node whose
  status is `waiting` (a resumed run carries none), with a label-length step.

## 0.90.0 — 2026-09-23

- **client/documents (new subpath, also re-exported from `./client`):** the
  Documents four-pane Work / detail / Run draft view's data (realtime-examples
  `docs/design/documents-detail/PLAN.md` §2), field names exactly as the plan
  fixes them: `DocumentWork` (status · points · ownerId · priority · rank ·
  outcome · criteria · links · fieldRevisions · revision), `RunDraft`,
  `RunEstimate`, the list row / rollup, criterion and link ops.
- Pure REST helpers for scripts: `fetchDocumentWork`, `patchDocumentWork`,
  `fetchWorkList`, `fetchRunDrafts`, `fetchRunDraft`, `putRunDraft`,
  `dispatchRunDraft`, `cancelDraftRun`, `fetchRunEstimate`; plus
  `applyWorkUpdate`, `groupWorkRows` ("Not planned" for no status),
  `pointsRollup`, `runDraftPhase` (dispatching > 60 s = unconfirmed),
  `normalizeRunEstimate` (`null` = "No prior runs").
- Hooks: `useDocumentWork(documentId, opts)` — optimistic PATCH queue with
  rollback, 409 → `conflict` + re-read; `useWorkList(scope, opts)` — grouped
  rows, header rollup, live `activeRun` from `pipeline:all`;
  `useRunDraft(documentId, opts)` — the draft id is the request id, minted once
  per draft, concurrent dispatches share one request, `stop` cancels the run;
  `useRunEstimate(pipelineId, model, opts)` — cached per page until a run of
  that pipeline completes.
- Live: the gateway's id-only `doc-work:<id>` / `doc-work-scope:<scope>`
  signals (`doc:work_updated`, `doc:run_draft_updated`) make a hook re-read the
  ONE record; every hook re-reads once per reconnect epoch; no polling.
  Subscribed through the gateway's `doc-work` service (realtime-examples
  `src/realtime-fanout/doc-work-service.ts`), which checks document read access.
- `acquireChannelSubscription`: refcounted subscribe per transport, re-sent on
  a new session epoch. `usePipelineCatalog` now uses it for `pipeline:all`, so
  the catalog, the Work list and the estimate share one subscription (and
  `pipelineAllSubscribeFrames` is exported).

## 0.88.0 — 2026-09-23

- **client/pipelines:** the pipelines directory has one home for its vocabulary
  (realtime-examples `docs/design/pipelines-page/PLAN.md` §2). `catalog.ts`
  exports the `WorkType` / `PipelineKind` enums with `WORK_TYPE_LABEL`,
  `WORK_TYPE_ORDER`, `KIND_MARK`, `KIND_WORK_TYPE`, `KIND_LABEL`, the
  `PipelineOrigin` shape, and the last-run `PipelineRunRollup` platform-api
  keeps beside each definition (`lastRunId`, `lastRunAt`, `lastRunStatus`,
  `recent` ≤ 5, `failedOfRecent`, `runningCount`, `runCount`, `updatedAt`) —
  names and values reconciled with platform-api's `definition-metadata.ts` and
  `run-rollup.ts` as built.
- **client/pipelines:** `summarize` flattens an entry into what a row reads
  (`failedCount`, `totalCount`, `pendingApprovals`, `runningCount`, `mark`,
  `route`); `groupCatalog` / `groupByWorkType` order the groups by the enum,
  omit empty ones, count each, and sort rows in-flight first, then newest
  run; `statusPillFor` gives the pill's `{ tone, label, meta, text }` —
  "Published", "1 of 5 failed · 29m ago", "Failed · 10h ago", "Draft",
  "Running · 3m ago" — with `relativeTime` shaped like the host formatter.
- **client/pipelines:** `applyRunEvent` is platform-api's rollup merge rule
  ported line for line (an older or replayed event changes nothing, terminal
  is final, a run older than the full window is history), so the browser's
  copy converges with the row without a refetch; `runEventFromFrame` turns a
  gateway `pipeline:event` frame (`pipeline.run.started|resumed|completed|
  failed|cancelled|orphaned|stuck`, either spelling) into that event.
- **client/pipelines:** `usePipelineCatalog({ apiBaseUrl, idToken, transport?,
  sessionEpoch? })` reads `GET /api/pipelines/defs?include=rollup` once,
  subscribes `pipeline:all` over the same transport seam `usePipelineRunStatus`
  uses, merges every run frame into the matching entry's rollup, and on each
  new session epoch resubscribes and refreshes exactly once. Returns
  `{ entries, summaries, groups(by), loading, error, refresh }`.
- **client/pipelines:** `generatePipelineDraft(apiBaseUrl, idToken, { instruction,
  action: 'draft' | 'draft-and-run', hints?, model?, contextBudgetTokens?,
  context?, requestId? })` posts `/api/pipelines/defs/generate` with the
  request id in the body and as `Idempotency-Key` (generated by
  `newPipelineDraftRequestId` when absent), and surfaces a 422's
  `invalid_instruction` / `planner_failed` as `code` + `detail` on the error.
- All of the above is also exported from `./client`.

## 0.86.1 — 2026-09-23

- **fileupload:** an aborted `FileBlobStore.putStream` (over the cap, or the
  source erroring mid-upload) no longer leaves an empty blob behind. The
  cleanup unlinked the target as soon as it destroyed the write stream, but
  the stream opens its file asynchronously, so a late open re-created the file
  after the unlink — 3 of 20 aborts in a plain loop, and the cause of
  realtime-examples' two flaky upload-route tests (NFR #91). The unlink now
  waits for the stream's `close`; the rejection follows it.

## 0.86.0 — 2026-09-23

- **work-graph:** a stream's first frame can be a patch against the snapshot
  the reader already holds (realtime-examples NFR #85). `useWorkGraph` asks
  the snapshot with `activity.viewBase: 1`; a platform that answers with
  `viewHash` has published that view for the gateway, and the hook seeds its
  patch base from the snapshot and forwards `baseViewHash` on the socket
  request. Without `viewHash` nothing changes (first frame whole).
- **work-graph:** `WorkGraphSnapshotV2.viewHash?` (43-char base64url);
  `validateWorkGraphSnapshotV2` accepts it and rejects anything else in it.

## 0.85.0 — 2026-09-23

- **server:** a document's owner display name is persisted on the row
  (`DocumentMeta.ownerName`, written at creation, carried through renames,
  never taken from an `updateDocumentMeta` payload) and `_toWire` reads it
  before the per-process sidecar — "Owned by …" survives a restart and reads
  the same on every replica (realtime-examples NFR #80).
- **server:** `MetadataStore.setOwnerNameIfAbsent?` (optional) +
  `DocumentMetadataService.backfillOwnerNames`: rows from before the field
  are named when their OWNER lists documents, one conditional
  single-attribute write per row. `MemoryMetadataStore` implements it.

## 0.84.0 — 2026-09-23

- New `reset-required` reason `source-unavailable`: the gateway could not reach or hear back
  from the platform (5xx, timeout, refused, not ready). It is not an access change, so
  `useWorkGraph` keeps the graph on screen and refetches, like `gap`/`replay-unavailable`.
  Only a proven access change arrives as `invalidate`.
- `useWorkGraph` keeps the last authorized graph through transient failures (dropped socket,
  5xx/timeout snapshot) until `outageGraceMs`; past it the graph clears with the error. A
  refusal (401/403/404) and every `invalidate` still clear at once. Every retry re-authorizes
  through a fresh snapshot.

## 0.83.2 — 2026-09-23

- `useWorkGraph` abandons a snapshot request after `snapshotTimeoutMs` (10 s) and retries it as
  a transient failure. Live, a GET into a restarting gateway hung 30 s, long enough for the
  host's 20 s stall guard to show "unavailable" although the retry loop was healthy (NFR #68).

## 0.83.1 — 2026-09-23

- View patch wire format, measured live: `order` is a list of indices into the list
  upsert/remove produced, not ids (an edited detail moving to the top sent 60 ids, 4.7 KB of a
  9.3 KB frame), and `eventBuckets` is a keyed list patch by `at` instead of the whole array
  (1.7 KB). 0.83.0 patches are not read by 0.83.1 and vice versa; only the gateway at
  realtime-examples e29039f5 ever sent them.

## 0.83.0 — 2026-09-23

- Work-graph view patches (NFR #66). New shared `diffWorkGraphViewV2` /
  `applyWorkGraphViewPatchV2` (`@connorhoehn/realtime-modules/work-graph`): a keyed patch of
  the v2 activity view (efforts by `id`, details by `nodeId`: upsert, remove, order only when
  it moved; the small fields travel whole). `useWorkGraph` v2 sends `viewPatch: 1` on its
  socket request and applies `batch.viewPatch` against the view of the last stream frame
  (`baseWatermark`); a patch for any other base resyncs from a snapshot with the graph kept.
- `useWorkGraph` retries transient failures (NFR #68): a snapshot error without a 4xx status
  (5xx, refused connection, timeout, 408/429) and a dropped/errored socket back off
  exponentially from `reconnectDelayMs` to `retryMaxDelayMs` (15 s) with jitter, reset by the
  next good snapshot. `error` is reported only once the outage has lasted `outageGraceMs`
  (20 s), and retrying continues after that. A 4xx refusal (401/403/404…) is still final.

## 0.82.1 — 2026-09-23

- `useWorkGraph` (schemaVersion 2) applies the gateway's v2 delta frames. Every v2 batch
  carries the refreshed activity `view` beside the v1 operations, and the hook ran it through
  the v1 validator, whose exact-key check rejected the `view` key — so the hook recovered
  with a full snapshot refetch on EVERY change, and no v2 panel ever applied a delta. The
  graph half now goes through the v1 reducer and the view is validated against the graph the
  delta produced, with the v2 snapshot validator (every effort member, detail and lease must
  be a node/edge the viewer holds); an invalid view still recovers.

## 0.82.0 — 2026-09-23

- Presence: one entry per socket, shared by every presence user (`presenceEntry.ts`). The
  gateway keeps ONE presence entry per client and every `set` replaces it whole, so the
  app-wide chat presence and a document's presence clobbered each other's channels and
  metadata. `usePresence(channel, { join: true })` now joins the channel (refcounted),
  announces on mount and after each reconnect, and leaves on unmount; every frame carries the
  union of joined channels and the merged metadata (`null` removes a key). Leaving sends a
  `set` still listing the channel with `metadata._left: [channel]` (peers drop you) and then
  one without it. Exported helpers for raw senders: `joinPresenceChannel`,
  `presenceSetFrame`, `presenceLeaveFrames`, `joinedPresenceChannels`, `resetPresenceEntry`,
  `PRESENCE_LEFT_KEY`. Without `join` the hook behaves as before, except its frames keep the
  socket's joined channels and metadata instead of replacing them.

## 0.81.0 — 2026-09-22

- `useDeckReviseStatus` follows composer edits that run as pipelines
  (`POST /api/deck/revise-run`, REVIEW.md "Composer edits run as pipelines"): new phase
  `saving` ("Saving the new revision"); each activity carries `pipelineRunId` (kept from the
  first event that names it), and on `completed` the `revisionId` the pipeline wrote (`null`
  when nothing changed) and `rebasedOnto`; on `failed` a `code` (`revision-conflict`).
  Additive — frames from the older `/api/deck/revise` read exactly as before.

## 0.80.0 — 2026-09-22

- `useAgentLoopRun(runId, { apiBaseUrl, idToken, transport?, pollMs? })`: one agent loop
  for a task card or strip — `phase` (planning/running/completed/failed/cancelled/budget),
  `steps`, `currentStep`, `stepsDone`/`stepsTotal`/`percent` (a count of steps, not a time
  estimate), `startedAt`, `canStop` + `stop()`. Reads platform-api `GET /api/agent-loops/:runId`,
  re-reads (debounced) on the run's `pipeline:event` frames on `pipeline:run:<executorRunId>`,
  and polls every 5 s only while the loop is live. `canPause` is `false` with the platform's
  `pauseUnsupportedReason`: the platform answers pause/resume with 501.
- `useDeckReviseStatus(documentId, { transport? })`: in-flight `POST /api/deck/revise` edits on
  a presentation from any tab — `active`, `recent`, `latest`, `generatingSlideIds`,
  `isGenerating`, `get(requestId)`. Listens on `pipeline:run:deck-revise:<documentId>` for
  `pipeline.deck.revise.{started,phase,completed,failed}`; phases `started → reading-sources →
  asking-model → checking → completed|failed`, each with a label; an edit with no terminal
  event for 60 s goes `stale`. Pure helpers `reduceDeckReviseFrame`, `markStaleDeckRevises`,
  `deckReviseChannel` exported for hosts that own their own socket.

## 0.79.2 — 2026-09-22

- `useReactions`: an empty channel (a host whose channel has not resolved) sends no
  subscribe/unsubscribe/send/remove frame; the gateway answered each with
  `SERVICE_INTERNAL_ERROR` "Channel name is required".

## 0.79.1 — 2026-09-22

- `useWorkGraph`: a server `reset-required` for `gap`/`replay-unavailable` keeps the last
  authorized graph on screen until the refetched snapshot lands (a failed refetch still
  clears it). Invalidations, `scope-changed`, malformed frames and socket closes still
  start from an empty graph.

## [Unreleased] — document integration contracts

- Add short-lived Ed25519 document grants with tenant/document/operation binding and authoritative session-epoch verification across transports.
- Await operation-aware CRDT authorization, filter document listings/presence, and add single-owner idempotent binary canvas seeding.
- Acknowledge correlated updates only after durable snapshot commit; expose pending/error/retry state separately from initial sync and preserve pending updates across reconnect.
- Share canvas extension assembly and headless schema-aware seed conversion, preserving front matter and image/table nodes.
- Add an explicit document-grant WebSocket protocol and asynchronous upload authorization seam.


## 0.69.4 — 2026-09-20

- Canvas import and Markdown paste now use the live editor schema: GFM tables
  become native TableKit nodes; images retain source URLs, alt text and titles,
  including assessment `attachment:` references. Block-image schemas split
  surrounding prose safely; inline-image schemas retain inline placement.
- Export reconstructs Markdown tables and images instead of flattening cells or
  dropping image nodes. Table alignment survives when CanvasTextAlign is present.
- Schemas without the required extensions retain source Markdown visibly and
  report unsupported content. Linked images also retain both URLs as Markdown:
  the Yjs bridge currently drops marks on image atoms. Rich layout such as cell
  spans/fonts remains in binary Yjs storage, not losslessly in GFM exports.
- Added real-schema, binary-restore and actual-hook regressions. All 1,355 tests
  pass; TypeScript build and all 29 export checks pass. Table/Image peers are
  test-only dependencies; consumers continue to supply their own extensions.

## 0.69.3 — 2026-09-20

- CRDT subscription admission now honors an explicit `false` from the supplied
  router. Rejected clients receive no hydration, snapshot or subscription success.
  Legacy routers returning void remain compatible. The TypeScript router contract
  now accepts boolean admission results, matching the existing gateway.
- Destroy test awareness clients after each ledger case so the full test process
  exits normally. Validation: 1,342 tests pass; build and 29 export checks pass.

## 0.69.2 — 2026-09-20

- Failed or corrupt durable snapshot reads now reject instead of producing an
  empty editable document. `retrieveLatestSnapshot`, `hydrateYDoc` and
  `handleListSnapshots` callers must handle rejection; only a missing snapshot
  represents a new document or empty history.
- Concurrent subscribers and direct updates share one pending hydration per
  channel. Updates load existing durable content before accepting new edits.
  Failed loads discard incomplete state, roll back the router subscription and
  allow retry after storage recovers. Remote updates remain buffered while loading.
- Corrupt hot-cache data falls back to durable storage. Yjs bytes are validated
  on a temporary document before applying them to live state. Incomplete loads
  cannot be checkpointed over the durable document.
- Validation: five new regressions reproduced the previous behavior; all 1,341
  tests passed and exited cleanly. After preserving the remote subscription
  ordering, all 13 focused hydration/policy/commit tests pass; build and all 29
  published export checks pass. Multi-writer fencing and full document policy
  remain separate work.

## 0.69.1 — 2026-09-20

- CRDT updates and awareness now consult the supplied channel policy on every
  call, including direct handler calls and policy revocation after subscribing.
  A denied subscription can no longer be followed by an unchecked update.
- `SnapshotManager.writeSnapshot` now rejects durable-store failures. Callers
  making explicit saves must handle rejection; background timers/sweeps catch
  failures and retain dirty state for retry. Failed pre-clear/pre-restore
  checkpoints stop those operations before replacing the current document.
- Snapshot writes serialize per channel. Edits arriving during a write remain
  dirty, and the cache is populated only after durable persistence succeeds.
- Named saves return the actual stored timestamp. Same-process version keys
  increase monotonically, preventing same-tick manual versions from colliding.
- This is not complete document authorization or multi-writer fencing. The
  hook still defaults to permissive; deployments own collection/history policy.
  Snapshot author/type metadata and cold-store read-failure semantics remain
  separate adoption gaps.
- Validation: 1,336 tests passed; build and 29-subpath export verification passed.
  The full Jest run retained handles after completion; the eight new regressions
  exit cleanly with `--detectOpenHandles`.


## 0.69.0 — 2026-09-18

- **`useActivity` gains `publish`** — the write half of a feed that could only
  be read.

  `ActivityService` has always accepted `{ service: 'activity', action:
  'publish', event: { eventType, detail? } }`. The hook exposed `events` and
  `loadHistory` and nothing else, so recording an event meant dropping to
  `useGateway().send()` and hand-rolling an envelope this hook already owns.

  `publish(eventType, detail?)` takes the type and the detail. It cannot take
  more: the server stamps `timestamp`, `userId` and `displayName` from the
  connection's own auth context, so a client cannot publish as somebody else.
  The event returns through the normal broadcast — the publisher is not
  excluded from it — so `events` fills from the server's enriched copy rather
  than an optimistic local one, and shows what every other subscriber sees.

  No `satisfies` annotation on the send-site: event-catalog declares this
  service's subscribe, unsubscribe and getHistory but not publish. The verb is
  real on both servers — EC declares the inbound `ws.activity.published` as
  "confirmation sent back to the client that published an activity event" —
  so the omission is a gap in the catalog's outbound set, not a missing
  capability. The cursor verbs sit on the same footing.

  Checked against a running server: the frame the hook sends comes back as a
  broadcast carrying `userId: 'u-ada'` plus the `activity/published` ack.


## 0.68.4 — 2026-09-18

- **`useActivity` was documented as channel-scoped and is not.**
  Documentation and a test; no behaviour change.

  The hook takes a channel, and the README's hook table answered "Yes" under
  Channel-scoped. Live events are global: `ActivityService` publishes every one
  to a single `activity:broadcast` channel that every connection is
  auto-subscribed to on connect, and neither the envelope nor the payload
  carries a channel to filter on. `useActivity('room:1')` shows you events
  published from `room:2`.

  Measured rather than read: two clients subscribed to different channels, one
  publishes, both receive it.

  This is not a bug in the service — the hook's own header explains the design
  and why per-frame filtering is impossible. It is a bug in what the README
  told people, and the consequence is a real one: a per-room feed built on
  that promise shows every room's activity to every viewer, including rooms a
  viewer has no part in.

  The hook row, the `./activity` subpath row and the recipe now say so, and the
  hook table's preamble defines "channel-scoped" as what a hook RECEIVES
  rather than what it subscribes with. `channel` still scopes `loadHistory`,
  which does carry `channelId` — so the replay is per-channel while the live
  tail is not.


## 0.68.3 — 2026-09-18

- **The notifications recipe documented the receiving half and not the
  sending half.** Documentation and tests.

  Attach `notifications()`, mount `useNotifications()`, and nothing ever
  arrives — because a notification is created by your own server code calling
  `notifyUser`, and the recipe never mentioned it. It is a method on the
  service rather than a WS action, which is right: who gets notified is the
  app's decision, not a frame the browser sends. `attachRealtime` exposes it
  as `handle.services.notification`.

  Verified live before writing it down: `notifyUser` delivers
  `notification:new` in exactly the payload-nested shape `useNotifications`
  parses, and two tests pin that — including that a different user gets
  `delivered: 0`.

  The recipe now covers it, and says what `delivered: 0` means: not an error,
  just nobody with a tab open.

- **Read state never leaves the device, and nothing said so.**

  `useNotifications` sends nothing at all — `markAsRead` moves a mark in local
  storage. The service has `markRead` / `markAllRead` actions and no hook
  calls them, so a notification read on a laptop still shows unread on a
  phone. Documented in both the recipe and the hook, rather than changed:
  making the hook send would be a behaviour and product decision, not a fix.

  The hook's header also still claimed "the gateway won't emit these until
  M3+; the server-side wiring is deferred". `NotificationService` ships in
  this package and emits them today.


## 0.68.2 — 2026-09-18

- **Eight hooks behind the media subpaths were documented nowhere.**
  Documentation and guard only.

  The hook-coverage check added in 0.52.x only ever looked at `./client`, so
  everything behind `./client/video`, `./client/voice` and
  `./client/media-effects` was free to drift unmentioned — and did:
  `useLVSContext`, `useLVSHangoutShared`, `useLVSRecordings`,
  `useLVSViewerCount`, `useLVSHlsPlayer`, `useLiveCaptions`,
  `useVoiceCapture`, `useMediaEffects`. A subpath having its own barrel is not
  a reason for its API to be undiscoverable.

  The README now carries a short table per media subpath, next to the main
  hook reference but separate from it, since these do not come from `./client`
  and talk to a live-video-streaming deployment rather than to
  `attachRealtime`.

  `verify-exports` grows a fifth check covering those subpaths. It accepts a
  mention anywhere in README or `docs/` rather than demanding a table row,
  because these are described in prose and recipes and forcing them into the
  `./client` table would blur the boundary the subpaths exist to draw.


## 0.68.1 — 2026-09-18

- **Disconnect cleanup ran before a client's in-flight frames finished**,
  leaving a permanent phantom in the presence roster.

  A close is another event on the same connection, and it arrived after those
  frames. Running cleanup first lets a frame complete for a client every
  service has already forgotten — and re-register it.

  Presence is where it shows: `onClientDisconnect` marks the entry offline and
  schedules eviction, then the queued `presence/set` lands and marks it ONLINE
  again. No further close will ever fire for that connection, so it sits in
  every subscriber's roster forever. The offline filter added in 0.66.0 cannot
  catch it, because the status is online.

  Measured against a real server: a client subscribes, sends a slow frame and
  a presence update, then hard-drops. Three seconds later the roster still
  read `online`. With the fix it reads `offline` — the ordinary tombstone the
  eviction path and the 0.66.0 filter already handle.

  A closing connection now waits for its own queue before tearing down,
  bounded at five seconds so a handler that never settles cannot hold cleanup
  open with it. An idle queue closes immediately, which the third test pins.


## 0.68.0 — 2026-09-18

- **Frames from one connection were handled concurrently, not in order.**

  `ws.on('message', async …)` reads as sequential and is not: an EventEmitter
  never awaits a listener, so the next frame began while the previous one sat
  in its first await. Two frames sent back to back finished in whichever order
  their awaits happened to resolve.

  Measured on a real server with a service whose delay the frame dictates:
  send `leave` (60 ms) then `join` (0 ms) and the handler log reads
  `start:leave → start:join → end:join → end:leave`. The leave lands last, so
  the client is joined and then immediately un-joined.

  That is the reconnect path exactly. Every channel hook sends `leave` then
  `join` on a new session, and whether the client ends up subscribed depended
  on which handler's awaits resolved first — a coin flip that a slower store
  (DynamoDB, Redis) biases the wrong way. It undercuts 0.65.0, which existed
  to stop exactly this silence. Two `send` frames in quick succession could be
  persisted out of order for the same reason.

  Each connection now has a promise chain: its frames serialise, other
  connections stay concurrent. That is the right granularity — the websocket
  delivered these in order, and honouring that ordering is the server's job. A
  frame that throws is caught so it cannot stall the ones behind it.


## 0.67.1 — 2026-09-18

- **A reconnect emptied the activity feed and left it empty.** Same root as
  0.67.0, worse outcome.

  `useActivity` cleared its events when the subscribe effect ran, which was
  harmless while that only happened on mount. 0.65.0 made it run on every
  reconnect.

  Chat at least gets something back — join auto-pushes recent history. An
  activity subscribe pushes nothing: the server answers with a bare
  `subscribed` ack. So the feed was cleared and nothing refilled it. Every
  network blip wiped the panel for good, with no event, no error and no way
  for the app to notice.

  A reconnect no longer clears. Those events are still true — they happened,
  and a new socket does not un-happen them — and live events resume appending
  on the new connection. A channel change still clears, because that is a
  different read.

  For the gap while the socket was down, a caller who had used `loadHistory`
  gets it re-asked at the same depth. Only that caller: a history frame
  REPLACES the list, so re-asking unprompted would discard the live events
  this change just protected.


## 0.67.0 — 2026-09-18

- **A reconnect cut `useChat` back to twenty messages.** Introduced by 0.65.0;
  fixed here.

  Joining a channel auto-pushes the server's `joinHistoryLimit`, twenty by
  default, and a `history` frame REPLACES the hook's list rather than merging
  into it. Both were true before 0.65.0 and harmless, because the join effect
  only ever ran on mount.

  Making every reconnect re-join turned that into a visible loss: a reader who
  had called `loadHistory(200)` and scrolled back through a conversation
  dropped to the last twenty the moment the network blipped, with no event, no
  error and nothing to restore from. The hook exposes no reconnect signal, so
  the app could not put it back either.

  `useChat` now remembers the limit `loadHistory` was last called with and
  re-asks for it after a re-join. Only after a reconnect — a first mount and a
  channel change both start from the join push, as before — and only when the
  caller had actually asked for history. An omitted limit travels across as
  omitted, so "the server's default" stays the server's default rather than
  becoming a number this hook invented.


## 0.66.1 — 2026-09-18

- **A test I added in 0.51.x started failing at midday.** Fixed; it was mine.

  The membership suite's frozen-clock case spied on `Date.now` to pin the
  history floor, but a message is stamped with `new Date().toISOString()`,
  which that spy does not touch. So the message carried the REAL time while
  the floor carried the frozen one, and the test only passed while the wall
  clock happened to sit before 2026-09-18T12:00:00Z. Once it went past, the
  message sorted after the floor and the assertion inverted.

  It now uses `jest.setSystemTime`, which fakes `new Date()` as well, with
  timers left real since ChatService runs a periodic cache sweep this test has
  no reason to drive. Verified by running it pinned to 2020 and to 2099 — a
  test about a millisecond collision should not care what day it is.

- **The chat recipe's graduation section named one of three stores.**

  It taught `chat({ store })`, which is the deprecated spelling of
  `chatStore`, and said nothing about the other two. `membershipStore` is the
  one that matters: it has NO default, so leaving it out means `addMembers` is
  refused — "Membership is not enabled on this gateway" — and every channel
  stays readable by anyone who joins. A consumer following the recipe and
  expecting private channels gets that error with nothing in the docs
  explaining it.

  That default is deliberate, not a bug: membership is opt-in and the service
  says so plainly when you try to use it unwired. The recipe now says so too,
  and covers `readReceiptStore` alongside it.


## 0.66.0 — 2026-09-18

- **`usePresence` showed a ghost for every client that dropped during its
  subscribe.** After 0.65.0 the commonest ghost is you, right after your own
  reconnect.

  `PresenceService` does not delete a dropped client immediately. It marks the
  entry `offline`, broadcasts a departure, and evicts only after a grace
  window so a quick reconnect does not flap the roster. The eviction itself
  broadcasts nothing.

  The hook handled the departure broadcast correctly — that path deletes — but
  took the subscribe SNAPSHOT verbatim, tombstones included. So a client that
  subscribes during someone's grace window receives the tombstone, missed the
  departure that preceded it, and is never told again: the ghost stays for the
  rest of the session.

  Reconnect is the ordinary way to land in that window. The hook re-subscribes
  on the new socket (0.65.0), the snapshot still carries the old connection's
  tombstone, and the user sees a second copy of themselves — a roster that
  counts two people in a room holding one.

  The snapshot now drops `offline` entries, which is what the departure path
  already did. `away` and `busy` are untouched: those are members who stepped
  out, not corpses.

  Found by driving a real server — connect, hard-drop the socket, reconnect,
  re-ask for the roster — which came back holding two entries for one user.


## 0.65.1 — 2026-09-18

- **`useChatMembers` and `useChatReadReceipts` were left out of 0.65.0.** Same
  defect, same fix.

  Both ask for their state once and are answered once — nothing is pushed on
  join, as `useChatReadReceipts` says in its own header. Both opened that
  request from an effect whose `refresh` is `useCallback(…, [send])`, so like
  the five hooks fixed in 0.65.0 it ran on mount and never again.

  The symptom differs: not silence but staleness. After a reconnect the roster
  and the receipts are whatever they were before the drop, so anyone added or
  removed while offline, and any message read while offline, is invisible for
  the rest of the session. For members that is worse than cosmetic — being
  removed while disconnected leaves a client that still shows itself as a
  member and still lets you type, until the send comes back `not-a-member`.

  Both now carry `sessionEpoch` in those deps. Checked the rest of the surface
  while here: `useFileUpload` holds no subscription of its own and rides
  channel membership, so 0.65.0 already covers it; `useVideoHangout` sends
  only on user action; `usePins` reads over REST and never had a socket
  subscription to lose.


## 0.65.0 — 2026-09-18

- **Channel hooks never re-subscribed after a reconnect.** `useChat`,
  `usePresence`, `useActivity`, `useReactions` and `useCursor` went silently
  dead after any network blip.

  A reconnect is a new server-side connection that has joined nothing. Each
  hook opened its subscription from an effect keyed on `[channel, send]`, and
  `send` is `useCallback(…, [])` — stable for the hook's whole life. So the
  effect ran once, on mount, and never again. The socket came back,
  `connectionState` read `'connected'`, the UI looked healthy, and the channel
  delivered nothing for the rest of the session. No throw, no log, no error
  frame.

  `useWebSocket` had already assigned the responsibility, in a comment next to
  its auto-resubscribe: "the gateway's pull model leaves subscribe lifecycle to
  feature hooks". No hook had a signal to act on.

  `UseWebSocketReturn.sessionEpoch` is that signal — it increments on the first
  connect and on every reconnect. The five hooks include it in their subscribe
  deps.

  It is OPTIONAL on the type on purpose. An app may bridge its own socket onto
  `GatewayContext` instead of mounting the provider, which `./client`
  documents, and those context objects are built by hand; requiring the field
  would break every one of them at compile time to add something they cannot
  meaningfully supply. Undefined means "no session signal", and a hook then
  behaves exactly as before — which is correct, because that caller owns the
  socket's lifecycle.

  Eight tests drive the real socket path rather than a fake send/onMessage
  pair, since the bug lived in the seam between them: each hook re-subscribing
  on a fresh socket, three reconnects in a row, re-joining the channel the hook
  is on NOW rather than the one it mounted with, and no churn for a
  socket-explicit caller.


## 0.64.0 — 2026-09-18

- **Every chat, cursor, reaction and CRDT refusal read as "UNKNOWN / Gateway
  error".** `useWebSocket` parsed one of the two error shapes on the wire.

  Two shapes exist, and `@connorhoehn/event-catalog`'s `ws.error` declares both
  with the ground truth written into it: chat, reaction, cursor and crdt nest
  under `error: { code, message, … }`; presence and activity send a flat
  top-level message. `createWsHandler`'s own refusals are flat too.

  The parser read only the flat one. So `SERVICE_NOT_AVAILABLE` came through
  perfectly — which is why this was never noticed — while `not-a-member`,
  `forbidden`, "Channel name is required" and every other service-level
  refusal landed as `UNKNOWN` with the message "Gateway error", the real
  reason discarded from a frame that was carrying it.

  `lastError` is the only place any of this surfaces: no feature hook exposes
  an error channel, so `useGateway().lastError` is a consumer's entire view of
  why the server said no. It now reads both shapes.

  `GatewayError` gains `service`, which both shapes carry. `lastError` is one
  slot shared by every service on the socket, so without it a chat refusal and
  a cursor refusal are indistinguishable once stored.

  Verified against a live server: the same four refusals that used to arrive
  as UNKNOWN now carry their codes, messages and originating service.


## 0.63.0 — 2026-09-18

- **The generic `subscribe` service was missing, so `useWebSocket().subscribe()`
  did nothing.** `attachRealtime` now registers it unconditionally.

  `subscribe()` / `unsubscribe()` are the whole channel API of the low-level
  hook, and `autoResubscribe` replays them on every reconnect. All of it is
  addressed to `service: 'subscribe'`, and nothing was registered under that
  name — so against `attachRealtime` every frame came back
  `SERVICE_NOT_AVAILABLE`, including the reconnect replay, which faithfully
  re-sent frames that had already been refused.

  This is channel membership, not a feature, so it is always present rather
  than something to attach. A feature you supply under the name `subscribe`
  still wins: the built-in is registered after your features and only if the
  name is free.

  The wire shape is not invented — `@connorhoehn/event-catalog` declares both
  directions, and the ack asymmetry is its contract, honoured here: a denied
  subscribe gets NO ack, because the catalog says the frame's absence is the
  signal and a client reading "no ack" as "probably fine" would believe it
  joined a channel the server refused. Unsubscribe always acks and is
  idempotent.

  `SubscribeService` and `createSubscribeService` are exported from `./server`
  for anyone wiring `createWsHandler` by hand.

  Five tests cover the acks, the silent denial, idempotent unsubscribe, the
  two error shapes, and that a consumer's own `subscribe` feature is not
  shadowed. The wire-name guard added in 0.62.0 now includes `subscribe`.


## 0.62.0 — 2026-09-18

- **Reactions and pipeline were unreachable through `attachRealtime`.** Fixed;
  this is a behaviour change on the wire key those two register under.

  `useReactions` sends `service: 'reaction'`. `reactions()` registered under
  its manifest name, `reactions`. Every frame the hook sent came back
  `SERVICE_NOT_AVAILABLE` — subscribe, send, remove, all of it. The feature
  attached, the recipe read correctly, and nothing worked. `usePipelineRunStatus`
  sends `service: 'pipeline'` against a registration of `pipeline-ws`, the same
  way.

  `defineFeature` already had `serviceName` for exactly this split, with
  `collabDocs` using it ("wire key clients address; manifest identity is
  'document-sharing'"). Reactions and pipeline now do too. `reaction` is not a
  guess: `@connorhoehn/event-catalog` declares `client.reaction.*` as the
  canonical client frame.

  The end-to-end reactions test did not catch this because it sent
  `service: 'reactions'` — the name the server had chosen. It validated the
  server against itself. It now sends what the hook sends.

  A new test asserts the client's half of the contract for all nine wire names
  a `./client` hook addresses: a frame sent to each must be routed, not
  refused. Only `SERVICE_NOT_AVAILABLE` counts as failure — what a service does
  with a nonsense action is its own business.

- **`useVideoHangout` is not the client half of `calls()`.** Documentation
  only.

  It sends `service: 'videohangout'` and this package ships no such service, so
  against `attachRealtime` every frame it sends is refused. It is the
  signalling client for a live-video-streaming deployment, which serves that
  service and returns the `joinToken` `./client/video` needs. `CallService`
  speaks an unrelated vocabulary — `{ type: 'call', action: 'invite' |
  'active-call' | 'ended' | 'forgotten' | 'user-status' }` — and has no hook.

  Four places paired them: the README subpath table, the README migration
  table, the recipes index and the calls recipe. All four now say what is
  actually true, and the calls recipe shows the `useGateway()` code that does
  work today. A test pins the refusal so this is revisited if a
  `videohangout` service ever lands here.


## 0.61.0 — 2026-09-18

- **The recipes said `chat()` gives you pins. It does not.** Documentation and
  tests only; no behaviour change.

  `attachRealtime` adds exactly one thing to your server, the WS upgrade
  listener. It mounts no HTTP routes, and two documented views need them:
  pins are channel state served over REST, and file BYTES ride a plain HTTP
  PUT rather than the socket. The conversation recipe's table listed `pins` as
  needing `chat()` and `files` as needing `chat()` + `fileUploads()`, so a
  reader attaches the feature, mounts `usePins`, and gets a read error against
  a route nobody serves. There is no pin store anywhere in this package —
  `usePins` says in its own header that it is "the client half".

  Both rows now say which routes are yours, and the recipe publishes the exact
  shapes `GatewayRest` expects for all three pin endpoints and the two upload
  ones, so it is an afternoon rather than a dead end. `FileBlobStore` is the
  disk half of the upload routes and was already exported.

  Five tests in `gateway-rest.test.ts` pin those shapes — method, path, body,
  and that an absent `sentAt` stays off the wire rather than being sent empty.
  They were internal details until the recipe published them as a contract a
  consumer implements against.

- **`rooms()` has no client hook, and the recipe implied otherwise.**

  `./client/hangout-rooms` is a REST client for a rooms API with an optional
  WS adapter that reads `{ type: 'room.member-joined' }`. `RoomService`
  broadcasts `{ type: 'room', action: 'member-joined' }`. Same events,
  different envelope, so nothing arrives — they are halves of two different
  systems that share a word. The rooms recipe now says so instead of pairing
  them, and the recipes index lists the room service's client half as "none
  yet" rather than naming `useChannel`, which never spoke those frames either.

  The index also still credited cursors to `useAwarenessState`; `useCursor`
  has existed since 0.52.0.


## 0.60.0 — 2026-09-18

- **`path` has no default, and the recipes said it did.** Documentation and
  test only; no behaviour change.

  All nine attach recipes told the reader to "point the client at the same
  origin (`/realtime` by default)", while their own server snippet passed no
  `path` at all. There is no default: `createWsHandler` filters by path only
  when one is given, and with none it calls `handleUpgrade` on every WebSocket
  upgrade the server receives.

  That is a live hazard rather than a wording slip, because `attachRealtime`
  is sold as attaching to an http.Server you already have — and a server you
  already have may already carry a WebSocket endpoint. Without `path`, that
  endpoint is claimed. Nothing errors; the other endpoint simply stops
  answering. The repo's own attach test harness has always passed
  `path: '/realtime'`, so nothing caught it.

  Every recipe snippet now passes `path` and says what omitting it costs. The
  option's own docstring carries the same warning, which is where someone
  reaching for it will actually look.

  Two tests pin the behaviour: unset claims `/`, `/realtime` and
  `/something/else/entirely` alike; set claims only its own subtree and leaves
  a co-existing endpoint answering. Note the handler cannot stop another
  listener from *seeing* an upgrade — Node runs them all — so what it controls
  is which sockets it claims, and that is what the tests assert.


## 0.59.0 — 2026-09-18

- **`./client` imports without Tiptap installed.** It could not before, and
  every Tiptap peer is declared optional.

  `import { useChat } from '@connorhoehn/realtime-modules/client'` threw
  `Cannot find module '@tiptap/y-tiptap'` for anyone who had not installed it
  — which is anyone who believed `peerDependenciesMeta`, since npm neither
  installs an optional peer nor warns about a missing one. Nothing about the
  failure pointed at chat.

  Two paths carried it, and the second was the sillier one:

  - `useCanvasDocument` imported `prosemirrorJSONToYXmlFragment` and
    `yXmlFragmentToProsemirrorJSON` from `@tiptap/y-tiptap` at module scope,
    and the `./client` barrel re-exports that module.
  - `pmModel` reached `@tiptap/core` through `MacroNode` and `schema/callout`
    purely to read `MACRO_NODE_NAME`, the callout names and
    `normalizeCalloutVariant` — a string constant and a pure function that
    happened to live next to Tiptap `Node` definitions.

  The names and the variant vocabulary now live in `canvas/nodeNames.ts`, with
  no Tiptap import; both Node modules re-export from there, so
  `./adapters/tiptap` keeps the exact surface it had. The two `y-tiptap`
  functions are loaded on use, the way `./server-ws` lazy-loads `ws`, so only
  reading or writing a canvas document needs the package.

  This is what the `./client` barrel's header has claimed all along: that
  Tiptap lives behind `./adapters/tiptap` so consumers on Monaco, CodeMirror
  or contentEditable "don't pull in Tiptap or ProseMirror".

  `peerDependenciesMeta._subpaths` listed `./client` for all seven Tiptap
  peers, though only `@tiptap/y-tiptap` was ever reachable from it. All seven
  now name only `./adapters/tiptap`. `react` gained `./client/ws`, which it
  was missing — that subpath is Yjs-free, not React-free.

  `test/contract/optional-peers.test.ts` walks the built require graph and
  asserts no subpath eagerly needs a peer whose `_subpaths` disclaims it,
  plus imports `./client` with every `@tiptap` resolution forced to fail.
  `y-protocols` stays eager on `./client` on purpose: that barrel is the CRDT
  surface, its `_subpaths` says so, and `./client/ws` is the Yjs-free one.


## 0.58.0 — 2026-09-18

- **Types named in exported signatures are now importable.** Eleven were not,
  from six subpaths.

  TypeScript emits a `.d.ts` that mentions a module-local type without
  complaint, so the build stays green, the signature reads correctly in an
  editor, and the type is simply unnameable. A consumer can still pass an
  object literal, because structural typing does not care — but cannot declare
  a variable for it, write a factory that returns one, or type the prop they
  forward it to. Nothing errors; the API just resists being built on. Deep
  imports are no escape: there is no `./client/*` in `exports`, so
  `.../client/useWebSocket` is blocked.

  - `./client`, `./client/ws` — `UseWebSocketPersistConfig`, the type of the
    `persist` option.
  - `./client`, `./agent-streaming/client` — `AgentStep`, the element type of
    the `steps` this hook returns.
  - `./client` — `UnsupportedForm`, from `MaterializeResult.unsupported`.
  - `./client/pipelines` — the element type of `PipelineRunSnapshot.steps`,
    which was called `Step`; exported as `PipelineSnapshotStep` to sit beside
    `PipelineRunStepDetail` and `PipelineRunStepStatus`.
  - `./client/video` — `TransportLog`, the `log` option on every transport
    helper the barrel already re-exports.
  - `./fileupload` — the router and logger contracts a consumer must satisfy
    to construct `FileUploadService`, plus `FileUploadStatus`. They were called
    `RouterLike` and `LoggerLike`; exported as `FileUploadMessageRouter` and
    `FileUploadLogger`, matching `CursorLogger`, `NotificationLogger` and the
    rest.
  - `./room` — `RoomAnnounceEvent`, carried on an announce frame's `event`.
  - `./server` — `AwarenessLedger`, named by `CRDTServiceOpts.awarenessLedger`.

  `useWebSocket`'s `webSocketImpl` was typed `WSCtor`, an unexported local
  alias, and is now `typeof WebSocket` — which needs no export and matches
  what `GatewaySocketProviderProps` already said.

  `PresenceMode` has the same problem and is deliberately NOT fixed:
  `DocumentPresenceService` uses `export =`, which forbids any other export
  from that module, so exposing it needs a module-shape change rather than an
  export line.

  `test/contract/public-types.test.ts` pins all of it. Like the conformance
  test, its assertions are the types: drop one of these exports and the suite
  stops compiling.


## 0.57.0 — 2026-09-18

- **`cursor()`, `social()`, `ingest()`, `pipeline()`, `typedDocuments()`**
  (`./server`) — the five `attachRealtime` presets that took no arguments now
  forward their service's config.

  Each wraps a service with a real options bag, and each threw it away.
  `presence()` carries a note about `authorizeChannel` having "used to be
  unreachable through attachRealtime entirely"; these five were the same bug,
  unfixed, and `attachRealtime` is the path the README and every recipe point
  at.

  Cursor was the worst case, because neither route worked. `CursorManifest`
  advertises `CURSOR_THROTTLE_INTERVAL_MS`, `CURSOR_TTL_MS` and
  `CURSOR_CLEANUP_INTERVAL_MS` with defaults and descriptions, and nothing in
  `src/cursor` reads `process.env` — the service takes those three from
  `CursorConfig` or from hard-coded constants. With the preset taking no
  options either, all three were settable by neither environment nor code, and
  so were `supportedModes` and the service-level `authorizeChannel`.

  Note the env-var declarations are still inert for chat, cursor, reactions and
  activity — `presence` and `fileupload` read theirs. That is a separate
  inconsistency and is left alone here; after this change every one of those
  values is at least reachable in code.


## 0.56.0 — 2026-09-18

- **`httpBase`** (`./client`) — `GatewaySocketProvider` and `createGatewayRest`
  accept where the REST half lives.

  It was derived from the socket URL and only from there, on the stated
  assumption that "the gateway serves its REST routes on the same origin it
  accepts sockets on". Two deployments break that, and neither is exotic:

  - A gateway under a path prefix. `httpBaseFromSocketUrl` keeps the origin and
    discards the path, so `wss://example.com/gateway/ws` yields
    `https://example.com` and every REST call misses the `/gateway` prefix.
  - A split origin — sockets terminating at `wss://ws.example.com`, REST served
    from `https://api.example.com`.

  Both fail the way this surface keeps failing: the request 404s, and a 404 is
  exactly what the hooks read as "this gateway has no such endpoint", so
  capabilities report optimistically enabled and pins come back empty with
  nothing logged.

  The escape hatch was to pass a whole `rest` object — reimplementing five
  methods, including the `status`-on-error contract the hooks depend on, to
  change a base URL.

  `httpBase: ''` is honoured as page-relative rather than treated as unset,
  which is what a dev server proxying `/api` needs; the parameter is checked
  against `undefined` for that reason. Omitted, the derivation is unchanged.
  An explicit base also builds a working shim from a socket URL that does not
  parse, where the derivation could only return null.


## 0.55.0 — 2026-09-18

- **`useNotifications({ storage })`** (`./client`) — read-state persistence is
  injectable.

  The hook called `localStorage.getItem` / `.setItem` on the bare global. React
  Native has no localStorage, so read marks silently never survived a reload
  there — while this hook's own design notes, and the comment above its export,
  both promised marks persist across a refresh. The failure is quiet by
  construction: the writes were already wrapped in try/catch precisely because
  they might not work.

  It also left nothing to say for a tab-scoped app that wants sessionStorage, a
  multi-tenant one needing a namespaced store, or a test that would rather not
  patch a global. `useWebSocket` has taken `persist.storage: Storage` since it
  was written; this is the same seam, one hook over.

  `storage` defaults to `globalThis.localStorage`, so a browser app is
  unchanged. `null` means memory only — the honest setting for SSR and for
  privacy modes where the write would throw anyway. The global is now resolved
  through a guarded read, since a privacy mode can throw on the property access
  itself and not only on the call.


## 0.54.0 — 2026-09-18

- **`webSocketImpl`** (`./client`) — `useWebSocket` and `GatewaySocketProvider`
  accept the WebSocket constructor to use.

  `getWebSocketCtor()` read `globalThis.WebSocket` and nothing else, while its
  own docstring said it "allows tests to inject one via an attached property".
  The only attached property available was the global itself, so every caller
  needing a different implementation had the same single move: assign
  `globalThis.WebSocket`, and remember to put the real one back. This hook's own
  test suite does exactly that, in a beforeEach/afterEach pair, which is the
  clearest evidence the seam was missing.

  That closed the door on Node before 22 (no global WebSocket — so no SSR render
  and no script reaching the gateway without patching a global), on React
  Native's own implementation, and on any test wanting a fake scoped to itself
  rather than to the process.

  Defaults to `globalThis.WebSocket`, so nothing changes for a browser app. When
  neither the option nor the global is present the hook still reports
  `NO_WEBSOCKET` rather than throwing — an environment without WebSocket is a
  configuration to report, not a crash.


## 0.53.0 — 2026-09-17

- **`GatewayRest.getFeatureFlag`** (`./client`) — the seam `useFeatureFlag` was
  already using, now declared and implemented.

  The hook has always called `rest.getFeatureFlag(name)`, but reached it through
  `(gateway as unknown as { rest?: unknown }).rest`. Behind that cast, two things
  were true and neither was visible: `GatewayRest` never declared the method, so
  an app bridging its own socket onto `GatewayContext` could type `getCapability`
  and not this one; and `createGatewayRest` — the shim every provider-mounted app
  gets by default — never implemented it. Every such app took the `defaultValue`
  branch regardless of what the gateway would have said. The kill-switch was
  wired at both ends and could not fire, which is the same failure the capability
  shim was written to fix.

  `createGatewayRest` now calls `GET /api/feature-flags/:name`, attaching `status`
  to the error exactly as `getCapability` does, so a 404 still means "no such
  route here, keep the default" rather than a hard failure. A gateway without the
  route behaves as before.

  The casts in `useFeatureFlag` and `useCapability` are gone — `rest` has been a
  declared field on `GatewayContextValue` for some time, and both hooks' comments
  still claimed otherwise. A `null` answer (flag unknown to the gateway) now
  resolves to the caller's default instead of reaching `result.enabled` on null
  and landing in the catch-all.


## 0.52.0 — 2026-09-17

- **`useCursor`** (`./client`) — the client half of the cursor triple.

  `CursorService` and its manifest have shipped since the Wave 2 lift with no
  hook to match, and both the README and the adoption guide answered the gap by
  pointing at `useAwarenessState`. That answer only holds if a Yjs document is
  already mounted, because awareness rides the CRDT provider. A channel that
  wants Figma-style cursors over the gateway and nothing else had to hand-roll
  the frames — which is exactly the work this package exists to absorb.

  `useCursor(channel, opts?)` returns `{ cursors, move, refresh }` and speaks
  the service's own verbs: subscribe on mount with the snapshot that comes back,
  per-client `update` replacing in place, `remove` on disconnect or TTL sweep.

  `move()` throttles locally at the interval the service enforces (250 ms), and
  holds the suppressed position for the trailing edge. That second half is the
  point: the service drops anything faster *silently*, so a component wired to
  `onMouseMove` has ~95% of its frames discarded after crossing the wire, and
  the cursor other people see freezes at the last accepted position rather than
  where the pointer came to rest.

  Socket-explicit and provider-optional like `useReactions` — pass
  `opts.socket` and no `GatewaySocketProvider` is needed; pass neither and the
  hook is inert rather than throwing. `opts.selfClientId` keeps a stale cursor
  of your own out of the snapshot.


## 0.51.0 — 2026-09-16

- **`usePins`** (`./client`) — `pin()` takes an optional `sentAt`, the time the
  message was SENT, and `PinnedMessage` carries it back.

  A pinned panel had only `pinnedAt` to show, so a message sent at 19:27 and
  pinned at 20:53 read as 20:53 in the pinned list and 19:27 in the transcript —
  the same message at two times, and the pinned list showing the one you cannot
  match against the transcript to find it again. The pinning act belongs in the
  byline next to `pinnedBy`, which is where Teams and Slack put it and where
  this already had a place to go.

  The hook does not guess: no `sentAt` from the caller means the key is left off
  the wire frame and off the optimistic row, rather than sent empty or stamped
  from the local clock. The optimistic row is on screen for a full round trip,
  and a wrong time shown for a moment still reads as the message's time.

  Optional on both sides, so existing callers compile unchanged; pins the
  gateway stored before it had the field come back without one, and consumers
  fall back to `pinnedAt` or to no time at all.

## 0.47.0 — 2026-09-16

- **`useAgentStream`** (`./client`) — surfaces AG-UI `STEP_STARTED` /
  `STEP_FINISHED` and `REASONING_*` events, previously dropped as "ignored
  for now". Adds two fields to the hook's returned state:
  - `steps: AgentStep[]` — `{ name, startedAt, finishedAt?, status:
    'running' | 'done' }`, one entry per `STEP_STARTED`, closed by the next
    matching `STEP_FINISHED` for that `stepName` (matches the most recent
    still-running entry, so a repeated step name across a retry within one
    run gets its own entry rather than clobbering the first).
  - `reasoning: string` — chain-of-thought text accumulated from
    `REASONING_MESSAGE_CONTENT`/`REASONING_MESSAGE_CHUNK` deltas.
    `REASONING_START`/`REASONING_END`/`REASONING_ENCRYPTED_VALUE` carry no
    text and stay ignored.

  Both reset at every point the hook already resets `streamingText` for a
  new run — `sendMessage`, `RUN_STARTED`, and `reset()` — so they never leak
  across turns. No existing field's shape changed.

## 0.31.0 — 2026-08-26

- **`useCanvasCapture`** (`./client`) — turns a `<canvas>` the page already
  owns into a live `MediaStreamTrack`, with NO permission prompt, because the
  page captures its own output rather than the user's screen. This is what you
  want for recording a diagram/whiteboard/chart: `getDisplayMedia` requires a
  gesture and a source picker and always will, whereas
  `canvas.captureStream()` does not — and self-capture is the honest primitive
  anyway.

  It mirrors the sources into its own surface on a fixed interval instead of
  capturing them directly, because a static canvas only paints on change and a
  direct capture stalls between edits. That also makes it a compositor: pass
  `[scene, overlay]` and both layers land in one track. Default 5 fps, chosen
  because a diagram changes in discrete edits and every encoder downstream
  drops duplicate frames anyway.

  `capturing` is derived from the track's own `readyState`, never a separate
  boolean, so a UI claiming "off" over a live track is not expressible.

## 0.28.0 — 2026-08-26

Collaborative diagramming — an Excalidraw ↔ Yjs binding. New subpath
`./adapters/excalidraw`.

- **`ExcalidrawYjsBinding`** — binds an Excalidraw scene to a Y.Doc as a keyed
  `Y.Map<elementId, Y.Map<prop>>`. Since Excalidraw 0.17 carries z-order on the
  element as a fractional `index`, ordering is just another property and no
  ordering CRDT is needed — read sorts by `index`. One Y.Map per element means
  two people dragging two shapes write disjoint keys and both edits survive;
  two people editing the same shape land on per-property LWW. Deletes are
  tombstones (`isDeleted: true`), never key removal.
- **`useCollaborativeDiagram`** — owns the binding lifecycle and publishes
  pointers on the EXISTING awareness channel under a top-level `diagram` key
  (sibling of `user` / `cursor` / `call` — nesting under `user` would be
  clobbered by `useAwarenessState`'s whole-object flush). Throttled to 50ms.
- **No new sync machinery.** Transport, snapshots, hot cache, idle eviction,
  cross-node fan-out and authz all come from the existing `useYjsDoc` /
  `GatewayProvider` / `CRDTService` stack, which is schema-agnostic. A diagram
  is just a differently-shaped Y.Doc on a `doc:` channel.
- **No `@excalidraw/excalidraw` dependency.** The binding is typed
  structurally against `{ id, version, versionNonce, index }`, so `./client`
  stays as light as it was and an Excalidraw major cannot break this package.

## 0.27.0 — 2026-08-26

Ambient voice capture — push-to-talk transcription on any page, not just in
a call. New subpath `./client/voice`.

- **`useVoiceCapture`** — getUserMedia → AudioWorklet → 16 kHz mono s16le →
  POSTed to an authenticated proxy in front of the live-captions sidecar;
  transcripts come back over the existing gateway `caption` fan-out. Audio
  does NOT ride the WebSocket (the gateway coerces frames to UTF-8 strings).
  The MediaStreamTrack is released on every stop, including error and unmount
  paths, so the OS recording indicator can never disagree with the UI. Audio
  is never retained — only the transcript.
- **`ContextFrame`** (`contextFrame.ts`) — the published contract for WHERE an
  utterance attaches. The target is latched from the screen at the instant of
  the press and never re-decided; the release sample can only ever set
  `contextSplit` and withdraw `autoAttach`. Five-rung ladder (selection →
  focused section → viewport-dominant → route entity → none) with a matching
  confidence tier, and an anchor triple that degrades relPos → sectionId →
  quote. Rules pick the target; a model may only pick the action.
- **`subscribeTranscripts` / `TranscriptReadyEvent`** — `{ text, context,
  t0_ms, t1_ms, outcome, lines, speechMs }` delivered to every sink. The
  comment path is one subscriber, not a privileged one.
- **`UtteranceAggregator`** — rejoins the several caption lines the sidecar
  emits for one thought (it cuts ASR windows at a hard 3.0 s), ordered by the
  emitter's per-participant `seq`. Reports `lost` when speech was sent and no
  transcript came back — the only observable signal that the sidecar's
  bounded, metric-less ASR queue dropped a window.
- **`attachTranscriptAsComment`** — reference sink, posting to the existing
  document-comments endpoint at section grain.
- **`useLiveCaptions`** now accepts a `channel` in place of `callId`, so
  non-call captures are no longer filtered out by the call-scoped guard, and
  accepts the sidecar's own `participantId` field name.

## 0.23.0 — 2026-08-25

Person-to-person DM support in the chat layer (`./chat`):

- **`ChatMessage.userId?`** — first-class authenticated-subject identity
  on messages, distinct from the per-connection `clientId`. Stamped at
  send time by the new `identityResolver` ChatService option, which also
  merges `displayName`/`avatarUrl` into metadata where the sender didn't
  provide them (sender-provided metadata wins). No resolver ⇒ behavior
  unchanged. `useChat` surfaces the field client-side.
- **dm channel helpers** (`dmChannels.ts`, exported from `./chat`):
  `isDmChatChannel` / `dmChatChannelFor` / `dmChannelMembers`. Canonical
  form `chat:dm:<sorted userIds>`; names past 100 chars fall back to the
  hashed, non-reversible `chat:dmg:<sha1[0..24)>` group form.
- **`enforceDmMembership`** ChatService option (defaults ON when an
  identityResolver is present) — join/send on member-addressed dm
  channels is gated on the resolved userId, fail-closed, rejecting with
  error code `CHAT_DM_FORBIDDEN`. Non-dm channels unaffected.
- **`onDmMessage`** seam — fire-and-forget observer after successful dm
  sends (parsed members; `[]` for hashed group channels), for
  conversations indexes / notification fan-out in consumers.

## 0.20.0 — 2026-08-20

- **`collabDocs()`** — the fourteenth built-in feature; CRDT document sync
  is now attachable like everything else (in-memory snapshot/metadata/
  hot-cache defaults, `authz` + store seams for production). The matrix
  grows to 14 solo boots and 91 pairs, plus a live subscribe round-trip.
- **`RealtimeFeature.serviceName`** — explicit wire routing key when it
  differs from the manifest identity (CRDT's manifest is
  'document-sharing'; every client hook addresses `service: 'crdt'`).
- **Lifecycle-aware `dispose()`** — services exposing `shutdown()`/`stop()`
  get them called before the WS listener detaches (CRDT flushes snapshots);
  best-effort per service.


## 0.19.0 — 2026-08-18

The pluggable composition layer. The unit of adoption is the FEATURE — you
attach capabilities to an http.Server you already have:

    attachRealtime(httpServer, { features: [chat(), presence(), rooms()] })

- **`attachRealtime` + `defineFeature`** (`./server`): open registry — the
  thirteen built-ins (chat, presence, cursor, reactions, activity, social,
  calls, ingest, pipeline, typedDocuments, rooms, notifications,
  fileUploads) are ordinary `defineFeature` calls; app-defined features
  plug in identically. À-la-carte composition is enforced by a test matrix
  (13 solo boots over real WebSockets, all 78 pairs, zero interference with
  the host app's HTTP routes).
- **`RealtimeRouter`** exported contract (union of the per-service router
  slices, M3 authz semantics included) + `LocalRealtimeRouter`, the
  zero-infra single-process default with identity from the WS auth context
  and a `ChannelAuthorize` hook (subscribe + publish). Multi-node: swap the
  transport via `attachRealtime({ router })`, not the features.
- **`server-ws`**: `WsHandlerHandle.getClientContext` exposes the auth
  context so routers can derive identity locally.
- **Recipes** (`docs/recipes/`): one page per capability — attach, hook,
  ui-components surface, graduation path.
- **Guardrails**: `verify:exports` runs inside `build` (subpaths backed
  both directions: exports→dist and dist→src); `smoke:features` attaches
  all 13 features against the BUILT dist.
- **Tags normalized** to semantic `vX.Y.Z` (prefixed `realtime-modules-v*`
  purged; mapping in `docs/releases/tag-normalization-2026-08-18.md`).


## 0.18.0 — 2026-08-18

The server side comes home. Four services extracted from websocket-gateway
into first-class subpaths (the gateway now consumes them through thin shims):

- **`./call`** (breaking): replaced the v0.6-era ancestor with the evolved
  implementation the gateway had grown 5.5x in-tree — invite dedup,
  InMemory/Redis call-state stores, cross-node departure pub/sub, sweeper
  leadership. New `CallServiceOptions.withSpan` tracing seam (pass-through
  default; this library does not depend on distributed-core).
- **`./room`** (new): RoomService + InMemory/Redis room-state stores.
  Metric hooks are injected via `RoomServiceOptions.metrics` (no-op default).
- **`./notification`** (new): NotificationService + RedisNotificationStore,
  moved verbatim (already dependency-pure).
- **`./fileupload`** (new): FileUploadService + FileBlobStore. Metadata
  persistence is the `FileUploadMetadataStore` interface (in-memory default;
  the gateway's DynamoDB repository satisfies it structurally). Channel
  authz is an injected hook — **default allows everything**; multi-tenant
  deployments must wire their interceptor.

## 0.17.0 — 2026-08-18

Restored the 11 server-module sources deleted at v0.6.0 (the "client-only"
turn was never completed — consumers kept importing the compiled output,
which shipped without source for ten minors). Three dist-only patches
back-ported to TypeScript (chat publisher authz, presence mode, presence
colors). Build is now self-cleaning so dist/ can never outlive src/ again.


All notable changes to `@connorhoehn/realtime-modules` will be documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

While the package remains on the `0.x` line, all releases are considered
**unstable**: APIs, subpath export shapes, and storage-contract interfaces
may change between minor versions. Consumers should pin to exact tags and
re-run `npm run typecheck` on every bump.

---

## [Unreleased]

## [0.16.0] — 2026-06-13

Graduation release: the four hooks that previously shipped Beta because their
gateway-side services did not yet exist are now **Stable** — the gateway shipped
`FileUploadService`, `NotificationService`, `CapabilityService` (+ `GET
/api/capabilities`), and the feature-flag store (+ `GET
/api/feature-flags/:name`) this week, so every one of these hooks now talks to a
real server instead of a client-side fallback. Docs-only graduation; no code or
subpath-shape changes. Bumped as a minor per the graduation = minor convention.

### Changed

- **Maturity table:** `useFileUpload`, `useNotifications`, `useCapability`, and
  `useFeatureFlag` moved from **Beta** to **Stable**. Notes corrected — the
  former "gateway service not yet wired" reasons are all resolved — and the
  gateway env each hook depends on is now documented:
  - `useFileUpload` → `FILEUPLOAD_TABLE`, `FILEUPLOAD_PUBLIC_BASE`
  - `useFeatureFlag` → `FEATURE_FLAGS_JSON` (seeds the gateway's flag store)
  - `useNotifications` → DDB-backed via the gateway's DDB table prefix (no
    dedicated env)
  - `useCapability` → CRD-scoped (no env)
- **Install section:** rewritten for GitHub Packages (`@connorhoehn:registry=
  https://npm.pkg.github.com` + exact-version pin) instead of the stale "not on
  npm, git-tag pin `#v0.7.4`" instructions. Versioning + status notes updated to
  match (published version or git SHA, not git tags).

## [0.15.2] — 2026-06-12

Adopt event-catalog 0.3.58 and resolve contract-conformance divergence note
(b): the gateway send-back envelopes the inbound hooks parse are now fully
declared in EC, so the contract test asserts the hooks' parsers against the
complete send-back set instead of leaving them as TODO.

### Changed

- **Re-pinned `@connorhoehn/event-catalog` devDependency to 0.3.58**
  (`#5c7a907`), which declared the gateway services' SEND-BACK envelopes per
  the service implementations the gateway runs
  (`dist/{chat,presence,reactions,cursor,activity,crdt}/`) — adding the
  previously-missing `reaction/reaction_unsubscribed`, `available_reactions`
  and `crdt:awareness` frames and reconciling `reaction_subscribed`/`sent` +
  `ws.error` against ground truth.

### Contract test (`test/contract/contract-conformance.test.ts`)

- **Divergence note (b) RESOLVED.** Added §3b asserting the gateway-real
  action-frame envelopes `useChat` / `usePresence` / `useReactions` parse
  (`{type:'chat',action:'message'|'history'}`,
  `{type:'presence',action:'subscribed'|'set'|'update'}`,
  `{type:'reaction',action:'reaction_received'}`) against the EC declarations:
  envelope discriminants (type/action/channel) pinned, and each payload slot
  (`message` / `presence` / `data`) asserted to accept the local post-parse
  type (`ChatMessage` / `PresenceEntry` / `Reaction`) field-wise. Also pins the
  newly-declared `reaction_unsubscribed` / `available_reactions` ack envelopes
  and the `crdt:awareness` coalesced-awareness frame. The former
  "assertions remain TODO" caveat is gone.

## [0.15.1] — 2026-06-11

Fix two `ChatService` wire-authz gaps found during the M3 kind validation
(gateway commit `b6ecc59b`).

### Fixed

- **Gap #9 (serious) — chat sends bypassed publisher authz.**
  `handleSendMessage` broadcasts via `messageRouter.sendToChannel` *without*
  `excludeClientId` so the sender receives their own message (sender-echo).
  The gateway router's publisher-authz check (control-plane CRD publisher
  role restrictions → `AUTHZ_CHANNEL_DENIED`) was gated on `excludeClientId`,
  so ChatRoom/RealtimeChannel CRD publisher restrictions were **never enforced
  for chat messages**. `ChatService` now passes the sender as an explicit
  `publisherClientId` option (`broadcastMessage(channel, data, publisherClientId)`
  → `sendToChannel(channel, msg, null, { publisherClientId })`), decoupling the
  AUTHZ subject from ECHO control. Echo behaviour is unchanged. Requires a
  gateway router that honours `opts.publisherClientId` (gateway re-pinned to
  match); older routers ignore the extra option harmlessly.
- **Gap #10 — `handleJoinChannel` ignored subscribe denial.** It called
  `subscribeToChannel`, discarded the `false` return, then acked
  `{ type:'chat', action:'joined' }` and registered a local subscription even
  when the router denied the subscribe (and had already emitted
  `AUTHZ_CHANNEL_DENIED`). On a `false` return it now sends no joined ack and
  registers no local subscription; `void`/`true` still means subscribed
  (back-compat with routers that don't return a boolean).

### Notes

- `ChatMessageRouter.sendToChannel` / `subscribeToChannel` type surfaces
  widened (optional `excludeClientId` + `opts.publisherClientId`; subscribe
  may return `boolean | void`).
- Unit coverage: `test/chat/ChatService.authz.test.ts`.

## [0.15.0] — 2026-06-11

Connection-semantics change (EKS discovery finding #9, verified on a real
cluster): the gateway silently DROPS any inbound frame that arrives before
its per-connection session bootstrap completes — it signals readiness with
the `{ type: 'session', status: 'connected', clientId, sessionToken,
nodeId, restored }` frame. `useWebSocket` previously flipped
`connectionState` to `'connected'` in `ws.onopen`, so on any real-latency
network every connected-gated subscribe frame (GatewaySocketProvider
feature auto-subscribe, useCRDT, feature hooks) was sent before the
session frame and silently vanished — the client believed it was
subscribed and received nothing until the next reconnect re-raced
(14,846/14,846 subscribe frames lost on EKS). Loopback/in-process
deployments never reproduce this because open≈session.

### Changed

- **useWebSocket — session-gated `'connected'`.** `ws.onopen` no longer
  transitions `connectionState`; the hook stays `'connecting'` until the
  `{ type: 'session' }` frame arrives (the existing handshake-capture
  handler now owns the transition). `onConnect` and `autoResubscribe`
  replay also fire on session establishment, not on open. The same
  gating applies on every reconnect — connected-gated effects in
  GatewaySocketProvider / useCRDT / feature hooks and the
  session-frame-driven resubscribe in useYjsDoc now naturally wait for
  the new session.
- **useWebSocket — pre-session send queue.** `send()` calls made while
  the socket is OPEN but the session is not yet established are queued
  (bounded at 100 frames, drop-oldest with a `console.warn`) and flushed
  in order on session arrival. The queue is per-connection-attempt: it
  is dropped on close/disconnect/new-connect since connected-gated
  effects re-issue their subscribes on the next `'connected'`
  transition. Sends while the socket is not open remain a silent no-op
  (unchanged).

### Added

- **useWebSocket — `sessionTimeoutMs` option (default 3000).** Plain
  (non-gateway) WS servers never send a session frame and would hang in
  `'connecting'` forever under the new gating. If no session frame
  arrives within `sessionTimeoutMs` of socket open, the hook logs a
  `console.warn`, transitions to `'connected'` anyway, and flushes the
  queue — preserving the legacy open-means-connected behavior.
  (`./server-ws`'s `createWsHandler` sends the handshake, so the
  fallback only fires against third-party servers.)

### Notes

- `GatewayProvider` (Yjs) needed no change: its crdt subscribe triggers
  live in useYjsDoc (session-frame-driven + now-queued mount-time send)
  and useCRDT (`connectionState === 'connected'`-gated), both covered by
  the gating + queue. `GatewaySocketProvider`'s feature auto-subscribe is
  likewise covered — it keys off `connectionState === 'connected'`.
- `./client/ws` re-exports the fixed hook; no surface change beyond the
  new `sessionTimeoutMs` option.
- Docs: README "Connection semantics", USAGE-PATTERNS notes, and a v3
  addendum in docs/USEWEBSOCKET-GAP-vs-GATEWAY.md.

## [0.14.1] — 2026-06-10

Contract-adoption patch: adopt event-catalog v0.3.57, which backfills the
gateway-verified verbs flagged by this library's 0.14.0 contract test
(divergence notes c + the §2 "no EC declaration yet" carve-outs). No wire
behavior changes — the hooks already sent these frames; they are now
type-pinned against the canonical declarations.

### Changed

- **event-catalog devDependency** re-pinned to v0.3.57
  (`6bc9e09805d732cffa05006588383732538986d4`), which declares
  `client.chat.leave`, `client.reaction.subscribe`,
  `client.reaction.unsubscribe`, `client.reaction.getAvailable`,
  `client.presence.get` and `client.presence.heartbeat`.
- **useChat** — the cleanup `leave` send-site now carries
  `satisfies ClientFramePayload<'client.chat.leave'>` like its siblings.
- **useReactions** — the mount/cleanup `subscribe` / `unsubscribe`
  send-sites now carry their `satisfies ClientFramePayload<...>`
  annotations.
- **contract test** — divergence note (c) resolved; the outbound
  frame-name pin covers all 31 EC declarations, and §2 directly asserts
  chat.leave, reaction.subscribe/unsubscribe/getAvailable and
  presence.get/heartbeat (the latter three have no hook send-site today
  and are asserted against the EC shapes only). Divergence note (b)
  (inbound send-back envelope declarations) remains open — the 0.3.57
  backfill is outbound-only.

## [0.14.0] — 2026-06-10

Protocol-correction release (hub#1497 Part 2): three client hooks now speak
the **gateway-real WS verbs**, verified directly against the gateway's
installed Chat/Presence/Reaction service implementations. The previously
sent verbs were NEVER accepted by the gateway, so no working consumer
depended on them — but the outbound wire changes are behavior changes,
hence a minor bump.

### Changed

- **useChat speaks the real chat verbs `join | leave | send | history`.**
  The chat service rejected `subscribe` ("Unknown chat action: subscribe")
  and requires a prior `join` before `send` ("You must join the channel
  before sending messages"). The hook now joins its channel on mount /
  channel change and leaves on cleanup. `join` auto-pushes recent channel
  history from the gateway, so no explicit history request is sent on join;
  `loadHistory(limit?)` remains for explicit re-fetch and now omits `limit`
  when not provided (gateway default applies — EC 0.3.56 corrected `limit`
  to optional). Inbound: the hook now parses the gateway-real envelopes
  `{ type: 'chat', action: 'message', message }` and `{ type: 'chat',
  action: 'history', messages }` payload-first, with the legacy flat
  `chat:message` / `chat:history` shapes kept as a fallback.
- **useReactions sends the real reaction verb `send`.** The reaction
  service rejected `react` ("Unknown reaction action: react"). The hook
  also gains the subscribe/unsubscribe lifecycle (broadcasts are only
  delivered to subscribed clients) and parses the gateway-real inbound
  envelope `{ type: 'reaction', action: 'reaction_received', data }`
  (channel-filtered via `data.channel`), with the legacy flat
  `reaction:new` / `reaction:history` shapes kept as a fallback.
- **usePresence presence/set is gateway-correct.** The presence service
  REQUIRES `status` ("Status is required") and reads only `{ status,
  metadata, channels }` — the previously sent top-level `channel` was
  silently IGNORED (deprecated in the EC declaration). `setStatus` /
  `updateMetadata` now send `channels: [channel]` (the real pinning
  mechanism) instead of `channel`, and `updateMetadata` carries the
  last-known status (default `'online'`) so metadata-only updates no
  longer error. Because the service replaces the whole entry on every set,
  the hook also carries accumulated metadata across `setStatus` calls.
  Inbound: the hook parses the gateway-real envelopes
  (`presence/subscribed` roster snapshot, `presence/set` own-ack,
  `presence/update` broadcast filtered via `presence.channels`,
  `presence/offline` departure) with the legacy flat
  `presence:state/joined/updated/left` shapes kept as a fallback.
- **GatewaySocketProvider feature auto-wiring fixed.** The `chat` feature
  now emits a `join` frame (was the never-accepted `subscribe`), and both
  presence subscribe + chat join are skipped when no channel is set — the
  gateway rejects channel-less frames ("Channel is required" / "Channel
  name is required"), so the old `channel: undefined` frames only produced
  server errors.
- **event-catalog devDependency re-pinned to v0.3.56** (`a61596a`), which
  corrected the `client.*` declarations against gateway ground truth.
  `useActivity.loadHistory` regained its `satisfies` annotation now that
  `client.activity.getHistory` is declared (closes the hub#1492 EC-side
  divergence).
- **NO legacy dual-sends:** the old verbs were never accepted by the
  gateway (the only server), so the hooks send only the corrected frames.

### Added

- `publishConfig.registry` → `https://npm.pkg.github.com` (publish-prep).
- New jsdom suites `test/client/useChat.test.tsx` and
  `test/client/usePresence.test.tsx` cover the join/leave + subscribe
  lifecycles, status/metadata carry, both inbound envelope generations,
  and ack-frame ignoring; `useReactions.test.tsx` extended with the
  gateway-real protocol block.

### Fixed

- **Contract test tracks the corrected EC 0.3.56 contract.** Frame-name pin
  renames (`client.chat.subscribe` → `client.chat.join`,
  `client.reaction.react` → `client.reaction.send`,
  `client.activity.history` → `client.activity.getHistory`); Local* shapes
  updated to the gateway-real frames (presence.subscribe channel required,
  presence.set status required + channels[], chat.history limit optional);
  the `_actHistDiverges` divergence pin replaced by a direct `_actHist`
  assertion; new `_presSetStatusRequired` regression pin; runtime section
  uses `client.reaction.send`.

## [0.13.1] — 2026-06-10

### Fixed

- **useActivity parses the REAL gateway envelopes (hub#1492).** The hook
  previously parsed flat `{ type: 'activity:event', channel, ...fields }` /
  `{ type: 'activity:history', channel, events }` frames, but the gateway's
  ActivityService actually emits:
  - live: `{ type: 'activity:event', payload: { eventType, detail,
    timestamp, userId, displayName } }` — payload-wrapped, **no channel
    field** on the envelope or payload;
  - history: `{ type: 'activity', action: 'history', events, channelId,
    timestamp }`.
  The hook now parses payload-first with the old flat shapes kept as a
  legacy fallback (old/other servers keep working mid-migration).
  Channel-filtering decision: the gateway broadcasts every live activity
  event to the single global `activity:broadcast` channel and scopes
  delivery via that subscription (`sendToChannel`), so live frames are
  accepted unfiltered; history responses are filtered by `channelId`
  (legacy `channel` honoured), and legacy flat live frames keep their
  channel filter.
- **useActivity outbound frames now match what the gateway accepts.** The
  gateway's `ActivityService.handleAction` reads `channelId` (the previous
  `channel`-only frames were rejected with "channelId is required") and the
  history verb is `getHistory` (`history` was rejected with "Unknown
  activity action"). subscribe/unsubscribe/getHistory now send `channelId`
  (plus the legacy `channel` field for old-server tolerance);
  `loadHistory()` sends `action: 'getHistory'`. Note: history is an
  explicit `getHistory` request — the gateway does NOT auto-send history on
  subscribe.
- **Contract test updated.** §2 activity block asserts the gateway-real
  frames; the `getHistory` divergence from event-catalog's stale
  `client.activity.history` declaration (action `'history'`) is pinned via
  `_actHistDiverges` so an EC-side fix flips it loudly; divergence note (a)
  marked resolved, new note (d) flags the stale EC outbound declarations.
- New jsdom suite `test/client/useActivity.test.tsx` covers both envelope
  generations (real payload-wrapped + legacy flat), history filtering,
  ack-frame ignoring, and the outbound frame shapes.

## [0.13.0] — 2026-06-10

### Added

- **event-catalog client-frame contract adoption (Wave A3).** The library now
  consumes the canonical client-frame types generated by
  `@connorhoehn/event-catalog` v0.3.55 (`client-frames` subpath: 25 outbound
  `client.<service>.<action>` frames + 12 inbound `ws.*` hook-contract
  declarations). Every outbound send-site in `useChat`, `usePresence`,
  `useReactions`, `useActivity`, `useFileUpload`, `useVideoHangout`,
  `useCRDT`, `useYjsDoc`, `useWebSocket`, `GatewaySocketProvider`, and
  `GatewayProvider` is annotated with `satisfies
  ClientFramePayload<'client.…'>`, so frame-shape drift against the catalog
  fails the build. All imports are **type-only**: the built `dist/` carries
  zero event-catalog references and consumers need no new dependency
  (event-catalog moved from dependencies to devDependencies, SHA-pinned to
  `19907ecc…` — it was never imported at runtime).
- **`npm run check:contract`** — standalone drift guard
  (`tsc -p tsconfig.contract.json`) over
  `test/contract/contract-conformance.test.ts`, which pins the full outbound
  frame-name set and asserts assignability between the local public types
  (`PresenceEntry`, `HangoutParticipant`, `Notification`,
  `CapabilityDescriptor`, `ActivityEvent`, `Reaction`, …) and the
  EC-generated unions. The same file runs (and is type-checked) under
  `npm test`, so drift fails the regular suite too. Public API in
  `src/client/types.ts` is unchanged — local types are asserted against EC,
  not aliased to it.

### Fixed

- `useReactions` header no longer documents a
  `{ service: 'reaction', action: 'history', channel, limit }` outbound frame
  — no code path has ever sent it; `client.reaction.react` is the hook's only
  outbound frame. `usePresence` / `useActivity` headers now also list their
  `unsubscribe` frames.

### Known divergences (documented in test/contract, not changed here)

- `useActivity` parses a flat `activity:event` / `activity:history` envelope;
  the gateway (and EC ground truth) emit
  `{ type: 'activity:event', payload: {…} }` and
  `{ type: 'activity', action: 'history', events, channelId }`. Field shapes
  match; the envelope parser fix is a behavior change deferred past A3.
- `useChat` / `useReactions` inbound hook-contract envelopes
  (`chat:message`, `reaction:new`, … flat) have no EC declarations yet — the
  existing `ws.chat.*` / `ws.reaction.*` entries describe the gateway's
  `type:'chat'` action-frame envelope (Wave A2 naming-tension note).
- `GatewayProvider` forwards awareness `mode` as plain `string`
  (`useAwarenessState.updateMode` accepts any string); EC narrows it to
  `'editor' | 'reviewer' | 'reader'`. Narrowing the call-site would be a wire
  change, so the frame stays `Record`-typed with the conformance assertion
  carrying the canonical shape.

## [0.11.1] — 2026-05-28

### Fixed

- `dist/` rebuilt and committed to the git tag so consumers installing via
  `github:connorhoehn/realtime-modules#realtime-modules-v0.11.1` get a tarball
  that already contains compiled artifacts. Prior tags shipped without
  refreshed dist after `useLVSHangout` fixes and the subpath-exports patch,
  forcing consumers to run `prepare` (which fails on alpine without a build
  toolchain). No source/API changes — patch-only release for tag installability.

## [0.7.4] — 2026-05-21

### Added

- **`useNotifications()`** — user-scoped notification inbox hook returning
  `{ notifications, unreadCount, markAsRead, markAllRead, remove, clearAll }`.
  Listens for `notification:new`, `notification:read`, and
  `notification:bulk-update` frames from the gateway without any channel filter
  (notifications are user-scoped, not channel-scoped).
  Read state is persisted in `localStorage` under `'rmn:notifications:read'` so
  a page refresh does not lose marks. In-memory list is capped at 100 entries
  (configurable via `maxNotifications` option). Gateway-side notification service
  is not yet wired — hook is the consumer surface; server wiring is deferred.
  Exported from `./client`.

## [0.7.3] — 2026-05-21

### Fixed

- **`./server` subpath restored** — the `./server` export entry was
  inadvertently dropped during the v0.6.0 server-side pruning. It is
  needed by gateway integration tests that import the `server-ws` handler
  factory through the legacy path. Restored in `package.json` exports map.

## [0.7.2] — 2026-05-21

### Added

- **`useFileUpload(channel)`** — React hook for gateway-mediated file upload
  lifecycle. Returns `{ uploads, upload, cancel, removeCompleted }`. Handles
  the full presigned-URL flow: `request-upload` → `fileupload:url` → XHR PUT
  with progress → `complete` → `fileupload:complete` (or `scanning` / `clean` /
  `infected` / `failed`). Supports cancel mid-upload. Exported from `./client`.
- **`useVideoHangout(channel)`** — React hook for LVS video session signaling.
  Returns `{ session, participants, joinToken, start, join, leave, end,
  toggleVideo, toggleAudio }`. Manages the WS signaling layer only — WebRTC /
  media is the web-broadcast-shim's concern. `joinToken` is passed to the
  consumer's `<Stage>` component. Exported from `./client`.

## [0.7.1] — 2026-05-21

### Added

- **`GatewayProxyClient` automatic HMAC signing** — pass `serviceAuthSecret`
  + `serviceAuthClientId` to the constructor and the client computes and
  attaches an `X-Service-Auth: v1.<id>.<ts>.<mac>` header on every request
  automatically. Algorithm is inlined using Node's built-in `crypto` — no
  extra runtime dependency. Wire format is compatible with
  `@connorhoehn/service-runtime`'s `signEnvelope` / `verifyEnvelope`.
  When both signing options are omitted, the client continues to operate in
  legacy (no-auth) mode.

## [0.7.0] — 2026-05-21

### Added

- **`useChat(channel)`** — React hook returning `{ messages, sendMessage, loadHistory }`.
  Listens for `chat:message` and `chat:history` inbound frames; sends via the gateway
  chat service. Messages accumulate newest-last; `loadHistory()` sends a `chat:history`
  action frame (default limit 50).
- **`usePresence(channel)`** — React hook returning `{ roster, setStatus, updateMetadata }`.
  Maintains a `PresenceEntry[]` roster keyed by `clientId` (sorted for stable render).
  Handles `presence:state` (full snapshot), `presence:joined`, `presence:updated`,
  `presence:left` frames. Auto-subscribes / unsubscribes on channel change.
- **`useReactions(channel)`** — React hook returning `{ reactions, react }`.
  Bounded to the most recent 50 `Reaction[]`. Handles `reaction:new` and `reaction:history`
  inbound frames; `react(emoji)` sends a `reaction:react` action frame.
- **`useActivity(channel)`** — React hook returning `{ events, loadHistory }`.
  Accumulates `ActivityEvent[]` oldest-first. Handles `activity:event` and
  `activity:history` frames; auto-subscribes on channel change.
- **`GatewayContextValue`** — extended context type for `useGateway()` that adds
  `onMessage(handler) => () => void` — a post-init message subscription bus
  child hooks use to register inbound frame handlers without prop-drilling.
  `GatewaySocketProvider` fans all inbound WS frames through this bus. Type exported
  from `./client`.

### Changed

- **`GatewaySocketProvider`** now wires an `onMessage` callback into `useWebSocket` and
  distributes frames to child-registered handlers (e.g. useChat, usePresence) in
  registration order. Existing consumer behaviour is unchanged — the bus is additive.
- **`useGateway()`** now returns `GatewayContextValue` (superset of `UseWebSocketHookReturn`).
  All existing callsites remain compatible; `onMessage` is an additive field.

## [0.6.0] — 2026-05-21

Server-side services removed; client-only release.

### Changed

- **Dropped all server-side service classes** — `CRDTService`, `ChatService`,
  `PresenceService`, `ReactionService`, `ActivityService`, and all supporting
  server subpaths (`./chat`, `./presence`, `./reactions`, `./activity`,
  `./server`, `./cursor`, `./ingest`, `./pipeline`, `./social`, `./call`,
  `./typed-documents`) removed from the package. These moved in-tree to
  `realtime-examples/src/`. Package is now client-library-only: `./client`,
  `./client/ws`, `./agent-streaming`, `./agent-streaming/client`,
  `./proxy-client`, `./server-ws`, `./adapters/tiptap`.
- Pruned orphan tests that referenced removed server exports.
- README and ADOPTION-GUIDE rewritten for the client-only v0.6+ surface.

## [0.5.x] — 2026-05-21

### 0.5.3
- Pre-built dist for v0.5.3; DC v0.33.0 dependency pin updated.

### 0.5.2
- Unified integration test harness for all 10 `FEATURE_REGISTRY` features via
  `createRealtimeServer` factory.

### 0.5.1
- Integration test coverage across all 10 features (social, call, ingest, pipeline,
  typed-documents, + the Wave-2 core set).

### 0.5.0
- Per-feature adapter overrides + `FeaturePlugin` lifecycle hooks on
  `createRealtimeServer`. DC `PeriodicSweep` replaces hand-rolled `setInterval`
  in timer code.

## [0.4.x] — 2026-05-20

### 0.4.3
- `FEATURE_REGISTRY` 10/10 complete; `/client/ws` subpath shipping
  `GatewaySocketProvider`; README TypeScript requirements documented.

### 0.4.0
- **`createRealtimeServer` factory** — zero-config server setup with `inMemoryAdapters`.
- **`GatewaySocketProvider` `features` prop** + **`useFeatures` hook** — declarative
  feature activation; provider auto-subscribes on connect for 'presence' and 'chat'.
- Yjs moved to direct dependency; peer-dep subpath requirements annotated.
- Integration test harness (`startTestServer` + `connectTestClient`).

## [0.3.0] — 2026-05-19

### Fixed

- **`GatewayProxyClient` doc-comments** — removed "will 404" warnings
  on channel-publish / presence-query / chat-history / activity-history
  methods. Gateway HTTP API routes shipped in websocket-gateway commit
  `a62195c` (Wave 6); methods now work, gated by service-auth HMAC.
  Doc-comments updated to reflect the new requirement
  (`SERVICE_AUTH_SECRET` wired in helm before methods activate).

### Changed

- Verified `useAgentStream` is discoverable from package root in
  addition to `./client` and `./agent-streaming/client` subpaths.
  No change required; already exported via `export * from './client'`
  in `src/index.ts`.

## [0.2.1] — 2026-05-19

### Fixed

- **`useAgentStream` bundling failure for non-CRDT consumers** — added
  `./agent-streaming/client` subpath that exports `useAgentStream`
  without transitively importing Yjs/y-protocols. The `/client` barrel
  re-exports `GatewayProvider` which imports `y-protocols/awareness`
  at module top; consumers like OrgIQ portal that don't have Yjs
  installed failed to bundle under Vite. The new subpath bypasses
  the Yjs-bound exports. Pairs with the server-side
  `./agent-streaming` middleware.
- **Release process** — added `prepublishOnly` script and `RELEASE.md`
  recipe to prevent the v0.2.0 issue (tag created without running
  `npm run build`; dist/ missing useAgentStream.{js,d.ts}). file:
  consumers were saved by `prepare` hook on install, but
  `git tag` checkouts would have shipped incomplete dist.

## [0.2.0] — 2026-05-19

Wave 5 — Lambda-app enablement.

### Added

- **`./proxy-client` subpath** — `GatewayProxyClient` class for
  Lambda-native apps (OrgIQ, future App #3) to USE gateway-hosted
  realtime features over HTTP without speaking WebSocket. Wraps the
  gateway's existing ops endpoints (`/health`, `/cluster`, `/stats`,
  `/metrics`, `/hooks/pipeline/:path`) and pins URL shapes for the
  strategic channel/presence/chat/activity surface (those routes
  will 404 until gateway ships matching HTTP endpoints — documented
  as gateway-side follow-up). Includes `ProxyClientError` taxonomy
  (`Network` / `Http` / `Timeout`). +20 tests.
- **`useAgentStream` React hook in `./client`** — pairs with the
  server-side `agentStreamMiddleware` (`./agent-streaming`) for full
  FE adoption of AG-UI v0.1.x. Returns `{messages, streamingText,
  activeToolCalls, sessionId, isStreaming, error, sendMessage,
  reset, loadHistory}`. Replaces hand-rolled per-app hooks (OrgIQ's
  `useAgUiStream.ts` ~188 LOC) with a single library import. Handles
  CUSTOM `session` and `tool_call_result` events internally for
  AG-UI spec-gap interop. +13 tests.

### Fixed

- **README install path** — git-tag pin pattern
  (`github:owner/repo#tag`) was documented but doesn't work (npm
  clones gateway repo root, not the `realtime-modules/` subdirectory).
  README now documents `file:` sibling pin as canonical.
- **Subpath polish** — dropped `SubscriptionTracker` leak from `./chat`
  barrel (no external consumers, verified).

### Documentation

- **Transport-tiers section** added to README: Lambda lane
  (`/agent-streaming` only; HTTP+SSE via AWS Lambda Web Adapter on
  Function URL with `AWS_LWA_INVOKE_MODE=response_stream`) vs ECS
  lane (13 subpaths assuming persistent WebSocket via
  `MessageRouterContract`). Calls out the WS-on-Lambda-via-API-Gateway
  trap for cross-app shared state.

### Known gaps (documented, not blocking)

- Gateway-side HTTP endpoints for channel publish / presence query /
  chat history / activity history don't exist yet — `proxy-client`
  pins URL shapes but those methods return 404 until gateway ships
  matching routes.
- AG-UI v0.1.x spec gaps (sessionId on RUN_STARTED, result on
  TOOL_CALL_END) handled via CUSTOM events in `useAgentStream`.

---

## 0.1.0 — 2026-05-19

First public version. 16 subpaths shipped (server/client primitives + 10
fan-out services + agent-streaming + FeatureManifest contract). Gateway
is the reference consumer; OrgIQ adoption underway. 0.x is unstable —
pin exact tags; storage contracts are load-bearing.

### Added

- **`./client` — `useWebSocket` hook (Wave 3 fill).** Lifts the
  transport/reconnect/session logic currently duplicated in the
  gateway frontend (`frontend/src/hooks/useWebSocket.ts`) into a
  shared hook satisfying the existing `UseWebSocketReturn` contract.
- **`./client` — `useWebSocket` v2 (gateway swap-unblock).** Closes the
  five gaps documented in `docs/USEWEBSOCKET-GAP-vs-GATEWAY.md` so the
  gateway can drop its in-tree hook:
    - `persist?: { storage, keyPrefix? }` — opt-in sessionStorage
      persistence for `sessionToken` / `clientId` across page reloads.
    - `maxRetries?: number` (default `Infinity`) — when finite,
      exhausted retries transition to `disconnected` and emit a
      terminal `RECONNECT_EXHAUSTED` `GatewayError`.
    - `defaultChannel?: string` — seeds `currentChannel` on first
      render so feature hooks observe a non-empty channel.
    - Stale-socket guards on every handler (`onopen` / `onmessage` /
      `onerror` / `onclose`) — drops late events from sockets that
      React StrictMode's double-mount has already superseded.
    - `autoResubscribe?: boolean` (default `false`) — auto-replay of
      tracked channels on reconnect is now opt-in. Default matches
      gateway's pull model where feature hooks own subscribe lifecycle.
    - All five behaviors are opt-in / backward-compatible; existing
      consumers continue to work without changes.
- **`./server` — WebSocket handler factory (Wave 3 fill).** Server-side
  counterpart so consumers no longer have to hand-roll WS wiring around
  `CRDTService` + `MessageRouterContract`.

#### Scaffold + core (commit `61496b7`)

- Package skeleton: `@connorhoehn/realtime-modules`, MIT license,
  optional peer-deps for `react`, `express`, `yjs`, `y-protocols`,
  `@tiptap/*` so subpaths can be cherry-picked without pulling
  unrelated runtimes.
- Build + test toolchain: `tsc`, `jest` with `ts-jest`, `jsdom`
  environment for React-tier tests, `prepare` script so `file:` pins
  rebuild on install.
- **`FeatureManifest` type contract** (root export) — the shape every
  feature ships alongside its UI + backend triple: `name`, `version`,
  `envVars`, `channels`, `declarations`, `dependencies`, and
  `install.{backendRoutes,frontendImport}` hooks for the future CLI.

#### `./server` — CRDT (Cut 1, commit `ac3940b`)

Lifted from gateway's collaborative-documents stack:

- **`CRDTService`** — orchestrator for collaborative document state.
  Options-bag constructor accepting `messageRouter`, `snapshotStore`,
  `metadataStore`, `hotCache`, `logger`, and an optional `authz`
  callback (default permissive).
- **`SnapshotManager`** — parameterized over the `SnapshotStore` and
  `HotCache` contracts. Owns gzip snapshotting + restore.
- **`DocumentMetadataService`** — parameterized over the `MetadataStore`
  contract. Owns document-level metadata (titles, version names, etc.).
- **`DocumentPresenceService`**, **`AwarenessCoalescer`**, and
  **`IdleEvictionManager`** — awareness-state coalescing + idle-room
  eviction.
- **Store contracts**: `SnapshotStore`, `MetadataStore`, `HotCache`,
  `MessageRouterContract` — the entire pluggable-storage surface area.
  Snapshot bytes are gzipped at the contract boundary; stores
  round-trip them byte-for-byte.
- **In-memory store implementations**: `MemorySnapshotStore`,
  `MemoryMetadataStore`, `MemoryHotCache` — what the test suite uses
  and what zero-config consumers get out of the box.
- **`config` namespace** export — tuning knobs (snapshot intervals,
  eviction windows, operation batch window) as module-level constants.
- **`crdtManifest`** — `FeatureManifest` export for the CRDT feature.

#### `./client` — CRDT client (Cut 1, commit `ac3940b`)

- **`GatewayProvider`** — editor-agnostic Y.js provider. Bridges any
  `UseWebSocketReturn`-shaped transport to a `Y.Doc`.
- **Hooks**: `useYjsDoc`, `useAwarenessState`, `useCRDT`,
  `useIdleDetector`.
- **`SharedTextEditor`** — `contentEditable`-based fallback editor so
  consumers can render collaborative text without pulling in Tiptap,
  Monaco, or CodeMirror.
- **`UseWebSocketReturn` type contract** — `client/types.ts`. Now paired
  with a shipped `useWebSocket` implementation (see Wave 3 fill above).

#### `./adapters/tiptap` — Tiptap integration (commit `ac3940b`)

- **`TiptapEditor`** + **`EditorToolbar`** — wired against `Y.Doc` +
  `GatewayProvider`. Lives in a dedicated subpath so Monaco / CodeMirror
  / `contentEditable` consumers don't pay for Tiptap or ProseMirror.

#### `./agent-streaming` — AG-UI v0.1.x server emitter (commit `ac3940b`)

- **`AgentStreamImpl`** — server-side emitter implementing all 28 AG-UI
  v0.1.x event types with correct field naming (text, tool calls,
  reasoning, state, activity, lifecycle, etc.).
- **`createAgentStream`** — factory that opens an SSE response with
  keepalive heartbeat.
- **`agentStreamMiddleware`** — Express `RequestHandler` factory for
  `POST /…/stream` endpoints. The only Express-aware export in the
  package today.
- **`agentStreamingManifest`** — `FeatureManifest` export.
- Pairs with `@connorhoehnslalom/ui-components/agents` on the client.

#### `./presence` — Wave 2 (commit `74fd725`)

- **`PresenceService`** — in-process presence tracking with
  `subscribe`, `get`, `set`, and `heartbeat`. Configurable heartbeat /
  eviction timeouts and a pluggable `authorize` hook for per-channel
  access control.
- **`presenceManifest`** — `FeatureManifest` export.

#### `./chat` — Wave 2 (commit `74fd725`)

- **`ChatService`** — channel `join` / `leave` / `send` / `history`
  with an LRU-backed per-channel message cache.
- **`ChatStore` interface** + **`InMemoryChatStore`** reference
  implementation — the bring-your-own-storage seam for chat history.
- **`chatManifest`** — `FeatureManifest` export.

#### `./reactions` — Wave 2 (commit `74fd725`)

- **`ReactionService`** — emoji reactions tracked in a per-channel
  ring-buffer history.
- **Default reaction catalog** — 12 built-in emoji reactions out of
  the box.
- **`reactionsManifest`** — `FeatureManifest` export.

#### Docs (commit `74fd725`)

- `docs/ADOPTION-GUIDE.md` — operator-facing guide covering install,
  subpath overview, end-to-end "agent dashboard" example,
  bring-your-own-storage adapter recipe, `FeatureManifest` pattern,
  what's-not-included, and operational notes (peer-dep handling,
  cross-consumer pinning, logging/metrics, config overrides).

### Planned (post-extraction)

- **`realtime-modules` CLI** — `npx realtime-modules add <feature>`
  scaffolder that reads `FeatureManifest.install.{backendRoutes,frontendImport}`
  and wires the consumer's app. Aspirational; deferred until the package
  is extracted to its own repo.

### Known gaps at 0.1.0

- **No Express route mounters.** Features (other than
  `agentStreamMiddleware`) ship as service classes; backend route
  mounting is the consumer's responsibility.
- **No `realtime-modules` CLI.** `npx realtime-modules add <feature>`
  is aspirational.
- **`FeatureManifest` exports are partial.** All subpath manifests
  (`crdtManifest`, `agentStreamingManifest`, `presenceManifest`,
  `chatManifest`, `reactionsManifest`) are present, but platform
  tooling that consumes them (gateway / edge-gateway boot-time
  validation, channel pre-registration, event-catalog wiring) is not
  yet wired end-to-end.

### Stability

Every public API in `0.1.0` is **unstable** under the `0.x` contract.
Storage interfaces (`SnapshotStore`, `MetadataStore`, `HotCache`,
`ChatStore`, `MessageRouterContract`) are load-bearing — breaking
changes to those shapes will bump the minor version and be called out
explicitly in release notes so consumer adapter implementations can be
updated in lockstep.

[Unreleased]: https://github.com/connorhoehn/realtime-modules/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/connorhoehn/realtime-modules/releases/tag/v0.1.0

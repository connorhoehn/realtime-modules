# API reference

The package's entry points and the hooks in `./client`. `npm run verify:exports`
fails when an export has no row here.

Every peer dependency (`react`, `express`, `ws`, `yjs`, `y-protocols`, the Tiptap packages, `pptxgenjs`, the DynamoDB client) is optional: install only what the subpaths you import need. Your `tsconfig.json` needs `skipLibCheck: true` and `moduleResolution` set to `bundler`, `node16` or `nodenext` so subpath imports resolve.

## Subpaths

Every key in the package `exports` map is one entry point. Import from the narrowest one you need. The bare package import is a deprecated barrel that pulls in both React and server code.

| Subpath | What it gives you |
|---|---|
| `.` | Deprecated barrel of `./client`, `./agent-streaming` and `./server-ws`; prefer a subpath |
| `./client` | `GatewaySocketProvider` and the React hooks for chat, presence, reactions, activity, cursors, uploads, notifications and documents |
| `./client/ws` | The WebSocket hook, shared-socket transport and live-refresh helpers, without Yjs |
| `./client/video` | Camera and microphone capture, LVS hangouts (`useLVSHangout`, `useLVSContext`) and the conversation call hooks |
| `./client/voice` | Push-to-talk voice capture (`useVoiceCapture`) |
| `./client/media-effects` | Background blur, virtual backgrounds and face sprites (`useMediaEffects`) |
| `./client/hangout-rooms` | Multi-room hangout hooks and the REST calls behind them |
| `./client/meeting` | `useMeeting`: raised hands and breakout rooms for a live call |
| `./client/pipelines` | Pipeline run status and the pipelines catalog |
| `./client/documents` | Work fields, work lists and run drafts for a document |
| `./adapters/tiptap` | `TiptapEditor` and its toolbar, bound to Yjs |
| `./adapters/excalidraw` | Excalidraw to Yjs binding for collaborative diagrams |
| `./agent-streaming` | Server-side AG-UI event stream over SSE for AI agent responses |
| `./agent-streaming/client` | `useAgentStream`, the browser side of that stream |
| `./proxy-client` | `GatewayProxyClient`, a typed REST client; browser-safe, and it signs with HMAC in Node when given a service secret |
| `./proxy-client/server` | The same client with service-runtime imported statically, for bundled server code that signs requests; Node only |
| `./server-ws` | `createWsHandler`, the generic WebSocket handler factory |
| `./server` | `attachRealtime`, the feature factories, channel authorization and the document stack |
| `./server/stores/dynamo` | DynamoDB-backed chat storage |
| `./chat` | `ChatService`: history, membership, read receipts and pins |
| `./presence` | `PresenceService`: roster and status |
| `./activity` | `ActivityService`: an app-wide event log |
| `./cursor` | `CursorService`: live cursor fan-out |
| `./reactions` | `ReactionService`: ephemeral and durable reactions |
| `./notification` | `NotificationService`: a per-user inbox with replay |
| `./fileupload` | `FileUploadService`, blob storage, and the content-addressed `MediaStore` with its Range-serving HTTP handler |
| `./call` | `CallService`: invites, call state and lobbies |
| `./room` | `RoomService`: hangout room lifecycle and state |
| `./hangout-rooms` | Framework-free room types, layout validation and REST client |
| `./meeting` | `MeetingService`: raised hands and breakout rooms |
| `./pipeline` | Pipeline subscription fan-out |
| `./social` | Social event fan-out |
| `./ingest` | Ingest subscription fan-out |
| `./typed-documents` | Comments, reviews, items and workflow events for documents |
| `./work-graph` | Work-graph event, sharing and cursor contracts |
| `./work-graph/server` | Work-graph snapshot and replay cursor issuing and verification |
| `./scenario` | Scenario packs and the engine that plays them: `packFromFiles`, `validatePack`, `reduceScenario`, `commandToEntry`, `participantView`; pure and browser-safe ([writing a pack](./scenario-packs.md)) |
| `./sheet` | A shared spreadsheet in a Y.Doc: `openSheet`, `seedSheet`, formulas (`evaluate`), a personal sort and filter (`viewRows`) and CSV in and out; no React, browser-safe ([recipe](./recipes/shared-sheet.md)) |
| `./sheet/client` | `useSharedSheet`: one person at that sheet, with their own undo and view and everyone else's active cell |
| `./deck` | Slide-deck model, validation, SVG preview and `.pptx` rendering |
| `./deck/layout` | Deck scene model and `layoutDeck` (positioned text with both paragraph forms, shapes, charts, tables, fitting findings); browser-safe, font metrics supplied by the caller |
| `./deck/fonts` | Node only: the bundled Carlito and Liberation Sans files and their fontkit metrics (`loadBundledFonts`) |
| `./deck/paint-pptx` | Node only: deck scenes as an editable `.pptx` (`paintPptx`; native charts and tables, explicit sizes, zero insets) |
| `./deck/paint-svg` | Node only: deck scenes as inert SVG in points (`paintSvg`, `paintSceneSvg`) |
| `./deck/paint-pdf` | Node only: deck scenes as a vector PDF with embedded subset fonts and a bookmark per slide (`paintPdf`, pdfkit) |
| `./deck/paint-png` | Node only: one deck scene rasterised with resvg from its SVG (`paintPng`); refuses a font family it was not given |
| `./testing` | Test doubles for hosts built on `attachRealtime`; never for production |

### Media store

`./fileupload` also exports `MediaStore`, a content-addressed store for pictures, sound, video and 3D models. Bytes are addressed by sha256 (the same bytes put twice are one object); a host's own names for them are logical keys linked to a sha256.

```ts
import { FolderMediaStore, createMediaHandler } from '@connorhoehn/realtime-modules/fileupload';

const store = new FolderMediaStore({ baseDir: '/srv/media', routeBase: '/media' });
const { sha256 } = await store.put(fs.createReadStream('cup.glb'), { key: 'assets/models/cup.glb', type: 'model/gltf-binary' });
const href = await store.url(sha256);           // '/media/<sha256>'
const media = createMediaHandler(store);         // (req, res, sha256?) with Range: 200 / 206 / 416
app.get('/media/:sha', (req, res) => media(req, res, req.params.sha));
```

`open(sha256, { start, end })` reads an inclusive range; `list(prefix)` lists logical keys. Only the folder backend ships; an object-store backend satisfies the same interface (mapping in `src/fileupload/MediaStore.ts`).

## Hook reference

The hooks exported from `./client`. Hooks that take a channel subscribe and unsubscribe on their own when it changes. The type declarations carry the full signatures.

The feature hooks throw outside a gateway provider. A host that runs without a realtime gateway mounts `inertGateway` (from `./client` or `./client/ws`) instead of `GatewaySocketProvider`. It is always `disconnected`, drops every outbound call and never delivers a message:

```tsx
<GatewayContext.Provider value={inertGateway}>{children}</GatewayContext.Provider>
```

`useGatewayOptional() === inertGateway` tells a page that no gateway is configured, as opposed to one that is down.

| Hook | What it does |
|---|---|
| `useGateway()` | The shared socket context: send, onMessage and connection state |
| `useGatewayOptional()` | The same context, or null outside a provider |
| `useFeatures()` | The features the nearest provider declared |
| `useWebSocket(opts)` | The low-level reconnecting WebSocket hook |
| `useSharedSocket()` | The socket and transport from the nearest `SharedSocketProvider` |
| `useSharedSocketTransport(socket)` | Refcounted channel subscriptions over a socket the host owns |
| `useSharedWebSocket(opts)` | `useWebSocket` whose frames fan out through a shared transport |
| `useLiveRefresh(read, opts)` | Re-reads a record when a frame says it moved, and polls when not live |
| `useDocumentHidden()` | Whether the browser tab is hidden |
| `useChannel(channel)` | Chat, presence, reactions and activity for one channel together |
| `useAssistantFloor({ channel, read })` | Who has a hands-free call assistant's ear: one read, then pushed `assistant-floor` frames; reads again after a reconnect |
| `useChat(channel)` | Messages, send, edit, delete, history and typing |
| `useChatMembers(channel)` | Members of a conversation and add or remove actions |
| `useChatReadReceipts(channel)` | Who has read what |
| `usePins(channel)` | Pinned messages |
| `usePresence(channel)` | The roster and your own status |
| `useReactions(channel)` | Send, toggle and read reactions |
| `useActivity(channel)` | The live activity feed and per-channel history |
| `useCursor(channel)` | Live cursors, throttled on the client |
| `useFileUpload(channel)` | Uploads with progress and cancel |
| `useAttachmentSrc()` | Turns an authenticated download URL into a renderable one |
| `useVideoHangout(channel)` | Start, join and leave a hangout on a live-video-streaming deployment |
| `useNotifications()` | A per-user inbox with unread counts and read state |
| `useCapability(name)` | Whether one deployment capability is on |
| `useCapabilities(names)` | The same for a set of capabilities |
| `useFeatureFlag(name)` | A feature flag and its variant |
| `useCRDT(opts)` | A single shared text value with conflict handling |
| `useYjsDoc(opts)` | A Yjs document bound to the gateway |
| `useAwarenessState(provider, initial)` | Per-user awareness fields for a document |
| `useCanvasDocument(opts)` | Canvas documents with Markdown import and export |
| `useIdleDetector()` | Whether the user is idle |
| `useDictation()` | Speech dictation from the microphone |
| `useCanvasCapture()` | A canvas as a media stream track |
| `usePipelineRunStatus(runs, opts)` | Live status for pipeline runs |
| `usePipelineCatalog(opts)` | The pipelines directory with run rollups |
| `useAgentLoopRun(runId, opts)` | One agent loop run and its steps |
| `useDeckReviseStatus(documentId)` | In-flight revisions of a presentation |
| `usePresentationRevisions(opts)` | A presentation's revision history |
| `useAgentStream(opts)` | Messages, tool calls and text from an agent stream |

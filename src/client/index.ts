// realtime-modules/src/client/index.ts
//
// Editor-agnostic CRDT client surface for @connorhoehn/realtime-modules.
// Tiptap-specific code lives behind the separate `./adapters/tiptap`
// subpath so consumers using Monaco / CodeMirror / contentEditable don't
// pull in Tiptap or ProseMirror.

export { GatewayProvider } from './GatewayProvider';
export type { SendMessage } from './GatewayProvider';

export { useYjsDoc } from './useYjsDoc';
export type { UseYjsDocOptions, UseYjsDocReturn } from './useYjsDoc';

export { useCRDT } from './useCRDT';
export type { UseCRDTOptions, UseCRDTReturn } from './useCRDT';

export { useAwarenessState } from './useAwarenessState';
export type { AwarenessFields, AwarenessUpdaters } from './useAwarenessState';

export { useIdleDetector } from './useIdleDetector';
export type { UseIdleDetectorOptions, UseIdleDetectorReturn } from './useIdleDetector';

export { SharedTextEditor } from './SharedTextEditor';
export type { SharedTextEditorProps } from './SharedTextEditor';

// v0.30.0 — capture a canvas the page already owns as a MediaStreamTrack.
// Deliberately NOT screen capture: self-capture needs no permission prompt.
export { useCanvasCapture } from './useCanvasCapture';
export type {
  UseCanvasCaptureOptions,
  UseCanvasCaptureReturn,
} from './useCanvasCapture';

export { useWebSocket } from './useWebSocket';
export type {
  UseWebSocketOptions,
  UseWebSocketHookReturn,
  // The type of the `persist` option. It was reachable from no published
  // entry point, so a consumer could pass the object but not name it.
  UseWebSocketPersistConfig,
} from './useWebSocket';

// v0.2.0 — useAgentStream hook. Pairs with the server-side
// agentStreamMiddleware (./agent-streaming) for full FE adoption of
// AG-UI v0.1.x. Replaces hand-rolled per-app hooks like OrgIQ's
// useAgUiStream (~188 LOC) with a single library import. Handles
// CUSTOM `session` and `tool_call_result` workarounds internally for
// spec-gap interop.
export { useAgentStream } from './useAgentStream';
export type {
  UseAgentStreamOptions,
  UseAgentStreamReturn,
  Message,
  ToolCall,
  BuildBody,
  // `steps` is AgentStep[]; without this a caller cannot type the prop they
  // pass it to.
  AgentStep,
} from './useAgentStream';

export type {
  ConnectionState,
  GatewayError,
  GatewayMessage,
  UseWebSocketReturn,
  ChatMessage,
  PresenceStatus,
  PresenceEntry,
  Reaction,
  ActivityEvent,
  ChatModeration,
} from './types';
export { removedByModerator } from './types';

// v0.3.x — GatewaySocketProvider + useFeatures for declarative feature activation.
// Provides the WebSocket context so child hooks (useChat, usePresence, etc.)
// work without manual wiring. Also exports useGateway() for direct WS access.
export {
  GatewaySocketProvider,
  GatewayContext,
  useGateway,
  useGatewayOptional,
  useFeatures,
  // The REST half. Exported because an app that bridges its OWN socket onto
  // GatewayContext never mounts GatewaySocketProvider, and so never gets the
  // default shim — which is how a capability gate ends up complete on both
  // sides and never firing.
  createGatewayRest,
  httpBaseFromSocketUrl,
} from './GatewaySocketProvider';
// The context value for a host with no socket: hooks mount under it and do nothing.
export { inertGateway } from './inertGateway';
export type { PinnedMessage } from './GatewaySocketProvider';

// Pinned messages — channel state, served over the gateway's REST half.
export { usePins } from './usePins';
export type { UsePinsResult } from './usePins';
export type {
  FeatureName,
  GatewaySocketProviderProps,
  GatewayRest,
  GatewayContextValue,
} from './GatewaySocketProvider';

// v0.7.0 — Feature hooks: useChat, usePresence, useReactions, useActivity.
// All hooks require a GatewaySocketProvider ancestor and use the message bus
// exposed by useGateway() to subscribe to inbound frames per channel.
export { useChat } from './useChat';
export type { UseChatReturn } from './useChat';
export { useChatMembers } from './useChatMembers';
export type { UseChatMembersReturn, ChatMemberEntry, ChatHistoryChoice as ChatMembersHistoryChoice } from './useChatMembers';
// Read receipts — a sibling of useChat, socket-explicit and provider-optional
// (opts.socket), so it renders and tests without a GatewaySocketProvider.
export { useChatReadReceipts } from './useChatReadReceipts';
export type {
  UseChatReadReceiptsReturn,
  UseChatReadReceiptsOpts,
  ChatReadReceiptEntry,
  ChatReceiptsDisabledReason,
  ReadPosition as ChatReadPosition,
} from './useChatReadReceipts';

export { usePresence } from './usePresence';
export type { UsePresenceReturn, UsePresenceOptions } from './usePresence';
export {
  PRESENCE_LEFT_KEY,
  joinPresenceChannel,
  joinedPresenceChannels,
  presenceLeaveFrames,
  presenceSetFrame,
  resetPresenceEntry,
} from './presenceEntry';
export type { PresencePatch, PresenceSetFrame } from './presenceEntry';

export { useReactions } from './useReactions';
export type { UseReactionsReturn } from './useReactions';

export { useActivity } from './useActivity';
export type { UseActivityReturn } from './useActivity';

// v0.7.2 — File upload lifecycle + video hangout signaling hooks.
// useFileUpload: presigned-URL upload with XHR progress + server-side AV scan state.
// useVideoHangout: LVS signaling layer — returns joinToken for <Stage> (web-broadcast-shim).
export { useFileUpload } from './useFileUpload';
export type {
  ChannelTransfer,
  CompletedTransfer,
  FileUploadState,
  UseFileUploadOptions,
  UseFileUploadResult,
} from './useFileUpload';

// useAttachmentSrc: authenticated download URL -> renderable object URL. The
// download route needs a bearer header and an <img> cannot send one.
export { useAttachmentSrc, mayCarryAttachmentToken } from './useAttachmentSrc';
export type { UseAttachmentSrcOptions, UseAttachmentSrcResult } from './useAttachmentSrc';

export { useVideoHangout } from './useVideoHangout';
export type { HangoutParticipant, HangoutSession, UseVideoHangoutResult } from './useVideoHangout';

// v0.7.4 — useNotifications: user-scoped notification inbox that listens for
// `notification:*` frames from the gateway. Complements the channel-scoped
// hooks (useChat, usePresence, etc.) with a single cross-channel inbox.
// Read-state is persisted in localStorage so marks survive page refresh.
export { useNotifications } from './useNotifications';
export type {
  Notification,
  NotificationType,
  UseNotificationsOptions,
  UseNotificationsResult,
} from './useNotifications';

// v0.7.5 — useCapability: CRD-aware capability discovery. Apps can render
// conditionally based on whether a named capability is provisioned for the
// current user/context. Queries /api/capabilities on the gateway; falls back
// to optimistic enabled=true when the endpoint is not yet available. Also
// listens for capability:updated push frames so state updates without a remount.
export { useCapability } from './useCapability';
export type {
  CapabilityDescriptor,
  UseCapabilityResult,
} from './useCapability';

// useCapabilities: the same discovery for a SET of names. React forbids calling
// a hook in a loop, so a surface that composes on a caller-supplied capability
// list — the whole point of an embeddable module — cannot use the singular hook.
export { useCapabilities } from './useCapabilities';
export type { UseCapabilitiesResult } from './useCapabilities';

export * from './work-graph';

// v0.7.7 — useFeatureFlag: app-level boolean/variant feature flag hook.
// Orthogonal to useCapability (CRD-driven, infrastructure-level). Designed for
// A/B testing, gradual rollouts, and kill-switches. Queries
// /api/feature-flags/:name on the gateway; falls back to defaultValue when the
// endpoint is not yet available. Listens for feature-flag:updated push frames
// so state updates reactively without a remount.
export { useFeatureFlag } from './useFeatureFlag';
export type { UseFeatureFlagResult } from './useFeatureFlag';

// v0.7.8 — useChannel: composite hook bundling useChat + usePresence +
// useReactions + useActivity for a single channel. Reduces per-channel
// boilerplate for apps that want all four features. Each sub-hook is opt-out
// via opts.features; disabled features return null so consumers can
// optional-chain safely: chat?.sendMessage('hi').
export { useChannel } from './useChannel';
export type {
  UseChannelOptions,
  UseChannelFeatures,
  UseChannelResult,
} from './useChannel';

// v0.150.0 — useAssistantFloor: who has a hands-free call assistant's ear,
// pushed as `assistant-floor` frames on the call's chat channel; one read on
// mount and after a reconnect, no polling.
export {
  useAssistantFloor, parseAssistantFloor, assistantFloorFrame, floorFromFrame,
  ASSISTANT_FLOOR_FRAME, NO_ASSISTANT_FLOOR,
} from './useAssistantFloor';
export type {
  AssistantFloor, AssistantFloorView, AssistantFloorFrame, AssistantFloorVia, AssistantFloorPhase,
  AssistantFloorGateway, UseAssistantFloorOptions, UseAssistantFloorResult,
} from './useAssistantFloor';

// v0.32.0 — useCanvasDocument: the Y.Doc ⇄ canvas binding. Gates on
// meta.schemaVersion >= 2, exposes the single `body` XmlFragment that holds the
// whole page, exports markdown straight from the CRDT, and materialises a
// migrated DocModel into an empty body atomically with the version flip.
// Pairs with @connorhoehn/realtime-modules/adapters/tiptap (MacroNode,
// HeadingAnchor, docModelToPm/pmToDocModel).
export {
  useCanvasDocument,
  canvasToDocModel,
  canvasToMarkdown,
  CANVAS_BODY_KEY,
} from './useCanvasDocument';
export type {
  CanvasDocument,
  UseCanvasDocumentOptions,
  MaterializeResult,
  PmSchemaLike,
  // MaterializeResult.unsupported is UnsupportedForm[].
  UnsupportedForm,
} from './useCanvasDocument';

// v0.32.0 — useDictation: push-to-talk dictation where the transcript returns
// on the SAME request that carried the audio, instead of looping back through
// Redis and the gateway's caption fan-out.
//
// Measured on one 3.6 s utterance against the same resident model: 418 ms from
// key release to transcript, versus 1558 ms via the caption path — which also
// cut the sentence in half at its 3.0 s window boundary. Captions are a
// broadcast to a room; dictation is one person waiting for one answer, so it
// gets a request/response transport. See useDictation.ts for the full argument.
//
// Pairs with the live-captions sidecar's /dictate/{pcm,end,cancel} routes and
// reuses client/voice's PcmRecorder + contextFrame ladder unchanged.
export { useDictation } from './useDictation';
export type {
  DictationState,
  MicPermission,
  UseDictationOptions,
  UseDictationResult,
} from './useDictation';

// useCursor — the client half of the cursor triple. CursorService and its
// manifest have shipped since the Wave 2 lift with no hook to match, so the
// docs pointed consumers at useAwarenessState, which only works if a Yjs
// document is already mounted. This hook speaks the gateway's cursor frames
// directly: subscribe + snapshot, per-client update/remove, and a local
// throttle matching the service's own (it silently drops anything faster),
// with a trailing send so the resting position is not lost.
export { useCursor } from './useCursor';
export type { UseCursorOpts, UseCursorReturn } from './useCursor';
export type { CursorEntry } from './types';

export type { DocumentPersistenceState } from "./GatewayProvider";

// v0.80.0 — useAgentLoopRun: one agent loop for a task card / task strip —
// phase, steps done of total, the step in hand, and Stop. Reads platform-api's
// /api/agent-loops/:runId and re-reads on the run's `pipeline:event` frames.
// Pause is not offered (the platform answers 501 and says why in
// `controls.pauseUnsupportedReason`); `canPause` is `false` so a UI renders
// no dead button.
export {
  useAgentLoopRun,
  agentLoopPhase,
  agentLoopProgress,
  isAgentLoopOver,
  DEFAULT_AGENT_LOOP_POLL_MS,
  PAUSE_UNSUPPORTED_FALLBACK,
} from './useAgentLoopRun';
export type {
  AgentLoopRunPhase,
  AgentLoopRunStep,
  AgentLoopRunControls,
  AgentLoopRunView,
  AgentLoopStopResult,
  UseAgentLoopRunOptions,
  UseAgentLoopRunResult,
} from './useAgentLoopRun';

// v0.95.3 — usePresentationRevisions: a deck's revisions a page at a time
// (cursor paging over GET …/revisions?limit&before), one module cache per
// (api, deck, person) shared by every view, live prepend on the deck
// channel's revision-written (NFR #15). Moved from the gateway frontend.
export {
  usePresentationRevisions,
  mergePresentationRevisions,
  releasePresentationRevisions,
  PRESENTATION_REVISION_PAGE_SIZE,
} from './usePresentationRevisions';
export type {
  PresentationRevisionSummary,
  PresentationSlideSummary,
  PresentationRevisionsStatus,
  UsePresentationRevisionsOptions,
  UsePresentationRevisionsResult,
} from './usePresentationRevisions';

// v0.80.0 — useDeckReviseStatus: which slides of a presentation an agent is
// revising right now, from anyone's tab. Listens on
// `pipeline:run:deck-revise:<documentId>` for platform-api's
// `pipeline.deck.revise.{started,phase,completed,failed}` frames (sent when
// POST /api/deck/revise carries a documentId). `generatingSlideIds` drives the
// filmstrip's "Generating…"; `active[].label` the task strip's phase line.
export {
  useDeckReviseStatus,
  deckReviseChannel,
  deckRevisePhaseLabel,
  reduceDeckReviseFrame,
  markStaleDeckRevises,
  isDeckReviseSettled,
  DEFAULT_DECK_REVISE_STALE_MS,
  DECK_REVISE_EVENT_PREFIX,
  // 0.94.0 — a revision written to the document while it is open (NFR #15).
  deckRevisionWrittenOf,
  DECK_REVISION_WRITTEN_EVENT,
} from './useDeckReviseStatus';
export type {
  DeckRevisePhase,
  DeckReviseTargetRef,
  DeckReviseActivity,
  UseDeckReviseStatusOptions,
  UseDeckReviseStatusResult,
  DeckRevisionWritten,
} from './useDeckReviseStatus';

// v0.88.0 — the pipelines directory (also under ./client/pipelines): the
// work-type / kind enum with its labels and marks, the last-run rollup and its
// merge rule, the status pill, and `usePipelineCatalog`, which reads
// `GET /api/pipelines/defs?include=rollup` and keeps each row's rollup current
// from the `pipeline:all` run frames. `generatePipelineDraft` is the `/agent`
// planner on the page (`POST /api/pipelines/defs/generate`).
export {
  WORK_TYPE_LABEL,
  WORK_TYPE_ORDER,
  PIPELINE_KIND_ORDER,
  KIND_MARK,
  KIND_WORK_TYPE,
  KIND_LABEL,
  PIPELINE_KINDS,
  ORIGIN_KINDS,
  MAX_INSTRUCTION_CHARS,
  MAX_ROUTE_ENTRIES,
  RUN_ITEM_STATUSES,
  ROLLUP_RECENT_LIMIT,
  RECENT_LIMIT,
  RUN_EVENT_STATUS,
  emptyRollup,
  isWorkType,
  isPipelineKind,
  isFailedRunStatus,
  isActiveRunStatus,
  isTerminalRunStatus,
  workTypeOf,
  kindOf,
  summarize,
  summarizeAll,
  compareSummaries,
  sortSummaries,
  groupCatalog,
  groupByWorkType,
  relativeTime,
  statusPillFor,
  runEventFromFrame,
  applyRunEvent,
  mergeRunEvent,
} from './pipelines/catalog';
export type {
  WorkType,
  PipelineWorkType,
  PipelineKind,
  PipelineDefinitionStatus,
  OriginKind,
  PipelineOrigin,
  DefinitionOrigin,
  InferredField,
  PipelineCatalogDefinition,
  RunItemStatus,
  RollupRunStatus,
  PipelineRunItemStatus,
  PipelineRunRollupItem,
  RollupRecentRun,
  PipelineRunRollup,
  PipelineCatalogEntry,
  PipelineDefinitionSummary,
  CatalogGroupBy,
  PipelineCatalogGroupCounts,
  PipelineCatalogGroup,
  PipelineStatusPillTone,
  PipelineStatusPill,
  RunRollupEvent,
  PipelineRunLifecycleEvent,
} from './pipelines/catalog';
export {
  usePipelineCatalog,
  fetchPipelineCatalog,
  normalizeCatalogEntry,
  generatePipelineDraft,
  newPipelineDraftRequestId,
  PIPELINE_ALL_CHANNEL,
  pipelineAllSubscribeFrames,
} from './pipelines/usePipelineCatalog';
export type {
  PipelineCatalogRequestError,
  PipelineCatalogResponse,
  GeneratePipelineMode,
  GeneratePipelineDraftInput,
  GeneratePipelineDraftResponse,
  UsePipelineCatalogOptions,
  UsePipelineCatalogResult,
} from './pipelines/usePipelineCatalog';
export type { PipelineRunTransport } from './pipelines/usePipelineRunStatus';

// v0.144.0 — one host-owned socket shared by several consumers: fan-out of
// inbound frames, refcounted channel subscriptions, re-subscription per
// session epoch, and adapters for the pipeline hooks' `transport` and
// ui-components' EventStreamProvider `channelTransport`.
export { createSharedSocketTransport, defaultChannelService } from './sharedSocketTransport';
export type {
  SharedSocketTransport,
  SharedSocketTransportOptions,
  SharedSocketSubscribeOptions,
  SharedSocketChannelService,
  SharedSocketFrame,
  SharedPipelineRunTransport,
  SharedChannelTransport,
  SharedChannelState,
} from './sharedSocketTransport';
export { useSharedSocketTransport, useSharedWebSocket } from './useSharedSocketTransport';
export type {
  SharedSocketBinding,
  UseSharedSocketTransportOptions,
  UseSharedWebSocketResult,
} from './useSharedSocketTransport';

// v0.145.0 — live refresh: a frame is a hint that re-reads the record
// (coalesced, one read in flight + one queued), polling when the socket is
// down or the channel refused, paused while hidden. Plus the provider that
// keeps the shared transport in context (non-null while disconnected).
export {
  createLiveRefresh,
  liveRefreshDelay,
  DEFAULT_LIVE_REFRESH_POLL_MS,
  DEFAULT_LIVE_REFRESH_LIVE_POLL_MS,
  MAX_LIVE_REFRESH_BACKOFF,
} from './liveRefresh';
export type { LiveRefresh, LiveRefreshOptions, LiveRefreshTimers } from './liveRefresh';
export { useLiveRefresh } from './useLiveRefresh';
export type { UseLiveRefreshOptions, UseLiveRefreshResult, LiveRefreshSocket } from './useLiveRefresh';
export { SharedSocketProvider, useSharedSocket } from './SharedSocketProvider';
export type { SharedSocketProviderProps, SharedSocketContextValue, SharedSocketStatus } from './SharedSocketProvider';
export { useDocumentHidden, isDocumentHidden } from './useDocumentHidden';
// v0.95.3 — one run-frame sequencer (realtime-examples NFR #184).
export { RunEventSequencer, synthesizeRunStarted } from './pipelines/runEventSequencer';
export type { SequencedFrame, RunSequenceGap, RunEventSequencerOptions } from './pipelines/runEventSequencer';

// v0.90.0 — the Documents four-pane redesign (also under ./client/documents):
// work fields on a document, the Work column grouped by work status, run drafts
// with request-id idempotency, and run estimates — REST helpers plus
// `useDocumentWork`, `useWorkList`, `useRunDraft`, `useRunEstimate`, kept live
// from the gateway's id-only `doc-work:*` signals.
export * from './documents';

// Documents folders (realtime-examples documents-folders R1): folder records,
// nested live counts and conditional, request-id-idempotent moves over the
// gateway's `document-folders` service and its `doc-folders:<org>` hub.
export * from './documents/folders';

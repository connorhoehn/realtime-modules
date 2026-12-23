// realtime-modules/src/call/CallService.ts
//
// Lifted from gateway's src/services/call-service.ts (Wave 2 catch-up).
// SCOPE: hangout/call **invite signaling** only — the 5-event lifecycle
// (invite/accepted/declined/cancelled/ended) fanned out user-to-user
// over the existing WS connection. NO WebRTC, NO SDP, NO ICE, NO SFU
// media-plane code. The media plane lives in live-video-streaming +
// platform-api's useVideoCall path; this module is signaling only.
//
// Routing modes (both preserved byte-faithfully from the gateway original):
//
//   1. Broadcast (empty/missing targetUserIds) — fans out to every
//      connected client except the sender. Backs the original "📞 Hangout"
//      button: every other tab/session sees the banner and can opt in.
//      Sender is excluded so the initiator's own WebSocket doesn't echo;
//      OTHER tabs of the initiator still receive and filter by callerId
//      on the FE.
//
//   2. Targeted (targetUserIds populated) — delivers to every connected
//      client whose authenticated userId is in `targetUserIds`. Backs
//      both the per-row "📞" button (1-element array = 1:1 call) and the
//      multi-select group-call CTA (N-element array). Sender is still
//      excluded by passing the senderClientId through to the resolver.
//
//
// Lift changes vs the gateway original:
//   - Constructor switched from positional (router, logger, metrics) to
//     a single CallServiceOptions bag.
//   - enforceChannelPermission interceptor coupling replaced with a
//     pluggable `authorize` hook (defaults to allow-all). Call routing
//     is direct user-to-user so there's no channel to gate.
//   - ErrorCodes / createErrorResponse import removed; CallErrorFrame
//     is the inlined minimal shape.
//   - The lazy-required `../observability/metrics` prom counter is gone;
//     consumers pass a `recordCallAction` callback through CallConfig.
//   - MetricsCollector positional arg dropped — wire the callback above
//     to whatever sink the consumer already has (prom/CloudWatch/…).

import {
    ALLOWED_CALL_ACTIONS,
    isParticipantStateBroadcast,
    type ActiveCallState,
    type CallAction,
    type CallConfig,
    type CallCrossNodePubSub,
    type CallErrorFrame,
    type CallEvent,
    type CallInvite,
    type CallLobbyOccupancy,
    type CallLogger,
    type CallMessageRouter,
    type CallServiceOptions,
    type CallWithSpan,
    type CallSweeperIsLeader,
    type DocumentCallInvite,
    type DocumentCallMeta,
    type DocumentCallMetaStore,
    type DocumentCallOfflineInvite,
    type ParticipantStateBroadcast,
} from './types';
import { callLobbyChannel, dmLobbyMembers, lobbyConversationKind } from './lobbyChannel';
import { resolveAuthSender } from '../server-ws/senderIdentity';
import { requireHook } from '../server-ws/insecureAllowAll';

// Tracing is an injected seam (CallServiceOptions.withSpan) rather than a
// require('distributed-core') — this library does not depend on
// distributed-core, and the gateway supplies its real withSpan at
// construction. When absent, the pass-through below runs the handler
// unwrapped with an inert span object.
const _noopSpan = { setAttribute: () => {} };
const _passthroughWithSpan: CallWithSpan = async (_name, _attrs, fn) => fn(_noopSpan);

type CallErrorDetail = Pick<CallErrorFrame, 'code' | 'action' | 'callId' | 'lobbyName' | 'requestId'>;
/** A refusal goes only to its sender; it does not assert recipient delivery. */
function inviteErrorDetail(action: string, data: CallInvite | null | undefined): CallErrorDetail | undefined {
    if (action !== 'invite' && action !== 'accepted' && action !== 'join') return undefined;
    let payload = data ?? {};
    const nested = payload.data;
    if (payload.callId == null && payload.lobbyName == null && nested && typeof nested === 'object' && !Array.isArray(nested)) {
        payload = { ...(nested as CallInvite), ...payload };
    }
    return { action, ...(typeof payload.callId === 'string' ? { callId: payload.callId } : {}),
        ...(typeof payload.lobbyName === 'string' ? { lobbyName: payload.lobbyName } : {}),
        ...(typeof payload.requestId === 'string' && payload.requestId.length <= 128 ? { requestId: payload.requestId } : {}) };
}

/** Topic for cross-node disconnect notifications. Single dedicated
 *  channel keeps the topic surface minimal; the payload encodes who
 *  left and which call (when known). */
const CROSS_NODE_DEPARTED_TOPIC = 'call:client-departed';

/** P5.1 — invite dedup window. 5 seconds is long enough to catch a
 *  double-click + slow-network retry, short enough to allow a legit
 *  re-invite after a brief call-restart. */
const INVITE_DEDUP_WINDOW_MS = 5000;


/** Dedup identity for an invite: the call PLUS who is being rung.
 *  Broadcast invites (no targets) collapse to the callId, which is the
 *  old behaviour and correct for them — a broadcast re-fired within the
 *  window really is a duplicate. */
export function inviteDedupKey(callId: string, targetUserIds: string[]): string {
    if (!targetUserIds || targetUserIds.length === 0) return callId;
    return `${callId}|${[...targetUserIds].sort().join(',')}`;
}

const INVITE_DEDUP_MAX_ENTRIES = 10_000;

/** How long a call this node just registered may be missing from the shared
 *  store (its write-through mirror is fire-and-forget) before `status` treats
 *  "not in the store" as "gone". */
const STORE_SETTLE_MS = 5_000;

interface CrossNodeDepartedPayload {
    callId: string;
    departedClientId: string;
    callerId: string;
    lobbyName: string;
    sourceNodeId?: string;
    /** Document calls: the origin replica already told every participant
     *  (cluster-wide, through sendToClient), so receivers only prune their
     *  local bookkeeping and send nothing. */
    notified?: boolean;
    /** F1 (2026-08-21): true when >=2 participants remain after the
     *  departure — receiving nodes notify their local peers with a
     *  `user-status: left` instead of a synthetic `ended`, so one
     *  person dropping no longer tears down a group call everywhere.
     *  Absent (legacy senders) => treat as call-over. */
    callContinues?: boolean;
    /** Who dropped, when the origin knows. A receiver's `user-status: left`
     *  names them — an anonymous departure is one no client can act on. */
    departedUserId?: string | null;
    /** The origin put the call into its rejoin grace: receivers say so. */
    rejoinGraceMs?: number;
    /** A terminal (`callContinues: false`) departure's reason for the
     *  receivers' `ended` — `rejoin-grace-expired` from the grace timer. */
    reason?: string;
    /** Clients the origin already told directly (sendToClient reaches every
     *  replica); receivers skip them, so nobody hears one drop twice. */
    notifiedClientIds?: string[];
    /** The call's roster as the origin read it. The grace-expiry end is
     *  published just before the origin forgets the call (store included),
     *  so a receiver that reads the store after that finds nobody to tell. */
    participantClientIds?: string[];
}

type UserClientMatchLike = { clientId: string };

/** Review list with the host document first, deduped, strings only. */
function normalizeDocumentIds(raw: unknown, hostDocumentId: string): string[] {
    const out: string[] = [];
    if (hostDocumentId) out.push(hostDocumentId);
    if (Array.isArray(raw)) {
        for (const id of raw) {
            if (typeof id === 'string' && id && !out.includes(id)) out.push(id);
        }
    }
    return out.slice(0, 50);
}

function normalizeTitles(raw: unknown): Record<string, string> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof v === 'string') out[k] = v.slice(0, 200);
    }
    return Object.keys(out).length ? out : null;
}

/** The meta as it goes on the wire: `clients` (connection ids) stays
 *  server-side. */
function publicMeta(meta: DocumentCallMeta): Omit<DocumentCallMeta, 'clients'> {
    const { clients: _clients, ...rest } = meta;
    return rest;
}

export class CallService {
    private static INVITE_TTL_MS = 60_000;
    private static INVITE_SWEEP_INTERVAL_MS = 15_000;
    /** PR-W2.1 (completion) — write-through TTLs in SECONDS for the
     *  cluster-wide CallStateStore mirror. INVITE_TTL_SEC matches the
     *  60s wall-clock invite TTL; ACCEPTED_CALL_TTL_SEC is the 4h
     *  safety-net used for accepted calls (mirrors the Redis-store
     *  internal TTL_SECONDS so accepted calls don't get reaped mid-
     *  conversation). */
    private static INVITE_TTL_SEC = 60;
    private static ACCEPTED_CALL_TTL_SEC = 4 * 60 * 60;
    /** How long a lobby's page-huddle claim waits for its call to register. */
    private static LOBBY_HUDDLE_CLAIM_TTL_SEC = 30;

    messageRouter: CallMessageRouter;
    logger: CallLogger;

    private authorize: (clientId: string, action: CallAction, data: CallInvite) => boolean | Promise<boolean>;
    private canCallHook: NonNullable<CallConfig['canCall']> | null;
    private recordCallActionHook: ((action: CallAction, targetKind: 'targeted' | 'broadcast') => void) | null;
    private persistBindingHook: NonNullable<CallConfig['persistCallBinding']> | null;
    private callEndedHook: NonNullable<CallConfig['onCallEnded']> | null;
    private callStartedHook: NonNullable<CallConfig['onCallStarted']> | null;
    private callMissedHook: NonNullable<CallConfig['onCallMissed']> | null;
    /** Fast local cache of active calls. PR-W2.1: still maintained
     *  per-node so handleDisconnect can find calls this client was in
     *  without a Redis SMEMBERS roundtrip. Authoritative state lives in
     *  the CallStateStore (Redis when wired); peer nodes read THAT.
     *  Local cache is a write-through view: every mutation here also
     *  mirrors to stateStore. */
    private activeCalls = new Map<string, ActiveCallState>();
    /** Calls this process holds (the per-node cache). Cluster-wide truth is the state store. 0.119 */
    activeCallCount(): number { return this.activeCalls.size; }

    /**
     * 0.157.0, public: who is in `lobbyName`'s call right now, the same answer
     * a `status` / `watch` frame gets (`active`, `callId`, distinct
     * `participantUserIds`, `startedAt`, `callerId`, `pageHuddle`). Reads the
     * shared state store when there is one, so the answer is cluster-wide.
     * No authorization: the host decides who may ask.
     */
    async lobbyOccupancy(lobbyName: string): Promise<CallLobbyOccupancy> {
        return this.buildLobbyOccupancy(lobbyName);
    }

    /**
     * 0.157.0, public: the lobbies with a call this node is tracking, each
     * once, sorted. A ring nobody answered whose invite has expired is left
     * out. Calls held only on another node are not listed; pair it with
     * `lobbyOccupancy(lobby)` for the cluster's view of one lobby.
     */
    liveLobbies(): string[] {
        const now = Date.now();
        const out = new Set<string>();
        for (const [id, state] of this.activeCalls) {
            if (!state.lobbyName) continue;
            if (typeof state.inviteExpiresAt === 'number' && now > state.inviteExpiresAt && !this.acceptedCallIds.has(id)) continue;
            out.add(state.lobbyName);
        }
        return [...out].sort();
    }
    private readonly participantWrites = new Map<string, Map<string, Promise<void>>>();
    private clientToCalls = new Map<string, Set<string>>();
    private inviteSweepTimer: ReturnType<typeof setInterval> | null = null;
    /** PR-W2.1 — kept ONLY as a fallback when stateStore is null
     *  (single-node deployments without Redis). When stateStore is
     *  wired, these three are unused — stateStore.markAccepted /
     *  markRecentInvite / registerInvite carry the cluster-wide truth.
     *  Marked private + non-readonly so the existing sweep loop can still
     *  reference them in the fallback path. */
    private activeInvitesByUserId = new Map<string /*userId*/, Set<string /*callId*/>>();
    private acceptedCallIds = new Set<string>();
    private recentInvites = new Map<string, number>();
    private crossNodePubSub: CallCrossNodePubSub | null;
    private crossNodeUnsubscribe: (() => void) | null = null;
    /** W11 — durable cross-cluster store. When wired, mirrors writes
     *  to Redis so peer nodes + restarts can recover state. The local
     *  `activeCalls` Map stays as a per-node cache for fast disconnect
     *  routing — disconnect's first step is "find calls this client
     *  was in", and a local Map lookup is faster than a Redis SMEMBERS. */
    private stateStore: import('./CallStateStore').CallStateStore | null;
    /**
     * W3 — RoomService bridge. When set, `room:*` lobby participant-
     * state / user-status envelopes mirror into the room occupancy
     * tracker without requiring a separate platform-api → gateway HTTP
     * roundtrip. Optional — left null in tests + when the room service
     * isn't mounted. See server.ts wiring for the contract.
     */
    private roomBridge: {
        handleMemberJoined: (slug: string, userId: string, clientId: string, participantId: string, displayName: string) => Promise<void> | void;
        handleMemberLeft: (slug: string, userId: string, clientId: string) => Promise<void> | void;
    } | null = null;
    /**
     * W3 — dedup set of (slug|clientId) pairs already mirrored to
     * RoomService.handleMemberJoined. participant-state envelopes
     * arrive frequently (every name/screen-share change) but the
     * room-membership semantic is "joined once until disconnect/left".
     * This set ensures we call handleMemberJoined exactly once per
     * unique (slug, clientId) pair within a call lifetime.
     */
    private roomMembershipMirrored = new Set<string>();

    /**
     * Live room calls, keyed by slug.
     *
     * A room call has no invite and no accept — you join a PLACE — so none of
     * the signaling-edge bookkeeping above ever runs for it, and
     * `onCallEnded` could never fire: the record of a room call simply never
     * reached the room's conversation. Its lifecycle is membership instead:
     * the first member in starts it, the last member out ends it, which is
     * the same rule the DM path uses on `participantClientIds`.
     *
     * Deleting the entry IS the once-guard, so a duplicate leave cannot
     * announce the same call twice.
     */
    private roomCalls = new Map<string, {
        callId: string;
        lobbyName: string;
        startedAt: number;
        starterId: string;
        starterName?: string;
        /** Everyone who was ever in it, never pruned — a record needs the roster. */
        everParticipated: Set<string>;
        present: Set<string>;
    }>();
    /**
     * PR-W2.4 — sync leadership check + skip-metric hook for the
     * invite-sweep timer.  Both are optional: when omitted the sweeper
     * runs every tick (single-node / pre-PR behaviour).  Wired by
     * server.ts from createSweeperLeader(SWEEPER_SENTINELS.CALL_INVITE)
     * + recordCleanupSkipped('call_invite', ...).
     */
    private sweeperIsLeader: CallSweeperIsLeader | null = null;
    /** F2 — pending end-of-call timers for calls in the rejoin grace
     *  window (disconnect left <=1 participants; teardown deferred so a
     *  refreshing peer can come back). callId → timer. */
    private rejoinGraceTimers = new Map<string, ReturnType<typeof setTimeout>>();
    /** Who the pending grace is waiting for, for `status` (callId → the
     *  dropped person and when the grace runs out). Read only while the
     *  call's timer is pending. */
    private rejoinGraceInfo = new Map<string, { userId: string | null; clientId: string; until: number }>();
    private rejoinGraceMs = 30_000;
    /** After a grace somebody's arrival ended early: when the one it waited for would have been given up (`tellGone`). */
    private goneTimers = new Set<ReturnType<typeof setTimeout>>();
    /** D-9 — calls whose LAST socket dropped while a rejoin grace was
     *  already running (two people's sockets went together: a network
     *  blip, a laptop lid, a gateway restart). Those departed clients stay
     *  on the store's roster so the call's record survives for a rejoin on
     *  any node; the grace timer never counts them and purges them when it
     *  decides. callId → the held clientIds. */
    private graceHeldClients = new Map<string, Set<string>>();
    /** D-9 — a rejoin grace another node started for a call (callId →
     *  when it runs out), so this node's last drop joins it rather than
     *  ending the call at once. */
    private crossNodeGraceUntil = new Map<string, number>();
    /** D-9 — one disconnect at a time per call, so two sockets dropping
     *  together read each other's departure instead of both seeing one
     *  survivor. */
    private disconnectLocks = new Map<string, Promise<void>>();
    /** clientId → userId, captured while the socket is still mapped. Under
     *  attachRealtime the router has already forgotten a closed socket by
     *  the time `onClientDisconnect` runs, so the departure would be
     *  anonymous (`user-status {userId: null}`, no name in `status`). */
    private participantUserIds = new Map<string, string>();
    /** 0.146.0: connections present in each `room:` lobby that has no
     *  registered call (walk-ins), lobby → clientId → userId. */
    private roomLobbyPresence = new Map<string, Map<string, string>>();
    /** See CallConfig.allowUntargetedInvites (default false since 0.146.0). */
    private allowUntargetedInvites = false;
    /** See CallConfig.refuseEmptyTargets (default !allowUntargetedInvites since 0.146.0). */
    private refuseEmptyTargets = true;
    /** See CallConfig.resolveDmGroupMembers. */
    private resolveDmGroupMembers: CallConfig['resolveDmGroupMembers'] | null = null;
    private onSweepSkipped: ((reason: 'not_leader') => void) | null = null;
    private readonly _withSpan: CallWithSpan;
    /** Document calls (2026-09-24) — see CallServiceOptions.metaStore. */
    private metaStore: DocumentCallMetaStore | null;
    private onOfflineInviteHook: CallServiceOptions['onOfflineInvite'] | null;
    private isClientAliveHook: CallServiceOptions['isClientAlive'] | null;
    /** Document calls — `<callId>|<userId>` → timer that turns a
     *  `reconnecting` participant into `left` when the grace runs out. */
    private docLeaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
    /** Calls whose registration has reached the shared store at least once —
     *  after that, "not in the store" means gone. */
    private storeMirrored = new Set<string>();
    /** Roster size last pushed to ringing invitees, per call — so every
     *  participant-state (mic toggles) does not re-push an unchanged roster. */
    private lastRingingPush = new Map<string, number>();
    /** Guards against two overlapping sweep ticks (the tick is async now). */
    private sweepRunning = false;
    /** 0.136.0 (lane L9) — lobbies each local client `watch`es. */
    private lobbyWatchers = new Map<string /*clientId*/, Set<string /*lobby*/>>();
    /** Pending `lobby-occupancy` publish per lobby (debounced). */
    private lobbyPublishTimers = new Map<string, ReturnType<typeof setTimeout>>();
    /** How long `publishLobby` coalesces changes before it sends. */
    static LOBBY_OCCUPANCY_DEBOUNCE_MS = 250;
    /** Fixed service-start deadline; status polling cannot extend recovery. */
    private storedRecoveryUntil: number;

    constructor(opts: CallServiceOptions) {
        if (!opts || !opts.messageRouter) {
            throw new Error('CallService: messageRouter is required');
        }
        if (!opts.logger) {
            throw new Error('CallService: logger is required');
        }
        this.messageRouter = opts.messageRouter;
        this.logger = opts.logger;
        this.crossNodePubSub = opts.crossNodePubSub ?? null;
        this.stateStore = opts.stateStore ?? null;
        this.sweeperIsLeader = opts.sweeperIsLeader ?? null;
        if (typeof opts.rejoinGraceMs === 'number' && opts.rejoinGraceMs >= 0) {
            this.rejoinGraceMs = opts.rejoinGraceMs;
        }
        this.storedRecoveryUntil = Date.now() + this.rejoinGraceMs;
        this.onSweepSkipped = opts.onSweepSkipped ?? null;
        this._withSpan = opts.withSpan ?? _passthroughWithSpan;
        this.metaStore = opts.metaStore ?? null;
        this.onOfflineInviteHook = opts.onOfflineInvite ?? null;
        this.isClientAliveHook = opts.isClientAlive ?? null;

        const config: CallConfig = opts.config ?? {};
        // 0.147.0: fail closed. No authorize hook allowed every call action.
        requireHook('CallService', 'a config.authorize hook', typeof config.authorize === 'function', opts.insecureAllowAll, opts.messageRouter);
        this.authorize = config.authorize ?? (() => true);
        this.canCallHook = config.canCall ?? null;
        this.recordCallActionHook = config.recordCallAction ?? null;
        this.persistBindingHook = config.persistCallBinding ?? null;
        this.callEndedHook = config.onCallEnded ?? null;
        this.callStartedHook = config.onCallStarted ?? null;
        this.callMissedHook = config.onCallMissed ?? null;
        this.allowUntargetedInvites = config.allowUntargetedInvites === true;
        this.refuseEmptyTargets = config.refuseEmptyTargets ?? !this.allowUntargetedInvites;
        this.resolveDmGroupMembers = config.resolveDmGroupMembers ?? null;

        this.inviteSweepTimer = setInterval(() => {
            // PR-W2.4 — leader gate.  When ownership is enabled and a
            // peer node owns the `__leader:call-sweep` sentinel, that
            // peer is responsible for this tick; we skip + bump the
            // skip counter.  When the hook is unwired or returns true,
            // the original tick body runs unchanged.
            if (this.sweeperIsLeader && !this.sweeperIsLeader()) {
                if (this.onSweepSkipped) {
                    try { this.onSweepSkipped('not_leader'); }
                    catch (_e) { /* metric hook must not crash the tick */ }
                }
                return;
            }
            void this.runInviteSweep();
        }, CallService.INVITE_SWEEP_INTERVAL_MS);
        if (typeof (this.inviteSweepTimer as any).unref === 'function') {
            (this.inviteSweepTimer as any).unref();
        }

        // Subscribe to cross-node disconnect events. When a peer node
        // detects a client drop, it publishes departed. We check our
        // OWN activeCalls for participants of that call — if we have
        // local clients in it, fire synthetic 'ended' to them.
        if (this.crossNodePubSub) {
            this.crossNodeUnsubscribe = this.crossNodePubSub.subscribe(
                CROSS_NODE_DEPARTED_TOPIC,
                (payload: string) => {
                    try {
                        const evt = JSON.parse(payload) as CrossNodeDepartedPayload;
                        this.noteCrossNodeGrace(evt);
                        void this.handleCrossNodeDeparted(evt);
                    } catch (e: any) {
                        this.logger.warn(`[CallService] malformed cross-node departed payload: ${e?.message ?? e}`);
                    }
                },
            );
        }
    }

    /**
     * Fan-out logic for a cross-node departure. Mirrors handleDisconnect
     * but ONLY notifies our local participants — the originating node
     * already cleaned its own bookkeeping. Idempotent: if we have no
     * affected local participants, the loop is a no-op.
     *
     * PR-W2.1 (completion) — the previous implementation only consulted
     * `evt.callId` (a single callId carried in the payload). That works
     * when the origin node's local `clientToCalls` Map was correctly
     * populated, but the *whole reason* this RPC exists is to handle the
     * case where the origin lost state (cold restart, crash, peer never
     * registered the client). The fix: also probe the cluster-wide
     * reverse-index via `stateStore.getCallsForClient(departedClientId)`
     * and union the result with `evt.callId`, so we notify peers of
     * every call this client was in across the entire cluster — not just
     * the one the origin happened to remember.
     */
    private async handleCrossNodeDeparted(evt: CrossNodeDepartedPayload): Promise<void> {
        // 1) Collect every callId this departed client might be in.
        //    Start with the payload's callId (origin node's local Map),
        //    then union with cluster-wide reverse-index (covers cold-
        //    restart on the origin + multi-call sessions).
        const candidateCallIds = new Set<string>();
        if (evt.callId) candidateCallIds.add(evt.callId);
        if (this.stateStore && typeof this.stateStore.getCallsForClient === 'function') {
            try {
                const cluster = await this.stateStore.getCallsForClient(evt.departedClientId);
                for (const id of cluster) candidateCallIds.add(id);
            } catch (e: any) {
                this.logger.warn(
                    `[CallService] cross-node getCallsForClient lookup failed for ${evt.departedClientId}: ${e?.message ?? e}`,
                );
            }
        } else if (this.stateStore && typeof this.stateStore.getCallIdsByClient === 'function') {
            // Older stub fallback: try the participant-grain reverse-index.
            try {
                const cluster = await this.stateStore.getCallIdsByClient(evt.departedClientId);
                for (const id of cluster) candidateCallIds.add(id);
            } catch { /* best-effort */ }
        }

        // Always include any local-cache calls keyed to this departed
        // client too — covers the single-node fallback path where there's
        // no stateStore.
        const localFromMap = this.clientToCalls.get(evt.departedClientId);
        if (localFromMap) {
            for (const id of localFromMap) candidateCallIds.add(id);
        }

        if (candidateCallIds.size === 0) return;

        // 2) For each candidate callId, fan out to LOCAL live peers only.
        //    No early-exit on a single call being empty — keep iterating
        //    so a multi-call disconnect (rare but real: same tab in two
        //    lobbies) doesn't drop the second.
        let totalNotified = 0;
        for (const callId of candidateCallIds) {
            const known = this.activeCalls.get(callId);
            if (known) this.publishCallLobbies(known);
            if (evt.lobbyName) this.publishLobby(evt.lobbyName);
            await this.notifyLocalPeersOfDeparture(callId, evt.departedClientId, evt.callerId, evt.lobbyName, evt.callContinues === true, evt.notified === true, evt)
                .then((n) => { totalNotified += n; })
                .catch((e: any) => this.logger.warn(
                    `[CallService] cross-node notify loop failed for ${callId}: ${e?.message ?? e}`,
                ));
        }
        this.logger.info(
            `[CallService] cross-node departure of ${evt.departedClientId} (origin hint=${evt.callId ?? '-'}) — covered ${candidateCallIds.size} call(s); notified ${totalNotified} local peer(s) total`,
        );
    }

    /**
     * Inner per-call fan-out used by {@link handleCrossNodeDeparted}.
     * Resolves the call's participants from stateStore + local cache,
     * filters to local-live clientIds, sends synthetic `ended`, and
     * cleans local state. Returns the count of notified peers.
     */
    private async notifyLocalPeersOfDeparture(
        callId: string,
        departedClientId: string,
        fallbackCallerId: string,
        fallbackLobbyName: string,
        callContinues = false,
        alreadyNotified = false,
        evt: Pick<CrossNodeDepartedPayload, 'departedUserId' | 'rejoinGraceMs' | 'reason' | 'notifiedClientIds' | 'participantClientIds'> = {},
    ): Promise<number> {
        if (alreadyNotified) {
            // Document call: the origin replica told everyone cluster-wide.
            // Only keep this node's cache in step.
            const local = this.activeCalls.get(callId);
            if (callContinues) {
                if (local && departedClientId) local.participantClientIds.delete(departedClientId);
                const cs = departedClientId ? this.clientToCalls.get(departedClientId) : undefined;
                if (cs) {
                    cs.delete(callId);
                    if (cs.size === 0) this.clientToCalls.delete(departedClientId);
                }
            } else if (local) {
                this.forgetCall(callId);
            }
            return 0;
        }
        let participantClientIds: string[] = [];
        let callerId = fallbackCallerId;
        let lobbyName = fallbackLobbyName;

        if (this.stateStore) {
            try {
                const view = await this.stateStore.getCall(callId);
                if (view) {
                    participantClientIds = view.participantClientIds.slice();
                    callerId = view.callerId || callerId;
                    lobbyName = view.lobbyName || lobbyName;
                }
            } catch (e: any) {
                this.logger.warn(
                    `[CallService] cross-node getCall lookup failed for ${callId}: ${e?.message ?? e}`,
                );
            }
        }

        for (const cid of evt.participantClientIds ?? []) {
            if (!participantClientIds.includes(cid)) participantClientIds.push(cid);
        }
        const localState = this.activeCalls.get(callId);
        if (localState) {
            for (const cid of localState.participantClientIds) {
                if (!participantClientIds.includes(cid)) participantClientIds.push(cid);
            }
            callerId = localState.callerId || callerId;
            lobbyName = localState.lobbyName || lobbyName;
        }

        if (participantClientIds.length === 0) return 0;

        const isLive = typeof this.messageRouter.isClientLive === 'function'
            ? this.messageRouter.isClientLive.bind(this.messageRouter)
            : null;
        const localPeers: string[] = [];
        const told = new Set(evt.notifiedClientIds ?? []);
        for (const cid of participantClientIds) {
            if (cid === departedClientId) continue;
            // The origin already told this one (possibly this very node,
            // hearing its own publish).
            if (told.has(cid)) continue;
            if (isLive) {
                const live = await Promise.resolve(isLive(cid));
                if (live === true) localPeers.push(cid);
            } else {
                if (localState?.participantClientIds.has(cid)) localPeers.push(cid);
            }
        }

        if (localPeers.length === 0) {
            // F1 — a continuing call must NOT be torn down just because
            // this node happens to host no other participants.
            if (localState && !callContinues) this.forgetCall(callId);
            if (localState && callContinues) localState.participantClientIds.delete(departedClientId);
            return 0;
        }

        const envelope: CallEvent = callContinues
            ? {
                type: 'call',
                action: 'user-status',
                data: {
                    callId,
                    callerId,
                    lobbyName,
                    status: 'left',
                    userId: evt.departedUserId ?? null,
                    reason: evt.reason ?? 'peer-disconnected',
                    ...(evt.rejoinGraceMs ? { rejoinGraceMs: evt.rejoinGraceMs } : {}),
                },
                timestamp: new Date().toISOString(),
            }
            : {
                type: 'call',
                action: 'ended',
                data: {
                    callId,
                    callerId,
                    lobbyName,
                    reason: evt.reason ?? 'peer-disconnected',
                },
                timestamp: new Date().toISOString(),
            };
        for (const peerClientId of localPeers) {
            try {
                await Promise.resolve(this.messageRouter.sendToClient(peerClientId, envelope));
            } catch (e: any) {
                this.logger.warn(
                    `[CallService] cross-node notify failed for peer ${peerClientId} of call ${callId}: ${e?.message ?? e}`,
                );
            }
        }
        if (callContinues) {
            if (localState) localState.participantClientIds.delete(departedClientId);
        } else {
            this.forgetCall(callId);
        }
        return localPeers.length;
    }

    /** Stop the cross-node subscription. Called on service shutdown. */
    async dispose(): Promise<void> {
        for (const t of this.lobbyPublishTimers.values()) clearTimeout(t);
        this.lobbyPublishTimers.clear();
        this.lobbyWatchers.clear();
        for (const t of this.rejoinGraceTimers.values()) clearTimeout(t);
        this.rejoinGraceTimers.clear();
        this.rejoinGraceInfo.clear();
        for (const t of this.goneTimers) clearTimeout(t);
        this.goneTimers.clear();
        for (const t of this.docLeaveTimers.values()) clearTimeout(t);
        this.docLeaveTimers.clear();
        if (this.crossNodeUnsubscribe) {
            try { this.crossNodeUnsubscribe(); } catch { /* ignore */ }
            this.crossNodeUnsubscribe = null;
        }
        if (this.inviteSweepTimer) {
            try { clearInterval(this.inviteSweepTimer); } catch { /* ignore */ }
            this.inviteSweepTimer = null;
        }
    }

    /** Alias for {@link dispose}. The server's shutdown loop invokes
     *  `service.shutdown` on every registered service; without this
     *  alias the cross-node subscription leaked across hot reloads. */
    async shutdown(): Promise<void> {
        return this.dispose();
    }

    /**
     * W3 — wire the RoomService bridge. Called once at boot (after both
     * services are constructed). Permits invite-less registration of
     * room membership when a participant-state / user-status envelope
     * arrives for a `room:*` lobby. Without this bridge, room occupancy
     * would have to flow through platform-api → gateway HTTP, which is
     * the long-term design but adds a service hop W3 doesn't need yet.
     *
     * Idempotent: re-calling replaces the bridge (useful for hot
     * reload + test reuse).
     */
    setRoomBridge(bridge: {
        handleMemberJoined: (slug: string, userId: string, clientId: string, participantId: string, displayName: string) => Promise<void> | void;
        handleMemberLeft: (slug: string, userId: string, clientId: string) => Promise<void> | void;
    } | null): void {
        this.roomBridge = bridge;
    }

    /**
     * Track a client's participation in a call. Idempotent — repeated
     * registrations are safe. State entry is created lazily on first
     * touch (typically `invite`) so we don't allocate for envelopes that
     * never identify a callId.
     *
     * PR-W2.1 (completion) — write-through cache. Every local Map write
     * here mirrors to the cluster-wide CallStateStore so peer nodes' WS
     * disconnect path can find this call via `getCallsForClient`. The
     * mirror is fire-and-forget: a Redis hiccup must not block invite
     * routing, and the local Maps are the source of truth FOR THIS NODE
     * (peer nodes consult the store for cross-node visibility). The
     * write-through TTL matches the call lifetime — 60s for an open
     * invite, refreshed to 4h once accepted.
     */
    private registerParticipant(callId: string, clientId: string, callerId: string, lobbyName: string, targetUserIds: string[], mirror = true, channel?: string): void | Promise<void> {
        // F2 — a (re)registration during the rejoin grace window saves
        // the call: cancel the deferred teardown.
        // D-9: after a joint drop (nobody left) one person back is not a
        // call yet; the grace keeps running until a second one returns.
        const pendingEnd = this.rejoinGraceTimers.get(callId);
        const priorSize = this.activeCalls.get(callId)?.participantClientIds.size ?? 0;
        const jointDrop = this.graceHeldClients.has(callId);
        if (pendingEnd && (!jointDrop || priorSize + 1 >= 2)) {
            clearTimeout(pendingEnd);
            this.rejoinGraceTimers.delete(callId);
            const awaited = this.rejoinGraceInfo.get(callId);
            this.rejoinGraceInfo.delete(callId);
            this.purgeGraceHeld(callId);
            if (awaited) {
                // It may be somebody else who came in: then the one waited for still has until the end of their grace.
                const timer = setTimeout(() => { this.goneTimers.delete(timer); void this.tellGone(callId, awaited); }, Math.max(0, awaited.until - Date.now()));
                if (typeof (timer as any).unref === 'function') (timer as any).unref();
                this.goneTimers.add(timer);
            }
            this.logger.info(`[CallService] rejoin within grace — cancelled deferred end for ${callId}`);
        }
        let state = this.activeCalls.get(callId);
        if (!state) {
            state = { callerId, lobbyName, targetUserIds, participantClientIds: new Set(), createdAt: Date.now() };
            this.activeCalls.set(callId, state);
        }
        state.participantClientIds.add(clientId);
        // Who is here now drains as people leave; who was ever here is what a
        // record of the call is made of.
        (state.everParticipated ??= new Set()).add(clientId);
        let calls = this.clientToCalls.get(clientId);
        if (!calls) {
            calls = new Set();
            this.clientToCalls.set(clientId, calls);
        }
        calls.add(callId);
        this.publishLobby(lobbyName);
        // A peer must see this durable seat before its next signaling
        // transition. Call-event callers await the write; local-only paths
        // still register synchronously when no shared store is configured.
        if (this.stateStore && mirror) {
            const writes = this.participantWrites.get(callId) ?? new Map<string, Promise<void>>();
            this.participantWrites.set(callId, writes);
            const prior = writes.get(clientId) ?? Promise.resolve();
            const write = prior.then(async () => {
                await this.stateStore!.registerParticipant(callId, clientId, callerId, lobbyName, targetUserIds, channel);
                this.storeMirrored.add(callId);
                if (typeof this.stateStore!.addClientToCall === 'function') {
                    const ttl = this.acceptedCallIds.has(callId) ? CallService.ACCEPTED_CALL_TTL_SEC : CallService.INVITE_TTL_SEC;
                    await this.stateStore!.addClientToCall(clientId, callId, ttl);
                }
            });
            writes.set(clientId, write);
            void write.catch((e: any) => this.logger.warn(`[CallService] stateStore.register failed for ${callId}/${clientId}: ${e?.message ?? e}`));
            void write.finally(() => {
                if (writes.get(clientId) === write) writes.delete(clientId);
                if (writes.size === 0) this.participantWrites.delete(callId);
            }).catch(() => undefined);
            // PR-W2.1 (completion) — also mirror via the explicit
            // addClientToCall API so peer nodes can query
            // getCallsForClient on disconnect without first needing to
            // know the callId. registerParticipant above already covers
            // the same key (`client:calls:<clientId>`) but exposing this
            // path keeps the write-through invariant explicit and
            // testable, AND covers in-memory stub implementations that
            // don't mirror clientToCalls inside registerParticipant.
            return write;
        }
    }

    private async waitForParticipantWrites(callId: string): Promise<void> {
        const writes = this.participantWrites.get(callId);
        if (writes) await Promise.all([...writes.values()]);
    }

    /** Forget a call entirely — used on terminal `ended`/`declined`.
     *  PR-W2.1 (completion) — also clears the cluster-wide reverse-
     *  index via `removeClientFromCall` per participant. The
     *  stateStore.forgetCall path already handles this internally for
     *  participants in the call's HASH+SET, but going through the
     *  explicit API ensures in-memory stub implementations that don't
     *  share that internal state still get cleaned. */
    /**
     * Fire `onCallEnded` exactly once for a call that is over.
     *
     * There are TWO terminal paths and they do not share teardown: a
     * `ended`/`declined`/`cancelled` verb drops the last participant and
     * deletes the call inline, while `forgetCall` handles the sweeper, the
     * `forget` verb and cross-node departure. A hook wired to only one of
     * them misses whichever way this particular call happened to end, so both
     * call this.
     *
     * `acceptedCallIds` is both the gate and the once-guard: an invite nobody
     * accepted is a MISSED call rather than a call, and consuming the entry
     * here means a second terminal event for the same call finds nothing to
     * announce.
     */
    private _announceCallEnded(
        callId: string,
        state: ActiveCallState,
        missedReason: 'cancelled' | 'declined' | 'no-answer' = 'cancelled',
        endedAtHint?: number,
    ): void {
        const endedAt = typeof endedAtHint === 'number' ? endedAtHint : Date.now();
        // The call's clock starts when someone picks up; the ring before that
        // is not time anyone spent in the call. The invite time is the
        // fallback for a call restored without its accept.
        const startedAt = typeof state.acceptedAt === 'number'
            ? state.acceptedAt
            : typeof state.invitedAt === 'number' ? state.invitedAt : undefined;
        const ended = {
            callId,
            lobbyName: state.lobbyName,
            callerId: state.callerId,
            callerName: state.originalCallerName,
            startedAt,
            endedAt,
            // Absent rather than zero when we never knew when it began — a
            // transcript reading "0s" looks like a bug, because it is one.
            durationMs: startedAt !== undefined ? Math.max(0, endedAt - startedAt) : undefined,
            // The full roster. Reporting whoever happened to leave last
            // would name one person out of however many were in the call.
            participantClientIds: Array.from(
                state.everParticipated ?? state.participantClientIds,
            ),
        };
        const store = this.stateStore;

        if (this.acceptedCallIds.has(callId) && !store?.takeAccepted) {
            // Accepted on this node: announce now, synchronously — teardown
            // must not wait on a store. The cluster marker is taken too, so
            // a peer that sees the same call go cannot announce it twice.
            this.acceptedCallIds.delete(callId);
            this._emitCallEnded(ended);
            return;
        }
        const locallyAccepted = this.acceptedCallIds.delete(callId);

        // Not accepted HERE. Either it was accepted on a peer node (a
        // two-node DM: the accept lands on the accepter's node, the caller's
        // hang-up on the caller's) — then the cluster marker says so and
        // whoever takes it announces the end — or nobody ever picked up, and
        // it is a missed call. `callHasAcceptedParticipant` covers a store
        // without the marker.
        const participantsNow = state.participantClientIds.size;
        // Connections THIS node registered. One in the store that is not
        // among them was registered by a peer — somebody answered there.
        const localKnown = new Set<string>([...(state.everParticipated ?? []), ...state.participantClientIds]);
        const missed = typeof state.invitedAt === 'number'
            ? {
                callId,
                lobbyName: state.lobbyName,
                callerId: state.callerId,
                callerName: state.originalCallerName,
                invitedAt: state.invitedAt,
                endedAt,
                reason: state.declined ? 'declined' as const : missedReason,
                targetUserIds: Array.from(state.rungUserIds ?? state.originalTargetUserIds ?? state.targetUserIds ?? [])
                    .filter((id) => id !== state.callerId),
                ...(state.inviteChannel ? { channel: state.inviteChannel } : {}),
            }
            : null;
        void (async () => {
            if (store && typeof store.takeAccepted === 'function') {
                if (await store.takeAccepted(callId)) {
                    this._emitCallEnded(ended);
                    return;
                }
            }
            let peerRegistered = false;
            if (store) {
                try {
                    const view = await store.getCall(callId);
                    peerRegistered = !!view?.participantClientIds.some((cid) => !localKnown.has(cid));
                } catch { /* the local view stands */ }
            }
            if (locallyAccepted || participantsNow > 1 || peerRegistered) return; // already announced or answered elsewhere
            if (missed && this.callMissedHook) {
                await Promise.resolve(this.callMissedHook(missed));
            }
        })().catch((e: any) => this.logger.warn(`[CallService] call-ended/missed hook failed for ${callId}: ${e?.message ?? e}`));
    }

    /**
     * Hand a finished call to the consumer. Never awaited: teardown is
     * synchronous and must not wait on whatever the consumer does with this.
     * A broken recorder cannot break a hang-up.
     */
    private _emitCallStarted(summary: {
        callId: string;
        lobbyName: string;
        callerId: string;
        callerName?: string;
        startedAt: number;
        participantClientIds: string[];
    }): void {
        if (!this.callStartedHook) return;
        try {
            void Promise.resolve(this.callStartedHook(summary)).catch((e: any) =>
                this.logger.warn(
                    `[CallService] onCallStarted failed for ${summary.callId}: ${e?.message ?? e}`,
                ),
            );
        } catch (e: any) {
            this.logger.warn(
                `[CallService] onCallStarted threw for ${summary.callId}: ${e?.message ?? e}`,
            );
        }
    }

    private _emitCallEnded(summary: {
        callId: string;
        lobbyName: string;
        callerId: string;
        callerName?: string;
        startedAt?: number;
        endedAt: number;
        durationMs?: number;
        participantClientIds: string[];
    }): void {
        if (!this.callEndedHook) return;
        try {
            void Promise.resolve(this.callEndedHook(summary)).catch((e: any) =>
                this.logger.warn(
                    `[CallService] onCallEnded failed for ${summary.callId}: ${e?.message ?? e}`,
                ),
            );
        } catch (e: any) {
            this.logger.warn(
                `[CallService] onCallEnded threw for ${summary.callId}: ${e?.message ?? e}`,
            );
        }
    }

    private forgetCall(
        callId: string,
        missedReason: 'cancelled' | 'declined' | 'no-answer' = 'cancelled',
        endedAt?: number,
    ): void {
        const state = this.activeCalls.get(callId);
        if (!state) return;
        const departedParticipants = Array.from(state.participantClientIds);
        this.publishCallLobbies(state);

        this._announceCallEnded(callId, state, missedReason, endedAt);
        for (const cid of departedParticipants) {
            const calls = this.clientToCalls.get(cid);
            if (calls) {
                calls.delete(callId);
                if (calls.size === 0) this.clientToCalls.delete(cid);
            }
        }
        this.activeCalls.delete(callId);
        this.acceptedCallIds.delete(callId);
        this.storeMirrored.delete(callId);
        this.lastRingingPush.delete(callId);
        // J2 — also drop any pending grace for a call we are forgetting
        // outright, so a late timer can't resurrect a terminal decision.
        const pendingGrace = this.rejoinGraceTimers.get(callId);
        if (pendingGrace) {
            clearTimeout(pendingGrace);
            this.rejoinGraceTimers.delete(callId);
        }
        this.rejoinGraceInfo.delete(callId);
        this.purgeGraceHeld(callId);
        this.crossNodeGraceUntil.delete(callId);
        this.clearInviteRegistryForCall(callId);
        void this.clearInviteRegistryForCallStore(callId);
        if (this.metaStore) {
            void this.metaStore.delete(callId).catch(() => { /* best-effort */ });
        }
        for (const key of Array.from(this.docLeaveTimers.keys())) {
            if (key.startsWith(`${callId}|`)) this.clearDocLeaveTimerKey(key);
        }
        // J2 — evict from the F2/F3 discovery indexes. They were
        // append-only with a 4h TTL: readers liveness-filter, so this
        // was not supposed to leak, but leaving forgotten calls in the
        // lobby index widened every window where a filter said "keep".
        if (this.stateStore) {
            if (typeof this.stateStore.forgetLobbyCall === 'function' && state.lobbyName) {
                void this.stateStore.forgetLobbyCall(state.lobbyName, callId)
                    .catch(() => { /* index hygiene is best-effort */ });
            }
            if (typeof this.stateStore.forgetUserCall === 'function') {
                const users = new Set<string>([
                    ...(state.originalTargetUserIds ?? state.targetUserIds ?? []),
                    ...(state.callerId ? [state.callerId] : []),
                ]);
                for (const uid of users) {
                    if (!uid) continue;
                    void this.stateStore.forgetUserCall(uid, callId)
                        .catch(() => { /* best-effort */ });
                }
            }
        }
        // W11 — mirror to durable store.
        if (this.stateStore) {
            void this.stateStore.forgetCall(callId)
                .catch((e: any) => this.logger.warn(`[CallService] stateStore.forgetCall failed for ${callId}: ${e?.message ?? e}`));
            if (typeof this.stateStore.removeClientFromCall === 'function') {
                for (const cid of departedParticipants) {
                    void this.stateStore.removeClientFromCall(cid, callId)
                        .catch((e: any) => this.logger.warn(`[CallService] stateStore.removeClientFromCall failed for ${cid}/${callId}: ${e?.message ?? e}`));
                }
            }
        }
    }

    /** UX audit 2026-08-24 — reap a call that exists only in the durable
     *  store (local cache cold) and whose every registered participant is
     *  provably dead. Mirrors the index-hygiene part of forgetCall for
     *  the store-only case: lobby index, per-user resume index, invite
     *  registry, and the call hash itself. */
    private async reapDeadStoredCall(
        callId: string,
        lobbyName: string,
        view: import('./CallStateStore').ActiveCallStateView,
    ): Promise<void> {
        if (!this.stateStore) return;
        // Status and participant-state handlers can run concurrently. A dead
        // roster read must not delete a newer registration.
        if (typeof this.stateStore.forgetCallIfUnchanged === 'function') {
            if (!(await this.stateStore.forgetCallIfUnchanged(callId, view))) return;
        }
        this.logger.info(`[CallService] status query reaped dead stored call ${callId} in lobby ${lobbyName}`);
        if (typeof this.stateStore.forgetLobbyCall === 'function') {
            try { await this.stateStore.forgetLobbyCall(lobbyName, callId); } catch { /* best-effort */ }
        }
        if (typeof this.stateStore.forgetUserCall === 'function') {
            const users = new Set<string>([
                ...(view.targetUserIds ?? []),
                ...(view.callerId ? [view.callerId] : []),
            ]);
            for (const uid of users) {
                if (!uid) continue;
                try { await this.stateStore.forgetUserCall(uid, callId); } catch { /* best-effort */ }
            }
        }
        if (typeof this.stateStore.clearInviteForUser === 'function') {
            for (const uid of view.targetUserIds ?? []) {
                if (!uid) continue;
                try { await this.stateStore.clearInviteForUser(uid, callId); } catch { /* best-effort */ }
            }
        }
        if (typeof this.stateStore.forgetCallIfUnchanged !== 'function') {
            try { await this.stateStore.forgetCall(callId); } catch { /* best-effort */ }
        }
        this.acceptedCallIds.delete(callId);
    }

    /**
     * UX audit 2026-08-24 — `forget` verb: durable per-user dismissal.
     * The sender says "stop offering me callId"; we remove THEIR resume
     * index + invite-registry entries so the ResumeCallDialog cannot
     * resurrect for this user in any future session. Other participants'
     * indexes are untouched — a call the peer is still happily in keeps
     * offering THEM resume. Acked to the sender with a `forgotten`
     * envelope so clients (and e2e) can await completion.
     */
    private async handleForgetRequest(clientId: string, payload: CallInvite): Promise<void> {
        const callId = typeof payload.callId === 'string' ? payload.callId : '';
        if (!callId) {
            this.sendError(clientId, 'callId is required on forget');
            return;
        }
        let userId = '';
        if (typeof this.messageRouter.getUserIdForClient === 'function') {
            try {
                userId = (await Promise.resolve(this.messageRouter.getUserIdForClient(clientId))) ?? '';
            } catch { /* best-effort */ }
        }
        // Fall back to the payload's callerId when the router can't
        // resolve identity (SKIP_AUTH dev setups) — worst case a client
        // clears its OWN claimed identity's index, which is exactly the
        // dismissal semantic anyway.
        if (!userId && typeof payload.callerId === 'string') userId = payload.callerId;

        if (userId && this.stateStore) {
            if (typeof this.stateStore.forgetUserCall === 'function') {
                try { await this.stateStore.forgetUserCall(userId, callId); } catch (e: any) {
                    this.logger.warn(`[CallService] forgetUserCall failed for ${userId}/${callId}: ${e?.message ?? e}`);
                }
            }
            if (typeof this.stateStore.clearInviteForUser === 'function') {
                try { await this.stateStore.clearInviteForUser(userId, callId); } catch { /* best-effort */ }
            }
        }
        // Local invite-replay registry for this user too.
        if (userId) {
            const localSet = this.activeInvitesByUserId.get(userId);
            if (localSet) {
                localSet.delete(callId);
                if (localSet.size === 0) this.activeInvitesByUserId.delete(userId);
            }
        }
        this.logger.info(`[CallService] forget: cleared resume/invite indexes of call ${callId} for user ${userId || '<unknown>'}`);
        const envelope: CallEvent = {
            type: 'call',
            action: 'forgotten',
            data: { callId, forgotten: true } as CallInvite,
            timestamp: new Date().toISOString(),
        };
        try {
            await Promise.resolve(this.messageRouter.sendToClient(clientId, envelope));
        } catch { /* ack is best-effort */ }
    }

    private clearInviteRegistryForCall(callId: string): void {
        // Local fallback path — still maintained for the no-stateStore
        // case. When stateStore is wired, the cluster-wide clear happens
        // via clearInviteForUser per target (see clearInviteRegistryForCallStore).
        for (const [userId, callIds] of this.activeInvitesByUserId) {
            if (callIds.delete(callId) && callIds.size === 0) {
                this.activeInvitesByUserId.delete(userId);
            }
        }
    }

    /** PR-W2.1 — cluster-wide clear of the per-user invite registry.
     *  We don't keep a reverse callId→userIds index in Redis (would
     *  triple the writes); instead we use the call's targetUserIds
     *  captured at invite time, which is what the registry was indexed
     *  by in the first place. Best-effort. */
    private async clearInviteRegistryForCallStore(callId: string): Promise<void> {
        if (!this.stateStore || typeof this.stateStore.clearInviteForUser !== 'function') return;
        const state = this.activeCalls.get(callId);
        const targets = state?.originalTargetUserIds ?? state?.targetUserIds ?? [];
        for (const userId of targets) {
            try { await this.stateStore.clearInviteForUser(userId, callId); } catch { /* */ }
        }
    }

    /** PR-W2.1 — local fallback for the recent-invite dedup window.
     *  Mirrors the original Map-based behaviour for when stateStore is
     *  null. Returns true if this is the first invite seen for callId in
     *  the window, false on duplicate. */
    /** `key` is an inviteDedupKey() — (callId, audience), never a bare
     *  callId. See the call site for why the audience is part of it. */
    private checkRecentInviteLocal(key: string): boolean {
        const now = Date.now();
        const lastSeen = this.recentInvites.get(key);
        if (lastSeen && (now - lastSeen) < INVITE_DEDUP_WINDOW_MS) return false;
        this.recentInvites.set(key, now);
        // Cheap pruning: when over the bound, drop the expired entries.
        if (this.recentInvites.size > INVITE_DEDUP_MAX_ENTRIES) {
            const cutoff = now - INVITE_DEDUP_WINDOW_MS;
            for (const [k, ts] of this.recentInvites) {
                if (ts < cutoff) this.recentInvites.delete(k);
            }
        }
        return true;
    }

    async replayActiveInvitesForUser(clientId: string, userId: string): Promise<void> {
        // PR-W2.1 — pull the candidate callIds from stateStore when
        // wired (cluster-wide truth), otherwise from the local Map.
        let callIds: string[] = [];
        if (this.stateStore && typeof this.stateStore.getActiveInvitesForUser === 'function') {
            try {
                callIds = await this.stateStore.getActiveInvitesForUser(userId);
            } catch (e: any) {
                this.logger.warn(`[CallService] getActiveInvitesForUser failed for ${userId}: ${e?.message ?? e}`);
            }
        }
        if (callIds.length === 0) {
            const local = this.activeInvitesByUserId.get(userId);
            if (local && local.size > 0) callIds = Array.from(local);
        }
        if (callIds.length === 0) return;
        const now = Date.now();
        let replayed = 0;
        for (const callId of callIds) {
            // Prefer local cache for the full ActiveCallState (carries the
            // original lobby name + callerName fields). Fall back to
            // stateStore when local cache is cold (peer-owned invite).
            let state: ActiveCallState | null = this.activeCalls.get(callId) ?? null;
            if (!state && this.stateStore) {
                try {
                    const view = await this.stateStore.getCall(callId);
                    if (view) {
                        state = {
                            callerId: view.callerId,
                            lobbyName: view.lobbyName,
                            targetUserIds: view.targetUserIds,
                            participantClientIds: new Set(view.participantClientIds),
                            invitedAt: view.invitedAt ?? undefined,
                            originalCallerName: view.callerName ?? undefined,
                            originalLobbyName: view.lobbyName,
                            originalTargetUserIds: view.targetUserIds,
                        };
                    }
                } catch { /* */ }
            }
            if (!state) {
                // Stale user-index reference; drop it.
                const localSet = this.activeInvitesByUserId.get(userId);
                if (localSet) localSet.delete(callId);
                if (this.stateStore && typeof this.stateStore.clearInviteForUser === 'function') {
                    try { await this.stateStore.clearInviteForUser(userId, callId); } catch { /* */ }
                }
                continue;
            }
            const docMeta = await this.getDocumentMeta(callId);
            if (docMeta) {
                // Document call: replay only a ring that is still live FOR
                // THIS USER, and never end the call over it.
                const inv = docMeta.invites[userId];
                if (!inv || inv.state !== 'ringing' || now - inv.at > CallService.INVITE_TTL_MS) {
                    this.dropInviteForUser(userId, callId);
                    continue;
                }
                const docData: CallInvite = {
                    callId,
                    callerId: inv.by || docMeta.hostUserId,
                    lobbyName: docMeta.documentId,
                    targetUserIds: [userId],
                    kind: 'document-review',
                    documentId: docMeta.documentId,
                    title: docMeta.title,
                    documentIds: docMeta.documentIds,
                    media: docMeta.media,
                    participantCount: Object.values(docMeta.invites).filter((i) => i.state === 'accepted').length + 1,
                    replayed: true,
                    originalTimestamp: new Date(inv.at).toISOString(),
                    invitedAt: inv.at,
                    expiresInMs: Math.max(0, CallService.INVITE_TTL_MS - (now - inv.at)),
                };
                if (docMeta.documentTitles) docData.documentTitles = docMeta.documentTitles;
                if (state.originalCallerName) docData.callerName = state.originalCallerName;
                try {
                    await Promise.resolve(this.messageRouter.sendToClient(clientId, {
                        type: 'call', action: 'invite', data: docData, timestamp: new Date().toISOString(),
                    }));
                    replayed += 1;
                } catch { /* best-effort */ }
                continue;
            }
            if (typeof state.inviteExpiresAt === 'number' && now > state.inviteExpiresAt) {
                // An answered call is not ended by a late ring expiring —
                // only this user's stale replay entry goes.
                if (await this.callHasAcceptedParticipant(callId, state)) {
                    this.dropInviteForUser(userId, callId);
                    continue;
                }
                // Fully forget — covers all participants' indexes + the
                // call entry + acceptedCallIds + stateStore mirror.
                this.forgetCall(callId);
                continue;
            }
            const data: CallInvite = {
                callId,
                callerId: state.callerId,
                lobbyName: state.originalLobbyName ?? state.lobbyName,
                targetUserIds: state.originalTargetUserIds ?? state.targetUserIds,
                replayed: true,
                originalTimestamp:
                    typeof state.invitedAt === 'number' ? new Date(state.invitedAt).toISOString() : undefined,
            };
            if (state.originalCallerName) {
                data.callerName = state.originalCallerName;
            }
            if (state.originalTitle) data.title = state.originalTitle;
            const envelope: CallEvent = {
                type: 'call',
                action: 'invite',
                data,
                timestamp: new Date().toISOString(),
            };
            try {
                await Promise.resolve(this.messageRouter.sendToClient(clientId, envelope));
                replayed += 1;
            } catch (e: any) {
                this.logger.warn(
                    `[CallService] replay invite send failed for clientId=${clientId} callId=${callId}: ${e?.message ?? e}`,
                );
            }
        }
        const remainLocal = this.activeInvitesByUserId.get(userId);
        if (remainLocal && remainLocal.size === 0) this.activeInvitesByUserId.delete(userId);
        this.logger.info(`[CallService] replayed ${replayed} invites to clientId=${clientId} userId=${userId}`);
    }

    /**
     * F3 (2026-08-21) — answer a `status` query: "is there an active call
     * in this lobby?" Reply goes to the sender only, as an `active-call`
     * envelope. Resolution order: local activeCalls cache (fast path,
     * covers single-node), then the stateStore lobby index (cluster-wide,
     * liveness-filtered through getCall).
     */
    private async handleStatusQuery(clientId: string, payload: CallInvite): Promise<void> {
        const lobbyName = typeof payload.lobbyName === 'string' ? payload.lobbyName : '';
        if (!lobbyName) {
            this.sendError(clientId, 'lobbyName is required on status');
            return;
        }
        // A DM's calls are its members' business (0.146.0): `status` used to
        // hand any connection the participants of any lobby.
        if (!await this.mayUseDmLobby(clientId, lobbyName)) {
            this.sendError(clientId, 'Not a member of this conversation', { code: 'not-a-member', action: 'status', lobbyName });
            return;
        }
        await this.sendToClients([clientId], {
            type: 'call',
            action: 'active-call',
            data: await this.buildActiveCallData(lobbyName),
            timestamp: new Date().toISOString(),
        });
    }

    /**
     * Push a fresh `active-call` for a document call to everyone still being
     * rung for it. Someone ringing is not in the call, so no roster frame ever
     * reaches them; without this the popover's "3 people in the call" was
     * whatever their one `status` right after the ring said (lane D/E,
     * 2026-09-25: always just the host, because everyone else accepts after
     * that). Called on every roster change of a document call.
     */
    private async pushRosterToRinging(callId: string): Promise<void> {
        const meta = await this.getDocumentMeta(callId);
        if (!meta) return;
        const ringing = Object.entries(meta.invites).filter(([, i]) => i.state === 'ringing').map(([u]) => u);
        if (ringing.length === 0) return;
        try {
            const data = await this.buildActiveCallData(meta.documentId);
            if (data.callId !== callId) return; // another call is the lobby's answer now
            await this.sendToUsers(ringing, { type: 'call', action: 'active-call', data, timestamp: new Date().toISOString() });
        } catch (e: any) {
            this.logger.warn(`[CallService] roster push to ringing invitees failed for ${callId}: ${e?.message ?? e}`);
        }
    }

    /** The `active-call` answer for a lobby (see handleStatusQuery). */
    private async buildActiveCallData(lobbyName: string): Promise<Record<string, unknown>> {
        const now = Date.now();

        // Ghost-call guard: call state has a 4h safety TTL, so a call whose
        // every participant crashed away lingers in the registries long after
        // anyone can be joined. Liveness per participant: the router's
        // three-state isClientLive for this node's sockets (true / false =
        // dead here), and for sockets on other replicas (null) the consumer's
        // cluster-wide isClientAlive when wired (the gateway checks the
        // owning node's heartbeat), else trust.
        const liveParticipants = async (ids: string[]): Promise<string[]> => {
            const out: string[] = [];
            for (const cid of ids) {
                const local = typeof this.messageRouter.isClientLive === 'function'
                    ? this.messageRouter.isClientLive(cid)
                    : null;
                if (local === false) continue;
                if (local === null && this.isClientAliveHook) {
                    let alive = true;
                    try { alive = (await Promise.resolve(this.isClientAliveHook(cid))) !== false; }
                    catch { alive = true; /* unknown is not dead */ }
                    if (!alive) continue;
                }
                out.push(cid);
            }
            return out;
        };

        // 2026-09-25 (lane C, stale call id) — collect EVERY candidate for
        // this lobby, from this node's cache and the cluster lobby index, then
        // choose. Before, the first local match (Map order = the oldest) won
        // without checking the call still existed cluster-wide, so a call
        // whose state had been deleted kept answering `status` while a newer
        // live call on the same document was never offered.
        type Candidate = {
            id: string; callerId: string; callerName: string | null; startedAt: number | null;
            participantClientIds: string[]; targetUserIds: string[]; meta: DocumentCallMeta | null;
        };
        const candidateIds = new Set<string>();
        for (const [id, state] of this.activeCalls) {
            if (state.lobbyName !== lobbyName && state.originalLobbyName !== lobbyName) continue;
            // Expired unaccepted invites are dead air even before the sweep.
            if (
                typeof state.inviteExpiresAt === 'number'
                && now > state.inviteExpiresAt
                && !this.acceptedCallIds.has(id)
                && !(await this.getDocumentMeta(id))
            ) continue;
            candidateIds.add(id);
        }
        if (this.stateStore && typeof this.stateStore.getCallIdsByLobby === 'function') {
            try {
                for (const id of await this.stateStore.getCallIdsByLobby(lobbyName)) candidateIds.add(id);
            } catch (e: any) {
                this.logger.warn(`[CallService] status lobby lookup failed for ${lobbyName}: ${e?.message ?? e}`);
            }
        }

        const candidates: Candidate[] = [];
        for (const id of candidateIds) {
            const local = this.activeCalls.get(id) ?? null;
            let view: import('./CallStateStore').ActiveCallStateView | null = null;
            let viewKnown = false;
            if (this.stateStore) {
                try { view = await this.stateStore.getCall(id); viewKnown = true; }
                catch { /* store hiccup: fall back to the local view */ }
            }
            if (viewKnown && !view) {
                // Gone cluster-wide (ended, forgotten, or its state deleted).
                // A call this node registered moments ago may simply not have
                // reached the store yet (the mirror is fire-and-forget), so a
                // young local entry gets the benefit of the doubt.
                const young = this.isUnmirroredYoung(id, now);
                if (!young) {
                    this.logger.info(`[CallService] status query dropped call ${id} in lobby ${lobbyName}: gone cluster-wide`);
                    if (local) this.forgetCall(id);
                    if (this.stateStore && typeof this.stateStore.forgetLobbyCall === 'function') {
                        void this.stateStore.forgetLobbyCall(lobbyName, id).catch(() => { /* best-effort */ });
                    }
                    continue;
                }
            }
            const ids = new Set<string>(local ? Array.from(local.participantClientIds) : []);
            if (view) for (const cid of view.participantClientIds) ids.add(cid);
            const alive = await liveParticipants(Array.from(ids));
            // D-9: a call whose last sockets dropped together is held for
            // its rejoin grace; it is still the lobby's call, not a dead one.
            const inGrace = alive.length === 0
                && (this.rejoinGraceTimers.has(id) || (this.crossNodeGraceUntil.get(id) ?? 0) > now);
            if (alive.length === 0 && !inGrace) {
                // Restart makes every old local client ID dead. The public
                // client sends status before participant-state, so preserve
                // accepted store-only calls briefly while their users prove
                // prior seat ownership. Discovery grants no seat and still
                // answers active:false. This deadline is fixed at startup.
                if (!local && view && now < this.storedRecoveryUntil
                    && await this.callHasAcceptedParticipant(id)) continue;
                // Provably dead: every registered participant failed the probe.
                this.logger.info(`[CallService] status query reaped dead call ${id} in lobby ${lobbyName}`);
                if (local) this.forgetCall(id);
                else if (view) await this.reapDeadStoredCall(id, lobbyName, view);
                continue;
            }
            const meta = await this.getDocumentMeta(id);
            candidates.push({
                id,
                callerId: local?.callerId || view?.callerId || '',
                callerName: local?.originalCallerName ?? view?.callerName ?? null,
                startedAt: meta?.startedAt ?? local?.invitedAt ?? view?.invitedAt ?? null,
                participantClientIds: alive,
                targetUserIds: (local ? (local.originalTargetUserIds ?? local.targetUserIds) : (view?.targetUserIds ?? [])).slice(),
                meta,
            });
        }
        // Document calls with live meta first (a document call whose meta is
        // gone has ended), then the newest.
        const withMeta = candidates.filter((c) => c.meta);
        const pool = withMeta.length > 0 ? withMeta : candidates;
        pool.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
        const best = pool[0] ?? null;

        const foundCallId: string | null = best?.id ?? null;
        const callerId = best?.callerId ?? '';
        const callerName = best?.callerName ?? null;
        const startedAt = best?.startedAt ?? null;
        const participantClientIds = best?.participantClientIds ?? [];
        const targetUserIds = best?.targetUserIds ?? [];

        const data: Record<string, unknown> = { lobbyName, active: !!foundCallId };
        if (foundCallId) {
            // Best-effort participant userIds: reverse-map live clientIds
            // (local router knowledge), fall back to caller + invitees.
            const userIds = new Set<string>();
            // Document calls know every connection's user, whichever replica
            // it lives on — the local router only knows its own sockets.
            const docMeta = await this.getDocumentMeta(foundCallId);
            if (docMeta?.clients) {
                for (const cid of participantClientIds) {
                    const uid = docMeta.clients[cid];
                    if (uid) userIds.add(uid);
                }
            }
            if (typeof this.messageRouter.getUserIdForClient === 'function') {
                for (const cid of participantClientIds) {
                    try {
                        const uid = await Promise.resolve(this.messageRouter.getUserIdForClient(cid));
                        if (uid) userIds.add(uid);
                    } catch { /* */ }
                }
            }
            if (userIds.size === 0) {
                if (callerId) userIds.add(callerId);
                for (const uid of targetUserIds) if (uid) userIds.add(uid);
            }
            data.callId = foundCallId;
            data.callerId = callerId;
            if (callerName) data.callerName = callerName;
            if (typeof startedAt === 'number' && startedAt > 0) {
                data.startedAt = new Date(startedAt).toISOString();
            }
            data.participantUserIds = Array.from(userIds);
            // A call nobody was rung for (a page huddle): a later `join`
            // seats into it, and its clients keep running with one person.
            if (!docMeta && targetUserIds.length === 0 && lobbyConversationKind(lobbyName) === null) data.pageHuddle = true;
            // People, not connections: two tabs of one person count once.
            data.participantCount = docMeta ? userIds.size : participantClientIds.length;
            // Someone whose socket dropped is not a participant (above); while
            // this replica waits for them to come back they are listed here.
            const grace = this.rejoinGraceTimers.has(foundCallId) ? this.rejoinGraceInfo.get(foundCallId) : undefined;
            if (grace && grace.until > now && !participantClientIds.includes(grace.clientId)) {
                data.reconnecting = [{
                    userId: grace.userId,
                    graceUntil: new Date(grace.until).toISOString(),
                }];
            }
        }
        return data;
    }

    // -----------------------------------------------------------------
    // Lobby occupancy (0.136.0, lane L9)
    // -----------------------------------------------------------------

    /** The `lobby-occupancy` data for a lobby, from the `active-call` answer:
     *  people (distinct user ids), never connections. */
    private async buildLobbyOccupancy(lobbyName: string): Promise<CallLobbyOccupancy> {
        const data = await this.buildActiveCallData(lobbyName);
        const active = data.active === true && typeof data.callId === 'string';
        if (!active) {
            return { lobbyName, active: false, callId: null, participantUserIds: [], participantCount: 0, startedAt: null };
        }
        const userIds = Array.isArray(data.participantUserIds)
            ? Array.from(new Set((data.participantUserIds as unknown[]).filter((u): u is string => typeof u === 'string' && u.length > 0)))
            : [];
        const out: CallLobbyOccupancy = {
            lobbyName,
            active: true,
            callId: data.callId as string,
            participantUserIds: userIds,
            participantCount: userIds.length,
            startedAt: typeof data.startedAt === 'string' ? data.startedAt : null,
        };
        const createdAt = this.activeCalls.get(out.callId!)?.createdAt;
        if (!out.startedAt && typeof createdAt === 'number') out.startedAt = new Date(createdAt).toISOString();
        if (typeof data.callerId === 'string' && data.callerId) out.callerId = data.callerId;
        if (typeof data.callerName === 'string' && data.callerName) out.callerName = data.callerName;
        if (data.pageHuddle === true) out.pageHuddle = true;
        return out;
    }

    private occupancyFrame(data: CallLobbyOccupancy): CallEvent {
        return { type: 'call', action: 'lobby-occupancy', data: data as unknown as CallEvent['data'], timestamp: new Date().toISOString() };
    }

    /** `watch { lobbyName }`: the host's channel authority on
     *  `callLobbyChannel(lobby)`, the subscription, then a snapshot to the
     *  sender alone. A refusal subscribes nothing and sends no snapshot. */
    private async handleWatch(clientId: string, payload: CallInvite): Promise<void> {
        const lobbyName = typeof payload.lobbyName === 'string' ? payload.lobbyName : '';
        if (!lobbyName) {
            this.sendError(clientId, 'lobbyName is required on watch', { action: 'watch' });
            return;
        }
        const channel = callLobbyChannel(lobbyName);
        let allowed = await this.mayUseDmLobby(clientId, lobbyName);
        try {
            if (!allowed) { /* not a member of the DM: refused below */ }
            else if (this.messageRouter.subscribeToChannel) {
                allowed = (await this.messageRouter.subscribeToChannel(clientId, channel)) !== false;
            } else if (this.messageRouter.checkChannel) {
                allowed = (await this.messageRouter.checkChannel('subscribe', clientId, channel)) !== false;
            }
        } catch (e: any) {
            this.logger.warn(`[CallService] watch authority failed for ${clientId} on ${channel}: ${e?.message ?? e}`);
            allowed = false;
        }
        if (!allowed) {
            this.sendError(clientId, 'Not allowed to watch this lobby', { code: 'watch-denied', action: 'watch', lobbyName });
            return;
        }
        const lobbies = this.lobbyWatchers.get(clientId) ?? new Set<string>();
        lobbies.add(lobbyName);
        this.lobbyWatchers.set(clientId, lobbies);
        await this.sendToClients([clientId], this.occupancyFrame(await this.buildLobbyOccupancy(lobbyName)));
    }

    private async handleUnwatch(clientId: string, payload: CallInvite): Promise<void> {
        const lobbyName = typeof payload.lobbyName === 'string' ? payload.lobbyName : '';
        if (!lobbyName) {
            this.sendError(clientId, 'lobbyName is required on unwatch', { action: 'unwatch' });
            return;
        }
        const lobbies = this.lobbyWatchers.get(clientId);
        lobbies?.delete(lobbyName);
        if (lobbies && lobbies.size === 0) this.lobbyWatchers.delete(clientId);
        try { await this.messageRouter.unsubscribeFromChannel?.(clientId, callLobbyChannel(lobbyName)); }
        catch { /* best-effort */ }
    }

    /** A closed socket watches nothing. */
    private dropLobbyWatcher(clientId: string): void {
        const lobbies = this.lobbyWatchers.get(clientId);
        if (!lobbies) return;
        this.lobbyWatchers.delete(clientId);
        for (const lobby of lobbies) {
            try {
                const r = this.messageRouter.unsubscribeFromChannel?.(clientId, callLobbyChannel(lobby));
                if (r && typeof (r as Promise<void>).catch === 'function') void (r as Promise<void>).catch(() => undefined);
            } catch { /* best-effort */ }
        }
    }

    private publishCallLobbies(state: Pick<ActiveCallState, 'lobbyName' | 'originalLobbyName'>): void {
        if (state.lobbyName) this.publishLobby(state.lobbyName);
        if (state.originalLobbyName && state.originalLobbyName !== state.lobbyName) this.publishLobby(state.originalLobbyName);
    }

    /**
     * Tell `callLobbyChannel(lobby)` who is in the lobby's call now. Debounced
     * per lobby (LOBBY_OCCUPANCY_DEBOUNCE_MS): a burst of seats and removals
     * is one frame, read from the state as it stands when the timer fires.
     * Published whether or not this node holds a watcher — watchers on other
     * replicas are reached through the channel. No-op without `sendToChannel`.
     */
    private publishLobby(lobby: string): void {
        if (!lobby || typeof this.messageRouter.sendToChannel !== 'function') return;
        if (this.lobbyPublishTimers.has(lobby)) return;
        const timer = setTimeout(() => {
            this.lobbyPublishTimers.delete(lobby);
            if (this.messageRouter.isReady?.() === false) return;
            void (async () => {
                try {
                    const data = await this.buildLobbyOccupancy(lobby);
                    await Promise.resolve(this.messageRouter.sendToChannel!(callLobbyChannel(lobby), this.occupancyFrame(data)));
                } catch (e: any) {
                    this.logger.warn(`[CallService] lobby-occupancy publish failed for ${lobby}: ${e?.message ?? e}`);
                }
            })();
        }, CallService.LOBBY_OCCUPANCY_DEBOUNCE_MS);
        if (typeof (timer as any).unref === 'function') (timer as any).unref();
        this.lobbyPublishTimers.set(lobby, timer);
    }

    async handleAction(clientId: string, action: string, data: CallInvite | null | undefined): Promise<void> {
        if (this.messageRouter.isReady?.() === false) return;
        // Wrap the whole action in a per-verb span so the trace UI shows
        // `call.invite` / `call.accepted` / etc. rather than just a single
        // generic `ws.message.dispatch` span. Inner Redis / peer-fan-out /
        // stateStore operations inherit this span and stitch cleanly under it.
        // The error log on the catch path also gets the same span context.
        return this._withSpan(
            `call.${action}`,
            {
                'rpc.method': 'handleAction',
                'call.action': String(action),
                'client.id': String(clientId),
                'call.id': String((data && data.callId) ?? ''),
                'call.lobby_name': String((data && data.lobbyName) ?? ''),
            },
            async (span) => {
                try {
                    if (!ALLOWED_CALL_ACTIONS.has(action as CallAction)) {
                        span.setAttribute('call.outcome', 'unknown_action');
                        this.sendError(clientId, `Unknown call action: ${action}`);
                        return;
                    }
                    const typedAction = action as CallAction;
                    const context = this.messageRouter.getClientData?.(clientId)?.userContext;
                    let authorized = false;
                    try { authorized = (await this.authorize(clientId, typedAction, data ?? {})) === true; }
                    catch (error) { this.logger.error('[CallService] authorize failed; refusing', error); }
                    if (this.messageRouter.getClientData && (!context || this.messageRouter.getClientData(clientId)?.userContext !== context)) authorized = false;
                    if (!authorized) {
                        span.setAttribute('call.outcome', 'unauthorized');
                        this.sendError(clientId, `Not authorized for call action: ${typedAction}`, inviteErrorDetail(action, data));
                        return;
                    }
                    await this.handleCallEvent(clientId, typedAction, data);
                    span.setAttribute('call.outcome', 'ok');
                } catch (error: any) {
                    span.setAttribute('call.outcome', 'error');
                    // Replace the bare `logger.error(msg, error)` call: the
                    // CallLogger contract is `error(msg, error?)` where the
                    // second arg is the error object. Surfacing callId +
                    // lobbyName + action lets an operator grep the log for
                    // a specific failed invite without correlating clientId
                    // → callId across multiple lines.
                    this.logger.error('[CallService] handleAction failed', {
                        clientId,
                        action,
                        callId: (data && data.callId) ?? null,
                        lobbyName: (data && data.lobbyName) ?? null,
                        errorMessage: error && error.message ? error.message : String(error),
                    });
                    this.sendError(clientId, 'Internal server error', inviteErrorDetail(action, data));
                }
            },
            { tracerName: 'gateway' },
        );
    }

    async handleCallEvent(
        clientId: string,
        action: CallAction,
        data: CallInvite | null | undefined,
    ): Promise<void> {
        // Envelope tolerance (2026-08-21): accept BOTH the flat shape the
        // frontend sends ({service:'call', action, callId, lobbyName, ...})
        // and the nested shape ({service:'call', action, data:{callId,...}})
        // that raw WS clients (e2e harness, external integrators) use.
        // Before this, nested invites silently failed the callId/lobbyName
        // requirement with an error frame most callers never read — every
        // invite-driven e2e journey died at step one.
        let payload: CallInvite = data ?? {};
        const nested = (payload as { data?: unknown }).data;
        if (
            payload.callId == null && payload.lobbyName == null
            && nested && typeof nested === 'object' && !Array.isArray(nested)
        ) {
            payload = { ...(nested as CallInvite), ...payload };
        }
        // 0.146.0: who rings or joins is the socket's user. The frame's
        // callerId / callerName are replaced from the auth context (the
        // chat sender rule), so an invitee never sees a name the caller typed.
        if (action === 'invite' || action === 'join') payload = await this.stampCaller(clientId, payload);
        // 0.157.0: a ring's title is plain text the caller chose (a page's
        // name); keep a trimmed, bounded string or nothing.
        if (action === 'invite' && 'title' in payload) {
            const { title, ...rest } = payload;
            const clean = typeof title === 'string' ? title.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200) : '';
            payload = clean ? { ...rest, title: clean } : rest;
        }
        const callId = payload.callId;
        const lobbyName = payload.lobbyName;

        // Normalize routing targets — accept either `targetUserIds: string[]`
        // (preferred) or legacy `targetUserId: string`. Empty/missing = broadcast.
        const targetUserIds = this.normalizeTargetUserIds(payload);

        if (action === 'invite' && (!callId || !lobbyName)) {
            this.sendError(clientId, 'callId and lobbyName are required on invite', inviteErrorDetail(action, payload));
            return;
        }

        // An invite with no targets is broadcast to every connected socket —
        // every tenant's. Refused unless the host allows it, except where an
        // untargeted invite is the normal shape: a room walk-in (`room:` /
        // `<tenant>:room:` lobby) and a document call (which never broadcasts).
        if (
            action === 'invite'
            && targetUserIds.length === 0
            && !(payload.kind === 'document-review' && this.metaStore)
            && (this.refuseEmptyTargets || (!this.allowUntargetedInvites && lobbyConversationKind(lobbyName) !== 'room'))
        ) {
            this.logger.warn(`[CallService] refused untargeted invite from ${clientId} (callId=${callId} lobby=${lobbyName})`);
            this.sendError(clientId, 'invite needs targetUserIds: an untargeted invite would ring every connected client', {
                ...inviteErrorDetail(action, payload),
                code: 'untargeted-invite',
                action,
                callId,
                lobbyName,
            });
            return;
        }

        // A page huddle (a lobby call nobody is rung for): `join` seats the
        // sender, signals no one.
        if (action === 'join') {
            await this.handleLobbyJoin(clientId, payload);
            return;
        }

        // F3 (2026-08-21) — `status` is a query, not a signaling verb:
        // reply to the SENDER ONLY with an `active-call` envelope and
        // stop. Lets a freshly-connected client (never invited, or
        // reconnecting after a refresh) discover an in-progress call in
        // a lobby before deciding to join.
        if (action === 'status') {
            await this.handleStatusQuery(clientId, payload);
            return;
        }

        // UX audit 2026-08-24 — `forget` is likewise a sender-scoped
        // verb, not a signaling broadcast: durable dismissal of a
        // resumable call for THIS user only.
        if (action === 'forget') {
            await this.handleForgetRequest(clientId, payload);
            return;
        }

        // 0.136.0 (lane L9) — lobby occupancy for people not in the call.
        if (action === 'watch') {
            await this.handleWatch(clientId, payload);
            return;
        }
        if (action === 'unwatch') {
            await this.handleUnwatch(clientId, payload);
            return;
        }

        // Document calls (2026-09-24) — meta queries and edits.
        if (action === 'meta' || action === 'set-documents' || action === 'present' || action === 'set-title'
            || action === 'mute-participant' || action === 'remove-participant' || action === 'transfer-host') {
            await this.handleDocumentCallAction(clientId, action, payload);
            return;
        }

        // Document calls — signalling verbs on a call that has meta get their
        // own bookkeeping, and never fall back to broadcast-to-everyone.
        let docMeta: DocumentCallMeta | null = null;
        let docRecipients: string[] | null = null;
        if (this.metaStore && callId && action !== 'invite') {
            docMeta = await this.getDocumentMeta(callId);
            if (docMeta) {
                const r = await this.handleDocumentCallVerb(clientId, action, payload, docMeta);
                if (r.handled) return;
                if (targetUserIds.length === 0) docRecipients = r.recipientsIfUntargeted;
            } else if (payload.kind === 'document-review' && targetUserIds.length === 0) {
                // A document-call frame that overtook its own invite (the
                // gateway handles a socket's frames concurrently, and the hook
                // sends participant-state right after invite): the meta is not
                // written yet. Send it to whoever the call already has —
                // never broadcast it to every connected client.
                docRecipients = (await this.docCallMemberClientIds(callId)).filter((c) => c !== clientId);
            }
        }

        // 0.146.0: a signal on a call (every verb but invite) goes only to the
        // call's members, and only a member may send one. Before, a signal
        // with no targets went to every socket in every tenant, and anyone
        // could send one into any call. Document calls keep their own
        // bookkeeping above.
        let signalMembers: { clientIds: Set<string>; userIds: Set<string> } | null = null;
        if (action !== 'invite' && !docMeta && !docRecipients) {
            signalMembers = await this.callMembers(callId);
            const senderUserId = await this.resolveActorUserId(clientId);
            if (!signalMembers && typeof lobbyName === 'string' && lobbyConversationKind(lobbyName) === 'room') {
                signalMembers = this.roomLobbySignal(lobbyName, clientId, senderUserId, action, payload);
            }
            let isMember = !!signalMembers && (signalMembers.clientIds.has(clientId)
                || (!!senderUserId && signalMembers.userIds.has(senderUserId)));
            // `accepted` from someone who is not in the call is how a newcomer
            // joins a running call, as `join` is. A call nobody was rung for
            // (a page huddle found through `status`) is open to anyone the
            // lobby admits, DM lobbies only to their members. 0.157.0: a call
            // that rang people is open too when its lobby is not a DM, to
            // anyone `authorize` (which already ran on this frame) and the
            // lobby admit. The frame must name the call's own lobby. A DM's
            // rung call stays closed to outsiders.
            if (!isMember && action === 'accepted' && signalMembers && callId
                && typeof lobbyName === 'string' && lobbyName
                && (this.isOpenHuddle(callId, signalMembers)
                    || (lobbyConversationKind(lobbyName) !== 'dm' && await this.callLobbyName(callId) === lobbyName))
                && await this.mayUseDmLobby(clientId, lobbyName)) {
                isMember = true;
            }
            if (!isMember) {
                this.logger.warn(`[CallService] refused ${action} from ${clientId}: not in call ${callId ?? '-'}`);
                this.sendError(clientId, 'Not in this call', { code: 'not-in-call', action, callId, lobbyName });
                return;
            }
        }

        // A dropped socket coming back. useConversationCall re-announces on
        // every reconnect (`status`, then `participant-state`), never
        // `accepted` again, so without this the fresh socket was never on the
        // roster: a group call lost the person, and a two-party call ended
        // with `rejoin-grace-expired` however soon they came back. Document
        // calls re-seat in handleDocumentCallVerb.
        if (
            action === 'participant-state' && callId && !docMeta
            && payload.kind !== 'document-review'
            && payload.status !== 'left' && payload.status !== 'reconnecting'
        ) {
            await this.rejoinSeat(clientId, callId, payload);
        }

        // W3 — RoomService bridge. participant-state + user-status are
        // the only call verbs that fire inside a live session (invite/
        // accepted/declined/cancelled/ended are signaling-edge events).
        // For lobbies whose name starts with `room:`, treat the first
        // such envelope per (slug, clientId) as a "member joined room"
        // and a user-status: 'left' envelope as "member left room". This
        // is the W3 substitute for a HMAC-signed platform-api → gateway
        // HTTP endpoint; it works without any cross-service plumbing
        // because the FE is already sending these envelopes for the
        // grid-tile + presence sidebar features.
        if (
            this.roomBridge
            && typeof lobbyName === 'string'
            && lobbyName.startsWith('room:')
            && (action === 'participant-state' || action === 'user-status')
        ) {
            const slug = lobbyName.slice('room:'.length);
            if (slug) {
                const state: ParticipantStateBroadcast = isParticipantStateBroadcast(payload) ? payload : {};
                // 0.146.0: who joined the room is the socket's user, never the frame's.
                const userId = await this.resolveActorUserId(clientId);
                const participantId = typeof state.participantId === 'string' ? state.participantId : '';
                const displayName = typeof state.displayName === 'string'
                    ? state.displayName
                    : (typeof state.callerName === 'string' ? state.callerName : '');
                const dedupKey = `${slug}|${clientId}`;
                const userStatus = typeof state.status === 'string' ? state.status : null;
                if (action === 'user-status' && userStatus === 'left') {
                    if (this.roomMembershipMirrored.delete(dedupKey)) {
                        // Last one out ends the room's call. Deleting the
                        // entry is the once-guard.
                        const roomCall = this.roomCalls.get(slug);
                        if (roomCall) {
                            roomCall.present.delete(clientId);
                            if (roomCall.present.size === 0) {
                                this.roomCalls.delete(slug);
                                const endedAt = Date.now();
                                this._emitCallEnded({
                                    callId: roomCall.callId,
                                    lobbyName: roomCall.lobbyName,
                                    callerId: roomCall.starterId,
                                    callerName: roomCall.starterName,
                                    startedAt: roomCall.startedAt,
                                    endedAt,
                                    durationMs: endedAt - roomCall.startedAt,
                                    participantClientIds: Array.from(roomCall.everParticipated),
                                });
                            }
                        }
                        try {
                            await Promise.resolve(this.roomBridge.handleMemberLeft(slug, userId, clientId));
                        } catch (e: any) {
                            this.logger.warn(`[CallService→Room] handleMemberLeft failed for ${slug}/${clientId}: ${e?.message ?? e}`);
                        }
                    }
                } else if (action === 'participant-state' && !participantId) {
                    // Room bridge requires participantId to seed occupancy correctly.
                    // Without it, RoomService indexes the wrong user and the grid drifts.
                    this.logger.warn(`[CallService→Room] participant-state for room:${slug} missing participantId — skipping handleMemberJoined for ${clientId}`);
                } else if (!this.roomMembershipMirrored.has(dedupKey)) {
                    this.roomMembershipMirrored.add(dedupKey);
                    // First member in starts the room's call; everyone after
                    // joins the one already running.
                    let roomCall = this.roomCalls.get(slug);
                    if (!roomCall) {
                        roomCall = {
                            // Prefer the envelope's callId so the record lines
                            // up with recordings of the same session.
                            callId: callId || `room-${slug}-${Date.now()}`,
                            lobbyName,
                            startedAt: Date.now(),
                            starterId: userId,
                            starterName: displayName || undefined,
                            everParticipated: new Set(),
                            present: new Set(),
                        };
                        this.roomCalls.set(slug, roomCall);
                        this._emitCallStarted({
                            callId: roomCall.callId,
                            lobbyName,
                            callerId: userId,
                            callerName: roomCall.starterName,
                            startedAt: roomCall.startedAt,
                            participantClientIds: [clientId],
                        });
                    }
                    roomCall.everParticipated.add(clientId);
                    roomCall.present.add(clientId);
                    try {
                        await Promise.resolve(this.roomBridge.handleMemberJoined(slug, userId, clientId, participantId, displayName));
                    } catch (e: any) {
                        this.logger.warn(`[CallService→Room] handleMemberJoined failed for ${slug}/${clientId}: ${e?.message ?? e}`);
                    }
                }
            }
        }

        // P5.1 — dedup duplicate invites within a 5s window. The SAME
        // invite arriving twice = slow double-click or WS retry; suppress
        // so receivers don't re-ring. PR-W2.1: this check is now
        // cluster-wide via CallStateStore.markRecentInvite (SETNX with
        // TTL). Falls back to the in-memory Map when stateStore is null
        // or doesn't implement the dedup op.
        //
        // The key is (callId, audience), NOT callId alone. A call invites
        // more people over its lifetime — "add someone to the call I'm
        // already on" reuses the callId by design, so that it rings into
        // THIS call rather than starting a rival one. Keying on callId
        // alone made every mid-call invite issued within the window look
        // like a double-click and vanish server-side, with the caller
        // seeing no error.
        if (action === 'invite' && callId) {
            let isFirstInvite = true;
            const windowSec = Math.ceil(INVITE_DEDUP_WINDOW_MS / 1000);
            const dedupKey = inviteDedupKey(callId, targetUserIds);
            if (this.stateStore && typeof this.stateStore.markRecentInvite === 'function') {
                try {
                    isFirstInvite = await this.stateStore.markRecentInvite(dedupKey, windowSec);
                } catch (e: any) {
                    this.logger.warn(
                        `[CallService] markRecentInvite failed for ${callId}: ${e?.message ?? e} — falling back to local dedup`,
                    );
                    isFirstInvite = this.checkRecentInviteLocal(dedupKey);
                }
            } else {
                isFirstInvite = this.checkRecentInviteLocal(dedupKey);
            }
            if (!isFirstInvite) {
                let wouldHaveBeenRecipients = 0;
                if (targetUserIds.length > 0) {
                    try {
                        const recipients = await this.findClientsForUsers(targetUserIds, clientId);
                        wouldHaveBeenRecipients = recipients.length;
                    } catch {
                        /* ignore lookup failure — diagnostic only */
                    }
                }
                this.logger.info(
                    `[CallService] suppressing duplicate invite for callId=${callId} (wouldHaveBeenRecipients=${wouldHaveBeenRecipients})`,
                );
                return;
            }
        }

        // P0 — cross-user policy gate. invite ONLY (decline/ended don't
        // need this; the original invite's policy applies). authorize
        // above already confirmed callerId matches the authed userId,
        // so we can trust callerId for the policy lookup.
        if (action === 'invite' && this.canCallHook) {
            const callerForPolicy = typeof payload.callerId === 'string' ? payload.callerId : '';
            try {
                const allowed = await Promise.resolve(this.canCallHook(callerForPolicy, targetUserIds));
                this.logger.debug(
                    `[CallService.canCall] check { caller: ${callerForPolicy}, targets: [${targetUserIds.join(', ')}], result: ${allowed} }`,
                );
                if (!allowed) {
                    this.logger.warn(
                        `[CallService.canCall] DENIED invite from ${callerForPolicy} to [${targetUserIds.join(', ') || 'broadcast'}]`,
                    );
                    this.sendError(clientId, 'Not authorized to call those users', inviteErrorDetail(action, payload));
                    return;
                }
            } catch (e: any) {
                this.logger.error(
                    `[CallService.canCall] policy check threw — denying invite as fail-closed: ${e?.message ?? e}`,
                );
                this.sendError(clientId, 'Authorization check failed', inviteErrorDetail(action, payload));
                return;
            }
        }

        let docInvite: { ringTargets: string[] } | null = null;
        if (
            action === 'invite' && this.metaStore && callId
            && (payload.kind === 'document-review' || await this.getDocumentMeta(callId))
        ) {
            const callerUserId = await this.resolveActorUserId(clientId, payload, true);
            docInvite = await this.handleDocumentInvite(clientId, callerUserId, payload, targetUserIds);
        }

        // Track participation so handleDisconnect can fire synthetic
        // `ended` to peers if this client drops uncleanly.
        // A document call's non-invite verbs do not carry the host as
        // callerId (gateways reject a callerId that is not the sender), so the
        // meta supplies it; likewise the lobby is the host document, whatever
        // page the sender happens to be on.
        const callerId = (typeof payload.callerId === 'string' && payload.callerId) || docMeta?.hostUserId || '';
        const wasFirstAccepted = action === 'accepted' && !!callId && !this.acceptedCallIds.has(callId);
        // PR-W2.1 (completion) — relax the historical
        // `callId && lobbyName` gate for `accepted`. Real FE accept
        // envelopes routinely carry only { callId, callerId,
        // targetUserIds } — no lobbyName. That gap left the accepter
        // unregistered in the cluster-wide CallStateStore, so when the
        // original caller disconnected from a peer node the cross-node
        // fan-out couldn't find the accepter as a peer to notify. We
        // now hydrate lobbyName from local cache / stateStore on
        // accept, falling back to '' when neither is available. `invite`
        // still requires lobbyName (enforced earlier via sendError).
        let resolvedLobbyName = docMeta?.documentId || lobbyName || '';
        // Capture the resource before terminal actions delete its state.
        // Recipient authorization must also scope callId-only terminal frames.
        if (callId && !resolvedLobbyName) {
            const local = this.activeCalls.get(callId);
            if (local?.lobbyName) {
                resolvedLobbyName = local.lobbyName;
            } else if (this.stateStore) {
                try {
                    const view = await this.stateStore.getCall(callId);
                    if (view?.lobbyName) resolvedLobbyName = view.lobbyName;
                } catch { /* */ }
            }
        }
        // One person, one seat: when a callee has several sockets they all
        // ring, and the first to accept takes the call. A later accept from
        // another socket of the same person (two tabs answering at once) is
        // refused — the call would otherwise hold that person twice and the
        // caller would see two answers. The refused socket is told the call
        // was answered elsewhere; it has already been sent the winner's
        // `accepted` by the sibling fan-out. Document calls keep their own
        // bookkeeping.
        let acceptedSeatClaimed = false;
        if (action === 'accepted' && callId && !docMeta) {
            let storeMembers: { participantClientIds: string[]; callerId: string } | null = null;
            if (this.stateStore) {
                try { storeMembers = await this.stateStore.getCall(callId); } catch { /* local view stands */ }
            }
            let winner = this.sameUserSeatedElsewhere(clientId, callId, storeMembers);
            if (!winner && this.stateStore?.claimAcceptedSeat && this.messageRouter.getUserIdForClient) {
                const userId = await Promise.resolve(this.messageRouter.getUserIdForClient(clientId));
                if (userId) {
                    let claim = await this.stateStore.claimAcceptedSeat(callId, clientId, userId, resolvedLobbyName);
                    if (!claim.accepted && claim.winnerClientId && await this.seatIsVacated(callId, claim.winnerClientId)) {
                        if (this.messageRouter.isReady?.() === false) return;
                        claim = await this.stateStore.claimAcceptedSeat(callId, clientId, userId, resolvedLobbyName, claim.winnerClientId);
                    }
                    if (this.messageRouter.isReady?.() === false) return;
                    if (claim.accepted) acceptedSeatClaimed = true;
                    else if (claim.winnerClientId) winner = { clientId: claim.winnerClientId, userId,
                        callerId: storeMembers?.callerId || callerId };
                    else { this.sendError(clientId, 'The call is no longer active', { code: 'CALL_NOT_ACTIVE', callId }); return; }
                }
            }
            if (winner) {
                this.logger.info(`[CallService] refused second accept of ${callId} from ${clientId}: ${winner.userId} is already in the call on ${winner.clientId}`);
                const envelope: CallEvent = {
                    type: 'call',
                    action: 'ended',
                    data: {
                        callId,
                        callerId: winner.callerId || callerId,
                        lobbyName: resolvedLobbyName,
                        userId: winner.userId,
                        reason: 'answered-elsewhere',
                    },
                    timestamp: new Date().toISOString(),
                };
                try { await Promise.resolve(this.messageRouter.sendToClient(clientId, envelope)); } catch { /* socket gone */ }
                this.recordCallActionMetric(action, 'targeted');
                return;
            }
        }
        const shouldRegister = !!callId && (
            (action === 'invite' && !!lobbyName)
            || action === 'accepted'
        );
        if (shouldRegister) {
            const participantWrite = this.registerParticipant(callId!, clientId, callerId, resolvedLobbyName, targetUserIds, !acceptedSeatClaimed, action === 'invite' && typeof payload.channel === 'string' ? payload.channel : undefined);
            if (acceptedSeatClaimed) this.storeMirrored.add(callId!);
            if (typeof this.messageRouter.getUserIdForClient === 'function') {
                try {
                    const uid = await Promise.resolve(this.messageRouter.getUserIdForClient(clientId));
                    if (uid) {
                        this.participantUserIds.set(clientId, uid);
                        // The seat a dropped socket can take back (rejoinSeat).
                        const seated = this.activeCalls.get(callId!);
                        if (seated) (seated.seatedUserIds ??= new Set()).add(uid);
                    }
                } catch { /* best-effort */ }
            }
            // A peer may accept or disconnect as soon as signaling arrives.
            // Commit its durable seat before exposing that next transition.
            await participantWrite;
            if (this.stateStore) {
                const shared = await this.stateStore.getCall(callId!);
                const local = this.activeCalls.get(callId!);
                if (shared && local) {
                    local.callerId = shared.callerId;
                    local.lobbyName = shared.lobbyName;
                    local.originalTargetUserIds = shared.targetUserIds.slice();
                    if (typeof shared.invitedAt === 'number') local.invitedAt = shared.invitedAt;
                    if (shared.callerName) local.originalCallerName = shared.callerName;
                }
            }
            // F2/F3 — durable discovery indexes, fire-and-forget. The
            // userId index is what survives a page refresh (new tab =
            // new clientId, so the clientId reverse-index misses); the
            // lobby index powers the `status` query for non-invitees.
            if (this.stateStore) {
                let senderUserId = action === 'invite' ? callerId : '';
                if (!senderUserId && typeof this.messageRouter.getUserIdForClient === 'function') {
                    try {
                        senderUserId = (await Promise.resolve(
                            this.messageRouter.getUserIdForClient(clientId),
                        )) ?? '';
                    } catch { /* best-effort */ }
                }
                if (senderUserId && typeof this.stateStore.registerUserCall === 'function') {
                    void this.stateStore.registerUserCall(senderUserId, callId!, CallService.ACCEPTED_CALL_TTL_SEC)
                        .catch((e: any) => this.logger.warn(`[CallService] registerUserCall failed for ${senderUserId}/${callId}: ${e?.message ?? e}`));
                }
                if (resolvedLobbyName && typeof this.stateStore.registerLobbyCall === 'function') {
                    void this.stateStore.registerLobbyCall(resolvedLobbyName, callId!, CallService.ACCEPTED_CALL_TTL_SEC)
                        .catch((e: any) => this.logger.warn(`[CallService] registerLobbyCall failed for ${resolvedLobbyName}/${callId}: ${e?.message ?? e}`));
                }
            }
            if (action === 'invite') {
                const state = this.activeCalls.get(callId);
                if (state) {
                    const rung = state.rungUserIds ?? (state.rungUserIds = new Set());
                    for (const id of (docInvite ? docInvite.ringTargets : targetUserIds)) rung.add(id);
                    if (typeof payload.channel === 'string' && payload.channel && !state.inviteChannel) state.inviteChannel = payload.channel;
                }
                const initialInvite = state && typeof state.invitedAt !== 'number';
                if (initialInvite) {
                    const now = Date.now();
                    state.invitedAt = now;
                    state.inviteExpiresAt = now + CallService.INVITE_TTL_MS;
                    state.originalTargetUserIds = targetUserIds.slice();
                    if (typeof payload.callerName === 'string') {
                        state.originalCallerName = payload.callerName as string;
                    }
                    if (typeof payload.title === 'string') state.originalTitle = payload.title;
                    state.originalLobbyName = lobbyName;
                }
                // W12 — mirror invitedAt + callerName to the durable store
                // so the GET /api/calls/active resume endpoint has a
                // wall-clock startedAt for the dialog's live timer and a
                // friendly caller label for the prompt body. Fire-and-forget
                // (Redis hiccup shouldn't block invite routing).
                if (initialInvite && this.stateStore && typeof this.stateStore.setInviteMetadata === 'function') {
                    const callerNameRaw = typeof payload.callerName === 'string' ? payload.callerName : '';
                    const meta: { invitedAt: number; callerName?: string } = {
                        invitedAt: state?.invitedAt ?? Date.now(),
                    };
                    if (callerNameRaw.length) meta.callerName = callerNameRaw;
                    await this.stateStore.setInviteMetadata(callId, meta);
                }
                for (const targetUserId of (docInvite ? docInvite.ringTargets : targetUserIds)) {
                    let set = this.activeInvitesByUserId.get(targetUserId);
                    if (!set) {
                        set = new Set();
                        this.activeInvitesByUserId.set(targetUserId, set);
                    }
                    set.add(callId);
                    // PR-W2.1 (completion) — mirror per-user invite
                    // registry into the cluster-wide store so peer
                    // nodes' replay-on-reconnect can see it. Fire-and-
                    // forget: a Redis hiccup must not block invite fan-
                    // out (in-memory map above still handles the local-
                    // tab replay even if Redis is unreachable).
                    if (this.stateStore && typeof this.stateStore.registerInvite === 'function') {
                        const expiresAtMs = state?.inviteExpiresAt ?? (Date.now() + CallService.INVITE_TTL_MS);
                        void this.stateStore.registerInvite(targetUserId, callId, expiresAtMs)
                            .catch((e: any) => this.logger.warn(`[CallService] stateStore.registerInvite failed for ${targetUserId}/${callId}: ${e?.message ?? e}`));
                    }
                }
                // registerParticipant uses first-writer metadata. Replacing
                // it with this replica's partial roster would transfer caller
                // ownership and shorten an accepted call's TTL on a re-invite.

            }
            // Persist call→session binding so the recording.completed
            // webhook (downstream) can resolve channelArn → callId.
            // Fire-and-forget — DDB write failure shouldn't block routing.
            if (this.persistBindingHook) {
                void Promise.resolve(this.persistBindingHook({
                    callId: callId!, callerId, lobbyName: resolvedLobbyName, clientId, action: action as 'invite' | 'accepted',
                })).catch((e: any) => {
                    this.logger.warn(
                        `[CallService] persistCallBinding failed for ${action} callId=${callId}: ${e?.message ?? e}`,
                    );
                });
            }
        }
        // Bug fix: `accepted` bookkeeping must NOT be gated on lobbyName.
        // FE accepted payloads commonly carry only { callId, callerId } —
        // gating clearInviteRegistryForCall on lobbyName left receivers'
        // ringers + replay registry stuck after a successful accept.
        if (action === 'accepted' && callId && wasFirstAccepted) {
            this.acceptedCallIds.add(callId);
            const acceptedState = this.activeCalls.get(callId);
            const acceptedAt = Date.now();
            if (acceptedState) acceptedState.acceptedAt = acceptedAt;
            this._emitCallStarted({
                callId,
                lobbyName: acceptedState?.lobbyName || resolvedLobbyName,
                callerId: acceptedState?.callerId || callerId,
                callerName: acceptedState?.originalCallerName,
                startedAt: acceptedAt,
                participantClientIds: Array.from(
                    acceptedState?.everParticipated ?? acceptedState?.participantClientIds ?? [clientId],
                ),
            });
            // A document call keeps ringing the others: only the accepter's
            // entry was dropped (handleDocumentCallVerb).
            if (!docMeta) {
                this.clearInviteRegistryForCall(callId);
                void this.clearInviteRegistryForCallStore(callId);
            }
            // PR-W2.1 (completion) — cluster-wide accept dedup so a
            // racing accepted on a peer node doesn't trigger duplicate
            // "answered elsewhere" prompts. SETNX with the accepted
            // call's 4h safety TTL.
            if (this.stateStore && typeof this.stateStore.markAccepted === 'function') {
                await this.stateStore.markAccepted(callId, CallService.ACCEPTED_CALL_TTL_SEC);
            }
        }
        // Document call: someone joined (or came back) — people still being
        // rung see the new count.
        if (docMeta && callId && (action === 'accepted' || action === 'participant-state')) {
            const before = this.lastRingingPush.get(callId);
            const size = this.activeCalls.get(callId)?.participantClientIds.size ?? 0;
            if (action === 'accepted' || before !== size) {
                this.lastRingingPush.set(callId, size);
                void this.pushRosterToRinging(callId);
            }
        }
        if (callId && (action === 'ended' || action === 'declined' || action === 'cancelled')) {
            await this.waitForParticipantWrites(callId);
            let sharedRemaining: number | null = null;
            let sharedBefore: import('./CallStateStore').ActiveCallStateView | null = null;
            let sharedAccepted = false;
            if (this.stateStore) {
                sharedBefore = await this.stateStore.getCall(callId);
                sharedAccepted = await this.stateStore.isAccepted?.(callId) ?? false;
                await this.stateStore.removeParticipant(callId, clientId);
                sharedRemaining = (await this.stateStore.getCall(callId))?.participantClientIds.length ?? 0;
            }
            // J2 (2026-08-22) — a TERMINAL verb is an explicit decision:
            // it must supersede the rejoin grace. Without this, hanging
            // up cleanly and refreshing still found the call alive for
            // the rest of the grace window, so discovery/resume kept
            // offering a call the user had just left.
            const pendingGrace = this.rejoinGraceTimers.get(callId);
            if (pendingGrace) {
                clearTimeout(pendingGrace);
                this.rejoinGraceTimers.delete(callId);
                this.rejoinGraceInfo.delete(callId);
                this.logger.info(`[CallService] ${action} cancelled the rejoin grace for ${callId}`);
            }
            this.clearInviteRegistryForCall(callId);
            void this.clearInviteRegistryForCallStore(callId);
            // Drop this client from the call; if it was the last
            // participant, forget the call entirely.
            const state = this.activeCalls.get(callId);
            if (state) this.publishCallLobbies(state);
            else if (sharedBefore?.lobbyName) this.publishLobby(sharedBefore.lobbyName);
            if (state) {
                if (sharedBefore) {
                    state.callerId = sharedBefore.callerId;
                    state.lobbyName = sharedBefore.lobbyName;
                    for (const cid of sharedBefore.participantClientIds) (state.everParticipated ??= new Set()).add(cid);
                }
                // A decline does not end the call (the caller may still be
                // ringing others); it is remembered so the caller's hang-up
                // then records "declined" rather than "cancelled".
                if (action === 'declined') state.declined = true;
                state.participantClientIds.delete(clientId);
                const cs = this.clientToCalls.get(clientId);
                if (cs) {
                    cs.delete(callId);
                    if (cs.size === 0) this.clientToCalls.delete(clientId);
                }
                // A DM has two parties; 0.157.0: a call that rang people is
                // over at one seat too. A page huddle and a `room:` lobby (a
                // meeting room) may still hold one person.
                const closesAtOne = !this.oneMayStay(state.lobbyName, action !== 'declined' && this.rangSomeone(state));
                if (sharedRemaining === 1 && sharedAccepted && closesAtOne) {
                    // The other party is on a peer node. Its remaining seat
                    // must not keep an explicitly ended DM discoverable.
                    this.forgetCall(callId);
                    if (this.crossNodePubSub) {
                        await this.crossNodePubSub.publish(CROSS_NODE_DEPARTED_TOPIC, JSON.stringify({
                            callId, departedClientId: clientId, callerId: state.callerId,
                            lobbyName: state.lobbyName, callContinues: false, notified: true,
                        } satisfies CrossNodeDepartedPayload));
                    }
                } else if (state.participantClientIds.size === 0) {
                    // Last one out — the call is over, whichever verb got us
                    // here. This path never goes through forgetCall().
                    // A replica's last local seat is not the cluster's last
                    // seat. Leave the shared conversation alive for peers.
                    if (sharedRemaining === null || sharedRemaining === 0) this._announceCallEnded(callId, state);
                    this.activeCalls.delete(callId);
                    this.storeMirrored.delete(callId);
                } else if (
                    state.participantClientIds.size === 1
                    && closesAtOne
                    && (this.acceptedCallIds.has(callId) || (state.everParticipated?.size ?? 0) > 1)
                ) {
                    // A DM has two parties, so when one of them hangs up on a
                    // call both were in, the call is over — the other side's
                    // client already shows "call ended" (it was sent
                    // `cancelled`) but never says so back, and the server
                    // used to keep the call alive, and its card live, until
                    // that socket happened to close.
                    this.logger.info(`[CallService] ${action} left one seat; ended ${lobbyConversationKind(state.lobbyName) === 'dm' ? 'DM' : 'rung'} call ${callId}`);
                    this.forgetCall(callId);
                }
            }
        }

        const envelope: CallEvent = {
            type: 'call',
            action,
            data: resolvedLobbyName ? { ...payload, lobbyName: resolvedLobbyName } : payload,
            timestamp: new Date().toISOString(),
        };

        if (docInvite) {
            // The ring's clock is the server's: a client that got the invite
            // late (queued, replayed, slow link) still closes it on time.
            // `expiresInMs` is relative, so the client's clock skew does not matter.
            payload = { ...envelope.data, invitedAt: Date.now(), expiresInMs: CallService.INVITE_TTL_MS };
            envelope.data = payload;
        }
        if (docInvite && docInvite.ringTargets.length === 0) {
            // Nobody online to ring (or ring:false) — the invite is recorded
            // in the meta and the offline hook ran; nothing goes out.
            this.recordCallActionMetric(action, 'targeted');
            return;
        }
        if (docRecipients) {
            await this.sendToClients(docRecipients, envelope);
            this.recordCallActionMetric(action, 'targeted');
            return;
        }
        const fanoutTargets = docInvite ? docInvite.ringTargets : targetUserIds;
        if (signalMembers || fanoutTargets.length > 0) {
            const recipients = signalMembers
                ? await this.memberRecipients(signalMembers, targetUserIds, clientId)
                : await this.findClientsForUsers(fanoutTargets, /* excludeClientId */ clientId);
            const planned = recipients.length;

            // Promise.allSettled — never short-circuit on a single send failure.
            // sendToClient itself returns false on a closed socket and may throw
            // (sync OR async) when the publish path errors; either way we count
            // this as a delivery failure and keep going. The wrapper converts a
            // synchronous throw into a rejected promise so allSettled can
            // observe it without aborting the whole map.
            const results = await Promise.allSettled(
                recipients.map((targetClientId: string) => {
                    try {
                        return Promise.resolve(this.messageRouter.sendToClient(targetClientId, envelope));
                    } catch (err) {
                        return Promise.reject(err);
                    }
                }),
            );

            let delivered = 0;
            const failures: Array<{ targetClientId: string; reason: string }> = [];
            results.forEach((result, idx) => {
                const targetClientId = recipients[idx]!;
                if (result.status === 'fulfilled' && result.value !== false) {
                    delivered += 1;
                } else {
                    const reason =
                        result.status === 'rejected'
                            ? (result.reason && result.reason.message) || String(result.reason)
                            : 'sendToClient returned false';
                    failures.push({ targetClientId, reason });
                }
            });

            const deliveryLogMsg = `[CallService] delivery { action: ${action}, callId: ${callId ?? '-'}, delivered: ${delivered}, planned: ${planned}, failures: ${failures.length} }`;
            const deliveryLogMeta = {
                action,
                callId: callId ?? null,
                delivered,
                planned,
                failures: failures.length,
                failureDetail: failures,
                failedClientIds: failures.map((f) => f.targetClientId),
            };
            if (planned > delivered) {
                // Stale entries in the userId→clientIds index, peer-node
                // ghosts, or sockets that closed between the liveness probe
                // and the send. Promote to WARN with the failed clientIds
                // so operators can correlate to which user-mapping leaked
                // (per-incident debugging without grepping `failureDetail`).
                this.logger.warn(deliveryLogMsg, deliveryLogMeta);
            } else {
                this.logger.info(deliveryLogMsg, deliveryLogMeta);
            }

            this.recordCallActionMetric(action, 'targeted');

            // P5.2 — when a callee accepts on tab 1, the original
            // routing above delivered `accepted` to the caller's tabs.
            // Sibling tabs of the ACCEPTER (tabs 2, 3 of the callee)
            // also need to know so they can dismiss their incoming-
            // call banner. Look up the accepter's authed userId from
            // the sending clientId and fan to their other clients.
            if (action === 'accepted' && typeof this.messageRouter.getUserIdForClient === 'function') {
                const accepterUserId = this.messageRouter.getUserIdForClient(clientId);
                if (accepterUserId && typeof this.messageRouter.getClientsByUserId === 'function') {
                    try {
                        const siblingMatches = await Promise.resolve(
                            this.messageRouter.getClientsByUserId([accepterUserId], clientId),
                        );
                        const siblingIds = Array.isArray(siblingMatches)
                            ? siblingMatches.map((m: { clientId: string }) => m.clientId)
                            : [];
                        for (const sibId of siblingIds) {
                            try {
                                await Promise.resolve(this.messageRouter.sendToClient(sibId, envelope));
                            } catch (e: any) {
                                this.logger.warn(`[CallService] sibling accepted fan-out failed for ${sibId}: ${e?.message ?? e}`);
                            }
                        }
                        if (siblingIds.length > 0) {
                            this.logger.info(`[CallService] fanned accepted to ${siblingIds.length} sibling tab(s) of ${accepterUserId}`);
                        }
                    } catch (e: any) {
                        this.logger.warn(`[CallService] sibling lookup failed: ${e?.message ?? e}`);
                    }
                }
            }
            return;
        }

        // Broadcast path — everyone except the sender.
        await this.messageRouter.broadcastToAll(envelope, clientId);
        this.logger.info(
            `Client ${clientId} broadcast call event '${action}' (callId=${callId ?? '-'} lobby=${lobbyName ?? '-'})`,
        );
        this.recordCallActionMetric(action, 'broadcast');
    }

    /**
     * Put a fresh socket back in the seat its person held, when it announces
     * itself (`participant-state`) in a call it is not on the roster of.
     *
     * Admitted only when all of these hold — anything else is forwarded as
     * before and seats nobody:
     *   - the sender's identity comes from the router (an authenticated
     *     socket), never from the frame;
     *   - the frame names the call's own lobby, so the `authorize` hook /
     *     `calls({ lobbyGuard })` that already passed this frame judged the
     *     lobby the call is really in (a frame without a lobby is not judged
     *     by the guard, so it cannot rejoin);
     *   - the call is still live, here or in the shared store;
     *   - that person took a seat in it before (`invite` as the caller or
     *     `accepted`): this node's record, or the store's per-user index
     *     when the seat was taken on another node or before a restart. Being
     *     rung is not a seat.
     * One person, one seat: a seat this person still holds on another socket
     * moves to the new one (the old socket is half-open or about to close;
     * the shipped client never announces from a tab that is not in the call).
     * Registering cancels the rejoin grace (registerParticipant).
     */
    private async rejoinSeat(clientId: string, callId: string, payload: CallInvite): Promise<boolean> {
        const local = this.activeCalls.get(callId);
        if (local?.participantClientIds.has(clientId)) return false; // already seated
        if (typeof this.messageRouter.getUserIdForClient !== 'function') return false;
        let userId: string | null = null;
        try { userId = (await Promise.resolve(this.messageRouter.getUserIdForClient(clientId))) ?? null; } catch { /* */ }
        if (!userId) return false;
        const lobbyName = typeof payload.lobbyName === 'string' ? payload.lobbyName : '';
        if (!lobbyName) return false;

        let view: import('./CallStateStore').ActiveCallStateView | null = null;
        if (!local && this.stateStore) {
            try { view = await this.stateStore.getCall(callId); } catch { /* treated as gone */ }
        }
        if (!local && !view) return false;
        const lobbies = new Set([local?.lobbyName, local?.originalLobbyName, view?.lobbyName].filter((l): l is string => !!l));
        if (!lobbies.has(lobbyName)) {
            this.logger.warn(`[CallService] refused rejoin of ${callId} by ${userId} on ${clientId}: frame names lobby ${lobbyName}, the call is in ${Array.from(lobbies).join('|') || '<unknown>'}`);
            return false;
        }

        let seated = !!local?.seatedUserIds?.has(userId);
        if (!seated && this.stateStore && typeof this.stateStore.getCallIdsByUser === 'function') {
            try { seated = (await this.stateStore.getCallIdsByUser(userId)).includes(callId); } catch { /* not proven */ }
        }
        if (!seated) {
            this.logger.warn(`[CallService] refused rejoin of ${callId} by ${userId} on ${clientId}: never seated in it`);
            return false;
        }

        const departed = new Set<string>();
        for (const cid of view?.participantClientIds ?? []) {
            if (cid === clientId) continue;
            const localLive = this.messageRouter.isClientLive?.(cid);
            if (localLive === false) departed.add(cid);
            else if (localLive === null && this.isClientAliveHook) {
                // A remote lease disappearing is as conclusive as a closed
                // local socket. A directory failure is not proof of death.
                try { if (await this.isClientAliveHook(cid) === false) departed.add(cid); } catch { /* preserve unknown seats */ }
            }
        }
        // D-9: a client a joint drop held on the store's roster is gone,
        // whatever the liveness probes can tell.
        for (const cid of this.graceHeldClients.get(callId) ?? []) if (cid !== clientId) departed.add(cid);
        if (this.messageRouter.isReady?.() === false) return false;
        let resumedAtomically = false;
        if (this.stateStore && typeof this.stateStore.resumeParticipant === 'function') {
            // The hash and authenticated user's seat index must STILL exist
            // at the mutation boundary, with the same stored lobby. Never
            // turn an old read into create-if-missing registration.
            try {
                resumedAtomically = await this.stateStore.resumeParticipant(callId, clientId, userId, lobbyName, Array.from(departed));
                if (!resumedAtomically) return false;
                const current = await this.stateStore.getCall(callId);
                if (!current || !current.participantClientIds.includes(clientId)) return false;
                view = current;
            } catch (e: any) {
                this.logger.warn(`[CallService] atomic rejoin failed for ${callId}/${clientId}: ${e?.message ?? e}`);
                return false;
            }
        } else if (!local && this.stateStore) {
            // Legacy custom stores remain usable for local calls, but must
            // implement atomic recovery before a cold cache may resume one.
            this.logger.warn(`[CallService] cold rejoin requires stateStore.resumeParticipant (${callId})`);
            return false;
        }

        // Synchronous from here to registerParticipant: the call must not
        // have ended (grace expiry, a hang-up) while the lookups above ran,
        // or registering would resurrect it.
        const now = this.activeCalls.get(callId);
        if (local && now !== local) return false;
        if (now?.participantClientIds.has(clientId)) return false;
        const callerId = now?.callerId || view?.callerId || '';
        const targets = now ? (now.originalTargetUserIds ?? now.targetUserIds) : (view?.targetUserIds ?? []);
        const previous = Array.from(now?.participantClientIds ?? view?.participantClientIds ?? [])
            .filter((cid) => cid !== clientId
                && (this.participantUserIds.get(cid) ?? this.messageRouter.getUserIdForClient?.(cid) ?? null) === userId);
        this.registerParticipant(callId, clientId, callerId, lobbyName, targets.slice(), !resumedAtomically);
        this.participantUserIds.set(clientId, userId);
        const state = this.activeCalls.get(callId)!;
        if (view?.invitedAt != null) state.invitedAt = view.invitedAt;
        if (view?.callerName) state.originalCallerName = view.callerName;
        (state.seatedUserIds ??= new Set()).add(userId);
        for (const old of previous) {
            state.participantClientIds.delete(old);
            const cs = this.clientToCalls.get(old);
            if (cs) {
                cs.delete(callId);
                if (cs.size === 0) this.clientToCalls.delete(old);
            }
        }
        for (const old of departed) state.participantClientIds.delete(old);
        this.logger.info(`[CallService] ${userId} rejoined ${callId} on ${clientId}${previous.length ? ` (seat moved from ${previous.join(', ')})` : ''}`);

        if (resumedAtomically) {
            this.storeMirrored.add(callId);
            for (const old of previous) {
                await this.stateStore!.removeParticipant(callId, old);
                await this.stateStore!.removeClientFromCall?.(old, callId);
            }
        } else if (this.stateStore) {
            const store = this.stateStore;
            try {
                // Awaited, in order: the new seat lands before any old one is
                // removed, so the store never sees the call empty.
                await store.registerParticipant(callId, clientId, callerId, lobbyName, targets.slice());
                this.storeMirrored.add(callId);
                if (typeof store.addClientToCall === 'function') {
                    await store.addClientToCall(clientId, callId, CallService.ACCEPTED_CALL_TTL_SEC);
                }
                if (typeof store.registerUserCall === 'function') {
                    await store.registerUserCall(userId, callId, CallService.ACCEPTED_CALL_TTL_SEC);
                }
                for (const old of previous) {
                    await store.removeParticipant(callId, old);
                    if (typeof store.removeClientFromCall === 'function') await store.removeClientFromCall(old, callId);
                }
            } catch (e: any) {
                this.logger.warn(`[CallService] stateStore rejoin write failed for ${callId}/${clientId}: ${e?.message ?? e}`);
            }
        }
        return true;
    }

    /**
     * `join` — seat the sender in the lobby's call without ringing anyone.
     *
     * A page huddle has no invitees: whoever is in the lobby is in the call.
     * The first join registers the call (the joiner is its caller); every
     * later join, from anyone `authorize`/`lobbyGuard` admitted, takes an
     * atomic accepted seat (`claimAcceptedSeat`, as 0.105's `accepted`), so a
     * person holds one seat however many tabs join at once. The seat set is
     * what a call-scoped consumer (huddle chat) admits. Leaving is the
     * ordinary terminal `ended` verb aimed at yourself (it releases only the
     * leaver's seat; the last seat out ends the call). A join into a lobby
     * whose page huddle is already live adopts that call's id; seated peers
     * get `user-status: in-call` and the joiner an `active-call` naming the
     * real id and who is there.
     */
    private async handleLobbyJoin(clientId: string, payload: CallInvite): Promise<void> {
        const askedCallId = typeof payload.callId === 'string' ? payload.callId : '';
        const lobbyName = typeof payload.lobbyName === 'string' ? payload.lobbyName : '';
        if (!askedCallId || !lobbyName) { this.sendError(clientId, 'callId and lobbyName are required on join'); return; }
        const userId = await this.resolveActorUserId(clientId, payload, false);
        if (!userId) { this.sendError(clientId, 'join needs an authenticated user', { code: 'unauthenticated', action: 'join', callId: askedCallId, lobbyName }); return; }
        if (!await this.mayUseDmLobby(clientId, lobbyName)) {
            this.sendError(clientId, 'Not a member of this conversation', { code: 'not-a-member', action: 'join', callId: askedCallId, lobbyName });
            return;
        }
        // One huddle per lobby: a client whose status query predates the first
        // join minted its own call id. Seat it in the lobby's live page huddle
        // instead of registering a second call, and tell it the real id.
        let callId = askedCallId;
        let wonHuddleClaim = false;
        if (!(this.metaStore && await this.getDocumentMeta(askedCallId))) {
            try {
                const live = await this.buildActiveCallData(lobbyName);
                if (live.active === true && live.pageHuddle === true && typeof live.callId === 'string' && live.callId) callId = live.callId;
            } catch { /* the asked id stands */ }
            // Two first joiners arriving together both miss that check; the
            // lobby's huddle claim picks one id for both (0.140.0). It only
            // has to outlive the gap until the winner's call is registered,
            // after which the check above finds it.
            if (callId === askedCallId && typeof this.stateStore?.claimLobbyHuddle === 'function') {
                try {
                    callId = await this.stateStore.claimLobbyHuddle(lobbyName, askedCallId, CallService.LOBBY_HUDDLE_CLAIM_TTL_SEC);
                    wonHuddleClaim = callId === askedCallId;
                } catch (e: any) { this.logger.warn(`[CallService] claimLobbyHuddle failed for ${lobbyName}/${askedCallId}: ${e?.message ?? e}`); }
            }
        }
        if (this.metaStore && await this.getDocumentMeta(callId)) { this.sendError(clientId, 'A document call is joined with its own verbs', { action: 'join', callId, lobbyName }); return; }
        const existing = this.activeCalls.get(callId);
        let view: import('./CallStateStore').ActiveCallStateView | null = null;
        if (this.stateStore) { try { view = await this.stateStore.getCall(callId); } catch { /* local view stands */ } }
        if ((existing && existing.lobbyName !== lobbyName) || (view && view.lobbyName !== lobbyName)) {
            this.sendError(clientId, 'That call is in another lobby', { code: 'CALL_NOT_ACTIVE', action: 'join', callId, lobbyName });
            return;
        }
        const refuseSecondSeat = async (winner: { clientId: string; callerId?: string }) => {
            this.logger.info(`[CallService] refused second join of ${callId} from ${clientId}: ${userId} is already in the call on ${winner.clientId}`);
            const envelope: CallEvent = {
                type: 'call', action: 'ended',
                data: { callId: askedCallId, callerId: winner.callerId || existing?.callerId || userId, lobbyName, userId, reason: 'answered-elsewhere' },
                timestamp: new Date().toISOString(),
            };
            try { await Promise.resolve(this.messageRouter.sendToClient(clientId, envelope)); } catch { /* socket gone */ }
        };
        const elsewhere = this.sameUserSeatedElsewhere(clientId, callId, view);
        if (elsewhere) { await refuseSecondSeat(elsewhere); return; }
        let claimed = false;
        if (this.stateStore?.claimAcceptedSeat) {
            const claim = async (departed?: string) => this.stateStore!.claimAcceptedSeat!(callId, clientId, userId, lobbyName, departed);
            let result = await claim();
            if (!result.accepted && !result.winnerClientId && !view) {
                // No call yet: this join creates it, then takes its seat the
                // same way every later join does.
                await this.stateStore.registerParticipant(callId, clientId, userId, lobbyName, [], typeof payload.channel === 'string' ? payload.channel : undefined);
                result = await claim();
            }
            if (!result.accepted && result.winnerClientId && await this.seatIsVacated(callId, result.winnerClientId)) {
                if (this.messageRouter.isReady?.() === false) return;
                result = await claim(result.winnerClientId);
            }
            if (this.messageRouter.isReady?.() === false) return;
            if (!result.accepted) {
                if (result.winnerClientId && result.winnerClientId !== clientId) {
                    // Lost a same-person race that the create step had already
                    // listed this socket in: take it back out.
                    try { await this.stateStore.removeParticipant(callId, clientId); } catch { /* best-effort */ }
                    await refuseSecondSeat({ clientId: result.winnerClientId });
                } else {
                    this.sendError(clientId, 'The call is no longer active', { code: 'CALL_NOT_ACTIVE', action: 'join', callId, lobbyName });
                }
                return;
            }
            claimed = true;
        }
        const write = this.registerParticipant(callId, clientId, existing?.callerId || view?.callerId || userId, lobbyName, [], !claimed, typeof payload.channel === 'string' ? payload.channel : undefined);
        if (claimed) this.storeMirrored.add(callId);
        this.participantUserIds.set(clientId, userId);
        const seated = this.activeCalls.get(callId);
        if (seated) {
            (seated.seatedUserIds ??= new Set()).add(userId);
            if (view) seated.callerId = view.callerId;
        }
        await write;
        if (this.stateStore) {
            if (typeof this.stateStore.registerUserCall === 'function') {
                void this.stateStore.registerUserCall(userId, callId, CallService.ACCEPTED_CALL_TTL_SEC)
                    .catch((e: any) => this.logger.warn(`[CallService] registerUserCall failed for ${userId}/${callId}: ${e?.message ?? e}`));
            }
            let lobbyIndexed: Promise<unknown> = Promise.resolve();
            if (typeof this.stateStore.registerLobbyCall === 'function') {
                lobbyIndexed = this.stateStore.registerLobbyCall(lobbyName, callId, CallService.ACCEPTED_CALL_TTL_SEC)
                    .catch((e: any) => this.logger.warn(`[CallService] registerLobbyCall failed for ${lobbyName}/${callId}: ${e?.message ?? e}`));
            }
            // A lobby call is live while anyone is seated: resume and
            // status must treat it as accepted, not as an unanswered invite.
            if (typeof this.stateStore.markAccepted === 'function') {
                await this.stateStore.markAccepted(callId, CallService.ACCEPTED_CALL_TTL_SEC);
            }
            // The live-call check finds the huddle from here on, so the claim
            // that covered the gap goes; a later join after the call ends
            // starts a fresh one.
            if (wonHuddleClaim && typeof this.stateStore.releaseLobbyHuddle === 'function') {
                const store = this.stateStore;
                void lobbyIndexed.then(() => store.releaseLobbyHuddle!(lobbyName, callId))
                    .catch((e: any) => this.logger.warn(`[CallService] releaseLobbyHuddle failed for ${lobbyName}/${callId}: ${e?.message ?? e}`));
            }
        }
        this.acceptedCallIds.add(callId);
        // Everyone already seated hears the newcomer (their roster), and the
        // newcomer is told the call it is really in and who is there.
        try {
            const seatedNow = this.activeCalls.get(callId);
            const others = new Set<string>(seatedNow ? seatedNow.participantClientIds : []);
            if (this.stateStore) { try { for (const c of (await this.stateStore.getCall(callId))?.participantClientIds ?? []) others.add(c); } catch { /* local view */ } }
            others.delete(clientId);
            if (others.size > 0) {
                await this.sendToClients(Array.from(others), {
                    type: 'call', action: 'user-status',
                    data: {
                        callId, callerId: userId, userId, lobbyName, status: 'in-call',
                        ...(typeof payload.callerName === 'string' && payload.callerName ? { displayName: payload.callerName } : {}),
                    },
                    timestamp: new Date().toISOString(),
                });
            }
            if (callId !== askedCallId || others.size > 0) {
                await this.sendToClients([clientId], {
                    type: 'call', action: 'active-call',
                    data: await this.buildActiveCallData(lobbyName),
                    timestamp: new Date().toISOString(),
                });
            }
        } catch (e: any) {
            this.logger.warn(`[CallService] join roster push failed for ${callId}: ${e?.message ?? e}`);
        }
        this.recordCallActionMetric('join', 'targeted');
    }

    /** The store still has a seat for this socket, and nobody is on it: held for a joint drop's grace, or known to be gone. */
    private async seatIsVacated(callId: string, clientId: string): Promise<boolean> {
        if (this.graceHeldClients.get(callId)?.has(clientId) || this.messageRouter.isClientLive?.(clientId) === false) return true;
        return !!this.isClientAliveHook && await this.isClientAliveHook(clientId) === false;
    }

    /**
     * The live socket of the sender's own user that is already a participant
     * of `callId`, other than the sender — or null. A socket this node knows
     * to be closed (isClientLive false) does not count, so a refresh whose
     * old socket has not finished closing still gets back in. Neither does
     * one a joint drop holds on the roster (D-9): it is there for the call's
     * record, and its person is the one asking.
     */
    private sameUserSeatedElsewhere(
        clientId: string,
        callId: string,
        storeView: { participantClientIds: string[]; callerId: string } | null,
    ): { clientId: string; userId: string; callerId: string } | null {
        const userId = this.userOfClient(clientId);
        if (!userId) return null;
        const members = new Set<string>(storeView?.participantClientIds ?? []);
        const local = this.activeCalls.get(callId);
        if (local) for (const cid of local.participantClientIds) members.add(cid);
        const callerId = local?.callerId || storeView?.callerId || '';
        members.delete(clientId);
        for (const cid of members) {
            if (this.userOfClient(cid) !== userId || this.graceHeldClients.get(callId)?.has(cid)) continue;
            if (typeof this.messageRouter.isClientLive === 'function') {
                try { if (this.messageRouter.isClientLive(cid) === false) continue; } catch { /* treat as live */ }
            }
            return { clientId: cid, userId, callerId };
        }
        return null;
    }

    /**
     * Pull the target user-id list out of a call payload. Returns a deduped
     * array — empty means the call should be broadcast.
     */
    normalizeTargetUserIds(payload: CallInvite): string[] {
        const out = new Set<string>();
        if (Array.isArray(payload.targetUserIds)) {
            for (const id of payload.targetUserIds) {
                if (typeof id === 'string' && id.length) out.add(id);
            }
        }
        return Array.from(out);
    }

    /**
     * Return the clientIds of every connected client authenticated as any of
     * the provided userIds, excluding the sender. Delegates to MessageRouter's
     * `getClientsByUserId` seam — that method is now Redis-backed and async,
     * so this helper is async too. Cross-node routing happens transparently
     * inside `messageRouter.sendToClient(clientId, ...)`.
     */
    /** A call that rang nobody: every user it knows is its caller or someone seated. */
    /** 0.157.0: the lobby a call belongs to, from this node or the shared store. */
    private async callLobbyName(callId: string): Promise<string | null> {
        const local = this.activeCalls.get(callId);
        if (local?.lobbyName) return local.lobbyName;
        if (!this.stateStore) return null;
        try { return (await this.stateStore.getCall(callId))?.lobbyName ?? null; }
        catch { return null; }
    }

    /** Whose socket this is, as far as this node knows. */
    private userOfClient(clientId: string): string | null {
        if (typeof this.messageRouter.getUserIdForClient === 'function') {
            try {
                const uid = this.messageRouter.getUserIdForClient(clientId);
                if (typeof uid === 'string' && uid) return uid;
            } catch { /* fall through */ }
        }
        return this.participantUserIds.get(clientId) ?? null;
    }

    /**
     * The grace for `gone` is over and the call goes on without them: whoever is in it was told "reconnecting" and hears now that they
     * left. Nothing is said when they are back, or when a seat on another node might be theirs.
     */
    private async tellGone(callId: string, gone: { userId: string | null; clientId: string } | undefined): Promise<void> {
        if (!gone?.userId || this.messageRouter.isReady?.() === false) return;
        const state = this.activeCalls.get(callId);
        const view = await this.stateStore?.getCall(callId).catch(() => null);
        const seats = new Set([...(state?.participantClientIds ?? []), ...(view?.participantClientIds ?? [])]);
        const people = Array.from(seats, (cid) => this.userOfClient(cid));
        if (seats.size === 0 || people.includes(gone.userId) || (seats.size > 1 && people.includes(null))) return;
        const at = { callId, callerId: state?.callerId ?? view?.callerId ?? '', lobbyName: state?.lobbyName ?? view?.lobbyName ?? '' };
        const envelope: CallEvent = {
            type: 'call',
            action: 'user-status',
            data: { ...at, status: 'left', userId: gone.userId, reason: 'rejoin-grace-expired' },
            timestamp: new Date().toISOString(),
        };
        const notifiedClientIds: string[] = [];
        for (const cid of state?.participantClientIds ?? []) {
            try {
                if (await Promise.resolve(this.messageRouter.sendToClient(cid, envelope)) !== false) notifiedClientIds.push(cid);
            } catch { /* best-effort */ }
        }
        const payload: CrossNodeDepartedPayload = {
            ...at, departedClientId: gone.clientId, departedUserId: gone.userId, callContinues: true, reason: 'rejoin-grace-expired', notifiedClientIds,
        };
        try { await this.crossNodePubSub?.publish(CROSS_NODE_DEPARTED_TOPIC, JSON.stringify(payload)); } catch { /* best-effort */ }
    }

    /** May one person be alone in a call of this lobby? In a meeting room always, on a page unless the call rang somebody, in a DM never. */
    private oneMayStay(lobbyName: string, rang: boolean): boolean {
        const kind = lobbyConversationKind(lobbyName);
        return kind === 'room' || (kind !== 'dm' && !rang);
    }

    /** 0.157.0: did this call ring anyone (as opposed to a page huddle)? */
    private rangSomeone(state: ActiveCallState): boolean {
        // `targetUserIds` is not evidence: an `accepted` names its peers there.
        return (state.originalTargetUserIds?.length ?? 0) > 0
            || (state.rungUserIds?.size ?? 0) > 0;
    }

    private isOpenHuddle(callId: string, members: { clientIds: Set<string>; userIds: Set<string> }): boolean {
        const local = this.activeCalls.get(callId);
        const rung = [
            ...(local?.originalTargetUserIds ?? []),
            ...(local?.targetUserIds ?? []),
            ...(local?.rungUserIds ?? []),
        ];
        if (rung.length > 0) return false;
        // Without a local view, the shared store's targets are in `userIds`
        // alongside the caller; a call whose only known user is its caller,
        // or whose users are all seated, rang nobody.
        const seated = new Set<string>();
        for (const cid of members.clientIds) {
            const u = this.participantUserIds.get(cid);
            if (u) seated.add(u);
        }
        if (local?.callerId) seated.add(local.callerId);
        for (const u of local?.seatedUserIds ?? []) seated.add(u);
        if (!local) return members.userIds.size <= 1;
        return [...members.userIds].every((u) => seated.has(u));
    }

    /**
     * 0.146.0: a room walk-in call has no invite to register it — people in
     * a `room:` lobby announce themselves with `participant-state`. That
     * announcement enters the room (the lobby itself was already judged by
     * `authorize` / `calls({ lobbyGuard })`); a leaving verb leaves it. The
     * room's present connections are who its signals reach, and only they
     * may send one. Returns the members as they were before a departure, or
     * null when the sender is not present.
     */
    private roomLobbySignal(
        lobby: string,
        clientId: string,
        userId: string,
        action: CallAction,
        payload: CallInvite,
    ): { clientIds: Set<string>; userIds: Set<string> } | null {
        const status = (payload as { status?: unknown }).status;
        const leaving = action === 'ended' || action === 'cancelled' || action === 'declined'
            || ((action === 'user-status' || action === 'participant-state') && status === 'left');
        let present = this.roomLobbyPresence.get(lobby);
        if (!present?.has(clientId)) {
            if (action !== 'participant-state' || leaving) return null;
            if (!present) { present = new Map(); this.roomLobbyPresence.set(lobby, present); }
            present.set(clientId, userId);
        }
        const members = { clientIds: new Set(present.keys()), userIds: new Set([...present.values()].filter(Boolean)) };
        if (leaving) {
            present.delete(clientId);
            if (present.size === 0) this.roomLobbyPresence.delete(lobby);
        }
        return members;
    }

    /**
     * 0.146.0: the connections a signal on a call reaches — the members'
     * sockets (named `targets` narrowed to members, else all of them), never
     * the sender's own.
     */
    private async memberRecipients(
        members: { clientIds: Set<string>; userIds: Set<string> },
        targets: string[],
        excludeClientId: string,
    ): Promise<string[]> {
        const users = targets.length > 0 ? targets.filter((u) => members.userIds.has(u)) : Array.from(members.userIds);
        const out = new Set<string>(users.length > 0 ? await this.findClientsForUsers(users, excludeClientId) : []);
        if (targets.length === 0) {
            for (const cid of members.clientIds) if (cid !== excludeClientId) out.add(cid);
        }
        return Array.from(out);
    }

    async findClientsForUsers(userIds: string[], excludeClientId: string): Promise<string[]> {
        if (!this.messageRouter || typeof this.messageRouter.getClientsByUserId !== 'function') {
            return [];
        }
        const matches = await Promise.resolve(
            this.messageRouter.getClientsByUserId(userIds, excludeClientId),
        );
        if (!Array.isArray(matches)) return [];
        // Liveness pre-filter — when the router exposes isClientLive,
        // drop any clientId whose local socket is NOT in OPEN readyState
        // BEFORE we try to deliver. Skipping these avoids inflating the
        // failure counter on sockets we already know are dead and stops
        // ringing tabs that crashed without their close handler firing.
        // Three-state contract: true=live, false=dead-local, null=not-
        // local (peer node or stale Redis index entry — we cannot tell
        // sync, so trust it and let sendToClient route cross-node).
        const isLive = typeof this.messageRouter.isClientLive === 'function'
            ? this.messageRouter.isClientLive.bind(this.messageRouter)
            : null;
        const filtered: string[] = [];
        const dropped: string[] = [];
        for (const m of matches as Array<{ clientId: string }>) {
            if (isLive) {
                const live = isLive(m.clientId);
                if (live === false) {
                    dropped.push(m.clientId);
                    continue;
                }
            }
            filtered.push(m.clientId);
        }
        if (dropped.length > 0) {
            this.logger.warn(
                `[CallService] findClientsForUsers dropped ${dropped.length} non-OPEN local client(s): [${dropped.join(', ')}]`,
            );
        }
        // Return the legacy `string[]` shape (clientIds only) — this is the
        // contract every existing call site expects.
        return filtered;
    }

    /**
     * Fire the optional recordCallAction hook. Wrapped in try/catch so a
     * misbehaving consumer sink can never break call routing.
     */
    recordCallActionMetric(action: CallAction, targetKind: 'targeted' | 'broadcast'): void {
        if (!this.recordCallActionHook) return;
        try {
            this.recordCallActionHook(action, targetKind);
        } catch (_e) {
            /* metrics are optional — fail open */
        }
    }

    /**
     * On WS disconnect, fire synthetic `ended` envelopes to every other
     * participant of any call this client was in. Without this, peers'
     * overlays would freeze on the last frame until they hang up
     * manually. Best-effort: failures to deliver are logged, not retried.
     */
    async handleDisconnect(clientId: string): Promise<void> {
        this.dropLobbyWatcher(clientId);
        for (const [lobby, present] of this.roomLobbyPresence) {
            if (present.delete(clientId) && present.size === 0) this.roomLobbyPresence.delete(lobby);
        }
        if (this.messageRouter.isReady?.() === false) {
            // Retirement after transport/lease loss cannot end a shared call
            // or revoke the user's durable seat/history. A new owner proves
            // old connections dead during authenticated atomic recovery.
            this.participantUserIds.delete(clientId);
            this.clientToCalls.delete(clientId);
            return;
        }
        // W3 — drop any room-membership dedup entries for this client.
        // RoomService has its own `handleDisconnect` (wired via the
        // services map) that handles the actual member-left fan-out;
        // here we only need to clean our local mirroring bookkeeping
        // so reconnects don't get treated as already-joined.
        if (this.roomMembershipMirrored.size > 0) {
            const suffix = `|${clientId}`;
            for (const key of this.roomMembershipMirrored) {
                if (key.endsWith(suffix)) this.roomMembershipMirrored.delete(key);
            }
        }
        // PR-W2.1 (completion) — union the local reverse-index with the
        // cluster-wide one. After a hot restart the local Map is cold;
        // without the stateStore fallback we'd skip cleanup + cross-
        // node fan-out entirely for any call the client had previously
        // accepted on a now-restarted node.
        const callIdSet = new Set<string>();
        const localSet = this.clientToCalls.get(clientId);
        if (localSet) for (const id of localSet) callIdSet.add(id);
        if (this.stateStore && typeof this.stateStore.getCallsForClient === 'function') {
            try {
                const cluster = await this.stateStore.getCallsForClient(clientId);
                for (const id of cluster) callIdSet.add(id);
            } catch (e: any) {
                this.logger.warn(`[CallService] handleDisconnect getCallsForClient failed for ${clientId}: ${e?.message ?? e}`);
            }
        }
        if (callIdSet.size === 0) { this.participantUserIds.delete(clientId); return; }
        for (const callId of callIdSet) {
            const docMeta = await this.getDocumentMeta(callId);
            if (docMeta) {
                await this.handleDocumentDisconnect(callId, docMeta, clientId);
                continue;
            }
            const unlock = await this.lockDisconnect(callId);
            try {
            const state = this.activeCalls.get(callId);
            // PR-W2.1 (completion) — when local cache is cold (cluster-
            // only entry from getCallsForClient), still publish the
            // cross-node departure + clean stateStore. The peer-node
            // handleCrossNodeDeparted will notify its own local peers.
            let callerIdForPayload = '';
            let lobbyNameForPayload = '';
            // Asked while the router still maps the socket to its user.
            const departedUserId = (typeof this.messageRouter.getUserIdForClient === 'function'
                ? this.messageRouter.getUserIdForClient(clientId)
                : null) ?? this.participantUserIds.get(clientId) ?? null;
            const notifiedClientIds: string[] = [];
            // F1 (2026-08-21) — participant-grain departure. The previous
            // implementation unconditionally broadcast a synthetic `ended`
            // and forgetCall()'d the whole call for EVERY disconnect: in a
            // 3-person call the first person to drop (or refresh!) deleted
            // server state for everyone and kicked every surviving peer.
            // Compute how many participants remain (cluster view preferred,
            // local cache fallback) and only tear the call down when the
            // departure leaves <=1 participant — otherwise the survivors
            // get a `user-status: left` and the call lives on, which is
            // what multi-party calls and refresh-rejoin both require.
            let remainingAfterDeparture = 0;
            if (this.stateStore) {
                try {
                    const view = await this.stateStore.getCall(callId);
                    if (view) {
                        remainingAfterDeparture = view.participantClientIds
                            .filter((cid) => cid !== clientId).length;
                        callerIdForPayload = view.callerId || callerIdForPayload;
                        lobbyNameForPayload = view.lobbyName || lobbyNameForPayload;
                    }
                } catch { /* fall through to local cache */ }
            }
            if (state) {
                const localRemaining = Array.from(state.participantClientIds)
                    .filter((cid) => cid !== clientId).length;
                remainingAfterDeparture = Math.max(remainingAfterDeparture, localRemaining);
            }
            const callContinues = remainingAfterDeparture >= 2;
            // D-9 — the last socket dropping while a rejoin grace is already
            // running (locally, or on the node that holds the other socket)
            // is the same outage as the first drop: join that grace instead
            // of ending the call at once. Before 0.160.0 two sockets that
            // closed together ended the call the moment the second one went.
            const graceUntil = this.rejoinGraceTimers.has(callId)
                ? (this.rejoinGraceInfo.get(callId)?.until ?? Date.now() + this.rejoinGraceMs)
                : (this.crossNodeGraceUntil.get(callId) ?? 0);
            const jointDrop = !callContinues
                && this.rejoinGraceMs > 0
                && remainingAfterDeparture === 0
                && graceUntil > Date.now();
            // F2 — rejoin grace: a departure that would END the call
            // (<=1 remaining) defers teardown so a refreshing peer can
            // re-register. Treated like a continue for envelope +
            // participant-removal purposes; the synthetic ended fires
            // from the grace timer only if nobody comes back.
            const graceDeferred = !callContinues
                && this.rejoinGraceMs > 0
                && (remainingAfterDeparture >= 1 || jointDrop);

            if (state) {
                callerIdForPayload = state.callerId;
                lobbyNameForPayload = state.lobbyName;
                const envelope: CallEvent = (callContinues || graceDeferred)
                    ? {
                        type: 'call',
                        action: 'user-status',
                        data: {
                            callId,
                            callerId: state.callerId,
                            lobbyName: state.lobbyName,
                            status: 'left',
                            userId: departedUserId,
                            reason: 'peer-disconnected',
                            ...(graceDeferred ? { rejoinGraceMs: this.rejoinGraceMs } : {}),
                        },
                        timestamp: new Date().toISOString(),
                    }
                    : {
                        type: 'call',
                        action: 'ended',
                        data: {
                            callId,
                            callerId: state.callerId,
                            lobbyName: state.lobbyName,
                            reason: 'peer-disconnected',
                        },
                        timestamp: new Date().toISOString(),
                    };
                for (const peerClientId of state.participantClientIds) {
                    if (peerClientId === clientId) continue;
                    try {
                        const delivered = await Promise.resolve(this.messageRouter.sendToClient(peerClientId, envelope));
                        if (delivered !== false) notifiedClientIds.push(peerClientId);
                    } catch (e: any) {
                        this.logger.warn(
                            `CallService.handleDisconnect: failed to notify peer ${peerClientId} of ${clientId}'s exit from ${callId}: ${e?.message ?? e}`,
                        );
                    }
                }
                this.logger.info(
                    `CallService: client ${clientId} dropped; sent ${(callContinues || graceDeferred) ? "'user-status: left'" : "synthetic 'ended'"} to ${state.participantClientIds.size - 1} local peer(s) of call ${callId} (remaining=${remainingAfterDeparture}${graceDeferred ? `, rejoin grace ${this.rejoinGraceMs}ms` : ''})`,
                );
            } else if (this.stateStore) {
                // Cluster-only entry — pull authoritative metadata so the
                // cross-node payload carries the right callerId/lobby for
                // the peer's notify envelope.
                try {
                    const view = await this.stateStore.getCall(callId);
                    if (view) {
                        callerIdForPayload = view.callerId;
                        lobbyNameForPayload = view.lobbyName;
                    }
                } catch { /* best-effort */ }
                this.logger.info(
                    `CallService: client ${clientId} dropped; no local state for call ${callId} — cluster-only, publishing cross-node departure`,
                );
            }
            // P1 — publish a cross-node departure so peer nodes that
            // hold OTHER participants of this call (multi-replica
            // deployments) can fire their own local synthetic ended.
            // Without this, peers on different nodes never get notified.
            if (this.crossNodePubSub) {
                try {
                    const payload: CrossNodeDepartedPayload = {
                        callId,
                        departedClientId: clientId,
                        callerId: callerIdForPayload,
                        lobbyName: lobbyNameForPayload,
                        // Grace-deferred counts as continuing for peers —
                        // they prune the departed client; the final ended
                        // (if the grace expires) fans out from this node.
                        callContinues: callContinues || graceDeferred,
                        departedUserId,
                        ...(graceDeferred ? { rejoinGraceMs: this.rejoinGraceMs } : {}),
                        notifiedClientIds,
                    };
                    await Promise.resolve(
                        this.crossNodePubSub.publish(CROSS_NODE_DEPARTED_TOPIC, JSON.stringify(payload)),
                    );
                    // Structured info log on successful publish: operators need
                    // to trace a disconnect through the cluster ("did the peer
                    // even hear about this departure?"). Without this line, the
                    // only signal is a metric — you can't grep for the specific
                    // call/client without the warn-on-error path firing. Logged
                    // at info because cross-node departure is a state change,
                    // not a hot-path per-message event (fires once per WS close
                    // per active call — bounded).
                    this.logger.info('[CallService] cross-node departure published', {
                        topic: CROSS_NODE_DEPARTED_TOPIC,
                        callId,
                        departedClientId: clientId,
                        callerId: callerIdForPayload || null,
                        lobbyName: lobbyNameForPayload || null,
                    });
                } catch (e: any) {
                    this.logger.warn('[CallService] cross-node departure publish failed', {
                        topic: CROSS_NODE_DEPARTED_TOPIC,
                        callId,
                        departedClientId: clientId,
                        errorMessage: e?.message ?? String(e),
                    });
                }
            }
            if (jointDrop) {
                // Join the running grace; it keeps its deadline and the
                // person it first waited for.
                if (!this.rejoinGraceTimers.has(callId)) {
                    this.scheduleGraceEnd(callId, clientId, Math.max(0, graceUntil - Date.now()));
                    this.rejoinGraceInfo.set(callId, { userId: departedUserId, clientId, until: graceUntil });
                }
                this.logger.info(`[CallService] call ${callId} lost its last socket ${clientId} during a rejoin grace; holding it until ${new Date(graceUntil).toISOString()}`);
            } else if (graceDeferred) {
                this.scheduleGraceEnd(callId, clientId);
                this.rejoinGraceInfo.set(callId, {
                    userId: departedUserId,
                    clientId,
                    until: Date.now() + this.rejoinGraceMs,
                });
            }
            if (lobbyNameForPayload) this.publishLobby(lobbyNameForPayload);
            if (state) this.publishCallLobbies(state);
            if (callContinues || graceDeferred) {
                // F1 — participant-grain removal: drop ONLY the departed
                // client; the call (and every other participant's state)
                // survives. This is the same removal the clean-exit
                // `ended`/`declined` path performs.
                if (state) state.participantClientIds.delete(clientId);
                if (jointDrop) {
                    // D-9 — removing the last roster entry deletes the call's
                    // record, and a rejoin (on any node) then finds no call
                    // to resume. Hold the departed client on the store's
                    // roster; the grace timer never counts it and purges it.
                    // (Without a store the set only marks the joint drop.)
                    let held = this.graceHeldClients.get(callId);
                    if (!held) { held = new Set(); this.graceHeldClients.set(callId, held); }
                    held.add(clientId);
                } else if (this.stateStore) {
                    // Both halves of the store: the call's roster AND the
                    // client's reverse index. Dropping only the index left
                    // the departed client on the roster, so when two people
                    // closed their tabs together the grace timer re-read a
                    // roster of two, decided they had "rejoined", and the
                    // call lived on with nobody in it — a ghost call that
                    // never ended and a card that never stopped saying live.
                    // Awaited (D-9): a disconnect of the same call waiting on
                    // the lock must read this departure, not the old roster.
                    await this.stateStore.removeParticipant(callId, clientId)
                        .catch((e: any) => this.logger.warn(`[CallService] stateStore.removeParticipant failed for ${callId}/${clientId}: ${e?.message ?? e}`));
                    if (typeof this.stateStore.removeClientFromCall === 'function') {
                        await this.stateStore.removeClientFromCall(clientId, callId)
                            .catch((e: any) => this.logger.warn(`[CallService] stateStore.removeClientFromCall failed for ${clientId}/${callId}: ${e?.message ?? e}`));
                    }
                }
            } else {
                this.forgetCall(callId);
                // forgetCall above is a no-op when local state is missing
                // (cluster-only callId). Ensure cluster-wide cleanup still
                // fires so peer nodes can converge on a terminal state.
                if (!this.activeCalls.has(callId) && this.stateStore) {
                    if (typeof this.stateStore.removeClientFromCall === 'function') {
                        void this.stateStore.removeClientFromCall(clientId, callId)
                            .catch((e: any) => this.logger.warn(`[CallService] stateStore.removeClientFromCall failed for ${clientId}/${callId}: ${e?.message ?? e}`));
                    } else {
                        void this.stateStore.removeParticipant(callId, clientId)
                            .catch((e: any) => this.logger.warn(`[CallService] stateStore.removeParticipant failed for ${callId}/${clientId}: ${e?.message ?? e}`));
                    }
                }
            }
            } finally {
                unlock();
            }
        }
        this.clientToCalls.delete(clientId);
        this.participantUserIds.delete(clientId);
    }

    /** D-9 — serialize disconnects of one call (see `disconnectLocks`). */
    private async lockDisconnect(callId: string): Promise<() => void> {
        const prev = this.disconnectLocks.get(callId) ?? Promise.resolve();
        let release!: () => void;
        const mine = new Promise<void>((r) => { release = r; });
        const tail = prev.then(() => mine);
        this.disconnectLocks.set(callId, tail);
        await prev;
        return () => {
            release();
            if (this.disconnectLocks.get(callId) === tail) this.disconnectLocks.delete(callId);
        };
    }

    /** D-9 — remember a rejoin grace another node started, so this node's
     *  last drop of the same call joins it. A terminal departure clears it. */
    private noteCrossNodeGrace(evt: CrossNodeDepartedPayload): void {
        if (!evt || typeof evt.callId !== 'string') return;
        if (evt.callContinues && typeof evt.rejoinGraceMs === 'number' && evt.rejoinGraceMs > 0) {
            this.crossNodeGraceUntil.set(evt.callId, Date.now() + evt.rejoinGraceMs);
        } else if (!evt.callContinues) {
            this.crossNodeGraceUntil.delete(evt.callId);
        }
    }

    /** D-9 — take the clients a joint-drop grace held on the store's roster
     *  off it (the grace decided, or the call ended). */
    private purgeGraceHeld(callId: string): void {
        const held = this.graceHeldClients.get(callId);
        if (!held) return;
        this.graceHeldClients.delete(callId);
        const store = this.stateStore;
        if (!store) return;
        for (const cid of held) {
            void store.removeParticipant(callId, cid)
                .catch((e: any) => this.logger.warn(`[CallService] purge of held ${cid} from ${callId} failed: ${e?.message ?? e}`));
            if (typeof store.removeClientFromCall === 'function') {
                void store.removeClientFromCall(cid, callId)
                    .catch((e: any) => this.logger.warn(`[CallService] purge of held ${cid} index for ${callId} failed: ${e?.message ?? e}`));
            }
        }
    }

    /**
     * The name attachRealtime's socket handler calls on close (the
     * realtime-examples gateway calls `handleDisconnect || onClientDisconnect`,
     * so it reaches the same code either way). Without it a socket that
     * closed under attachRealtime never left its call: the roster kept it and
     * `status` answered with a participant nobody could reach.
     */
    async onClientDisconnect(clientId: string): Promise<void> {
        return this.handleDisconnect(clientId);
    }

    /**
     * F2 — deferred end-of-call. Fires rejoinGraceMs after a departure
     * left the call with <=1 participants and nobody re-registered. One
     * person who may be alone in it (`oneMayStay`) keeps the call.
     * Sends the synthetic `ended` to whoever is still around, fans the
     * terminal departure cross-node, and forgets the call.
     */
    private scheduleGraceEnd(callId: string, departedClientId: string, delayMs: number = this.rejoinGraceMs): void {
        const existing = this.rejoinGraceTimers.get(callId);
        if (existing) clearTimeout(existing);
        // The call ended when they dropped; the grace is how long we waited
        // to be sure. A record that counts the wait says the call ran 30s
        // longer than anyone was in it.
        const departedAt = Date.now();
        const timer = setTimeout(() => {
            if (this.messageRouter.isReady?.() === false) return;
            this.rejoinGraceTimers.delete(callId);
            const awaited = this.rejoinGraceInfo.get(callId);
            this.rejoinGraceInfo.delete(callId);
            void (async () => {
                const state = this.activeCalls.get(callId);
                // Re-check: a rejoin that raced the timer (or a clean
                // ended) may have already resolved the call.
                let remaining = state ? state.participantClientIds.size : 0;
                const roster = new Set<string>(state ? state.participantClientIds : []);
                let lobbyName = state?.lobbyName ?? '';
                let rang = !!state && this.rangSomeone(state);
                if (this.stateStore) {
                    try {
                        const view = await this.stateStore.getCall(callId);
                        if (view) {
                            if (!state) { lobbyName = view.lobbyName; rang = (view.targetUserIds?.length ?? 0) > 0; }
                            // D-9: clients a joint drop held on the roster
                            // are gone; they never count as a rejoin.
                            const held = this.graceHeldClients.get(callId);
                            const live = view.participantClientIds.filter((cid) => !held?.has(cid));
                            remaining = Math.max(remaining, live.length);
                            for (const cid of live) roster.add(cid);
                        }
                    } catch { /* local view stands */ }
                }
                this.purgeGraceHeld(callId);
                // The grace is over either way: watchers see who is left.
                if (state) this.publishCallLobbies(state);
                if (remaining >= 2) return; // rejoined — call lives
                // Whoever waits on a page or in a meeting room goes on waiting, as they do when the other one leaves.
                if (remaining === 1 && this.oneMayStay(lobbyName, rang) && !await this.seatIsVacated(callId, Array.from(roster)[0]!)) {
                    await this.tellGone(callId, awaited);
                    return;
                }
                if (this.messageRouter.isReady?.() === false) return;
                const envelope: CallEvent = {
                    type: 'call',
                    action: 'ended',
                    data: {
                        callId,
                        callerId: state?.callerId ?? '',
                        lobbyName: state?.lobbyName ?? '',
                        reason: 'rejoin-grace-expired',
                    },
                    timestamp: new Date().toISOString(),
                };
                const notifiedClientIds: string[] = [];
                if (state) {
                    for (const peerClientId of state.participantClientIds) {
                        try {
                            const delivered = await Promise.resolve(this.messageRouter.sendToClient(peerClientId, envelope));
                            if (delivered !== false) notifiedClientIds.push(peerClientId);
                        } catch { /* best-effort */ }
                    }
                }
                if (this.crossNodePubSub) {
                    try {
                        const payload: CrossNodeDepartedPayload = {
                            callId,
                            departedClientId,
                            callerId: state?.callerId ?? '',
                            lobbyName: state?.lobbyName ?? '',
                            callContinues: false,
                            reason: 'rejoin-grace-expired',
                            notifiedClientIds,
                            participantClientIds: Array.from(roster).filter((cid) => cid !== departedClientId),
                        };
                        await Promise.resolve(
                            this.crossNodePubSub.publish(CROSS_NODE_DEPARTED_TOPIC, JSON.stringify(payload)),
                        );
                    } catch { /* best-effort */ }
                }
                this.logger.info(`[CallService] rejoin grace expired — call ${callId} ended`);
                this.forgetCall(callId, 'cancelled', departedAt);
            })();
        }, delayMs);
        if (typeof (timer as any).unref === 'function') (timer as any).unref();
        this.rejoinGraceTimers.set(callId, timer);
        this.logger.info(`[CallService] call ${callId} entering rejoin grace (${delayMs}ms) after ${departedClientId} dropped`);
    }

    // -----------------------------------------------------------------
    // Invite sweep (runs on the `__leader:call-sweep` holder only)
    // -----------------------------------------------------------------

    /**
     * One sweep tick. Public so tests (and a consumer that wants a sweep on
     * demand) can drive it without waiting 15 s.
     *
     * Expiry is PER TARGET. Before 2026-09-24 the sweep forgot the whole call
     * the moment `inviteExpiresAt` passed, so one unanswered invitee in a
     * group call — or an unanswered mid-call invite — ended the call for
     * everyone, and on a two-replica gateway an accept on the other replica
     * never reached this node's `acceptedCallIds` at all. Now:
     *   - a call someone has accepted is never forgotten here; only the
     *     expired target's invite-replay entry is dropped;
     *   - an unanswered legacy (non-document) call still ends as a missed
     *     call, as before;
     *   - document calls are swept from the meta store: each ringing invite
     *     older than the TTL becomes `missed`, the inviter's clients get
     *     `invite-expired`, and the call itself is left alone;
     *   - roster entries whose client is provably dead (its replica is gone)
     *     are pruned when `isClientAlive` is wired.
     */
    async runInviteSweep(now: number = Date.now()): Promise<void> {
        if (this.messageRouter.isReady?.() === false) return;
        if (this.sweepRunning) return;
        this.sweepRunning = true;
        try {
            let docCallIds = new Set<string>();
            if (this.metaStore) {
                try { docCallIds = new Set(await this.metaStore.listCallIds()); }
                catch (e: any) { this.logger.warn(`[CallService] meta listCallIds failed: ${e?.message ?? e}`); }
            }
            await this.sweepLegacyInvites(now, docCallIds);
            if (this.metaStore) {
                for (const callId of docCallIds) {
                    try { await this.sweepDocumentCall(callId, now); }
                    catch (e: any) { this.logger.warn(`[CallService] document-call sweep failed for ${callId}: ${e?.message ?? e}`); }
                }
            }
            const dedupCutoff = now - INVITE_DEDUP_WINDOW_MS;
            for (const [k, ts] of this.recentInvites) {
                if (ts < dedupCutoff) this.recentInvites.delete(k);
            }
        } finally {
            this.sweepRunning = false;
        }
    }

    /** Legacy half of the sweep: this node's in-memory invite registry. */
    private async sweepLegacyInvites(now: number, docCallIds: Set<string>): Promise<void> {
        const expiredCallIds = new Set<string>();
        const expiredTargets: Array<{ userId: string; callId: string }> = [];
        for (const [userId, callIds] of this.activeInvitesByUserId) {
            for (const callId of callIds) {
                const state = this.activeCalls.get(callId);
                if (!state) { callIds.delete(callId); continue; }
                if (!(typeof state.inviteExpiresAt === 'number' && now > state.inviteExpiresAt)) continue;
                expiredTargets.push({ userId, callId });
            }
        }
        for (const { userId, callId } of expiredTargets) {
            const state = this.activeCalls.get(callId);
            if (!state) continue;
            // Document calls are never ended by a ring timing out: the meta
            // sweep marks the target missed. A call someone answered is not
            // ended either — only this target's replay entry goes.
            if (docCallIds.has(callId) || await this.callHasAcceptedParticipant(callId, state)) {
                this.dropInviteForUser(userId, callId);
            } else {
                expiredCallIds.add(callId);
            }
        }
        for (const callId of expiredCallIds) this.forgetCall(callId, 'no-answer');
        for (const [userId, callIds] of this.activeInvitesByUserId) {
            if (callIds.size === 0) this.activeInvitesByUserId.delete(userId);
        }
    }

    /** True when anyone besides the caller is (or was) in the call — checked
     *  locally and in the cluster store, because the accept may have landed on
     *  another replica. The store's accept marker comes first: while the
     *  callee is away in the rejoin grace the roster holds only the caller,
     *  and an answered call must not be ended as unanswered then. */
    private async callHasAcceptedParticipant(callId: string, state?: ActiveCallState): Promise<boolean> {
        if (this.acceptedCallIds.has(callId)) return true;
        if (state && state.participantClientIds.size > 1) return true;
        if (this.stateStore && typeof this.stateStore.isAccepted === 'function') {
            try { if (await this.stateStore.isAccepted(callId)) return true; } catch { /* roster check below */ }
        }
        if (this.stateStore) {
            try {
                const view = await this.stateStore.getCall(callId);
                if (view && view.participantClientIds.length > 1) return true;
            } catch { /* local view stands */ }
        }
        return false;
    }

    /** Drop one person's invite-replay entry for one call (local + store). */
    private dropInviteForUser(userId: string, callId: string): void {
        const set = this.activeInvitesByUserId.get(userId);
        if (set) {
            set.delete(callId);
            if (set.size === 0) this.activeInvitesByUserId.delete(userId);
        }
        if (this.stateStore && typeof this.stateStore.clearInviteForUser === 'function') {
            void this.stateStore.clearInviteForUser(userId, callId).catch(() => { /* best-effort */ });
        }
    }

    /** Meta half of the sweep, for one document call. */
    private async sweepDocumentCall(callId: string, now: number): Promise<void> {
        const store = this.metaStore!;
        const meta = await store.get(callId);
        if (!meta) {
            // Hash expired under its index entry — drop the index entry.
            await store.delete(callId);
            return;
        }
        let changed = false;
        for (const [userId, inv] of Object.entries(meta.invites)) {
            if (inv.state !== 'ringing' || now - inv.at <= CallService.INVITE_TTL_MS) continue;
            const missed: DocumentCallInvite = { ...inv, state: 'missed' };
            await store.markInvite(callId, userId, missed);
            meta.invites[userId] = missed;
            changed = true;
            this.dropInviteForUser(userId, callId);
            const inviter = inv.by || meta.hostUserId;
            // The inviter's row reads "Didn't answer"; the target's popover
            // closes on it even if its own timer started late.
            await this.sendToUsers([inviter, userId], {
                type: 'call',
                action: 'invite-expired',
                data: { callId, userId, inviteAt: inv.at },
                timestamp: new Date().toISOString(),
            });
            this.logger.info(`[CallService] ring to ${userId} in document call ${callId} expired (missed)`);
        }
        const pruned = await this.pruneDeadClients(callId, meta);
        if (pruned === 'ended') return;
        if (changed || pruned === 'changed') {
            const fresh = await store.get(callId);
            if (fresh) await this.broadcastCallMeta(fresh);
        }
    }

    /**
     * Remove roster entries whose client is provably dead — its replica went
     * away without running handleDisconnect, so nobody else will. Uses the
     * consumer's `isClientAlive` (the gateway checks the owning node's
     * heartbeat). Each person with no live connection left gets a synthetic
     * `user-status: left`; a call with nobody left ends.
     */
    private async pruneDeadClients(callId: string, meta: DocumentCallMeta): Promise<'none' | 'changed' | 'ended'> {
        if (!this.isClientAliveHook) return 'none';
        const members = await this.docCallMemberClientIds(callId);
        if (members.length === 0) return 'none';
        const dead: string[] = [];
        for (const cid of members) {
            let alive = true;
            try { alive = (await Promise.resolve(this.isClientAliveHook(cid))) !== false; }
            catch { alive = true; /* unknown is not dead */ }
            if (!alive) dead.push(cid);
        }
        if (dead.length === 0) return 'none';
        for (const cid of dead) this.removeClientFromCallEverywhere(callId, cid);
        const survivors = members.filter((c) => !dead.includes(c));
        if (survivors.length === 0) {
            await this.endDocumentCall(callId, meta, 'participants-lost');
            return 'ended';
        }
        const survivorUsers = new Set(survivors.map((c) => meta.clients?.[c]).filter(Boolean) as string[]);
        let presentingCleared = false;
        for (const cid of dead) {
            const uid = meta.clients?.[cid];
            if (!uid || survivorUsers.has(uid)) continue;
            this.clearDocLeaveTimer(callId, uid);
            await this.sendToClients(survivors, this.userStatusEnvelope(callId, meta, uid, 'left', 'node-lost'));
            if (meta.presenting?.userId === uid && !presentingCleared) {
                await this.metaStore!.setPresenting(callId, null);
                presentingCleared = true;
            }
        }
        void this.pushRosterToRinging(callId);
        this.logger.info(`[CallService] pruned ${dead.length} dead client(s) from document call ${callId}`);
        return 'changed';
    }

    // -----------------------------------------------------------------
    // Document calls (2026-09-24)
    // -----------------------------------------------------------------

    /** The authenticated user behind a client, or '' when the connection has
     *  none. 0.146.0: never what the payload claims — a document call's host
     *  powers used to fall back to `payload.userId`, so an unauthenticated
     *  socket could name itself the host. The parameters after `clientId` are
     *  kept for call-site compatibility and ignored. */
    private async resolveActorUserId(clientId: string, _payload?: CallInvite, _allowCallerId?: boolean): Promise<string> {
        if (typeof this.messageRouter.getUserIdForClient === 'function') {
            try {
                const uid = await Promise.resolve(this.messageRouter.getUserIdForClient(clientId));
                if (uid) return uid;
            } catch { /* no identity */ }
        }
        return '';
    }

    /** Longest caller name an invite or join carries (0.146.0). */
    static readonly MAX_CALLER_NAME = 80;

    /**
     * 0.146.0: `callerId` and `callerName` on an invite or join, from the
     * connection's auth context (`userId`, `displayName` ?? `name`), never the
     * frame. With no display name in the context the frame's name is dropped.
     * A connection with no authenticated user keeps the frame's values (the
     * anonymous-demo path; `calls({ verifyCaller })` refuses its invites), with
     * the name clamped.
     */
    private async stampCaller(clientId: string, payload: CallInvite): Promise<CallInvite> {
        const max = CallService.MAX_CALLER_NAME;
        const sender = resolveAuthSender(this.messageRouter, clientId, payload);
        const userId = sender?.userId || await this.resolveActorUserId(clientId);
        const out: CallInvite = { ...payload };
        if (!userId) {
            if (typeof out.callerName === 'string') out.callerName = out.callerName.slice(0, max);
            return out;
        }
        out.callerId = userId;
        if (sender?.displayName) out.callerName = sender.displayName.slice(0, max);
        else delete out.callerName;
        return out;
    }

    /**
     * 0.146.0: may this connection look at or enter `lobby`? Anyone for a
     * lobby that is not a DM; for a DM (`…:dm:a:b`, `…:dmg:<hash>`) only an
     * authenticated member. A hashed group whose members the host cannot
     * resolve (`resolveDmGroupMembers`) is closed to everyone.
     */
    private async mayUseDmLobby(clientId: string, lobby: string): Promise<boolean> {
        if (lobbyConversationKind(lobby) !== 'dm') return true;
        const userId = await this.resolveActorUserId(clientId);
        if (!userId) return false;
        const resolveGroup = this.resolveDmGroupMembers;
        const members = dmLobbyMembers(lobby, resolveGroup ? { resolveGroup } : {});
        return !!members && members.includes(userId);
    }

    /**
     * 0.146.0: who a call's signals may reach, and so who may send them: the
     * connections seated in it and the users it involves (caller, everyone
     * invited or rung, everyone seated). Null for a call this node and the
     * shared store do not know.
     */
    private async callMembers(callId: string | undefined): Promise<{ clientIds: Set<string>; userIds: Set<string> } | null> {
        if (!callId) return null;
        const local = this.activeCalls.get(callId);
        let view: import('./CallStateStore').ActiveCallStateView | null = null;
        if (this.stateStore) {
            try { view = await this.stateStore.getCall(callId); } catch { /* local view stands */ }
        }
        if (!local && !view) return null;
        const clientIds = new Set<string>();
        const userIds = new Set<string>();
        const addUser = (u: unknown) => { if (typeof u === 'string' && u) userIds.add(u); };
        for (const cid of local?.participantClientIds ?? []) clientIds.add(cid);
        for (const cid of view?.participantClientIds ?? []) clientIds.add(cid);
        addUser(local?.callerId);
        addUser(view?.callerId);
        for (const u of local?.originalTargetUserIds ?? []) addUser(u);
        for (const u of local?.targetUserIds ?? []) addUser(u);
        for (const u of local?.rungUserIds ?? []) addUser(u);
        for (const u of local?.seatedUserIds ?? []) addUser(u);
        for (const u of view?.targetUserIds ?? []) addUser(u);
        for (const cid of clientIds) addUser(this.participantUserIds.get(cid));
        return { clientIds, userIds };
    }

    private async getDocumentMeta(callId: string | undefined): Promise<DocumentCallMeta | null> {
        if (!this.metaStore || !callId) return null;
        try { return await this.metaStore.get(callId); }
        catch (e: any) {
            this.logger.warn(`[CallService] meta read failed for ${callId}: ${e?.message ?? e}`);
            return null;
        }
    }

    /** Participant = the host, anyone whose invite is `accepted`, or a
     *  connection the call has seen. */
    private isDocParticipant(meta: DocumentCallMeta, userId: string, clientId: string): boolean {
        if (userId && meta.hostUserId === userId) return true;
        if (userId && meta.invites[userId]?.state === 'accepted') return true;
        return !!meta.clients && Object.prototype.hasOwnProperty.call(meta.clients, clientId);
    }

    /** Connections currently in the call, cluster-wide (store) plus this
     *  node's cache. */
    private async docCallMemberClientIds(callId: string): Promise<string[]> {
        const out = new Set<string>();
        const local = this.activeCalls.get(callId);
        if (local) for (const cid of local.participantClientIds) out.add(cid);
        if (this.stateStore) {
            try {
                const view = await this.stateStore.getCall(callId);
                if (view) for (const cid of view.participantClientIds) out.add(cid);
            } catch { /* local view stands */ }
        }
        return Array.from(out);
    }

    private removeClientFromCallEverywhere(callId: string, clientId: string): void {
        const state = this.activeCalls.get(callId);
        if (state) state.participantClientIds.delete(clientId);
        if (state) this.publishCallLobbies(state);
        const cs = this.clientToCalls.get(clientId);
        if (cs) {
            cs.delete(callId);
            if (cs.size === 0) this.clientToCalls.delete(clientId);
        }
        if (this.stateStore) {
            void this.stateStore.removeParticipant(callId, clientId).catch(() => { /* best-effort */ });
            if (typeof this.stateStore.removeClientFromCall === 'function') {
                void this.stateStore.removeClientFromCall(clientId, callId).catch(() => { /* best-effort */ });
            }
        }
    }

    private async sendToClients(clientIds: string[], envelope: unknown): Promise<void> {
        await Promise.allSettled(Array.from(new Set(clientIds)).map((cid) => {
            try { return Promise.resolve(this.messageRouter.sendToClient(cid, envelope)); }
            catch (err) { return Promise.reject(err); }
        }));
    }

    /** Every connection of the given users, cluster-wide. */
    private async sendToUsers(userIds: string[], envelope: unknown): Promise<void> {
        const ids = userIds.filter(Boolean);
        if (ids.length === 0 || typeof this.messageRouter.getClientsByUserId !== 'function') return;
        let matches: UserClientMatchLike[] = [];
        try {
            const r = await Promise.resolve(this.messageRouter.getClientsByUserId(ids, ''));
            matches = Array.isArray(r) ? r : [];
        } catch { return; }
        await this.sendToClients(matches.map((m) => m.clientId), envelope);
    }

    private userStatusEnvelope(callId: string, meta: DocumentCallMeta, userId: string, status: 'left' | 'reconnecting', reason: string, extra: Record<string, unknown> = {}): CallEvent {
        return {
            type: 'call',
            action: 'user-status',
            data: {
                callId,
                callerId: meta.hostUserId,
                lobbyName: meta.documentId,
                userId,
                status,
                reason,
                ...extra,
            },
            timestamp: new Date().toISOString(),
        };
    }

    /** Send `call-meta` to everyone in the call (plus `extraClientIds`). */
    private async broadcastCallMeta(meta: DocumentCallMeta, extraClientIds: string[] = []): Promise<void> {
        const members = await this.docCallMemberClientIds(meta.callId);
        const envelope: CallEvent = {
            type: 'call',
            action: 'call-meta',
            data: publicMeta(meta) as unknown as CallInvite,
            timestamp: new Date().toISOString(),
        };
        await this.sendToClients([...members, ...extraClientIds], envelope);
    }

    /**
     * `kind:'document-review'` invite. Writes the meta on the call's first
     * invite, marks each target ringing (online) or notified (no connected
     * client, or `ring:false`), and returns who should actually be rung.
     */
    private async handleDocumentInvite(
        clientId: string,
        callerUserId: string,
        payload: CallInvite,
        targetUserIds: string[],
    ): Promise<{ ringTargets: string[] }> {
        const store = this.metaStore!;
        const callId = payload.callId as string;
        const now = Date.now();
        let meta = await store.get(callId);
        const documentId = typeof payload.documentId === 'string' && payload.documentId
            ? payload.documentId
            : String(payload.lobbyName ?? '');
        if (!meta) {
            const documentIds = normalizeDocumentIds(payload.documentIds, documentId);
            meta = {
                callId,
                documentId,
                title: typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, 200) : documentId,
                documentIds,
                hostUserId: callerUserId,
                media: payload.media === 'audio' ? 'audio' : 'video',
                startedAt: now,
                presenting: null,
                invites: {},
                clients: {},
            };
            const titles = normalizeTitles(payload.documentTitles);
            if (titles) meta.documentTitles = titles;
            await store.set(meta);            await this.pruneLobbyIndex(documentId, callId);
        }
        if (callerUserId) await store.markClient(callId, clientId, callerUserId);

        const ring = payload.ring !== false;
        const ringTargets: string[] = [];
        for (const target of targetUserIds) {
            if (!target || target === callerUserId) continue;
            // Somebody already in the call is not rung again.
            if (meta.invites[target]?.state === 'accepted' || meta.hostUserId === target) continue;
            let online = false;
            if (ring) {
                try {
                    // The user index can hold a tab that died with its
                    // replica; ringing it would show "Ringing…" to nobody.
                    // Ask the cluster-wide liveness check when there is one.
                    for (const cid of await this.findClientsForUsers([target], clientId)) {
                        let alive = true;
                        if (this.isClientAliveHook) {
                            try { alive = (await Promise.resolve(this.isClientAliveHook(cid))) !== false; }
                            catch { alive = true; }
                        }
                        if (alive) { online = true; break; }
                    }
                } catch { online = false; }
            }
            const state = ring && online ? 'ringing' : 'notified';
            await store.markInvite(callId, target, { at: now, state, by: callerUserId });
            if (state === 'ringing') {
                ringTargets.push(target);
            } else if (this.onOfflineInviteHook) {
                const offline: DocumentCallOfflineInvite = {
                    callId,
                    documentId: meta.documentId,
                    title: meta.title,
                    callerId: callerUserId,
                    documentIds: meta.documentIds,
                    media: meta.media,
                };
                if (typeof payload.callerName === 'string') offline.callerName = payload.callerName;
                if (typeof payload.message === 'string' && payload.message) offline.message = payload.message.slice(0, 280);
                try { await Promise.resolve(this.onOfflineInviteHook(target, offline)); }
                catch (e: any) { this.logger.warn(`[CallService] onOfflineInvite failed for ${target}/${callId}: ${e?.message ?? e}`); }
            }
        }
        const fresh = await store.get(callId);
        if (fresh) await this.broadcastCallMeta(fresh, [clientId]);
        return { ringTargets };
    }

    /** A call this node registered moments ago whose store write has not
     *  landed yet — not in the store, but not gone either. */
    private isUnmirroredYoung(callId: string, now: number): boolean {
        const local = this.activeCalls.get(callId);
        if (!local || this.storeMirrored.has(callId)) return false;
        return typeof local.invitedAt !== 'number' || now - local.invitedAt < STORE_SETTLE_MS;
    }

    /** A new document call starts: drop lobby-index entries that point at
     *  calls whose state is gone cluster-wide, so `status` stops finding them.
     *  Live calls are left alone. */
    private async pruneLobbyIndex(lobbyName: string, keepCallId: string): Promise<void> {
        const st = this.stateStore;
        if (!st || typeof st.getCallIdsByLobby !== 'function' || typeof st.forgetLobbyCall !== 'function') return;
        try {
            for (const id of await st.getCallIdsByLobby(lobbyName)) {
                if (id === keepCallId) continue;
                if (await st.getCall(id)) continue;
                if (this.isUnmirroredYoung(id, Date.now())) continue;
                await st.forgetLobbyCall(lobbyName, id);
                if (this.activeCalls.has(id)) this.forgetCall(id);
                this.logger.info(`[CallService] pruned stale call ${id} from lobby ${lobbyName}`);
            }
        } catch (e: any) {
            this.logger.warn(`[CallService] lobby prune failed for ${lobbyName}: ${e?.message ?? e}`);
        }
    }

    /** `meta` / `set-documents` / `present` / `set-title`. */
    private async handleDocumentCallAction(clientId: string, action: CallAction, payload: CallInvite): Promise<void> {
        if (!this.metaStore) {
            this.sendError(clientId, `Document calls are not enabled (${action})`);
            return;
        }
        const callId = typeof payload.callId === 'string' ? payload.callId : '';
        if (!callId) {
            this.sendError(clientId, `callId is required on ${action}`);
            return;
        }
        const meta = await this.metaStore.get(callId);
        if (!meta) {
            this.sendError(clientId, `Unknown call: ${callId}`);
            return;
        }
        const userId = await this.resolveActorUserId(clientId, payload, true);
        // Reading the meta is also fine for someone invited and not yet in:
        // a joiner's `meta` can overtake their own `accepted` (a socket's
        // frames are handled concurrently), and the ring already shows them
        // the title and documents.
        const invitedState = userId ? meta.invites[userId]?.state : undefined;
        const mayRead = action === 'meta' && (invitedState === 'ringing' || invitedState === 'notified');
        if (!mayRead && !this.isDocParticipant(meta, userId, clientId)) {
            this.sendError(clientId, `Not a participant of call ${callId}`);
            return;
        }
        if (action === 'meta') {
            await this.sendToClients([clientId], {
                type: 'call',
                action: 'call-meta',
                data: publicMeta(meta),
                timestamp: new Date().toISOString(),
            });
            return;
        }
        if (action === 'set-documents') {
            if (!Array.isArray(payload.documentIds)) {
                this.sendError(clientId, 'documentIds is required on set-documents');
                return;
            }
            const documentIds = normalizeDocumentIds(payload.documentIds, meta.documentId);
            const titles = normalizeTitles(payload.documentTitles);
            const patch: { documentIds: string[]; documentTitles?: Record<string, string> } = { documentIds };
            if (titles || meta.documentTitles) {
                const merged = { ...(meta.documentTitles ?? {}), ...(titles ?? {}) };
                for (const k of Object.keys(merged)) if (!documentIds.includes(k)) delete merged[k];
                patch.documentTitles = merged;
            }
            await this.metaStore.patch(callId, patch);
            // A presented document that left the list stops being presented.
            if (meta.presenting && !documentIds.includes(meta.presenting.documentId)) {
                await this.metaStore.setPresenting(callId, null);
            }
        } else if (action === 'present') {
            const raw = payload.documentId;
            const documentId = typeof raw === 'string' && raw ? raw : null;
            const current = meta.presenting;
            const isHost = userId === meta.hostUserId;
            if (current && current.userId !== userId && !isHost) {
                this.sendError(clientId, `Someone else is presenting (${current.userId})`);
                return;
            }
            if (documentId && !meta.documentIds.includes(documentId)) {
                this.sendError(clientId, 'Only a review document can be presented');
                return;
            }
            if (!documentId && !current) {
                // Nothing to stop — answer with the unchanged meta.
                await this.broadcastCallMeta(meta, [clientId]);
                return;
            }
            await this.metaStore.setPresenting(callId, documentId
                ? { documentId, userId, since: Date.now() }
                : null);
        } else if (action === 'set-title') {
            if (userId !== meta.hostUserId) {
                this.sendError(clientId, 'Only the host can rename the call');
                return;
            }
            const title = typeof payload.title === 'string' ? payload.title.trim().slice(0, 200) : '';
            if (!title) {
                this.sendError(clientId, 'title is required on set-title');
                return;
            }
            await this.metaStore.patch(callId, { title });
        } else if (action === 'mute-participant' || action === 'remove-participant' || action === 'transfer-host') {
            const handled = await this.handleModeration(clientId, action, payload, meta, userId);
            if (handled) return;
        }
        const fresh = await this.metaStore.get(callId);
        if (fresh) await this.broadcastCallMeta(fresh, [clientId]);
    }


    /**
     * Host moderation: `mute-participant`, `remove-participant`,
     * `transfer-host`. Host only; the target must be someone in the call
     * (not the host themself). Works across replicas: the target's
     * connections are found cluster-wide, the meta lives in the shared store,
     * and other nodes drop removed connections from their caches through the
     * cross-node departure topic. Returns true when it already answered (so
     * the caller must not broadcast call-meta again).
     */
    private async handleModeration(
        clientId: string,
        action: 'mute-participant' | 'remove-participant' | 'transfer-host',
        payload: CallInvite,
        meta: DocumentCallMeta,
        actorUserId: string,
    ): Promise<boolean> {
        const store = this.metaStore!;
        const callId = meta.callId;
        if (!actorUserId || actorUserId !== meta.hostUserId) {
            this.sendError(clientId, `Only the host can ${action.replace('-', ' ')}`);
            return true;
        }
        const target = typeof payload.userId === 'string' ? payload.userId : '';
        if (!target) {
            this.sendError(clientId, `userId is required on ${action}`);
            return true;
        }
        if (target === actorUserId) {
            this.sendError(clientId, `The host cannot ${action.replace('-', ' ')} themself`);
            return true;
        }
        const members = await this.docCallMemberClientIds(callId);
        const targetClients = members.filter((c) => meta.clients?.[c] === target);
        const inCall = meta.invites[target]?.state === 'accepted' || targetClients.length > 0;
        if (!inCall) {
            this.sendError(clientId, `${target} is not in call ${callId}`);
            return true;
        }
        const frame = (a: string): CallEvent => ({
            type: 'call',
            action: a,
            data: { callId, userId: target, by: actorUserId },
            timestamp: new Date().toISOString(),
        });

        if (action === 'mute-participant') {
            // Every tab of theirs mutes; their participant-state follows.
            await this.sendToUsers([target], frame('mute-participant'));
            this.logger.info(`[CallService] host ${actorUserId} muted ${target} in ${callId}`);
            return true;
        }

        if (action === 'transfer-host') {
            await store.patch(callId, { hostUserId: target });
            // The old host stays a participant in their own right.
            const mine = meta.invites[actorUserId];
            await store.markInvite(callId, actorUserId, { at: mine?.at ?? meta.startedAt, state: 'accepted', ...(mine?.by ? { by: mine.by } : {}) });
            if (meta.invites[target] && meta.invites[target].state !== 'accepted') {
                await store.markInvite(callId, target, { ...meta.invites[target], state: 'accepted' });
            }
            this.logger.info(`[CallService] host of ${callId} moved ${actorUserId} → ${target}`);
            return false; // caller broadcasts the fresh call-meta
        }

        // remove-participant
        const prev = meta.invites[target];
        await store.markInvite(callId, target, { at: prev?.at ?? Date.now(), state: 'removed', by: actorUserId });
        // Tell them first, while their connections are still on the roster.
        await this.sendToUsers([target], frame('remove-participant'));
        for (const cid of targetClients) {
            this.removeClientFromCallEverywhere(callId, cid);
            await store.markClient(callId, cid, null);
            if (this.crossNodePubSub) {
                try {
                    const p: CrossNodeDepartedPayload = {
                        callId, departedClientId: cid, callerId: meta.hostUserId, lobbyName: meta.documentId,
                        callContinues: true, notified: true,
                    };
                    await Promise.resolve(this.crossNodePubSub.publish(CROSS_NODE_DEPARTED_TOPIC, JSON.stringify(p)));
                } catch { /* best-effort */ }
            }
        }
        this.clearDocLeaveTimer(callId, target);
        this.dropInviteForUser(target, callId);
        if (meta.presenting?.userId === target) await store.setPresenting(callId, null);
        const rest = members.filter((c) => !targetClients.includes(c));
        await this.sendToClients(rest, this.userStatusEnvelope(callId, meta, target, 'left', 'removed', { by: actorUserId }));
        void this.pushRosterToRinging(callId);
        this.logger.info(`[CallService] host ${actorUserId} removed ${target} from ${callId}`);
        return false;
    }

    /**
     * Routing + bookkeeping for the signalling verbs of a document call.
     * Returns true when it fully handled the action (the generic path must
     * not run), or the recipients to use when the payload named none —
     * a document call never falls back to broadcast-to-everyone.
     */
    private async handleDocumentCallVerb(
        clientId: string,
        action: CallAction,
        payload: CallInvite,
        meta: DocumentCallMeta,
    ): Promise<{ handled: true } | { handled: false; recipientsIfUntargeted: string[] }> {
        const callId = meta.callId;
        const store = this.metaStore!;
        const userId = await this.resolveActorUserId(clientId, payload, action !== 'accepted');

        if (action === 'ended') {
            if (payload.forEveryone === true) {
                if (userId !== meta.hostUserId) {
                    this.sendError(clientId, 'Only the host can end the call for everyone');
                    return { handled: true };
                }
                await this.endDocumentCall(callId, meta, 'ended-for-everyone', userId);
                return { handled: true };
            }
            await this.leaveDocumentCall(callId, meta, clientId, userId, 'left');
            return { handled: true };
        }

        if (userId && meta.invites[userId]?.state === 'removed'
            && (action === 'accepted' || action === 'participant-state')) {
            this.sendError(clientId, `You were removed from call ${callId}`);
            return { handled: true };
        }

        if (action === 'accepted' && userId) {
            this.clearDocLeaveTimer(callId, userId);
            const prev = meta.invites[userId];
            if (meta.hostUserId !== userId && prev?.state !== 'accepted') {
                await store.markInvite(callId, userId, { at: prev?.at ?? Date.now(), state: 'accepted', ...(prev?.by ? { by: prev.by } : {}) });
            }
            await store.markClient(callId, clientId, userId);
            this.dropInviteForUser(userId, callId);
        }

        if (action === 'participant-state' && userId) {
            const status = typeof payload.status === 'string' ? payload.status : 'in-call';
            const member = meta.hostUserId === userId || meta.invites[userId]?.state === 'accepted';
            if (status !== 'left' && member) {
                // Reconnect: a fresh socket re-announces itself. Put it back
                // on the roster and cancel the pending `left`.
                const local = this.activeCalls.get(callId);
                if (!local || !local.participantClientIds.has(clientId)) {
                    this.registerParticipant(callId, clientId, meta.hostUserId, meta.documentId, []);
                }
                await store.markClient(callId, clientId, userId);
                this.clearDocLeaveTimer(callId, userId);
            }
        }

        if (action === 'declined' && userId) {
            const prev = meta.invites[userId];
            if (prev && prev.state !== 'accepted') {
                await store.markInvite(callId, userId, { ...prev, state: 'declined' });
            }
            this.dropInviteForUser(userId, callId);
            const inviter = prev?.by || meta.hostUserId;
            const members = await this.docCallMemberClientIds(callId);
            const envelope: CallEvent = {
                type: 'call', action: 'declined',
                data: { ...payload, userId, ...(prev ? { inviteAt: prev.at } : {}) },
                timestamp: new Date().toISOString(),
            };
            await this.sendToClients(members.filter((c) => c !== clientId), envelope);
            await this.sendToUsers([inviter], envelope);
            const fresh = await store.get(callId);
            if (fresh) await this.broadcastCallMeta(fresh);
            this.recordCallActionMetric(action, 'targeted');
            return { handled: true };
        }

        if (action === 'cancelled') {
            // Caller stops ringing specific people; the call goes on.
            const targets = this.normalizeTargetUserIds(payload);
            for (const t of targets) {
                if (meta.invites[t] && meta.invites[t].state !== 'accepted') await store.markInvite(callId, t, null);
                this.dropInviteForUser(t, callId);
            }
            const envelope: CallEvent = { type: 'call', action: 'cancelled', data: payload, timestamp: new Date().toISOString() };
            await this.sendToUsers(targets, envelope);
            const fresh = await store.get(callId);
            if (fresh) await this.broadcastCallMeta(fresh);
            this.recordCallActionMetric(action, 'targeted');
            return { handled: true };
        }

        const members = await this.docCallMemberClientIds(callId);
        if (action === 'accepted') {
            const fresh = await store.get(callId);
            if (fresh) await this.broadcastCallMeta(fresh, [clientId]);
        }
        return { handled: false, recipientsIfUntargeted: members.filter((c) => c !== clientId) };
    }

    /** One person leaves (explicitly). Others get `user-status: left`; the
     *  last one out ends the call. */
    private async leaveDocumentCall(callId: string, meta: DocumentCallMeta, clientId: string, userId: string, reason: string): Promise<void> {
        this.removeClientFromCallEverywhere(callId, clientId);
        const members = await this.docCallMemberClientIds(callId);
        if (members.length === 0) {
            await this.endDocumentCall(callId, meta, 'last-participant-left', userId);
            return;
        }
        const stillThere = members.some((c) => meta.clients?.[c] === userId);
        void this.pushRosterToRinging(callId);
        if (!stillThere && userId) {
            this.clearDocLeaveTimer(callId, userId);
            await this.sendToClients(members, this.userStatusEnvelope(callId, meta, userId, 'left', reason));
            if (meta.presenting?.userId === userId) {
                await this.metaStore!.setPresenting(callId, null);
                const fresh = await this.metaStore!.get(callId);
                if (fresh) await this.broadcastCallMeta(fresh);
            }
        }
    }

    /** The call is over for everyone: tell them, then drop every trace. */
    private async endDocumentCall(callId: string, meta: DocumentCallMeta, reason: string, endedBy?: string): Promise<void> {
        const members = await this.docCallMemberClientIds(callId);
        const envelope: CallEvent = {
            type: 'call',
            action: 'ended',
            data: {
                callId,
                callerId: meta.hostUserId,
                lobbyName: meta.documentId,
                reason,
                ...(reason === 'ended-for-everyone' ? { forEveryone: true } : {}),
                ...(endedBy ? { endedBy } : {}),
            },
            timestamp: new Date().toISOString(),
        };
        await this.sendToClients(members, envelope);
        // Ringing invitees stop ringing.
        const ringing = Object.entries(meta.invites).filter(([, i]) => i.state === 'ringing').map(([u]) => u);
        if (ringing.length) await this.sendToUsers(ringing, envelope);
        for (const key of Array.from(this.docLeaveTimers.keys())) {
            if (key.startsWith(`${callId}|`)) this.clearDocLeaveTimerKey(key);
        }
        const hadLocal = this.activeCalls.has(callId);
        this.forgetCall(callId);
        if (!hadLocal) {
            if (this.stateStore) {
                void this.stateStore.forgetCall(callId).catch(() => { /* best-effort */ });
                if (typeof this.stateStore.forgetLobbyCall === 'function' && meta.documentId) {
                    void this.stateStore.forgetLobbyCall(meta.documentId, callId).catch(() => { /* best-effort */ });
                }
            }
            if (this.metaStore) await this.metaStore.delete(callId).catch(() => { /* best-effort */ });
        }
        if (this.crossNodePubSub) {
            try {
                const p: CrossNodeDepartedPayload = {
                    callId, departedClientId: '', callerId: meta.hostUserId, lobbyName: meta.documentId,
                    callContinues: false, notified: true,
                };
                await Promise.resolve(this.crossNodePubSub.publish(CROSS_NODE_DEPARTED_TOPIC, JSON.stringify(p)));
            } catch { /* best-effort */ }
        }
        this.logger.info(`[CallService] document call ${callId} ended (${reason})`);
    }

    /**
     * A participant's socket dropped. Everyone else sees them as
     * `reconnecting` for the rejoin grace; if no connection of theirs is back
     * by then, `left`. The call itself survives even when nobody else is in
     * it — a lone host refreshing the page keeps the call.
     */
    private async handleDocumentDisconnect(callId: string, meta: DocumentCallMeta, clientId: string): Promise<void> {
        const userId = meta.clients?.[clientId]
            ?? (typeof this.messageRouter.getUserIdForClient === 'function' ? this.messageRouter.getUserIdForClient(clientId) : null)
            ?? '';
        this.removeClientFromCallEverywhere(callId, clientId);
        const members = await this.docCallMemberClientIds(callId);
        const stillThere = !!userId && members.some((c) => meta.clients?.[c] === userId);
        if (userId && !stillThere && members.length > 0) {
            await this.sendToClients(members, this.userStatusEnvelope(callId, meta, userId, 'reconnecting', 'peer-disconnected', {
                rejoinGraceMs: this.rejoinGraceMs,
            }));
        }
        if (this.crossNodePubSub) {
            try {
                const p: CrossNodeDepartedPayload = {
                    callId, departedClientId: clientId, callerId: meta.hostUserId, lobbyName: meta.documentId,
                    callContinues: true, notified: true,
                };
                await Promise.resolve(this.crossNodePubSub.publish(CROSS_NODE_DEPARTED_TOPIC, JSON.stringify(p)));
            } catch { /* best-effort */ }
        }
        if (!stillThere) this.scheduleDocLeave(callId, userId);
        void this.pushRosterToRinging(callId);
    }

    private scheduleDocLeave(callId: string, userId: string): void {
        const key = `${callId}|${userId}`;
        this.clearDocLeaveTimerKey(key);
        const fire = async () => {
            if (this.messageRouter.isReady?.() === false) return;
            this.docLeaveTimers.delete(key);
            const meta = await this.getDocumentMeta(callId);
            if (!meta) return;
            const members = await this.docCallMemberClientIds(callId);
            if (this.messageRouter.isReady?.() === false) return;
            if (members.length === 0) {
                await this.endDocumentCall(callId, meta, 'rejoin-grace-expired');
                return;
            }
            if (!userId || members.some((c) => meta.clients?.[c] === userId)) return; // came back
            await this.sendToClients(members, this.userStatusEnvelope(callId, meta, userId, 'left', 'rejoin-grace-expired'));
            if (meta.presenting?.userId === userId) {
                await this.metaStore!.setPresenting(callId, null);
                const fresh = await this.metaStore!.get(callId);
                if (fresh) await this.broadcastCallMeta(fresh);
            }
        };
        if (this.rejoinGraceMs <= 0) { void fire(); return; }
        const timer = setTimeout(() => { void fire(); }, this.rejoinGraceMs);
        if (typeof (timer as any).unref === 'function') (timer as any).unref();
        this.docLeaveTimers.set(key, timer);
    }

    private clearDocLeaveTimer(callId: string, userId: string): void {
        this.clearDocLeaveTimerKey(`${callId}|${userId}`);
    }

    private clearDocLeaveTimerKey(key: string): void {
        const t = this.docLeaveTimers.get(key);
        if (t) {
            clearTimeout(t);
            this.docLeaveTimers.delete(key);
        }
    }

    sendError(clientId: string, message: string, detail?: CallErrorDetail): void {
        if (!this.messageRouter) return;
        const frame: CallErrorFrame = {
            type: 'error',
            service: 'call',
            message,
            ...(detail ?? {}),
            timestamp: new Date().toISOString(),
        };
        this.messageRouter.sendToClient(clientId, frame);
    }

    getStats(): { stateful: true; activeCalls: number; trackedClients: number } {
        return {
            stateful: true,
            activeCalls: this.activeCalls.size,
            trackedClients: this.clientToCalls.size,
        };
    }

    /**
     * Read-only accessor exposing a CallStateStore-shaped view of this
     * service's state for the GET /api/calls/active resume endpoint.
     * Prefers the durable Redis stateStore when wired (multi-pod
     * visibility), and falls back to a per-process in-memory adapter
     * over `activeCalls`/`clientToCalls` so single-node deployments
     * still get a working resume dialog. Surface area is intentionally
     * narrow (the three readers the resume route actually uses).
     */
    getResumableStateStore(): import('./CallStateStore').CallStateStore {
        if (this.stateStore) return this.stateStore;
        const self = this;
        return {
            async registerParticipant() { /* read-only adapter */ },
            async removeParticipant() { return null; },
            async forgetCall() { /* read-only adapter */ },
            async getCall(callId: string) {
                const state = self.activeCalls.get(callId);
                if (!state) return null;
                return {
                    callerId: state.callerId,
                    lobbyName: state.lobbyName,
                    targetUserIds: state.targetUserIds,
                    participantClientIds: Array.from(state.participantClientIds),
                    invitedAt: typeof state.invitedAt === 'number' ? state.invitedAt : null,
                    callerName: state.originalCallerName ?? null,
                };
            },
            async getCallIdsByClient(clientId: string) {
                const ids = self.clientToCalls.get(clientId);
                return ids ? Array.from(ids) : [];
            },
            async stats() {
                return {
                    activeCalls: self.activeCalls.size,
                    trackedClients: self.clientToCalls.size,
                };
            },
        };
    }
}

export default CallService;

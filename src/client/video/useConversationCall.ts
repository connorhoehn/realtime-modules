// useConversationCall — the call a conversation (a DM or a room) has, or could
// have. One instance per conversation surface.
//
// Ported from realtime-examples' app code (useHangoutMachine's phases,
// useVideoCall's platform-api session, the ring / accept / leave frames of
// HangoutOverlay + HangoutDomainProvider, and useIncomingCalls) so a second
// app gets the same call against the same gateway and platform-api without
// copying 5k lines. docs/design/conversation-call-port.md.
//
// Three layers, all owned here:
//   signalling  the gateway's `call` service (invite / accepted / declined /
//               cancelled / ended / user-status / participant-state / status).
//               Every frame this hook sends is TARGETED — at the people rung,
//               the people in the call, or yourself — except the lobby
//               queries (`watch` / `unwatch`, 0.136.0), which the server
//               answers to the sender and never fans out. An untargeted call frame
//               is broadcast to every connected client by the server, which a
//               multi-tenant host must never do.
//   session     platform-api: POST /api/video/sessions (findOrCreate on the
//               lobby) → /:id/join → participant token; /:id/end on leave.
//               `getIdToken` is called per request; nothing reads env.
//   media       useLVSHangout with the participant token (the LVSProvider
//               above supplies the base URL; the token is overridden).
//
// The lobby name is used verbatim: a tenant-prefixed `acme:dm:a:b` is the
// host's choice and nothing here rewrites it.
//
// What the host still owns: the incoming-call toast (useIncomingConversationCalls
// feeds it), recordings, captions, reactions and effects UI.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GatewayMessage } from '../types';
import { asCallFrame, gatewaySend, useDocumentCallGateway } from './documentCallGateway';
import { useSafeLVSContext } from './LVSProvider';
import { useLVSHangout, type UseLVSHangoutOptions, type UseLVSHangoutResult } from './useLVSHangout';
import type { LVSAuthTokenRequest } from './publishPermission';
import { useMediaDevices, type UseMediaDevicesResult } from './useMediaDevices';
import { useCallMediaEffects } from './useCallMediaEffects';
import { deviceConstraints, useDevicePreferences } from './useDevicePreferences';
import {
  announceRingSettled,
  onRingSettled,
  parseConversationInvite,
} from './useIncomingConversationCalls';
import { channelForLobby } from './conversationLobby';
import { parseLobbyOccupancy } from './useLobbyCall';
import type {
  ConversationCall,
  ConversationCallDeclineReason,
  ConversationCallEvent,
  ConversationCallGateway,
  ConversationCallInvitationRequest,
  ConversationCallInviteResult,
  ConversationCallParticipant,
  ConversationCallPhase,
  DevicePreferences,
  IncomingConversationCall,
} from './conversationCallTypes';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface UseConversationCallOptions {
  /** Verbatim lobby name — never rewritten. Tenant prefixes are the caller's (`<tenant>:dm:<a>:<b>`). */
  lobbyName: string;
  /** The chat channel the call belongs to (for cards / discovery). Defaults to channelForLobby(lobbyName). */
  channel?: string | null;
  /**
   * The lobby whose LVS session your MEDIA joins (0.134.0, lane L1). Defaults
   * to `lobbyName`. A meeting's breakout hands `useMeeting().activeLobby`
   * here: when it changes mid-call the media leaves the current session and
   * joins the new lobby's, while the call itself (its `callId`, its signalling
   * on `lobbyName`, its roster) stays put — no ring, no `invite` / `accepted`
   * / `ended`, no call frame at all. Moves are serialized and the latest
   * wins; a failed join keeps the call and shows as `error` (`rejoin()` retries
   * in the current media lobby).
   */
  mediaLobby?: string | null;
  self: { userId: string; displayName: string; avatarUrl?: string };
  /**
   * The host's directory: a person's name and picture when the call's own
   * signalling has none (a page huddle rings nobody, so its roster often
   * carries ids only) (0.136.0). Asked before a tile falls back to the id.
   */
  nameFor?: (userId: string) => { displayName: string; avatarUrl?: string } | null | undefined;
  /** platform-api access — props, never env. `getIdToken` is called per request. */
  platformApi: { baseUrl: string; getIdToken: () => string | Promise<string> };
  /** The gateway socket the app already holds. Defaults to the surrounding GatewaySocketProvider. */
  gateway?: ConversationCallGateway | null;
  /** Initial device preferences; the hook keeps them (see `devices`). */
  devices?: DevicePreferences;
  /** Capture intent read before start/accept/rejoin. Defaults to both on. */
  initialMedia?: { micOn: boolean; cameraOn: boolean };
  /** Where device preferences persist. Default localStorage; null = memory only. */
  deviceStorage?: StorageLike | null;
  /** LVS base URL, when there is no <LVSProvider> above. */
  lvsBaseUrl?: string;
  /** platform-api recording profile for sessions this hook creates. Omitted = the server's default. */
  recordingProfile?: 'hangout' | 'broadcast' | 'dm' | 'none';
  /** Opt in when platform-api supports verified participant-to-call recording bindings. */
  bindRecordingCall?: boolean;
  /**
   * While platform-api says the recording decision is still open
   * (`recording.pending`, e.g. an interview whose candidate has not answered
   * consent yet), how often to look again (ms). Default 10000.
   */
  recordingRecheckMs?: number;
  /** Untrusted source hint for document lobbies. Native authority validates the
   * source and canonical lobby before acknowledging its durable association. */
  documentSourceId?: string;
  /** Someone answered (caller side) or you joined (callee side). */
  onCallStarted?(e: ConversationCallEvent & { startedAt: number }): void;
  /** A call that had started is over for you. */
  onCallEnded?(e: ConversationCallEvent & { reason: string; durationMs: number | null }): void;
  /** Nobody answered your ring (`outgoing`), or a ring to you stopped unanswered (`incoming`). */
  onCallMissed?(e: ConversationCallEvent & { direction: 'outgoing' | 'incoming' }): void;
  /** How long you ring before giving up. Default 60 s. */
  ringTimeoutMs?: number;
  /** After an accept, how long to wait for their media. Default 30 s. */
  acceptedJoinTimeoutMs?: number;
  /** How long `ended` shows before the phase returns to idle. Default 4 s. */
  endedHoldMs?: number;
  /**
   * Watch this lobby for a live call (`watch`, 0.136.0): the gateway answers
   * with a `lobby-occupancy` snapshot and pushes another whenever a call
   * starts, changes or ends, so a call started after mount is offered without
   * a refresh. Re-watched on reconnect. Default true.
   */
  discover?: boolean;
  /** Injectable for tests. */
  fetch?: typeof fetch;
  /**
   * The media hook. Default RM's useLVSHangout; a host on lvs-react passes its
   * useLVSHangout. Must be the same function on every render.
   */
  useMedia?: (opts: UseLVSHangoutOptions) => UseLVSHangoutResult;
}

export interface ConversationCallResult {
  phase: ConversationCallPhase;
  /** Independent of call/media health. Only a durable native ACK can mark this bound. */
  /**
   * Whether the media session this client sits in records (platform-api's
   * decision when the session was found or created; 0.137.0). Null outside a
   * call or before the session answers. A consent notice keys on `sessionId`.
   * `pending: true` while the decision may still change mid-call; the hook
   * then reads it again (POST /api/video/sessions/:id/recording-state) until
   * it is settled, so a recording that starts mid-call turns the notice on.
   */
  recording?: { enabled: boolean; reason: string | null; sessionId: string; pending?: true } | null;
  recordingBinding?: { status: 'disabled' | 'pending' | 'bound' | 'unavailable'; callId?: string; error?: string;
    documentContext?: { tenant: 'assessment'; sourceId: string; lobbyName: string } };
  /** The call you are in — or, while idle, a live call in this lobby you could join (`rejoin()`). */
  call: ConversationCall | null;
  /** A ring for THIS lobby (the app-wide toast uses useIncomingConversationCalls). */
  incoming: IncomingConversationCall | null;
  error: { message: string; status?: number; code?: string } | null;
  /** How the last call ended, while phase is 'ended'. */
  ended: { at: number; reason: string; durationMs: number | null } | null;
  /** "Alice" / "Alice & Bob" while phase is 'calling'. */
  callingTo: string | null;
  /** Your own media state. */
  self: { audioOn: boolean; cameraOn: boolean; screenSharing: boolean };
  /** The lobby your media is in, or moving to (0.134.0); null outside a call. */
  mediaLobby?: string | null;
  /** Ring these people into a new call in this lobby (none = an open call nobody is rung into). */
  /** `title` (0.157.0) travels on the ring to the people rung, e.g. the page's name. */
  start(targets: { userId: string; displayName?: string }[], opts?: { audioOnly?: boolean; title?: string }): Promise<void>;
  /** Request these people into the existing live call; never creates or rejoins media. */
  inviteUsers(targets: { userId: string; displayName?: string }[]): ConversationCallInviteResult;
  /** Locally requested people, separate from the authoritative in-call roster. */
  invitationRequests: ConversationCallInvitationRequest[];
  /** A correlated rejection, or an unscoped legacy gateway failure (delivery stays unconfirmed). */
  invitationError: string | null;
  /** Answer `incoming` (or a ring handed over from the app-wide toast). */
  accept(ring?: IncomingConversationCall): Promise<void>;
  decline(reason?: ConversationCallDeclineReason): void;
  /** Hang up (cancels the ring when nobody answered). While 'ended', dismisses. */
  leave(): Promise<void>;
  /** After a failure, join the same call again; while idle, join the live call in this lobby. */
  rejoin(opts?: { audioOnly?: boolean }): Promise<void>;
  toggleMic(): void;
  toggleCamera(): void;
  toggleScreenShare(): void;
  /** Members/streams, screen share, raw transport state. */
  media: UseLVSHangoutResult;
  devices: { prefs: DevicePreferences; set(next: DevicePreferences): void; list: UseMediaDevicesResult };
  elapsedMs: number | null;
  /**
   * The loudest participant's `id`, when the host reports one. This hook does
   * not analyse audio; ConversationCallDock (ui-components) does.
   */
  activeSpeakerId: string | null;
  /** Whether you may publish now (the media session's `canPublish`): false
   *  while the host has you view-only, and for a subscriber token until a grant. */
  canPublish?: boolean;
  /** The host made you view-only: mic, camera and share are off and the
   *  toggles do nothing until a grant. You stay in the call. */
  publishRevoked?: boolean;
  /** The host's reason, or null. */
  publishRevokedReason?: string | null;
  /** After a grant: publish mic and camera again (a grant never starts them).
   *  The media session first refreshes the stage token through platform-api.
   *  Resolves true when publishing, false when there is nothing to start or
   *  LVS still refuses; rejects when capture or the publish fails. */
  startPublishing?(): Promise<boolean>;
}

interface ActiveCall {
  callId: string;
  role: 'caller' | 'joiner';
  host: string;
  audioOnly: boolean;
  targets: { userId: string; displayName: string }[];
  sessionId: string | null;
  stageToken: string | null;
  participantId: string | null;
  gatewayClientId?: string;
  startedAt: number | null;
  /** A page huddle: nobody was rung, whoever is in the lobby is in it, and it
   *  goes on while anyone is left — one person leaving never ends it for the rest. */
  pageHuddle?: boolean;
  /** Rendered at join so a changed preference does not re-open the camera mid-call. */
  media: MediaStreamConstraints;
  /** The lobby `sessionId` belongs to: `lobbyName`, or a breakout's (0.134.0). */
  mediaLobby: string;
  /** platform-api's recording decision for `sessionId` (0.137.0); `pending` while it may still change. */
  recording?: RecordingState | null;
}

type RecordingState = { enabled: boolean; reason: string | null; pending?: true };

/** platform-api's `recording` (or `decision`) object as the hook keeps it; null when absent. */
function recordingStateOf(raw: unknown): RecordingState | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as { enabled?: unknown; reason?: unknown; pending?: unknown };
  return { enabled: d.enabled === true, reason: typeof d.reason === 'string' ? d.reason : null, ...(d.pending === true ? { pending: true as const } : {}) };
}

interface RosterEntry {
  displayName?: string;
  avatarUrl?: string;
  participantId?: string;
  audioOn?: boolean;
  cameraOn?: boolean;
  screenSharing?: boolean;
  status: 'in-call' | 'reconnecting';
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const mintCallId = () => `call-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** "Alice", "Alice & Bob", "Alice, Bob & 2 others". */
export function callingLabel(names: string[]): string {
  const n = names.filter(Boolean);
  if (n.length === 0) return '';
  if (n.length === 1) return n[0]!;
  if (n.length === 2) return `${n[0]} & ${n[1]}`;
  if (n.length === 3) return `${n[0]}, ${n[1]} & ${n[2]}`;
  return `${n[0]}, ${n[1]} & ${n.length - 2} others`;
}

export function useConversationCall(opts: UseConversationCallOptions): ConversationCallResult {
  const gw = useDocumentCallGateway(opts.gateway);
  const gwRef = useRef(gw);
  gwRef.current = gw;
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const { lobbyName } = opts;
  const selfIdRef = useRef(opts.self.userId);
  selfIdRef.current = opts.self.userId;
  const channel = opts.channel === undefined ? channelForLobby(lobbyName) : opts.channel;
  const channelRef = useRef(channel);
  channelRef.current = channel;
  const mediaLobbyTarget = opts.mediaLobby || lobbyName;
  const mediaLobbyTargetRef = useRef(mediaLobbyTarget);
  mediaLobbyTargetRef.current = mediaLobbyTarget;
  const fetchImpl = opts.fetch ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  const fetchRef = useRef(fetchImpl);
  fetchRef.current = fetchImpl;
  const endedHoldMs = opts.endedHoldMs ?? 4_000;
  const ringTimeoutMs = opts.ringTimeoutMs ?? 60_000;
  const acceptedJoinTimeoutMs = opts.acceptedJoinTimeoutMs ?? 30_000;

  const [prefs, setPrefs] = useDevicePreferences(opts.deviceStorage, opts.devices);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const deviceList = useMediaDevices();

  const [active, setActiveState] = useState<ActiveCall | null>(null);
  const activeRef = useRef<ActiveCall | null>(null);
  const setActive = useCallback((next: ActiveCall | null | ((a: ActiveCall | null) => ActiveCall | null)) => {
    const v = typeof next === 'function' ? next(activeRef.current) : next;
    activeRef.current = v;
    setActiveState(v);
  }, []);
  const [busy, setBusy] = useState<'creating' | 'joining' | null>(null);
  const [recordingBinding, setRecordingBinding] = useState<NonNullable<ConversationCallResult['recordingBinding']>>({ status: 'disabled' });
  const [error, setError] = useState<ConversationCallResult['error']>(null);
  const [ended, setEnded] = useState<ConversationCallResult['ended']>(null);
  const [incoming, setIncomingState] = useState<IncomingConversationCall | null>(null);
  const incomingRef = useRef<IncomingConversationCall | null>(null);
  const setIncoming = useCallback((v: IncomingConversationCall | null) => { incomingRef.current = v; setIncomingState(v); }, []);
  const [discovered, setDiscovered] = useState<{ callId: string; userIds: string[]; pageHuddle?: boolean } | null>(null);
  const discoveredRef = useRef(discovered);
  /** D-9 (0.160.0): the call this hook held when its socket came back, until
   *  the server's first word on the lobby says whether it is still on. */
  const recheckRef = useRef<string | null>(null);
  discoveredRef.current = discovered;
  const [roster, setRosterState] = useState<Record<string, RosterEntry>>({});
  const rosterRef = useRef(roster);
  const setRoster = useCallback((fn: (r: Record<string, RosterEntry>) => Record<string, RosterEntry>) => {
    const v = fn(rosterRef.current);
    if (v === rosterRef.current) return;
    rosterRef.current = v;
    setRosterState(v);
  }, []);
  const [accepted, setAcceptedState] = useState<string[]>([]);
  const acceptedRef = useRef<string[]>([]);
  const [outcomes, setOutcomes] = useState<Record<string, 'declined' | 'busy'>>({});
  const outcomesRef = useRef(outcomes);
  outcomesRef.current = outcomes;
  const [invitationRequests, setInvitationRequestsState] = useState<ConversationCallInvitationRequest[]>([]);
  const invitationRequestsRef = useRef(invitationRequests);
  const invitationSequence = useRef(0);
  const [invitationError, setInvitationError] = useState<string | null>(null);
  const setInvitationRequests = useCallback((update: (rows: ConversationCallInvitationRequest[]) => ConversationCallInvitationRequest[]) => {
    invitationRequestsRef.current = update(invitationRequestsRef.current);
    setInvitationRequestsState(invitationRequestsRef.current);
  }, []);
  const settleInvitation = useCallback((callId: string, userId: string, state: ConversationCallInvitationRequest['state']) => {
    setInvitationRequests(rows => rows.map(row => row.callId === callId && row.userId === userId
      ? { ...row, state, error: undefined } : row));
  }, [setInvitationRequests]);
  const [self, setSelfState] = useState({ audioOn: true, cameraOn: true, screenSharing: false });
  const selfRef = useRef(self);
  const setSelf = useCallback((patch: Partial<typeof self>) => {
    selfRef.current = { ...selfRef.current, ...patch };
    setSelfState(selfRef.current);
  }, []);
  const [now, setNow] = useState(() => Date.now());
  const mountedAt = useRef(Date.now());

  // ---- transport helpers ---------------------------------------------------
  const send = useCallback((msg: Record<string, unknown>) => gatewaySend(gwRef.current, msg), []);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await optsRef.current.platformApi.getIdToken();
    return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }, []);
  const lastHeaders = useRef<Record<string, string>>({});

  const api = useCallback(async (path: string, body: unknown, signal?: AbortSignal) => {
    const f = fetchRef.current;
    if (!f) throw new Error('fetch is not available');
    const headers = await authHeaders();
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    lastHeaders.current = headers;
    const res = await f(`${optsRef.current.platformApi.baseUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      ...(signal ? { signal } : {}),
      headers,
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const j = json as { error?: string; code?: string };
      const err = new Error(j.error || `HTTP ${res.status}`) as Error & { status?: number; code?: string };
      err.status = res.status;
      if (j.code) err.code = j.code;
      throw err;
    }
    return json as Record<string, unknown>;
  }, [authHeaders]);

  /** Everyone else in (or rung into) the active call, by userId. */
  const peerIds = useCallback((): string[] => {
    const a = activeRef.current;
    const ids = new Set<string>();
    if (a) {
      if (a.host && a.host !== selfIdRef.current) ids.add(a.host);
      for (const t of a.targets) ids.add(t.userId);
    }
    for (const uid of Object.keys(rosterRef.current)) ids.add(uid);
    for (const uid of acceptedRef.current) ids.add(uid);
    ids.delete(selfIdRef.current);
    return Array.from(ids);
  }, []);

  const eventBase = useCallback((callId: string): ConversationCallEvent => ({
    callId,
    lobbyName: optsRef.current.lobbyName,
    channel: channelRef.current ?? null,
    peerUserIds: peerIds(),
  }), [peerIds]);

  // ---- media -----------------------------------------------------------------
  const useMedia = opts.useMedia ?? useLVSHangout;
  const cameraEffects = useCallMediaEffects();
  const lvsCtx = useSafeLVSContext();
  const stageTokenRef = useRef<string | null>(null);
  stageTokenRef.current = active?.stageToken ?? null;
  // A token platform-api re-minted for this participant (after a publish
  // grant), served instead of the join token from then on.
  const refreshedTokenRef = useRef<{ participantId: string; token: string } | null>(null);
  const getAuthToken = useCallback((request?: LVSAuthTokenRequest): string | Promise<string> => {
    const a = activeRef.current;
    const refreshed = a?.participantId && refreshedTokenRef.current?.participantId === a.participantId
      ? refreshedTokenRef.current.token : null;
    const current = refreshed ?? stageTokenRef.current ?? '';
    if (!request?.forceRefresh || !a?.sessionId || !a.participantId) return current;
    // The first publish after a grant: LVS records the grant against this
    // session participant, so only a token minted now carries the publisher
    // role. A refusal rejects, which fails that publish.
    const { sessionId, participantId, mediaLobby } = a;
    return api(`/api/video/sessions/${encodeURIComponent(sessionId)}/refresh-token`, { lobbyName: mediaLobby, participantId })
      .then((out) => {
        const token = str(out.token);
        if (!token) throw new Error('No token from the server');
        if (activeRef.current?.participantId === participantId) refreshedTokenRef.current = { participantId, token };
        return token;
      });
  }, [api]);
  const media = useMedia({
    cameraEffects,
    stageToken: active?.stageToken ?? null,
    participantId: active?.participantId ?? null,
    userId: opts.self.displayName,
    ...(active ? { media: active.media } : {}),
    ...((opts.lvsBaseUrl ?? lvsCtx?.baseUrl) !== undefined ? { baseUrl: opts.lvsBaseUrl ?? lvsCtx?.baseUrl } : {}),
    getAuthToken,
  });
  const mediaRef = useRef(media);
  mediaRef.current = media;
  const remoteMedia = media.participants.filter((p) => !p.isLocal);
  const remoteCountRef = useRef(0);
  remoteCountRef.current = remoteMedia.length;

  // ---- announcements -----------------------------------------------------------
  const announceSelf = useCallback(() => {
    const a = activeRef.current;
    if (!a || !a.stageToken) return;
    const targets = peerIds();
    if (targets.length === 0) return; // never broadcast
    const o = optsRef.current;
    send({
      service: 'call',
      action: 'participant-state',
      callId: a.callId,
      lobbyName: o.lobbyName,
      callerId: o.self.userId,
      userId: o.self.userId,
      displayName: o.self.displayName,
      ...(o.self.avatarUrl ? { avatarUrl: o.self.avatarUrl } : {}),
      ...(a.participantId ? { participantId: a.participantId } : {}),
      audioOn: selfRef.current.audioOn,
      cameraOn: selfRef.current.cameraOn,
      screenSharing: selfRef.current.screenSharing,
      status: 'in-call',
      targetUserIds: targets,
    });
  }, [peerIds, send]);

  // ---- teardown ----------------------------------------------------------------
  const endPlatformSession = useCallback((a: ActiveCall, keepalive = false) => {
    if (!a.sessionId) return;
    const f = fetchRef.current;
    if (!f) return;
    const o = optsRef.current;
    const lobby = a.mediaLobby || o.lobbyName;
    const body = JSON.stringify({ lobbyName: lobby, documentId: lobby, participantId: a.participantId, userId: o.self.userId });
    const url = `${o.platformApi.baseUrl.replace(/\/$/, '')}/api/video/sessions/${encodeURIComponent(a.sessionId)}/end`;
    if (keepalive) {
      // No awaiting headers on the way out: reuse the last ones.
      void f(url, { method: 'POST', keepalive: true, headers: lastHeaders.current, body }).catch(() => undefined);
      return;
    }
    void authHeaders().then((headers) => f(url, { method: 'POST', headers, body })).catch(() => undefined);
  }, [authHeaders]);

  /** The call is over for you: stop media, end the PA session, report, reset. */
  const teardown = useCallback((reason: string) => {
    const a = activeRef.current;
    if (!a) return;
    try { mediaRef.current.leave(); } catch { /* idempotent */ }
    endPlatformSession(a);
    const at = Date.now();
    const durationMs = a.startedAt ? at - a.startedAt : null;
    const base = eventBase(a.callId);
    if (a.startedAt) optsRef.current.onCallEnded?.({ ...base, reason, durationMs });
    else if (a.role === 'caller' && a.targets.length > 0 && ['no-answer', 'left', 'switched'].includes(reason)) {
      // An unanswered ring is still a history event when the caller cancels
      // it (or switches calls), not only when the ring timer expires.
      optsRef.current.onCallMissed?.({ ...base, direction: 'outgoing' });
    }
    setActive(null);
    setBusy(null);
    setError(null);
    setRoster(() => ({}));
    acceptedRef.current = [];
    setAcceptedState([]);
    setOutcomes({});
    setInvitationRequests(() => []);
    setInvitationError(null);
    setSelf({ screenSharing: false });
    setEnded({ at, reason, durationMs });
  }, [endPlatformSession, eventBase, setActive, setRoster, setSelf, setInvitationRequests]);

  /** Tell the others (and your other tabs) you are gone, then tear down. */
  const hangUp = useCallback((reason: string) => {
    const a = activeRef.current;
    if (!a) return;
    const o = optsRef.current;
    const peers = peerIds();
    const nobodyAnswered = acceptedRef.current.length === 0 && Object.keys(rosterRef.current).length === 0 && remoteCountRef.current === 0;
    if (a.role === 'caller' && a.targets.length > 0 && nobodyAnswered) {
      // Stop their ringing: `cancelled` is "I gave up".
      send({ service: 'call', action: 'cancelled', callId: a.callId, callerId: o.self.userId, lobbyName: o.lobbyName, targetUserIds: a.targets.map((t) => t.userId) });
    }
    if (peers.length > 0) {
      send({ service: 'call', action: 'user-status', callId: a.callId, callerId: o.self.userId, userId: o.self.userId, lobbyName: o.lobbyName, status: 'left', reason: 'hung-up', targetUserIds: peers });
    }
    // Participant-grain cleanup on the server (it drops only this client);
    // targeted at yourself so it never reaches the peers.
    send({ service: 'call', action: 'ended', callId: a.callId, callerId: o.self.userId, lobbyName: o.lobbyName, targetUserIds: [o.self.userId] });
    teardown(reason);
  }, [peerIds, send, teardown]);

  // ---- joining -------------------------------------------------------------------
  const enterInFlight = useRef(0);
  /** Set for the join a media-lobby move makes: its media coming up is not news to the call. */
  const quietJoin = useRef(false);
  const enter = useCallback(async (a: ActiveCall, how: { quiet?: boolean } = {}): Promise<boolean> => {
    const o = optsRef.current;
    const lobby = a.mediaLobby || o.lobbyName;
    quietJoin.current = how.quiet === true;
    enterInFlight.current += 1;
    setActive({ ...a, sessionId: null, stageToken: null, participantId: null, recording: null });
    setBusy(a.role === 'caller' ? 'creating' : 'joining');
    setError(null);
    setEnded(null);
    try {
      const recording = o.recordingProfile
        ? { recordingConfiguration: { enabled: o.recordingProfile !== 'none', recordingProfile: o.recordingProfile } }
        : {};
      const createBody = {
        lobbyName: lobby,
        documentId: lobby, // platform-api's back-compat alias
        displayName: o.self.displayName,
        findOrCreate: true,
        ...recording,
      };
      // Simultaneous returns from breakouts can both miss the main lobby.
      // The SFU's atomic claim chooses one winner; findOrCreate picks it up
      // on a bounded retry. Never retry a different conflict or admission denial.
      let created: Record<string, unknown> = {};
      for (let attempt = 0; ; attempt++) {
        if (activeRef.current?.callId !== a.callId) return false;
        try { created = await api('/api/video/sessions', createBody); break; }
        catch (error) {
          const conflict = error as Error & { status?: number; code?: string };
          if (attempt >= 2 || conflict.status !== 409
            || !(conflict.code === 'LOBBY_TAKEN' || conflict.message === 'lobbyName already claimed')) throw error;
          await new Promise(resolve => setTimeout(resolve, 100 * (attempt + 1)));
        }
      }
      const sessionId = str(created.sessionId);
      if (!sessionId) throw new Error('No session id from the server');
      if (activeRef.current?.callId !== a.callId) return false; // hung up meanwhile
      const recordingState = recordingStateOf(created.recording);
      setActive((cur) => (cur && cur.callId === a.callId ? { ...cur, sessionId, recording: recordingState } : cur));
      const gatewayClientId = str(gwRef.current?.clientId);
      const joined = await api(`/api/video/sessions/${encodeURIComponent(sessionId)}/join`, {
        lobbyName: lobby,
        documentId: lobby,
        displayName: o.self.displayName,
        ...(gatewayClientId ? { clientId: gatewayClientId } : {}),
      });
      if (activeRef.current?.callId !== a.callId) {
        endPlatformSession({ ...a, sessionId, participantId: str(joined.participantId) ?? null });
        return false;
      }
      setActive((cur) => (cur && cur.callId === a.callId
        ? { ...cur, sessionId, gatewayClientId, stageToken: str(joined.token) ?? null, participantId: str(joined.participantId) ?? null }
        : cur));
      setBusy(null);
      return true;
    } catch (err) {
      const e = err as Error & { status?: number; code?: string };
      const gone = e.status === 404 || e.status === 410;
      setError({
        message: gone ? 'This call has ended.' : (e.message || 'Could not join the call'),
        ...(e.status !== undefined ? { status: e.status } : {}),
        ...(e.code ? { code: e.code } : {}),
      });
      setBusy(null);
      return false;
    } finally {
      enterInFlight.current -= 1;
    }
  }, [api, endPlatformSession, setActive]);

  const joinMedia = useCallback((audioOnly: boolean): MediaStreamConstraints => deviceConstraints(prefsRef.current, {
    audio: optsRef.current.initialMedia?.micOn !== false,
    video: !audioOnly && optsRef.current.initialMedia?.cameraOn !== false,
  }), []);
  const joinSelf = useCallback((audioOnly: boolean) => setSelf({
    audioOn: optsRef.current.initialMedia?.micOn !== false,
    cameraOn: !audioOnly && optsRef.current.initialMedia?.cameraOn !== false,
    screenSharing: false,
  }), [setSelf]);

  const start = useCallback(async (targets: { userId: string; displayName?: string }[], o2?: { audioOnly?: boolean; title?: string }) => {
    if (activeRef.current) return;
    const o = optsRef.current;
    const audioOnly = o2?.audioOnly === true;
    const ring = targets
      .filter((t) => t.userId && t.userId !== o.self.userId)
      .map((t) => ({ userId: t.userId, displayName: t.displayName || t.userId }));
    const callId = mintCallId();
    joinSelf(audioOnly);
    setOutcomes({});
    const ok = await enter({
      callId, role: 'caller', host: o.self.userId, audioOnly, targets: ring,
      sessionId: null, stageToken: null, participantId: null, startedAt: null, media: joinMedia(audioOnly),
      mediaLobby: mediaLobbyTargetRef.current,
      ...(ring.length === 0 ? { pageHuddle: true } : {}),
    });
    if (!ok) return;
    if (ring.length === 0) {
      // A page huddle rings nobody. Seat yourself in the lobby's call so the
      // gateway knows who is in it (call-scoped chat admits exactly the seats).
      send({
        service: 'call',
        action: 'join',
        callId,
        lobbyName: o.lobbyName,
        callerId: o.self.userId,
        callerName: o.self.displayName,
        ...(channelRef.current ? { channel: channelRef.current } : {}),
      });
      return;
    }
    // Ring while media connects, not after: the callee's phone should not wait on our WHIP.
    send({
      service: 'call',
      action: 'invite',
      callId,
      lobbyName: o.lobbyName,
      callerId: o.self.userId,
      callerName: o.self.displayName,
      targetUserIds: ring.map((t) => t.userId),
      ...(audioOnly ? { audioOnly: true } : {}),
      ...(typeof o2?.title === 'string' && o2.title.trim() ? { title: o2.title.trim().slice(0, 200) } : {}),
      ...(channelRef.current ? { channel: channelRef.current } : {}),
    });
  }, [enter, joinMedia, joinSelf, send]);

  const inviteUsers = useCallback((targets: { userId: string; displayName?: string }[]): ConversationCallInviteResult => {
    const a = activeRef.current;
    const g = gwRef.current;
    const m = mediaRef.current;
    if (!a?.stageToken || !m.isJoined || m.error || m.connectionState !== 'connected') {
      return { requestedUserIds: [], reason: 'Join a connected call before inviting someone.' };
    }
    const emit = g?.send ?? g?.sendMessage;
    if (!emit || g?.connectionState !== 'connected') {
      return { requestedUserIds: [], reason: 'Reconnect to request a call invitation.' };
    }
    const o = optsRef.current;
    const seen = new Set([o.self.userId, ...acceptedRef.current, ...Object.keys(rosterRef.current),
      ...a.targets.map(t => t.userId), ...invitationRequestsRef.current.filter(r => r.callId === a.callId && r.state === 'requested').map(r => r.userId)]);
    const requested = targets.filter(t => {
      if (!t.userId || t.userId.length > 256 || seen.has(t.userId)) return false;
      seen.add(t.userId); return true;
    });
    if (!requested.length) return { requestedUserIds: [], reason: 'Choose someone who is not already in or requested to this call.' };
    if (requested.length > 50) return { requestedUserIds: [], reason: 'Request at most 50 people at a time.' };
    const at = Date.now();
    const requestId = `invite-${at}-${++invitationSequence.current}`;
    setInvitationError(null);
    setInvitationRequests(rows => [...rows.filter(row => !requested.some(t => t.userId === row.userId)),
      ...requested.map(t => ({ requestId, callId: a.callId, userId: t.userId, displayName: t.displayName || t.userId, requestedAt: at, state: 'requested' as const }))]);
    try {
      emit({ service: 'call', action: 'invite', requestId, callId: a.callId, lobbyName: o.lobbyName,
        callerId: o.self.userId, callerName: o.self.displayName, targetUserIds: requested.map(t => t.userId),
        ...(a.audioOnly ? { audioOnly: true } : {}), ...(channelRef.current ? { channel: channelRef.current } : {}) });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'The invitation request could not be sent.';
      setInvitationError(reason);
      setInvitationRequests(rows => rows.map(row => row.requestId === requestId && row.state === 'requested'
        ? { ...row, state: 'failed', error: reason } : row));
      return { requestedUserIds: [], reason };
    }
    return { requestedUserIds: requested.map(t => t.userId), requestId };
  }, [setInvitationRequests]);

  const accept = useCallback(async (ringArg?: IncomingConversationCall) => {
    const ring = ringArg ?? incomingRef.current;
    if (!ring) return;
    const o = optsRef.current;
    if (activeRef.current?.callId === ring.callId) return;
    if (activeRef.current) hangUp('switched');
    setIncoming(null);
    announceRingSettled({ callId: ring.callId, how: 'accepted' });
    send({
      service: 'call',
      action: 'accepted',
      callId: ring.callId,
      callerId: o.self.userId,
      userId: o.self.userId,
      displayName: o.self.displayName,
      targetUserIds: [ring.callerId],
      lobbyName: ring.lobbyName || o.lobbyName,
    });
    joinSelf(ring.audioOnly);
    // The caller is in the call they rang you into.
    setRoster((r) => ({ ...r, [ring.callerId]: { ...(r[ring.callerId] ?? {}), displayName: ring.callerName, status: 'in-call' } }));
    const startedAt = Date.now();
    const ok = await enter({
      callId: ring.callId, role: 'joiner', host: ring.callerId, audioOnly: ring.audioOnly, targets: [],
      sessionId: null, stageToken: null, participantId: null, startedAt, media: joinMedia(ring.audioOnly),
      mediaLobby: mediaLobbyTargetRef.current,
    });
    if (ok) optsRef.current.onCallStarted?.({ ...eventBase(ring.callId), startedAt });
  }, [enter, eventBase, hangUp, joinMedia, joinSelf, send, setIncoming, setRoster]);

  const decline = useCallback((reason?: ConversationCallDeclineReason) => {
    const ring = incomingRef.current;
    if (!ring) return;
    setIncoming(null);
    announceRingSettled({ callId: ring.callId, how: 'declined' });
    if (!ring.targeted) return;
    send({
      service: 'call',
      action: 'declined',
      callId: ring.callId,
      targetUserIds: [ring.callerId],
      callerId: optsRef.current.self.userId,
      lobbyName: ring.lobbyName || optsRef.current.lobbyName,
      ...(reason ? { reason } : {}),
    });
  }, [send, setIncoming]);

  // ---- a recording decision still open -------------------------------------------
  // platform-api answers `recording.pending` while the session's decision may
  // still change mid-call (an interview started before the candidate answered
  // consent). Look again (POST /api/video/sessions/:id/recording-state, which
  // an interview guest may read for its own call) until it settles, so a
  // recording that starts later turns the consent notice on for everyone in
  // the call. 401/403/404 end the looking (no access, or the session is gone);
  // any other failure backs off and tries again.
  const pendingRecordingSession = active?.recording?.pending === true && active.sessionId ? active.sessionId : null;
  useEffect(() => {
    if (!pendingRecordingSession) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const every = Math.max(1000, optsRef.current.recordingRecheckMs ?? 10_000);
    let wait = every;
    const later = () => { if (!stopped) timer = setTimeout(() => { void look(); }, wait); };
    const look = async () => {
      timer = null;
      const a = activeRef.current;
      if (!a || a.sessionId !== pendingRecordingSession) return;
      try {
        const body = await api(`/api/video/sessions/${encodeURIComponent(pendingRecordingSession)}/recording-state`,
          { lobbyName: a.mediaLobby || optsRef.current.lobbyName });
        if (stopped) return;
        const next = recordingStateOf(body.recording);
        wait = every;
        if (next) setActive((cur) => (cur && cur.sessionId === pendingRecordingSession ? { ...cur, recording: next } : cur));
        if (!next || next.pending) later();
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (stopped || status === 401 || status === 403 || status === 404) return;
        wait = Math.min(wait * 2, 60_000);
        later();
      }
    };
    later();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [pendingRecordingSession, api, setActive]);

  // ---- media-lobby moves (0.134.0, lane L1) -------------------------------------
  // The call stays; only the media changes lobby. One loop at a time: it reads
  // the latest target after every step, so rapid changes end in the last one
  // and intermediate targets that arrive mid-move are skipped. A leave
  // mid-move tears the call down at once; the in-flight join sees the call is
  // gone and ends the session it made (see `enter`).
  const moving = useRef<Promise<void> | null>(null);
  const moveMedia = useCallback(() => {
    if (moving.current) return;
    const run = async () => {
      for (;;) {
        const a = activeRef.current;
        const target = mediaLobbyTargetRef.current;
        if (!a || a.mediaLobby === target || enterInFlight.current > 0) return;
        try { mediaRef.current.leave(); } catch { /* idempotent */ }
        endPlatformSession(a);
        setSelf({ screenSharing: false });
        await enter({ ...a, sessionId: null, stageToken: null, participantId: null, mediaLobby: target,
          media: deviceConstraints(prefsRef.current, { audio: selfRef.current.audioOn, video: selfRef.current.cameraOn }) },
        { quiet: true });
      }
    };
    moving.current = run().finally(() => {
      moving.current = null;
      // A target that landed between the loop's last look and here.
      const a = activeRef.current;
      if (a && a.mediaLobby !== mediaLobbyTargetRef.current && enterInFlight.current === 0) moveMediaRef.current();
    });
  }, [endPlatformSession, enter, setSelf]);
  const moveMediaRef = useRef(moveMedia);
  moveMediaRef.current = moveMedia;

  useEffect(() => {
    const a = activeRef.current;
    if (!a || a.mediaLobby === mediaLobbyTarget || busy) return;
    moveMedia();
  }, [mediaLobbyTarget, active?.callId, active?.mediaLobby, busy, moveMedia]);

  const leave = useCallback(async () => {
    if (!activeRef.current) { setEnded(null); return; }
    hangUp('left');
  }, [hangUp]);

  const rejoin = useCallback(async (opts?: { audioOnly?: boolean }) => {
    // Never overlap a media-lobby move: let it settle, then rejoin where it left you.
    if (moving.current) await moving.current;
    const a = activeRef.current;
    if (a) {
      // Lost the call: a fresh session in the same call, in the current media lobby.
      try { mediaRef.current.leave(); } catch { /* */ }
      setSelf({ screenSharing: false });
      await enter({ ...a, sessionId: null, stageToken: null, participantId: null, mediaLobby: mediaLobbyTargetRef.current,
        media: deviceConstraints(prefsRef.current, { audio: selfRef.current.audioOn, video: selfRef.current.cameraOn }) });
      return;
    }
    const d = discoveredRef.current;
    if (!d) return;
    const o = optsRef.current;
    const others = d.userIds.filter((u) => u !== o.self.userId);
    const audioOnly = opts?.audioOnly === true;
    joinSelf(audioOnly);
    setRoster(() => Object.fromEntries(others.map((u) => [u, { status: 'in-call' as const }])));
    const startedAt = Date.now();
    // Registers you with the call on the server (an accept of the live call).
    if (d.pageHuddle) {
      // A page huddle seats you with `join`; the gateway answers with who is there.
      send({
        service: 'call', action: 'join', callId: d.callId, lobbyName: o.lobbyName,
        callerId: o.self.userId, callerName: o.self.displayName,
        ...(channelRef.current ? { channel: channelRef.current } : {}),
      });
    } else if (others.length > 0) {
      send({ service: 'call', action: 'accepted', callId: d.callId, callerId: o.self.userId, userId: o.self.userId, displayName: o.self.displayName, targetUserIds: others, lobbyName: o.lobbyName });
    }
    const ok = await enter({
      callId: d.callId, role: 'joiner', host: others[0] ?? '', audioOnly, targets: [],
      sessionId: null, stageToken: null, participantId: null, startedAt, media: joinMedia(audioOnly),
      mediaLobby: mediaLobbyTargetRef.current,
      ...(d.pageHuddle ? { pageHuddle: true } : {}),
    });
    if (ok) {
      setDiscovered(null);
      optsRef.current.onCallStarted?.({ ...eventBase(d.callId), startedAt });
    }
  }, [enter, eventBase, joinMedia, joinSelf, send, setRoster, setSelf]);

  // ---- self controls -----------------------------------------------------------------
  const micToggleInFlight = useRef(false);
  const cameraToggleInFlight = useRef(false);
  // Publish control: LVS refuses our publishing (revoked, or a subscriber
  // token before a grant), so nothing turns on.
  const publishRevoked = media.publishRevoked === true;
  const canPublish = media.canPublish ?? !publishRevoked;
  const publishBlockedRef = useRef(false);
  publishBlockedRef.current = !canPublish;
  const toggleMic = useCallback(() => {
    if (micToggleInFlight.current) return;
    const on = !selfRef.current.audioOn;
    if (on && publishBlockedRef.current) return;
    const m = mediaRef.current;
    const a = activeRef.current;
    // Older injectable media hooks retain their existing mute contract.
    if (!on || !m.setMicrophoneEnabled) {
      try { m.toggleMute(!on); } catch { return; }
      setSelf({ audioOn: on }); announceSelf(); return;
    }
    micToggleInFlight.current = true;
    const constraints = deviceConstraints(prefsRef.current, { video: false }).audio;
    void m.setMicrophoneEnabled(true, typeof constraints === 'object' ? constraints : undefined).then(() => {
      if (!a || activeRef.current?.callId !== a.callId || activeRef.current?.participantId !== a.participantId) return;
      setSelf({ audioOn: true }); announceSelf();
    }).catch(() => undefined).finally(() => { micToggleInFlight.current = false; });
  }, [announceSelf, setSelf]);

  const toggleCamera = useCallback(() => {
    if (cameraToggleInFlight.current) return;
    const on = !selfRef.current.cameraOn;
    if (on && publishBlockedRef.current) return;
    const m = mediaRef.current;
    const a = activeRef.current;
    if (!on) {
      void Promise.resolve(m.setCameraEnabled(false)).catch(() => undefined);
      setSelf({ cameraOn: false }); announceSelf(); return;
    }
    cameraToggleInFlight.current = true;
    const constraints = deviceConstraints(prefsRef.current, { video: true }).video;
    void m.setCameraEnabled(true, typeof constraints === 'object' ? constraints : undefined).then(() => {
      if (!a || activeRef.current?.callId !== a.callId || activeRef.current?.participantId !== a.participantId) return;
      setSelf({ cameraOn: true }); announceSelf();
    }).catch(() => undefined).finally(() => { cameraToggleInFlight.current = false; });
  }, [announceSelf, setSelf]);

  const toggleScreenShare = useCallback(() => {
    const m = mediaRef.current;
    if (selfRef.current.screenSharing) {
      try { m.stopScreenShare(); } catch { /* */ }
      setSelf({ screenSharing: false });
      announceSelf();
      return;
    }
    if (publishBlockedRef.current) return;
    void Promise.resolve(m.startScreenShare()).then(
      () => { setSelf({ screenSharing: true }); announceSelf(); },
      () => { /* picker cancelled */ },
    );
  }, [announceSelf, setSelf]);

  // View-only: the media session already stopped our mic, camera and share,
  // so our state (and what the others see) follows.
  useEffect(() => {
    if (canPublish || !active?.stageToken) return;
    const s = selfRef.current;
    if (!s.audioOn && !s.cameraOn && !s.screenSharing) return;
    setSelf({ audioOn: false, cameraOn: false, screenSharing: false });
    announceSelf();
  }, [canPublish, active?.stageToken, announceSelf, setSelf]);

  const startPublishing = useCallback(async (): Promise<boolean> => {
    const a = activeRef.current;
    const m = mediaRef.current;
    if (!a?.stageToken || !m.startPublishing) return false;
    const ok = await m.startPublishing();
    if (!ok || activeRef.current?.callId !== a.callId || activeRef.current?.participantId !== a.participantId) return false;
    // It publishes the call's join media: camera too unless audio-only.
    setSelf({ audioOn: true, cameraOn: !a.audioOnly });
    announceSelf();
    return true;
  }, [announceSelf, setSelf]);

  // The transport's own view of screen share (the browser's "Stop sharing" bar).
  useEffect(() => {
    if (!media.isScreenSharing && selfRef.current.screenSharing && active?.stageToken) {
      setSelf({ screenSharing: false });
      announceSelf();
    }
  }, [media.isScreenSharing, active?.stageToken, announceSelf, setSelf]);

  // ---- inbound frames ------------------------------------------------------------
  const markAccepted = useCallback((uid: string) => {
    if (acceptedRef.current.includes(uid)) return;
    acceptedRef.current = [...acceptedRef.current, uid];
    setAcceptedState(acceptedRef.current);
    const a = activeRef.current;
    if (a && !a.startedAt) {
      const startedAt = Date.now();
      setActive({ ...a, startedAt });
      optsRef.current.onCallStarted?.({ ...eventBase(a.callId), startedAt });
    }
  }, [eventBase, setActive]);

  const onMessage = gw?.onMessage;
  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg: GatewayMessage) => {
      const failure = msg as unknown as { type?: string; service?: string; action?: string; callId?: string; requestId?: string; message?: string };
      if (failure.type === 'error' && failure.service === 'call') {
        const a = activeRef.current;
        if (!a || (failure.callId && failure.callId !== a.callId)) return;
        // 0.157.0: the gateway refused your join of a running call (not
        // admitted, or the call is gone). End in a failed state with the
        // reason instead of hanging on "Connecting…".
        const code = (failure as { code?: string }).code;
        // D-9: the re-announce after a reconnect refused because the call is
        // gone — it ended while this socket was away.
        if (failure.action === 'participant-state' && code === 'not-in-call'
          && failure.callId === a.callId && recheckRef.current === a.callId) {
          recheckRef.current = null;
          teardown('call-gone');
          return;
        }
        if ((failure.action === 'accepted' || failure.action === 'join') && failure.callId === a.callId) {
          const message = code === 'not-in-call'
            ? 'You could not join this call: it has ended or you were not admitted.'
            : (failure.message || 'The gateway refused to let you join this call.');
          try { mediaRef.current.leave(); } catch { /* idempotent */ }
          endPlatformSession(a);
          setActive(null);
          setBusy(null);
          setRoster(() => ({}));
          setError({ message, code: code || 'join-refused' });
          return;
        }
        if (!invitationRequestsRef.current.some(row => row.callId === a.callId && row.state === 'requested')) return;
        if (failure.action && failure.action !== 'invite') return;
        const reason = failure.message || 'The gateway refused the invitation request.';
        setInvitationError(reason);
        // Older gateways omit correlation: expose the error without claiming which invitation failed.
        if (failure.action === 'invite' && failure.callId === a.callId && failure.requestId) {
          setInvitationRequests(rows => rows.map(row => row.callId === a.callId && row.requestId === failure.requestId && row.state === 'requested'
            ? { ...row, state: 'failed', error: reason } : row));
        }
        return;
      }
      const f = asCallFrame(msg);
      if (!f) return;
      const d = f.data;
      const o = optsRef.current;
      const me = o.self.userId;
      const callId = str(d.callId);
      const a = activeRef.current;
      const inThisCall = !!a && !!callId && callId === a.callId;
      const ring = incomingRef.current;
      // D-9: the server's first word on the lobby after a reconnect. The call
      // we held is on (its rejoin grace keeps it listed while everyone's
      // socket is down), or it is gone and we end it here.
      const callGoneAfterReconnect = (active: boolean, listed: string | undefined): boolean => {
        const held = recheckRef.current;
        if (!held) return false;
        recheckRef.current = null;
        if (!a || a.callId !== held) return false;
        if (active && listed === held) return false;
        teardown('call-gone');
        return true;
      };

      switch (f.action) {
        case 'active-call': {
          if (d.lobbyName !== o.lobbyName) return;
          if (callGoneAfterReconnect(d.active === true, callId)) return;
          if (a?.pageHuddle && d.active === true && callId) {
            // The gateway seated us in the lobby's one huddle (our own id was
            // minted before we knew it): take its id and its people.
            const others = (Array.isArray(d.participantUserIds) ? (d.participantUserIds as unknown[]) : [])
              .filter((u): u is string => typeof u === 'string' && !!u && u !== me);
            const adopted = callId !== a.callId;
            if (adopted) setActive((cur) => (cur ? { ...cur, callId, host: str(d.callerId) && str(d.callerId) !== me ? str(d.callerId)! : cur.host } : cur));
            const fresh = others.filter((u) => !rosterRef.current[u]);
            if (fresh.length > 0) setRoster((r) => ({ ...r, ...Object.fromEntries(fresh.filter((u) => !r[u]).map((u) => [u, { status: 'in-call' as const }])) }));
            // Peers only learn of us from this announcement (once, on our own join).
            announceSelf();
            return;
          }
          if (d.active === true && callId && callId !== a?.callId) {
            const ids = Array.isArray(d.participantUserIds)
              ? Array.from(new Set((d.participantUserIds as unknown[]).filter((u): u is string => typeof u === 'string' && !!u)))
              : [];
            setDiscovered({ callId, userIds: ids, ...(d.pageHuddle === true ? { pageHuddle: true } : {}) });
          } else if (d.active !== true) {
            setDiscovered(null);
          }
          return;
        }
        case 'lobby-occupancy': {
          // Pushed to watchers (0.136.0). Never re-announces: a page huddle
          // we are in hears one on every seat change.
          const occ = parseLobbyOccupancy(d);
          if (!occ || occ.lobbyName !== o.lobbyName) return;
          if (callGoneAfterReconnect(occ.active, occ.callId ?? undefined)) return;
          if (!occ.active) { setDiscovered(null); return; }
          if (occ.callId === a?.callId) return;
          const prev = discoveredRef.current;
          const ids = occ.participantUserIds;
          if (prev && prev.callId === occ.callId && !!prev.pageHuddle === !!occ.pageHuddle
            && prev.userIds.length === ids.length && prev.userIds.every((u, i) => u === ids[i])) return;
          setDiscovered({ callId: occ.callId!, userIds: ids, ...(occ.pageHuddle ? { pageHuddle: true } : {}) });
          return;
        }
        case 'invite': {
          if (d.lobbyName !== o.lobbyName || d.admit === true) return;
          const parsed = parseConversationInvite(d, me);
          if (!parsed || parsed.callId === a?.callId) return;
          if (ring?.callId === parsed.callId) return;
          setIncoming(parsed);
          return;
        }
        case 'accepted': {
          const uid = str(d.userId) ?? str(d.callerId);
          if (!uid || !callId) return;
          if (uid === me) {
            // Answered on another tab of mine.
            if (ring?.callId === callId) setIncoming(null);
            return;
          }
          if (!inThisCall) return;
          settleInvitation(callId, uid, 'accepted');
          setRoster((r) => ({ ...r, [uid]: { ...(r[uid] ?? {}), ...(str(d.displayName) ? { displayName: str(d.displayName) } : {}), status: 'in-call' } }));
          markAccepted(uid);
          announceSelf();
          return;
        }
        case 'declined': {
          const uid = str(d.callerId) ?? str(d.userId);
          if (inThisCall && uid && uid !== me) settleInvitation(callId!, uid, 'declined');
          if (!inThisCall || !uid || uid === me || a!.role !== 'caller') return;
          const next = { ...outcomesRef.current, [uid]: 'declined' as const };
          outcomesRef.current = next;
          setOutcomes(next);
          const everyoneSaidNo = a!.targets.length > 0 && a!.targets.every((t) => next[t.userId] === 'declined');
          if (everyoneSaidNo && acceptedRef.current.length === 0 && remoteCountRef.current === 0) hangUp('declined');
          return;
        }
        case 'cancelled':
        case 'ended': {
          if (ring && callId === ring.callId) {
            setIncoming(null);
            if (f.action === 'cancelled' || str(d.reason) === 'no-answer') {
              o.onCallMissed?.({ ...eventBase(ring.callId), peerUserIds: [ring.callerId], direction: 'incoming' });
            }
            return;
          }
          if (!a || f.action === 'cancelled') return;
          const reason = str(d.reason);
          // Our own hang-up echoing back from another tab carries no reason.
          if (str(d.callerId) === me && !reason) return;
          const lobbyMatch = d.lobbyName === o.lobbyName;
          const twoParty = peerIds().length <= 1;
          // A server-synthetic end (it has a reason) of a two-party call may
          // name the lobby only; a stale one right after mount is the dying
          // broadcast of the previous call in the same DM.
          const lobbyOnly = !inThisCall && lobbyMatch && !!reason && twoParty && Date.now() - mountedAt.current > 2000;
          if (!inThisCall && !lobbyOnly) return;
          teardown(reason ?? 'ended');
          return;
        }
        case 'user-status': {
          const uid = str(d.userId) ?? str(d.callerId);
          if (!a || !uid || uid === me) return;
          if (!inThisCall && !(d.lobbyName === o.lobbyName && !callId)) return;
          const status = str(d.status);
          if (status === 'busy') {
            if (inThisCall) settleInvitation(callId!, uid, 'busy');
            const next = { ...outcomesRef.current, [uid]: 'busy' as const };
            outcomesRef.current = next;
            setOutcomes(next);
            return;
          }
          // A `left` that carries `rejoinGraceMs` is the server saying their
          // socket dropped and it is holding the seat: they are reconnecting,
          // not gone. Tearing down on it ended every two-party call at the
          // first socket blip on the side that stayed; if they do not come
          // back the server ends the call (`ended`, rejoin-grace-expired).
          const graceHeld = status === 'left' && typeof d.rejoinGraceMs === 'number' && d.rejoinGraceMs > 0;
          if (status === 'reconnecting' || graceHeld || (status === 'left' && str(d.reason) === 'unload')) {
            setRoster((r) => ({ ...r, [uid]: { ...(r[uid] ?? {}), status: 'reconnecting' } }));
            return;
          }
          if (status === 'left') {
            const hadPeer = !!rosterRef.current[uid] || acceptedRef.current.includes(uid);
            setRoster((r) => {
              if (!r[uid]) return r;
              const next = { ...r };
              delete next[uid];
              return next;
            });
            acceptedRef.current = acceptedRef.current.filter((u) => u !== uid);
            setAcceptedState(acceptedRef.current);
            // The last other person hung up: a call with only you on it is over.
            const othersLeft = Object.keys(rosterRef.current).length;
            if (hadPeer && othersLeft === 0 && activeRef.current?.startedAt && !activeRef.current.pageHuddle) {
              // 0.157.0: tell the gateway too (targeted at yourself), or it
              // keeps a one-seat "live" call your next call walks back into.
              const cur = activeRef.current;
              send({ service: 'call', action: 'ended', callId: cur.callId, callerId: me, lobbyName: o.lobbyName, targetUserIds: [me], reason: 'peer-left' });
              teardown('peer-left');
            }
            return;
          }
          if (status === 'in-call' || d.inCall === true) {
            if (inThisCall) settleInvitation(callId!, uid, 'accepted');
            setRoster((r) => ({ ...r, [uid]: { ...(r[uid] ?? {}), status: 'in-call' } }));
          }
          return;
        }
        case 'participant-state': {
          const uid = str(d.userId) ?? str(d.callerId);
          if (!a || !uid || uid === me || !inThisCall) return;
          if (str(d.status) === 'left') return;
          settleInvitation(callId!, uid, 'accepted');
          const wasAbsent = !rosterRef.current[uid];
          setRoster((r) => {
            const prev = r[uid] ?? { status: 'in-call' as const };
            const next: RosterEntry = { ...prev, status: str(d.status) === 'reconnecting' ? 'reconnecting' : 'in-call' };
            if (str(d.displayName)) next.displayName = str(d.displayName);
            if (str(d.avatarUrl)) next.avatarUrl = str(d.avatarUrl);
            if (str(d.participantId)) next.participantId = str(d.participantId);
            if (typeof d.audioOn === 'boolean') next.audioOn = d.audioOn;
            if (typeof d.cameraOn === 'boolean') next.cameraOn = d.cameraOn;
            if (typeof d.screenSharing === 'boolean') next.screenSharing = d.screenSharing;
            return { ...r, [uid]: next };
          });
          if (a.role === 'caller') markAccepted(uid);
          // A newcomer does not know our state yet.
          if (wasAbsent) announceSelf();
          return;
        }
        default:
      }
    });
  }, [onMessage, announceSelf, send, endPlatformSession, setActive, eventBase, hangUp, markAccepted, peerIds, setIncoming, setRoster, teardown, settleInvitation, setInvitationRequests]);

  // Rings answered by another hook in this page (the app-wide toast).
  useEffect(() => onRingSettled(({ callId }) => {
    if (incomingRef.current?.callId === callId) setIncoming(null);
  }), [setIncoming]);

  // ---- discovery + reconnect -------------------------------------------------
  const discover = opts.discover !== false;
  useEffect(() => {
    setDiscovered(null);
    setIncoming(null);
    mountedAt.current = Date.now();
    if (!discover) return;
    // One subscription: the snapshot answers what `status` used to, and
    // later changes arrive as they happen.
    send({ service: 'call', action: 'watch', lobbyName });
    return () => { send({ service: 'call', action: 'unwatch', lobbyName }); };
  }, [lobbyName, discover, send, setIncoming]);

  const epoch = gw?.sessionEpoch;
  const connectionState = gw?.connectionState;
  const lastEpoch = useRef<number | undefined>(epoch);
  const wasConnected = useRef(connectionState === undefined || connectionState === 'connected');
  useEffect(() => {
    const isConnected = connectionState === undefined || connectionState === 'connected';
    const epochBumped = epoch !== undefined && lastEpoch.current !== undefined && epoch !== lastEpoch.current;
    const cameBack = isConnected && !wasConnected.current;
    lastEpoch.current = epoch;
    wasConnected.current = isConnected;
    if (!(epochBumped || cameBack)) return;
    // D-9: ask after the call we hold. Its rejoin grace may have run out, or
    // the server may have ended it, while this socket was gone; nobody sends
    // a dropped socket its `ended`. The answer (the watch snapshot, or the
    // `status` reply) settles it: see the `active-call` / `lobby-occupancy` cases.
    const held = activeRef.current;
    recheckRef.current = held && held.stageToken ? held.callId : null;
    if (discover) send({ service: 'call', action: 'watch', lobbyName: optsRef.current.lobbyName });
    else if (recheckRef.current) send({ service: 'call', action: 'status', lobbyName: optsRef.current.lobbyName });
    announceSelf();
  }, [epoch, connectionState, discover, send, announceSelf]);

  // ---- media joined: say so, apply the join state -----------------------------------
  const mediaUp = !!active?.stageToken && media.isJoined;
  useEffect(() => {
    if (!mediaUp) return;
    if (!selfRef.current.audioOn) { try { mediaRef.current.toggleMute(true); } catch { /* */ } }
    // A media-lobby move sends no call frames: the call did not change.
    if (quietJoin.current) { quietJoin.current = false; return; }
    announceSelf();
  }, [mediaUp, announceSelf]);

  // The native endpoint checks the gateway's current accepted seat and writes
  // an immutable media-participant binding. Local joins/roster frames alone
  // are never authority. A missing binding must not terminate a working call.
  useEffect(() => {
    if (!opts.bindRecordingCall) { setRecordingBinding({ status: 'disabled' }); return; }
    const a = active;
    if (!a || !mediaUp || !(a.pageHuddle || a.startedAt !== null)) { setRecordingBinding({ status: 'pending' }); return; }
    // A breakout room's session is not the call's: there is no binding to confirm there.
    if (a.mediaLobby !== lobbyName) {
      setRecordingBinding({ status: 'unavailable', callId: a.callId, error: 'Recording association is not available in a breakout room.' }); return;
    }
    const clientId = str(gw?.clientId);
    if (!clientId || clientId !== a.gatewayClientId || gw?.connectionState !== 'connected' || !a.sessionId || !a.participantId) {
      setRecordingBinding({ status: 'unavailable', callId: a.callId, error: 'Recording association could not be confirmed for this connection.' }); return;
    }
    const abort = new AbortController(); let retry: ReturnType<typeof setTimeout> | undefined; let attempts = 0;
    const failed = () => setRecordingBinding({ status: 'unavailable', callId: a.callId, error: 'Recording association could not be confirmed.' });
    const documentSourceId = opts.documentSourceId;
    if (documentSourceId !== undefined && (!documentSourceId || documentSourceId.length > 1024 || /[\u0000-\u001f\u007f]/.test(documentSourceId))) { failed(); return; }
    setRecordingBinding({ status: 'pending', callId: a.callId });
    const deadline = setTimeout(() => { failed(); abort.abort(); }, 15000);
    const bind = async () => {
      attempts++;
      try {
        const result = await api(`/api/video/sessions/${encodeURIComponent(a.sessionId!)}/call-binding`, {
          lobbyName, callId: a.callId, participantId: a.participantId, clientId,
          ...(documentSourceId !== undefined ? { documentSourceId } : {}),
        }, abort.signal);
        if (abort.signal.aborted) return;
        if (result.bound !== true || result.callId !== a.callId || result.sessionId !== a.sessionId
          || result.participantId !== a.participantId || result.clientId !== clientId || result.lobbyName !== lobbyName || !str(result.channelArn)) {
          clearTimeout(deadline); failed(); return;
        }
        const context = result.documentContext as Record<string, unknown> | undefined;
        if (documentSourceId !== undefined
          ? !context || context.tenant !== 'assessment' || context.sourceId !== documentSourceId || context.lobbyName !== lobbyName
          : context !== undefined) { clearTimeout(deadline); failed(); return; }
        clearTimeout(deadline);
        setRecordingBinding({ status: 'bound', callId: a.callId,
          ...(documentSourceId !== undefined ? { documentContext: { tenant: 'assessment', sourceId: documentSourceId, lobbyName } as const } : {}) });
      } catch (error) {
        if (abort.signal.aborted) return;
        const status = (error as { status?: number }).status;
        // A gateway registration race can return403; retries never confer access.
        if (attempts < 4 && (status === undefined || status === 403 || status === 429 || status >= 500)) {
          retry = setTimeout(() => { void bind(); }, [250, 1000, 2500][attempts - 1]);
        } else { clearTimeout(deadline); failed(); }
      }
    };
    void bind();
    return () => { abort.abort(); clearTimeout(deadline); clearTimeout(retry); };
  }, [opts.bindRecordingCall, opts.documentSourceId, opts.self.userId, active?.callId, active?.sessionId, active?.participantId,
    active?.gatewayClientId, active?.pageHuddle, active?.startedAt, active?.mediaLobby, mediaUp, lobbyName, gw?.clientId, gw?.sessionEpoch, gw?.connectionState, api]);

  // A remote tile arriving is an answer too (a callee who skipped `accepted`).
  useEffect(() => {
    const a = activeRef.current;
    if (!a || a.role !== 'caller' || a.startedAt || remoteMedia.length === 0) return;
    const who = a.targets[0]?.userId;
    if (who) markAccepted(who);
  }, [remoteMedia.length, markAccepted]);

  // ---- ring timeouts ------------------------------------------------------------
  const ringing = !!active && active.role === 'caller' && active.targets.length > 0 && remoteMedia.length === 0;
  const anyAccepted = accepted.length > 0;
  const hasRoster = Object.keys(roster).some((u) => roster[u]!.participantId);
  useEffect(() => {
    if (!ringing || !active?.stageToken || hasRoster) return;
    const t = setTimeout(() => hangUp('no-answer'), anyAccepted ? acceptedJoinTimeoutMs : ringTimeoutMs);
    return () => clearTimeout(t);
  }, [ringing, active?.stageToken, hasRoster, anyAccepted, acceptedJoinTimeoutMs, ringTimeoutMs, hangUp]);

  // ---- clocks ---------------------------------------------------------------
  const startedAt = active?.startedAt ?? null;
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [startedAt]);

  useEffect(() => {
    if (!ended) return;
    const t = setTimeout(() => setEnded(null), endedHoldMs);
    return () => clearTimeout(t);
  }, [ended, endedHoldMs]);

  // ---- leaving the page ---------------------------------------------------------
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onUnload = () => {
      const a = activeRef.current;
      if (!a) return;
      const o = optsRef.current;
      const peers = peerIds();
      // 'unload', not 'hung-up': they may be refreshing, so the others show
      // reconnecting and the server's rejoin grace decides.
      if (peers.length > 0) {
        gatewaySend(gwRef.current, { service: 'call', action: 'user-status', callId: a.callId, callerId: o.self.userId, userId: o.self.userId, lobbyName: o.lobbyName, status: 'left', reason: 'unload', targetUserIds: peers });
      }
      endPlatformSession(a, true);
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
    };
  }, [peerIds, endPlatformSession]);

  // Unmounting the surface hangs up: mount the hook where the call should live.
  const hangUpRef = useRef(hangUp);
  hangUpRef.current = hangUp;
  useEffect(() => () => { if (activeRef.current) hangUpRef.current('left'); }, []);

  // ---- derived -----------------------------------------------------------------
  const gatewayDown = connectionState !== undefined && connectionState !== 'connected';
  const mediaFailed = !!active?.stageToken && (!!media.error || media.connectionState === 'failed');
  const callerRinging = ringing && accepted.length === 0 && !Object.values(roster).some((r) => r.status === 'in-call');

  let phase: ConversationCallPhase;
  if (error || mediaFailed) phase = 'failed';
  else if (active) {
    if (busy || !active.stageToken) phase = 'connecting';
    else if (gatewayDown || media.connectionState === 'reconnecting') phase = 'reconnecting';
    else if (callerRinging) phase = 'calling';
    else if (media.isJoined) phase = 'live';
    else phase = 'connecting';
  } else if (incoming) phase = 'ringing';
  else if (ended) phase = 'ended';
  else phase = 'idle';

  const participants = useMemo<ConversationCallParticipant[]>(() => {
    const o = opts;
    const out: ConversationCallParticipant[] = [];
    if (active) {
      const local = media.participants.find((p) => p.isLocal);
      out.push({
        id: active.participantId ?? o.self.userId,
        userId: o.self.userId,
        displayName: o.self.displayName,
        ...(o.self.avatarUrl ? { avatarUrl: o.self.avatarUrl } : {}),
        isLocal: true,
        state: 'in-call',
        audioOn: self.audioOn,
        cameraOn: self.cameraOn,
        screenSharing: self.screenSharing,
        participantId: active.participantId,
        stream: local?.streams[0] ?? null,
        screenStream: local?.screenStream ?? null,
        publishRevoked,
        ...(local?.attributes ? { attributes: local.attributes } : {}),
      });
    }
    const directory = (uid: string) => { try { return o.nameFor?.(uid) ?? null; } catch { return null; } };
    const targetName = (uid: string) => active?.targets.find((t) => t.userId === uid)?.displayName
      ?? invitationRequests.find(row => row.callId === active?.callId && row.userId === uid)?.displayName
      ?? directory(uid)?.displayName;
    const avatarFor = (uid: string, r?: RosterEntry) => r?.avatarUrl ?? directory(uid)?.avatarUrl;
    // In a breakout room the tiles are the room's media session only: the call's
    // signalling still knows everyone in the meeting, who are not in this room.
    const inRoom = !!active && active.mediaLobby !== lobbyName;
    const byPid = new Map<string, string>();
    for (const [uid, r] of Object.entries(roster)) if (r.participantId) byPid.set(r.participantId, uid);
    // The SFU stamps each producer with the stage token's `sub`: when that is
    // someone this call already knows (roster, accepted, invited, discovered),
    // the tile is them — no broadcast needed. A room call rings nobody and
    // broadcasts to nobody, so this is how its tiles find their people.
    const known = new Set<string>([...Object.keys(roster), ...accepted, ...(active?.targets ?? []).map((t) => t.userId), ...(discovered?.userIds ?? [])]);
    for (const m of remoteMedia) {
      if (!byPid.has(m.participantId) && m.appUserId && known.has(m.appUserId)) byPid.set(m.participantId, m.appUserId);
    }
    const unmatchedMedia = remoteMedia.filter((m) => !byPid.has(m.participantId));
    const unmatchedPeople = Object.keys(roster).filter((u) => !roster[u]!.participantId)
      .concat(accepted.filter((u) => !roster[u]));
    // One unknown tile and one person without one: that is them.
    if (unmatchedMedia.length === 1 && unmatchedPeople.length === 1) byPid.set(unmatchedMedia[0]!.participantId, unmatchedPeople[0]!);
    const seen = new Set<string>([o.self.userId]);
    for (const m of remoteMedia) {
      const uid = byPid.get(m.participantId) ?? m.participantId;
      const r = roster[uid];
      seen.add(uid);
      out.push({
        id: m.participantId,
        userId: uid,
        displayName: r?.displayName ?? targetName(uid) ?? m.displayName ?? uid,
        ...(avatarFor(uid, r) ? { avatarUrl: avatarFor(uid, r)! } : {}),
        isLocal: false,
        state: r?.status ?? 'in-call',
        audioOn: r?.audioOn ?? m.hasAudio,
        cameraOn: r?.cameraOn ?? m.hasVideo,
        screenSharing: r?.screenSharing ?? !!m.screenStream,
        participantId: m.participantId,
        stream: m.streams[0] ?? null,
        screenStream: m.screenStream ?? null,
        publishRevoked: m.publishRevoked === true,
        ...(m.attributes ? { attributes: m.attributes } : {}),
      });
    }
    const person = (uid: string, state: ConversationCallParticipant['state'], r?: RosterEntry): ConversationCallParticipant => ({
      id: uid,
      userId: uid,
      displayName: r?.displayName ?? targetName(uid) ?? (incoming?.callerId === uid ? incoming.callerName : uid),
      ...(avatarFor(uid, r) ? { avatarUrl: avatarFor(uid, r)! } : {}),
      isLocal: false,
      state,
      audioOn: r?.audioOn ?? true,
      cameraOn: r?.cameraOn ?? false,
      screenSharing: r?.screenSharing ?? false,
      participantId: r?.participantId ?? null,
      stream: null,
      screenStream: null,
    });
    // In the call by signalling, media not here yet (not inside a room: see inRoom).
    if (!inRoom) for (const [uid, r] of Object.entries(roster)) {
      if (seen.has(uid)) continue;
      seen.add(uid);
      out.push(person(uid, r.status, r));
    }
    if (!inRoom) for (const uid of accepted) {
      if (seen.has(uid)) continue;
      seen.add(uid);
      out.push(person(uid, 'in-call'));
    }
    if (!active && discovered) {
      for (const uid of discovered.userIds) {
        if (seen.has(uid)) continue;
        seen.add(uid);
        out.push(person(uid, 'in-call'));
      }
    }
    // Invitees not in the call.
    for (const t of active?.targets ?? []) {
      if (seen.has(t.userId)) continue;
      out.push(person(t.userId, outcomes[t.userId] ?? 'ringing'));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, lobbyName, media.participants, roster, accepted, outcomes, discovered, incoming, self, opts.self.userId, opts.self.displayName, opts.self.avatarUrl, opts.nameFor, invitationRequests, publishRevoked]);

  const participantCount = participants.filter((p) => p.state === 'in-call' || p.state === 'reconnecting').length;

  const call = useMemo<ConversationCall | null>(() => {
    if (active) {
      return {
        callId: active.callId,
        lobbyName,
        channel: channel ?? null,
        startedAt: active.startedAt,
        host: active.host || null,
        participants,
        participantCount,
        audioOnly: active.audioOnly,
      };
    }
    if (discovered) {
      return {
        callId: discovered.callId,
        lobbyName,
        channel: channel ?? null,
        startedAt: null,
        host: null,
        participants,
        participantCount,
        audioOnly: false,
      };
    }
    return null;
  }, [active, discovered, lobbyName, channel, participants, participantCount]);

  const callingTo = phase === 'calling'
    ? callingLabel((active?.targets ?? []).filter((t) => outcomes[t.userId] !== 'declined').map((t) => t.displayName)) || null
    : null;

  const devices = useMemo(() => ({ prefs, set: setPrefs, list: deviceList }), [prefs, setPrefs, deviceList]);

  return {
    phase,
    recordingBinding,
    recording: active?.sessionId && active.recording ? { ...active.recording, sessionId: active.sessionId } : null,
    call,
    incoming,
    error,
    ended: phase === 'ended' ? ended : null,
    callingTo,
    self,
    mediaLobby: active?.mediaLobby ?? null,
    start,
    inviteUsers,
    invitationRequests,
    invitationError,
    accept,
    decline,
    leave,
    rejoin,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    media,
    devices,
    // `now` drives the once-a-second re-render; read the clock here so a fresh
    // start never shows negative time.
    elapsedMs: startedAt ? Math.max(0, Math.max(now, Date.now()) - startedAt) : null,
    activeSpeakerId: null,
    canPublish,
    publishRevoked,
    publishRevokedReason: publishRevoked ? media.publishRevokedReason ?? null : null,
    startPublishing,
  };
}

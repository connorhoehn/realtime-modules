"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.callingLabel = callingLabel;
exports.useConversationCall = useConversationCall;
const react_1 = require("react");
const documentCallGateway_1 = require("./documentCallGateway");
const LVSProvider_1 = require("./LVSProvider");
const useLVSHangout_1 = require("./useLVSHangout");
const useMediaDevices_1 = require("./useMediaDevices");
const useCallMediaEffects_1 = require("./useCallMediaEffects");
const useDevicePreferences_1 = require("./useDevicePreferences");
const useIncomingConversationCalls_1 = require("./useIncomingConversationCalls");
const conversationLobby_1 = require("./conversationLobby");
const useLobbyCall_1 = require("./useLobbyCall");
/** platform-api's `recording` (or `decision`) object as the hook keeps it; null when absent. */
function recordingStateOf(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const d = raw;
    return { enabled: d.enabled === true, reason: typeof d.reason === 'string' ? d.reason : null, ...(d.pending === true ? { pending: true } : {}) };
}
const str = (v) => (typeof v === 'string' && v ? v : undefined);
const mintCallId = () => `call-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
/** "Alice", "Alice & Bob", "Alice, Bob & 2 others". */
function callingLabel(names) {
    const n = names.filter(Boolean);
    if (n.length === 0)
        return '';
    if (n.length === 1)
        return n[0];
    if (n.length === 2)
        return `${n[0]} & ${n[1]}`;
    if (n.length === 3)
        return `${n[0]}, ${n[1]} & ${n[2]}`;
    return `${n[0]}, ${n[1]} & ${n.length - 2} others`;
}
function useConversationCall(opts) {
    const gw = (0, documentCallGateway_1.useDocumentCallGateway)(opts.gateway);
    const gwRef = (0, react_1.useRef)(gw);
    gwRef.current = gw;
    const optsRef = (0, react_1.useRef)(opts);
    optsRef.current = opts;
    const { lobbyName } = opts;
    const selfIdRef = (0, react_1.useRef)(opts.self.userId);
    selfIdRef.current = opts.self.userId;
    const channel = opts.channel === undefined ? (0, conversationLobby_1.channelForLobby)(lobbyName) : opts.channel;
    const channelRef = (0, react_1.useRef)(channel);
    channelRef.current = channel;
    const mediaLobbyTarget = opts.mediaLobby || lobbyName;
    const mediaLobbyTargetRef = (0, react_1.useRef)(mediaLobbyTarget);
    mediaLobbyTargetRef.current = mediaLobbyTarget;
    const fetchImpl = opts.fetch ?? (typeof fetch !== 'undefined' ? fetch : undefined);
    const fetchRef = (0, react_1.useRef)(fetchImpl);
    fetchRef.current = fetchImpl;
    const endedHoldMs = opts.endedHoldMs ?? 4_000;
    const ringTimeoutMs = opts.ringTimeoutMs ?? 60_000;
    const acceptedJoinTimeoutMs = opts.acceptedJoinTimeoutMs ?? 30_000;
    const [prefs, setPrefs] = (0, useDevicePreferences_1.useDevicePreferences)(opts.deviceStorage, opts.devices);
    const prefsRef = (0, react_1.useRef)(prefs);
    prefsRef.current = prefs;
    const deviceList = (0, useMediaDevices_1.useMediaDevices)();
    const [active, setActiveState] = (0, react_1.useState)(null);
    const activeRef = (0, react_1.useRef)(null);
    const setActive = (0, react_1.useCallback)((next) => {
        const v = typeof next === 'function' ? next(activeRef.current) : next;
        activeRef.current = v;
        setActiveState(v);
    }, []);
    const [busy, setBusy] = (0, react_1.useState)(null);
    const [recordingBinding, setRecordingBinding] = (0, react_1.useState)({ status: 'disabled' });
    const [error, setError] = (0, react_1.useState)(null);
    const [ended, setEnded] = (0, react_1.useState)(null);
    const [incoming, setIncomingState] = (0, react_1.useState)(null);
    const incomingRef = (0, react_1.useRef)(null);
    const setIncoming = (0, react_1.useCallback)((v) => { incomingRef.current = v; setIncomingState(v); }, []);
    const [discovered, setDiscovered] = (0, react_1.useState)(null);
    const discoveredRef = (0, react_1.useRef)(discovered);
    /** D-9 (0.160.0): the call this hook held when its socket came back, until
     *  the server's first word on the lobby says whether it is still on. */
    const recheckRef = (0, react_1.useRef)(null);
    discoveredRef.current = discovered;
    const [roster, setRosterState] = (0, react_1.useState)({});
    const rosterRef = (0, react_1.useRef)(roster);
    const setRoster = (0, react_1.useCallback)((fn) => {
        const v = fn(rosterRef.current);
        if (v === rosterRef.current)
            return;
        rosterRef.current = v;
        setRosterState(v);
    }, []);
    const [accepted, setAcceptedState] = (0, react_1.useState)([]);
    const acceptedRef = (0, react_1.useRef)([]);
    const [outcomes, setOutcomes] = (0, react_1.useState)({});
    const outcomesRef = (0, react_1.useRef)(outcomes);
    outcomesRef.current = outcomes;
    const [invitationRequests, setInvitationRequestsState] = (0, react_1.useState)([]);
    const invitationRequestsRef = (0, react_1.useRef)(invitationRequests);
    const invitationSequence = (0, react_1.useRef)(0);
    const [invitationError, setInvitationError] = (0, react_1.useState)(null);
    const setInvitationRequests = (0, react_1.useCallback)((update) => {
        invitationRequestsRef.current = update(invitationRequestsRef.current);
        setInvitationRequestsState(invitationRequestsRef.current);
    }, []);
    const settleInvitation = (0, react_1.useCallback)((callId, userId, state) => {
        setInvitationRequests(rows => rows.map(row => row.callId === callId && row.userId === userId
            ? { ...row, state, error: undefined } : row));
    }, [setInvitationRequests]);
    const [self, setSelfState] = (0, react_1.useState)({ audioOn: true, cameraOn: true, screenSharing: false });
    const selfRef = (0, react_1.useRef)(self);
    const setSelf = (0, react_1.useCallback)((patch) => {
        selfRef.current = { ...selfRef.current, ...patch };
        setSelfState(selfRef.current);
    }, []);
    const [now, setNow] = (0, react_1.useState)(() => Date.now());
    const mountedAt = (0, react_1.useRef)(Date.now());
    // ---- transport helpers ---------------------------------------------------
    const send = (0, react_1.useCallback)((msg) => (0, documentCallGateway_1.gatewaySend)(gwRef.current, msg), []);
    const authHeaders = (0, react_1.useCallback)(async () => {
        const token = await optsRef.current.platformApi.getIdToken();
        return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    }, []);
    const lastHeaders = (0, react_1.useRef)({});
    const api = (0, react_1.useCallback)(async (path, body, signal) => {
        const f = fetchRef.current;
        if (!f)
            throw new Error('fetch is not available');
        const headers = await authHeaders();
        if (signal?.aborted)
            throw new DOMException('Aborted', 'AbortError');
        lastHeaders.current = headers;
        const res = await f(`${optsRef.current.platformApi.baseUrl.replace(/\/$/, '')}${path}`, {
            method: 'POST',
            ...(signal ? { signal } : {}),
            headers,
            body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            const j = json;
            const err = new Error(j.error || `HTTP ${res.status}`);
            err.status = res.status;
            if (j.code)
                err.code = j.code;
            throw err;
        }
        return json;
    }, [authHeaders]);
    /** Everyone else in (or rung into) the active call, by userId. */
    const peerIds = (0, react_1.useCallback)(() => {
        const a = activeRef.current;
        const ids = new Set();
        if (a) {
            if (a.host && a.host !== selfIdRef.current)
                ids.add(a.host);
            for (const t of a.targets)
                ids.add(t.userId);
        }
        for (const uid of Object.keys(rosterRef.current))
            ids.add(uid);
        for (const uid of acceptedRef.current)
            ids.add(uid);
        ids.delete(selfIdRef.current);
        return Array.from(ids);
    }, []);
    const eventBase = (0, react_1.useCallback)((callId) => ({
        callId,
        lobbyName: optsRef.current.lobbyName,
        channel: channelRef.current ?? null,
        peerUserIds: peerIds(),
    }), [peerIds]);
    // ---- media -----------------------------------------------------------------
    const useMedia = opts.useMedia ?? useLVSHangout_1.useLVSHangout;
    const cameraEffects = (0, useCallMediaEffects_1.useCallMediaEffects)();
    const lvsCtx = (0, LVSProvider_1.useSafeLVSContext)();
    const stageTokenRef = (0, react_1.useRef)(null);
    stageTokenRef.current = active?.stageToken ?? null;
    // A token platform-api re-minted for this participant (after a publish
    // grant), served instead of the join token from then on.
    const refreshedTokenRef = (0, react_1.useRef)(null);
    const getAuthToken = (0, react_1.useCallback)((request) => {
        const a = activeRef.current;
        const refreshed = a?.participantId && refreshedTokenRef.current?.participantId === a.participantId
            ? refreshedTokenRef.current.token : null;
        const current = refreshed ?? stageTokenRef.current ?? '';
        if (!request?.forceRefresh || !a?.sessionId || !a.participantId)
            return current;
        // The first publish after a grant: LVS records the grant against this
        // session participant, so only a token minted now carries the publisher
        // role. A refusal rejects, which fails that publish.
        const { sessionId, participantId, mediaLobby } = a;
        return api(`/api/video/sessions/${encodeURIComponent(sessionId)}/refresh-token`, { lobbyName: mediaLobby, participantId })
            .then((out) => {
            const token = str(out.token);
            if (!token)
                throw new Error('No token from the server');
            if (activeRef.current?.participantId === participantId)
                refreshedTokenRef.current = { participantId, token };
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
    const mediaRef = (0, react_1.useRef)(media);
    mediaRef.current = media;
    const remoteMedia = media.participants.filter((p) => !p.isLocal);
    const remoteCountRef = (0, react_1.useRef)(0);
    remoteCountRef.current = remoteMedia.length;
    // ---- announcements -----------------------------------------------------------
    const announceSelf = (0, react_1.useCallback)(() => {
        const a = activeRef.current;
        if (!a || !a.stageToken)
            return;
        const targets = peerIds();
        if (targets.length === 0)
            return; // never broadcast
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
    const endPlatformSession = (0, react_1.useCallback)((a, keepalive = false) => {
        if (!a.sessionId)
            return;
        const f = fetchRef.current;
        if (!f)
            return;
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
    const teardown = (0, react_1.useCallback)((reason) => {
        const a = activeRef.current;
        if (!a)
            return;
        try {
            mediaRef.current.leave();
        }
        catch { /* idempotent */ }
        endPlatformSession(a);
        const at = Date.now();
        const durationMs = a.startedAt ? at - a.startedAt : null;
        const base = eventBase(a.callId);
        if (a.startedAt)
            optsRef.current.onCallEnded?.({ ...base, reason, durationMs });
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
    const hangUp = (0, react_1.useCallback)((reason) => {
        const a = activeRef.current;
        if (!a)
            return;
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
    const enterInFlight = (0, react_1.useRef)(0);
    /** Set for the join a media-lobby move makes: its media coming up is not news to the call. */
    const quietJoin = (0, react_1.useRef)(false);
    const enter = (0, react_1.useCallback)(async (a, how = {}) => {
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
            let created = {};
            for (let attempt = 0;; attempt++) {
                if (activeRef.current?.callId !== a.callId)
                    return false;
                try {
                    created = await api('/api/video/sessions', createBody);
                    break;
                }
                catch (error) {
                    const conflict = error;
                    if (attempt >= 2 || conflict.status !== 409
                        || !(conflict.code === 'LOBBY_TAKEN' || conflict.message === 'lobbyName already claimed'))
                        throw error;
                    await new Promise(resolve => setTimeout(resolve, 100 * (attempt + 1)));
                }
            }
            const sessionId = str(created.sessionId);
            if (!sessionId)
                throw new Error('No session id from the server');
            if (activeRef.current?.callId !== a.callId)
                return false; // hung up meanwhile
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
        }
        catch (err) {
            const e = err;
            const gone = e.status === 404 || e.status === 410;
            setError({
                message: gone ? 'This call has ended.' : (e.message || 'Could not join the call'),
                ...(e.status !== undefined ? { status: e.status } : {}),
                ...(e.code ? { code: e.code } : {}),
            });
            setBusy(null);
            return false;
        }
        finally {
            enterInFlight.current -= 1;
        }
    }, [api, endPlatformSession, setActive]);
    const joinMedia = (0, react_1.useCallback)((audioOnly) => (0, useDevicePreferences_1.deviceConstraints)(prefsRef.current, {
        audio: optsRef.current.initialMedia?.micOn !== false,
        video: !audioOnly && optsRef.current.initialMedia?.cameraOn !== false,
    }), []);
    const joinSelf = (0, react_1.useCallback)((audioOnly) => setSelf({
        audioOn: optsRef.current.initialMedia?.micOn !== false,
        cameraOn: !audioOnly && optsRef.current.initialMedia?.cameraOn !== false,
        screenSharing: false,
    }), [setSelf]);
    const start = (0, react_1.useCallback)(async (targets, o2) => {
        if (activeRef.current)
            return;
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
        if (!ok)
            return;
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
    const inviteUsers = (0, react_1.useCallback)((targets) => {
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
            if (!t.userId || t.userId.length > 256 || seen.has(t.userId))
                return false;
            seen.add(t.userId);
            return true;
        });
        if (!requested.length)
            return { requestedUserIds: [], reason: 'Choose someone who is not already in or requested to this call.' };
        if (requested.length > 50)
            return { requestedUserIds: [], reason: 'Request at most 50 people at a time.' };
        const at = Date.now();
        const requestId = `invite-${at}-${++invitationSequence.current}`;
        setInvitationError(null);
        setInvitationRequests(rows => [...rows.filter(row => !requested.some(t => t.userId === row.userId)),
            ...requested.map(t => ({ requestId, callId: a.callId, userId: t.userId, displayName: t.displayName || t.userId, requestedAt: at, state: 'requested' }))]);
        try {
            emit({ service: 'call', action: 'invite', requestId, callId: a.callId, lobbyName: o.lobbyName,
                callerId: o.self.userId, callerName: o.self.displayName, targetUserIds: requested.map(t => t.userId),
                ...(a.audioOnly ? { audioOnly: true } : {}), ...(channelRef.current ? { channel: channelRef.current } : {}) });
        }
        catch (error) {
            const reason = error instanceof Error ? error.message : 'The invitation request could not be sent.';
            setInvitationError(reason);
            setInvitationRequests(rows => rows.map(row => row.requestId === requestId && row.state === 'requested'
                ? { ...row, state: 'failed', error: reason } : row));
            return { requestedUserIds: [], reason };
        }
        return { requestedUserIds: requested.map(t => t.userId), requestId };
    }, [setInvitationRequests]);
    const accept = (0, react_1.useCallback)(async (ringArg) => {
        const ring = ringArg ?? incomingRef.current;
        if (!ring)
            return;
        const o = optsRef.current;
        if (activeRef.current?.callId === ring.callId)
            return;
        if (activeRef.current)
            hangUp('switched');
        setIncoming(null);
        (0, useIncomingConversationCalls_1.announceRingSettled)({ callId: ring.callId, how: 'accepted' });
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
        if (ok)
            optsRef.current.onCallStarted?.({ ...eventBase(ring.callId), startedAt });
    }, [enter, eventBase, hangUp, joinMedia, joinSelf, send, setIncoming, setRoster]);
    const decline = (0, react_1.useCallback)((reason) => {
        const ring = incomingRef.current;
        if (!ring)
            return;
        setIncoming(null);
        (0, useIncomingConversationCalls_1.announceRingSettled)({ callId: ring.callId, how: 'declined' });
        if (!ring.targeted)
            return;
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
    (0, react_1.useEffect)(() => {
        if (!pendingRecordingSession)
            return;
        let stopped = false;
        let timer = null;
        const every = Math.max(1000, optsRef.current.recordingRecheckMs ?? 10_000);
        let wait = every;
        const later = () => { if (!stopped)
            timer = setTimeout(() => { void look(); }, wait); };
        const look = async () => {
            timer = null;
            const a = activeRef.current;
            if (!a || a.sessionId !== pendingRecordingSession)
                return;
            try {
                const body = await api(`/api/video/sessions/${encodeURIComponent(pendingRecordingSession)}/recording-state`, { lobbyName: a.mediaLobby || optsRef.current.lobbyName });
                if (stopped)
                    return;
                const next = recordingStateOf(body.recording);
                wait = every;
                if (next)
                    setActive((cur) => (cur && cur.sessionId === pendingRecordingSession ? { ...cur, recording: next } : cur));
                if (!next || next.pending)
                    later();
            }
            catch (err) {
                const status = err.status;
                if (stopped || status === 401 || status === 403 || status === 404)
                    return;
                wait = Math.min(wait * 2, 60_000);
                later();
            }
        };
        later();
        return () => { stopped = true; if (timer)
            clearTimeout(timer); };
    }, [pendingRecordingSession, api, setActive]);
    // ---- media-lobby moves (0.134.0, lane L1) -------------------------------------
    // The call stays; only the media changes lobby. One loop at a time: it reads
    // the latest target after every step, so rapid changes end in the last one
    // and intermediate targets that arrive mid-move are skipped. A leave
    // mid-move tears the call down at once; the in-flight join sees the call is
    // gone and ends the session it made (see `enter`).
    const moving = (0, react_1.useRef)(null);
    const moveMedia = (0, react_1.useCallback)(() => {
        if (moving.current)
            return;
        const run = async () => {
            for (;;) {
                const a = activeRef.current;
                const target = mediaLobbyTargetRef.current;
                if (!a || a.mediaLobby === target || enterInFlight.current > 0)
                    return;
                try {
                    mediaRef.current.leave();
                }
                catch { /* idempotent */ }
                endPlatformSession(a);
                setSelf({ screenSharing: false });
                await enter({ ...a, sessionId: null, stageToken: null, participantId: null, mediaLobby: target,
                    media: (0, useDevicePreferences_1.deviceConstraints)(prefsRef.current, { audio: selfRef.current.audioOn, video: selfRef.current.cameraOn }) }, { quiet: true });
            }
        };
        moving.current = run().finally(() => {
            moving.current = null;
            // A target that landed between the loop's last look and here.
            const a = activeRef.current;
            if (a && a.mediaLobby !== mediaLobbyTargetRef.current && enterInFlight.current === 0)
                moveMediaRef.current();
        });
    }, [endPlatformSession, enter, setSelf]);
    const moveMediaRef = (0, react_1.useRef)(moveMedia);
    moveMediaRef.current = moveMedia;
    (0, react_1.useEffect)(() => {
        const a = activeRef.current;
        if (!a || a.mediaLobby === mediaLobbyTarget || busy)
            return;
        moveMedia();
    }, [mediaLobbyTarget, active?.callId, active?.mediaLobby, busy, moveMedia]);
    const leave = (0, react_1.useCallback)(async () => {
        if (!activeRef.current) {
            setEnded(null);
            return;
        }
        hangUp('left');
    }, [hangUp]);
    const rejoin = (0, react_1.useCallback)(async (opts) => {
        // Never overlap a media-lobby move: let it settle, then rejoin where it left you.
        if (moving.current)
            await moving.current;
        const a = activeRef.current;
        if (a) {
            // Lost the call: a fresh session in the same call, in the current media lobby.
            try {
                mediaRef.current.leave();
            }
            catch { /* */ }
            setSelf({ screenSharing: false });
            await enter({ ...a, sessionId: null, stageToken: null, participantId: null, mediaLobby: mediaLobbyTargetRef.current,
                media: (0, useDevicePreferences_1.deviceConstraints)(prefsRef.current, { audio: selfRef.current.audioOn, video: selfRef.current.cameraOn }) });
            return;
        }
        const d = discoveredRef.current;
        if (!d)
            return;
        const o = optsRef.current;
        const others = d.userIds.filter((u) => u !== o.self.userId);
        const audioOnly = opts?.audioOnly === true;
        joinSelf(audioOnly);
        setRoster(() => Object.fromEntries(others.map((u) => [u, { status: 'in-call' }])));
        const startedAt = Date.now();
        // Registers you with the call on the server (an accept of the live call).
        if (d.pageHuddle) {
            // A page huddle seats you with `join`; the gateway answers with who is there.
            send({
                service: 'call', action: 'join', callId: d.callId, lobbyName: o.lobbyName,
                callerId: o.self.userId, callerName: o.self.displayName,
                ...(channelRef.current ? { channel: channelRef.current } : {}),
            });
        }
        else if (others.length > 0) {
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
    const micToggleInFlight = (0, react_1.useRef)(false);
    const cameraToggleInFlight = (0, react_1.useRef)(false);
    // Publish control: LVS refuses our publishing (revoked, or a subscriber
    // token before a grant), so nothing turns on.
    const publishRevoked = media.publishRevoked === true;
    const canPublish = media.canPublish ?? !publishRevoked;
    const publishBlockedRef = (0, react_1.useRef)(false);
    publishBlockedRef.current = !canPublish;
    const toggleMic = (0, react_1.useCallback)(() => {
        if (micToggleInFlight.current)
            return;
        const on = !selfRef.current.audioOn;
        if (on && publishBlockedRef.current)
            return;
        const m = mediaRef.current;
        const a = activeRef.current;
        // Older injectable media hooks retain their existing mute contract.
        if (!on || !m.setMicrophoneEnabled) {
            try {
                m.toggleMute(!on);
            }
            catch {
                return;
            }
            setSelf({ audioOn: on });
            announceSelf();
            return;
        }
        micToggleInFlight.current = true;
        const constraints = (0, useDevicePreferences_1.deviceConstraints)(prefsRef.current, { video: false }).audio;
        void m.setMicrophoneEnabled(true, typeof constraints === 'object' ? constraints : undefined).then(() => {
            if (!a || activeRef.current?.callId !== a.callId || activeRef.current?.participantId !== a.participantId)
                return;
            setSelf({ audioOn: true });
            announceSelf();
        }).catch(() => undefined).finally(() => { micToggleInFlight.current = false; });
    }, [announceSelf, setSelf]);
    const toggleCamera = (0, react_1.useCallback)(() => {
        if (cameraToggleInFlight.current)
            return;
        const on = !selfRef.current.cameraOn;
        if (on && publishBlockedRef.current)
            return;
        const m = mediaRef.current;
        const a = activeRef.current;
        if (!on) {
            void Promise.resolve(m.setCameraEnabled(false)).catch(() => undefined);
            setSelf({ cameraOn: false });
            announceSelf();
            return;
        }
        cameraToggleInFlight.current = true;
        const constraints = (0, useDevicePreferences_1.deviceConstraints)(prefsRef.current, { video: true }).video;
        void m.setCameraEnabled(true, typeof constraints === 'object' ? constraints : undefined).then(() => {
            if (!a || activeRef.current?.callId !== a.callId || activeRef.current?.participantId !== a.participantId)
                return;
            setSelf({ cameraOn: true });
            announceSelf();
        }).catch(() => undefined).finally(() => { cameraToggleInFlight.current = false; });
    }, [announceSelf, setSelf]);
    const toggleScreenShare = (0, react_1.useCallback)(() => {
        const m = mediaRef.current;
        if (selfRef.current.screenSharing) {
            try {
                m.stopScreenShare();
            }
            catch { /* */ }
            setSelf({ screenSharing: false });
            announceSelf();
            return;
        }
        if (publishBlockedRef.current)
            return;
        void Promise.resolve(m.startScreenShare()).then(() => { setSelf({ screenSharing: true }); announceSelf(); }, () => { });
    }, [announceSelf, setSelf]);
    // View-only: the media session already stopped our mic, camera and share,
    // so our state (and what the others see) follows.
    (0, react_1.useEffect)(() => {
        if (canPublish || !active?.stageToken)
            return;
        const s = selfRef.current;
        if (!s.audioOn && !s.cameraOn && !s.screenSharing)
            return;
        setSelf({ audioOn: false, cameraOn: false, screenSharing: false });
        announceSelf();
    }, [canPublish, active?.stageToken, announceSelf, setSelf]);
    const startPublishing = (0, react_1.useCallback)(async () => {
        const a = activeRef.current;
        const m = mediaRef.current;
        if (!a?.stageToken || !m.startPublishing)
            return false;
        const ok = await m.startPublishing();
        if (!ok || activeRef.current?.callId !== a.callId || activeRef.current?.participantId !== a.participantId)
            return false;
        // It publishes the call's join media: camera too unless audio-only.
        setSelf({ audioOn: true, cameraOn: !a.audioOnly });
        announceSelf();
        return true;
    }, [announceSelf, setSelf]);
    // The transport's own view of screen share (the browser's "Stop sharing" bar).
    (0, react_1.useEffect)(() => {
        if (!media.isScreenSharing && selfRef.current.screenSharing && active?.stageToken) {
            setSelf({ screenSharing: false });
            announceSelf();
        }
    }, [media.isScreenSharing, active?.stageToken, announceSelf, setSelf]);
    // ---- inbound frames ------------------------------------------------------------
    const markAccepted = (0, react_1.useCallback)((uid) => {
        if (acceptedRef.current.includes(uid))
            return;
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
    (0, react_1.useEffect)(() => {
        if (!onMessage)
            return;
        return onMessage((msg) => {
            const failure = msg;
            if (failure.type === 'error' && failure.service === 'call') {
                const a = activeRef.current;
                if (!a || (failure.callId && failure.callId !== a.callId))
                    return;
                // 0.157.0: the gateway refused your join of a running call (not
                // admitted, or the call is gone). End in a failed state with the
                // reason instead of hanging on "Connecting…".
                const code = failure.code;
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
                    try {
                        mediaRef.current.leave();
                    }
                    catch { /* idempotent */ }
                    endPlatformSession(a);
                    setActive(null);
                    setBusy(null);
                    setRoster(() => ({}));
                    setError({ message, code: code || 'join-refused' });
                    return;
                }
                if (!invitationRequestsRef.current.some(row => row.callId === a.callId && row.state === 'requested'))
                    return;
                if (failure.action && failure.action !== 'invite')
                    return;
                const reason = failure.message || 'The gateway refused the invitation request.';
                setInvitationError(reason);
                // Older gateways omit correlation: expose the error without claiming which invitation failed.
                if (failure.action === 'invite' && failure.callId === a.callId && failure.requestId) {
                    setInvitationRequests(rows => rows.map(row => row.callId === a.callId && row.requestId === failure.requestId && row.state === 'requested'
                        ? { ...row, state: 'failed', error: reason } : row));
                }
                return;
            }
            const f = (0, documentCallGateway_1.asCallFrame)(msg);
            if (!f)
                return;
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
            const callGoneAfterReconnect = (active, listed) => {
                const held = recheckRef.current;
                if (!held)
                    return false;
                recheckRef.current = null;
                if (!a || a.callId !== held)
                    return false;
                if (active && listed === held)
                    return false;
                teardown('call-gone');
                return true;
            };
            switch (f.action) {
                case 'active-call': {
                    if (d.lobbyName !== o.lobbyName)
                        return;
                    if (callGoneAfterReconnect(d.active === true, callId))
                        return;
                    if (a?.pageHuddle && d.active === true && callId) {
                        // The gateway seated us in the lobby's one huddle (our own id was
                        // minted before we knew it): take its id and its people.
                        const others = (Array.isArray(d.participantUserIds) ? d.participantUserIds : [])
                            .filter((u) => typeof u === 'string' && !!u && u !== me);
                        const adopted = callId !== a.callId;
                        if (adopted)
                            setActive((cur) => (cur ? { ...cur, callId, host: str(d.callerId) && str(d.callerId) !== me ? str(d.callerId) : cur.host } : cur));
                        const fresh = others.filter((u) => !rosterRef.current[u]);
                        if (fresh.length > 0)
                            setRoster((r) => ({ ...r, ...Object.fromEntries(fresh.filter((u) => !r[u]).map((u) => [u, { status: 'in-call' }])) }));
                        // Peers only learn of us from this announcement (once, on our own join).
                        announceSelf();
                        return;
                    }
                    if (d.active === true && callId && callId !== a?.callId) {
                        const ids = Array.isArray(d.participantUserIds)
                            ? Array.from(new Set(d.participantUserIds.filter((u) => typeof u === 'string' && !!u)))
                            : [];
                        setDiscovered({ callId, userIds: ids, ...(d.pageHuddle === true ? { pageHuddle: true } : {}) });
                    }
                    else if (d.active !== true) {
                        setDiscovered(null);
                    }
                    return;
                }
                case 'lobby-occupancy': {
                    // Pushed to watchers (0.136.0). Never re-announces: a page huddle
                    // we are in hears one on every seat change.
                    const occ = (0, useLobbyCall_1.parseLobbyOccupancy)(d);
                    if (!occ || occ.lobbyName !== o.lobbyName)
                        return;
                    if (callGoneAfterReconnect(occ.active, occ.callId ?? undefined))
                        return;
                    if (!occ.active) {
                        setDiscovered(null);
                        return;
                    }
                    if (occ.callId === a?.callId)
                        return;
                    const prev = discoveredRef.current;
                    const ids = occ.participantUserIds;
                    if (prev && prev.callId === occ.callId && !!prev.pageHuddle === !!occ.pageHuddle
                        && prev.userIds.length === ids.length && prev.userIds.every((u, i) => u === ids[i]))
                        return;
                    setDiscovered({ callId: occ.callId, userIds: ids, ...(occ.pageHuddle ? { pageHuddle: true } : {}) });
                    return;
                }
                case 'invite': {
                    if (d.lobbyName !== o.lobbyName || d.admit === true)
                        return;
                    const parsed = (0, useIncomingConversationCalls_1.parseConversationInvite)(d, me);
                    if (!parsed || parsed.callId === a?.callId)
                        return;
                    if (ring?.callId === parsed.callId)
                        return;
                    setIncoming(parsed);
                    return;
                }
                case 'accepted': {
                    const uid = str(d.userId) ?? str(d.callerId);
                    if (!uid || !callId)
                        return;
                    if (uid === me) {
                        // Answered on another tab of mine.
                        if (ring?.callId === callId)
                            setIncoming(null);
                        return;
                    }
                    if (!inThisCall)
                        return;
                    settleInvitation(callId, uid, 'accepted');
                    setRoster((r) => ({ ...r, [uid]: { ...(r[uid] ?? {}), ...(str(d.displayName) ? { displayName: str(d.displayName) } : {}), status: 'in-call' } }));
                    markAccepted(uid);
                    announceSelf();
                    return;
                }
                case 'declined': {
                    const uid = str(d.callerId) ?? str(d.userId);
                    if (inThisCall && uid && uid !== me)
                        settleInvitation(callId, uid, 'declined');
                    if (!inThisCall || !uid || uid === me || a.role !== 'caller')
                        return;
                    const next = { ...outcomesRef.current, [uid]: 'declined' };
                    outcomesRef.current = next;
                    setOutcomes(next);
                    const everyoneSaidNo = a.targets.length > 0 && a.targets.every((t) => next[t.userId] === 'declined');
                    if (everyoneSaidNo && acceptedRef.current.length === 0 && remoteCountRef.current === 0)
                        hangUp('declined');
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
                    if (!a || f.action === 'cancelled')
                        return;
                    const reason = str(d.reason);
                    // Our own hang-up echoing back from another tab carries no reason.
                    if (str(d.callerId) === me && !reason)
                        return;
                    const lobbyMatch = d.lobbyName === o.lobbyName;
                    const twoParty = peerIds().length <= 1;
                    // A server-synthetic end (it has a reason) of a two-party call may
                    // name the lobby only; a stale one right after mount is the dying
                    // broadcast of the previous call in the same DM.
                    const lobbyOnly = !inThisCall && lobbyMatch && !!reason && twoParty && Date.now() - mountedAt.current > 2000;
                    if (!inThisCall && !lobbyOnly)
                        return;
                    teardown(reason ?? 'ended');
                    return;
                }
                case 'user-status': {
                    const uid = str(d.userId) ?? str(d.callerId);
                    if (!a || !uid || uid === me)
                        return;
                    if (!inThisCall && !(d.lobbyName === o.lobbyName && !callId))
                        return;
                    const status = str(d.status);
                    if (status === 'busy') {
                        if (inThisCall)
                            settleInvitation(callId, uid, 'busy');
                        const next = { ...outcomesRef.current, [uid]: 'busy' };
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
                            if (!r[uid])
                                return r;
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
                        if (inThisCall)
                            settleInvitation(callId, uid, 'accepted');
                        setRoster((r) => ({ ...r, [uid]: { ...(r[uid] ?? {}), status: 'in-call' } }));
                    }
                    return;
                }
                case 'participant-state': {
                    const uid = str(d.userId) ?? str(d.callerId);
                    if (!a || !uid || uid === me || !inThisCall)
                        return;
                    if (str(d.status) === 'left')
                        return;
                    settleInvitation(callId, uid, 'accepted');
                    const wasAbsent = !rosterRef.current[uid];
                    setRoster((r) => {
                        const prev = r[uid] ?? { status: 'in-call' };
                        const next = { ...prev, status: str(d.status) === 'reconnecting' ? 'reconnecting' : 'in-call' };
                        if (str(d.displayName))
                            next.displayName = str(d.displayName);
                        if (str(d.avatarUrl))
                            next.avatarUrl = str(d.avatarUrl);
                        if (str(d.participantId))
                            next.participantId = str(d.participantId);
                        if (typeof d.audioOn === 'boolean')
                            next.audioOn = d.audioOn;
                        if (typeof d.cameraOn === 'boolean')
                            next.cameraOn = d.cameraOn;
                        if (typeof d.screenSharing === 'boolean')
                            next.screenSharing = d.screenSharing;
                        return { ...r, [uid]: next };
                    });
                    if (a.role === 'caller')
                        markAccepted(uid);
                    // A newcomer does not know our state yet.
                    if (wasAbsent)
                        announceSelf();
                    return;
                }
                default:
            }
        });
    }, [onMessage, announceSelf, send, endPlatformSession, setActive, eventBase, hangUp, markAccepted, peerIds, setIncoming, setRoster, teardown, settleInvitation, setInvitationRequests]);
    // Rings answered by another hook in this page (the app-wide toast).
    (0, react_1.useEffect)(() => (0, useIncomingConversationCalls_1.onRingSettled)(({ callId }) => {
        if (incomingRef.current?.callId === callId)
            setIncoming(null);
    }), [setIncoming]);
    // ---- discovery + reconnect -------------------------------------------------
    const discover = opts.discover !== false;
    (0, react_1.useEffect)(() => {
        setDiscovered(null);
        setIncoming(null);
        mountedAt.current = Date.now();
        if (!discover)
            return;
        // One subscription: the snapshot answers what `status` used to, and
        // later changes arrive as they happen.
        send({ service: 'call', action: 'watch', lobbyName });
        return () => { send({ service: 'call', action: 'unwatch', lobbyName }); };
    }, [lobbyName, discover, send, setIncoming]);
    const epoch = gw?.sessionEpoch;
    const connectionState = gw?.connectionState;
    const lastEpoch = (0, react_1.useRef)(epoch);
    const wasConnected = (0, react_1.useRef)(connectionState === undefined || connectionState === 'connected');
    (0, react_1.useEffect)(() => {
        const isConnected = connectionState === undefined || connectionState === 'connected';
        const epochBumped = epoch !== undefined && lastEpoch.current !== undefined && epoch !== lastEpoch.current;
        const cameBack = isConnected && !wasConnected.current;
        lastEpoch.current = epoch;
        wasConnected.current = isConnected;
        if (!(epochBumped || cameBack))
            return;
        // D-9: ask after the call we hold. Its rejoin grace may have run out, or
        // the server may have ended it, while this socket was gone; nobody sends
        // a dropped socket its `ended`. The answer (the watch snapshot, or the
        // `status` reply) settles it: see the `active-call` / `lobby-occupancy` cases.
        const held = activeRef.current;
        recheckRef.current = held && held.stageToken ? held.callId : null;
        if (discover)
            send({ service: 'call', action: 'watch', lobbyName: optsRef.current.lobbyName });
        else if (recheckRef.current)
            send({ service: 'call', action: 'status', lobbyName: optsRef.current.lobbyName });
        announceSelf();
    }, [epoch, connectionState, discover, send, announceSelf]);
    // ---- media joined: say so, apply the join state -----------------------------------
    const mediaUp = !!active?.stageToken && media.isJoined;
    (0, react_1.useEffect)(() => {
        if (!mediaUp)
            return;
        if (!selfRef.current.audioOn) {
            try {
                mediaRef.current.toggleMute(true);
            }
            catch { /* */ }
        }
        // A media-lobby move sends no call frames: the call did not change.
        if (quietJoin.current) {
            quietJoin.current = false;
            return;
        }
        announceSelf();
    }, [mediaUp, announceSelf]);
    // The native endpoint checks the gateway's current accepted seat and writes
    // an immutable media-participant binding. Local joins/roster frames alone
    // are never authority. A missing binding must not terminate a working call.
    (0, react_1.useEffect)(() => {
        if (!opts.bindRecordingCall) {
            setRecordingBinding({ status: 'disabled' });
            return;
        }
        const a = active;
        if (!a || !mediaUp || !(a.pageHuddle || a.startedAt !== null)) {
            setRecordingBinding({ status: 'pending' });
            return;
        }
        // A breakout room's session is not the call's: there is no binding to confirm there.
        if (a.mediaLobby !== lobbyName) {
            setRecordingBinding({ status: 'unavailable', callId: a.callId, error: 'Recording association is not available in a breakout room.' });
            return;
        }
        const clientId = str(gw?.clientId);
        if (!clientId || clientId !== a.gatewayClientId || gw?.connectionState !== 'connected' || !a.sessionId || !a.participantId) {
            setRecordingBinding({ status: 'unavailable', callId: a.callId, error: 'Recording association could not be confirmed for this connection.' });
            return;
        }
        const abort = new AbortController();
        let retry;
        let attempts = 0;
        const failed = () => setRecordingBinding({ status: 'unavailable', callId: a.callId, error: 'Recording association could not be confirmed.' });
        const documentSourceId = opts.documentSourceId;
        if (documentSourceId !== undefined && (!documentSourceId || documentSourceId.length > 1024 || /[\u0000-\u001f\u007f]/.test(documentSourceId))) {
            failed();
            return;
        }
        setRecordingBinding({ status: 'pending', callId: a.callId });
        const deadline = setTimeout(() => { failed(); abort.abort(); }, 15000);
        const bind = async () => {
            attempts++;
            try {
                const result = await api(`/api/video/sessions/${encodeURIComponent(a.sessionId)}/call-binding`, {
                    lobbyName, callId: a.callId, participantId: a.participantId, clientId,
                    ...(documentSourceId !== undefined ? { documentSourceId } : {}),
                }, abort.signal);
                if (abort.signal.aborted)
                    return;
                if (result.bound !== true || result.callId !== a.callId || result.sessionId !== a.sessionId
                    || result.participantId !== a.participantId || result.clientId !== clientId || result.lobbyName !== lobbyName || !str(result.channelArn)) {
                    clearTimeout(deadline);
                    failed();
                    return;
                }
                const context = result.documentContext;
                if (documentSourceId !== undefined
                    ? !context || context.tenant !== 'assessment' || context.sourceId !== documentSourceId || context.lobbyName !== lobbyName
                    : context !== undefined) {
                    clearTimeout(deadline);
                    failed();
                    return;
                }
                clearTimeout(deadline);
                setRecordingBinding({ status: 'bound', callId: a.callId,
                    ...(documentSourceId !== undefined ? { documentContext: { tenant: 'assessment', sourceId: documentSourceId, lobbyName } } : {}) });
            }
            catch (error) {
                if (abort.signal.aborted)
                    return;
                const status = error.status;
                // A gateway registration race can return403; retries never confer access.
                if (attempts < 4 && (status === undefined || status === 403 || status === 429 || status >= 500)) {
                    retry = setTimeout(() => { void bind(); }, [250, 1000, 2500][attempts - 1]);
                }
                else {
                    clearTimeout(deadline);
                    failed();
                }
            }
        };
        void bind();
        return () => { abort.abort(); clearTimeout(deadline); clearTimeout(retry); };
    }, [opts.bindRecordingCall, opts.documentSourceId, opts.self.userId, active?.callId, active?.sessionId, active?.participantId,
        active?.gatewayClientId, active?.pageHuddle, active?.startedAt, active?.mediaLobby, mediaUp, lobbyName, gw?.clientId, gw?.sessionEpoch, gw?.connectionState, api]);
    // A remote tile arriving is an answer too (a callee who skipped `accepted`).
    (0, react_1.useEffect)(() => {
        const a = activeRef.current;
        if (!a || a.role !== 'caller' || a.startedAt || remoteMedia.length === 0)
            return;
        const who = a.targets[0]?.userId;
        if (who)
            markAccepted(who);
    }, [remoteMedia.length, markAccepted]);
    // ---- ring timeouts ------------------------------------------------------------
    const ringing = !!active && active.role === 'caller' && active.targets.length > 0 && remoteMedia.length === 0;
    const anyAccepted = accepted.length > 0;
    const hasRoster = Object.keys(roster).some((u) => roster[u].participantId);
    (0, react_1.useEffect)(() => {
        if (!ringing || !active?.stageToken || hasRoster)
            return;
        const t = setTimeout(() => hangUp('no-answer'), anyAccepted ? acceptedJoinTimeoutMs : ringTimeoutMs);
        return () => clearTimeout(t);
    }, [ringing, active?.stageToken, hasRoster, anyAccepted, acceptedJoinTimeoutMs, ringTimeoutMs, hangUp]);
    // ---- clocks ---------------------------------------------------------------
    const startedAt = active?.startedAt ?? null;
    (0, react_1.useEffect)(() => {
        if (!startedAt)
            return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [startedAt]);
    (0, react_1.useEffect)(() => {
        if (!ended)
            return;
        const t = setTimeout(() => setEnded(null), endedHoldMs);
        return () => clearTimeout(t);
    }, [ended, endedHoldMs]);
    // ---- leaving the page ---------------------------------------------------------
    (0, react_1.useEffect)(() => {
        if (typeof window === 'undefined')
            return;
        const onUnload = () => {
            const a = activeRef.current;
            if (!a)
                return;
            const o = optsRef.current;
            const peers = peerIds();
            // 'unload', not 'hung-up': they may be refreshing, so the others show
            // reconnecting and the server's rejoin grace decides.
            if (peers.length > 0) {
                (0, documentCallGateway_1.gatewaySend)(gwRef.current, { service: 'call', action: 'user-status', callId: a.callId, callerId: o.self.userId, userId: o.self.userId, lobbyName: o.lobbyName, status: 'left', reason: 'unload', targetUserIds: peers });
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
    const hangUpRef = (0, react_1.useRef)(hangUp);
    hangUpRef.current = hangUp;
    (0, react_1.useEffect)(() => () => { if (activeRef.current)
        hangUpRef.current('left'); }, []);
    // ---- derived -----------------------------------------------------------------
    const gatewayDown = connectionState !== undefined && connectionState !== 'connected';
    const mediaFailed = !!active?.stageToken && (!!media.error || media.connectionState === 'failed');
    const callerRinging = ringing && accepted.length === 0 && !Object.values(roster).some((r) => r.status === 'in-call');
    let phase;
    if (error || mediaFailed)
        phase = 'failed';
    else if (active) {
        if (busy || !active.stageToken)
            phase = 'connecting';
        else if (gatewayDown || media.connectionState === 'reconnecting')
            phase = 'reconnecting';
        else if (callerRinging)
            phase = 'calling';
        else if (media.isJoined)
            phase = 'live';
        else
            phase = 'connecting';
    }
    else if (incoming)
        phase = 'ringing';
    else if (ended)
        phase = 'ended';
    else
        phase = 'idle';
    const participants = (0, react_1.useMemo)(() => {
        const o = opts;
        const out = [];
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
        const directory = (uid) => { try {
            return o.nameFor?.(uid) ?? null;
        }
        catch {
            return null;
        } };
        const targetName = (uid) => active?.targets.find((t) => t.userId === uid)?.displayName
            ?? invitationRequests.find(row => row.callId === active?.callId && row.userId === uid)?.displayName
            ?? directory(uid)?.displayName;
        const avatarFor = (uid, r) => r?.avatarUrl ?? directory(uid)?.avatarUrl;
        // In a breakout room the tiles are the room's media session only: the call's
        // signalling still knows everyone in the meeting, who are not in this room.
        const inRoom = !!active && active.mediaLobby !== lobbyName;
        const byPid = new Map();
        for (const [uid, r] of Object.entries(roster))
            if (r.participantId)
                byPid.set(r.participantId, uid);
        // The SFU stamps each producer with the stage token's `sub`: when that is
        // someone this call already knows (roster, accepted, invited, discovered),
        // the tile is them — no broadcast needed. A room call rings nobody and
        // broadcasts to nobody, so this is how its tiles find their people.
        const known = new Set([...Object.keys(roster), ...accepted, ...(active?.targets ?? []).map((t) => t.userId), ...(discovered?.userIds ?? [])]);
        for (const m of remoteMedia) {
            if (!byPid.has(m.participantId) && m.appUserId && known.has(m.appUserId))
                byPid.set(m.participantId, m.appUserId);
        }
        const unmatchedMedia = remoteMedia.filter((m) => !byPid.has(m.participantId));
        const unmatchedPeople = Object.keys(roster).filter((u) => !roster[u].participantId)
            .concat(accepted.filter((u) => !roster[u]));
        // One unknown tile and one person without one: that is them.
        if (unmatchedMedia.length === 1 && unmatchedPeople.length === 1)
            byPid.set(unmatchedMedia[0].participantId, unmatchedPeople[0]);
        const seen = new Set([o.self.userId]);
        for (const m of remoteMedia) {
            const uid = byPid.get(m.participantId) ?? m.participantId;
            const r = roster[uid];
            seen.add(uid);
            out.push({
                id: m.participantId,
                userId: uid,
                displayName: r?.displayName ?? targetName(uid) ?? m.displayName ?? uid,
                ...(avatarFor(uid, r) ? { avatarUrl: avatarFor(uid, r) } : {}),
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
        const person = (uid, state, r) => ({
            id: uid,
            userId: uid,
            displayName: r?.displayName ?? targetName(uid) ?? (incoming?.callerId === uid ? incoming.callerName : uid),
            ...(avatarFor(uid, r) ? { avatarUrl: avatarFor(uid, r) } : {}),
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
        if (!inRoom)
            for (const [uid, r] of Object.entries(roster)) {
                if (seen.has(uid))
                    continue;
                seen.add(uid);
                out.push(person(uid, r.status, r));
            }
        if (!inRoom)
            for (const uid of accepted) {
                if (seen.has(uid))
                    continue;
                seen.add(uid);
                out.push(person(uid, 'in-call'));
            }
        if (!active && discovered) {
            for (const uid of discovered.userIds) {
                if (seen.has(uid))
                    continue;
                seen.add(uid);
                out.push(person(uid, 'in-call'));
            }
        }
        // Invitees not in the call.
        for (const t of active?.targets ?? []) {
            if (seen.has(t.userId))
                continue;
            out.push(person(t.userId, outcomes[t.userId] ?? 'ringing'));
        }
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active, lobbyName, media.participants, roster, accepted, outcomes, discovered, incoming, self, opts.self.userId, opts.self.displayName, opts.self.avatarUrl, opts.nameFor, invitationRequests, publishRevoked]);
    const participantCount = participants.filter((p) => p.state === 'in-call' || p.state === 'reconnecting').length;
    const call = (0, react_1.useMemo)(() => {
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
    const devices = (0, react_1.useMemo)(() => ({ prefs, set: setPrefs, list: deviceList }), [prefs, setPrefs, deviceList]);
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
//# sourceMappingURL=useConversationCall.js.map
// Guest aliasing (0.159.0): a guest's socket never reads a real user id, its own excepted.
//
//   1. Every outbound frame type the call module emits (and chat / presence / reaction frames that ride the same
//      sockets), built with real ids in every place an id travels, reaches a guest with none of them left.
//   2. Over real sockets (attachRealtime + calls()), a guest invited into a call by a member of staff, accepting,
//      publishing participant-state and leaving, receives no staff id in any frame; the guest's own frame addressed
//      to a staff alias reaches that staff member, carrying real ids on the staff side.
//   3. Two nodes over one Redis agree on every alias, minted concurrently, and either can reverse it.
//   4. A socket that is not a guest gets the frame it got before, unchanged.
import http from 'http';
import { AddressInfo } from 'net';
import WebSocket from 'ws';
import { attachRealtime, calls, createGuestAliasing, InMemoryGuestAliasStore, RedisGuestAliasStore, GUEST_ALIAS_PATTERN, type RealtimeHandle } from '../../src/server';
import { InMemoryCallStateStore } from '../../src/call/CallStateStore';
import { FakeRedis } from '../call/helpers/fakeRedis';

const LEAD = 'staff-lead-7f3a91';
const PANEL = 'staff-panel-22c0e4';
const OTHER_GUEST = 'guest:inv-other-01';
const GUEST = 'guest:inv-self-01';
const REAL = [LEAD, PANEL, OTHER_GUEST];
const scopeOf = (ctx: { userId?: unknown } | null | undefined): string | null =>
    typeof ctx?.userId === 'string' && ctx.userId.startsWith('guest:') ? `seat:${ctx.userId}` : null;

const leaks = (frame: unknown): string[] => {
    const text = JSON.stringify(frame);
    return REAL.filter((id) => text.includes(id));
};

/** One representative frame per type, every id field filled with a real id. */
function catalogue(callId: string): Array<{ name: string; frame: Record<string, unknown> }> {
    const ts = new Date().toISOString();
    const call = (action: string, data: Record<string, unknown>) => ({ name: `call:${action}`, frame: { type: 'call', action, data: { callId, ...data }, timestamp: ts } });
    const lobbyName = 'interviews:interview:i-1';
    const meta = {
        callId, documentId: lobbyName, title: 'Round', documentIds: [lobbyName], hostUserId: LEAD, media: 'video', startedAt: 1,
        presenting: { documentId: lobbyName, userId: PANEL, since: 2 },
        invites: { [PANEL]: { at: 1, state: 'ringing', by: LEAD }, [GUEST]: { at: 1, state: 'joined', by: LEAD } },
    };
    return [
        call('invite', { lobbyName, callerId: LEAD, callerName: 'Hugo', targetUserIds: [GUEST, PANEL] }),
        call('join', { lobbyName, callerId: PANEL }),
        call('accepted', { lobbyName, callerId: PANEL, participantId: `${PANEL}-k3j2`, targetUserIds: [LEAD] }),
        call('declined', { lobbyName, callerId: OTHER_GUEST, userId: OTHER_GUEST }),
        call('cancelled', { lobbyName, callerId: LEAD, targetUserIds: [GUEST] }),
        call('ended', { lobbyName, callerId: LEAD, reason: 'hung-up', by: LEAD }),
        call('participant-state', { lobbyName, callerId: PANEL, participantId: `${PANEL}-k3j2:screen`, displayName: 'Wen', screenSharing: true }),
        call('user-status', { lobbyName, callerId: LEAD, userId: PANEL, status: 'left', reason: 'removed', by: LEAD }),
        call('status', { lobbyName, active: true, callerId: LEAD, participantUserIds: [LEAD, PANEL, OTHER_GUEST] }),
        call('active-call', { lobbyName, active: true, callerId: LEAD, callerName: 'Hugo', participantUserIds: [LEAD, PANEL], participants: [{ userId: LEAD }, { userId: PANEL }] }),
        call('forgotten', { lobbyName }),
        call('watch', { lobbyName }),
        call('unwatch', { lobbyName }),
        call('lobby-occupancy', { lobbyName, active: true, participantUserIds: [LEAD, PANEL, GUEST], participantCount: 3, startedAt: ts, callerId: LEAD }),
        call('call-meta', meta),
        call('invite-expired', { lobbyName, userId: PANEL, by: LEAD }),
        call('mute-participant', { lobbyName, userId: GUEST, by: LEAD, actorUserId: LEAD }),
        call('remove-participant', { lobbyName, userId: OTHER_GUEST, by: LEAD }),
        call('transfer-host', { lobbyName, userId: PANEL, previousHostUserId: LEAD, newHostUserId: PANEL }),
        { name: 'chat:message', frame: { type: 'chat', action: 'message', channel: `${lobbyName}:chat`, message: { id: 'm1', userId: LEAD, senderUserId: LEAD, displayName: 'Hugo', text: 'Hello', readBy: { [PANEL]: 1 } } } },
        { name: 'chat:removed', frame: { type: 'chat', action: 'removed', channel: `${lobbyName}:chat`, messageId: 'm1', removedBy: LEAD, removedByModerator: true } },
        { name: 'presence:update', frame: { type: 'presence', action: 'update', channel: lobbyName, users: [{ userId: LEAD, clientId: 'c1', status: 'online' }, { userId: PANEL }] } },
        { name: 'reactions:reaction', frame: { type: 'reactions', channel: lobbyName, emoji: 'clap', userId: PANEL, fromUserId: PANEL } },
        { name: 'session', frame: { type: 'session', userId: GUEST, clientId: 'c-guest' } },
    ];
}

describe('guest aliasing: every outbound frame type', () => {
    test.each(catalogue('call-1').map((c) => [c.name, c.frame] as const))('%s reaches a guest with no real id', async (_name, frame) => {
        const aliasing = createGuestAliasing({ store: new InMemoryGuestAliasStore(), scopeOf });
        const out = await aliasing.filterClientMessage()({ clientId: 'c-guest', message: frame, ctx: { userId: GUEST } });
        expect(leaks(out)).toEqual([]);
        // The guest's own id stays: its client knows itself by it.
        if (JSON.stringify(frame).includes(GUEST)) expect(JSON.stringify(out)).toContain(GUEST);
    });

    test('one person reads as one alias across every frame, and a compound media id keeps its shape', async () => {
        const aliasing = createGuestAliasing({ store: new InMemoryGuestAliasStore(), scopeOf });
        const filter = aliasing.filterClientMessage();
        const outs = await Promise.all(catalogue('call-1').map((c) => filter({ clientId: 'c-guest', message: c.frame, ctx: { userId: GUEST } })));
        const text = JSON.stringify(outs);
        const leadAlias = await aliasing.store.aliasFor(`seat:${GUEST}`, LEAD);
        const panelAlias = await aliasing.store.aliasFor(`seat:${GUEST}`, PANEL);
        expect(leadAlias).toMatch(/^p_[A-Za-z0-9_-]{22}$/);
        expect(leadAlias).not.toEqual(panelAlias);
        expect(text).toContain(`${panelAlias}-k3j2:screen`);
        expect((outs[14] as any).data.hostUserId).toBe(leadAlias);
        expect(Object.keys((outs[14] as any).data.invites).sort()).toEqual([GUEST, panelAlias].sort());
    });

    test('aliases are random, not derived from the real id: two guests read different aliases for one person', async () => {
        const store = new InMemoryGuestAliasStore();
        const a = await store.aliasFor('seat:a', LEAD);
        const b = await store.aliasFor('seat:b', LEAD);
        expect(a).not.toEqual(b);
        expect(a).not.toContain(LEAD);
    });

    test('a socket that is not a guest gets the very frame it got before', async () => {
        const aliasing = createGuestAliasing({ store: new InMemoryGuestAliasStore(), scopeOf });
        for (const { frame } of catalogue('call-1')) {
            const out = await aliasing.filterClientMessage()({ clientId: 'c-staff', message: frame, ctx: { userId: PANEL } });
            expect(out).toBe(frame);
        }
        const inbound = { service: 'call', action: 'invite', callId: 'x', targetUserIds: [LEAD] };
        expect(await aliasing.transformInbound({ clientId: 'c-staff', ctx: { userId: PANEL }, message: inbound })).toBe(inbound);
    });

    test('the host\'s own filter runs first, and its refusal stands', async () => {
        const aliasing = createGuestAliasing({ store: new InMemoryGuestAliasStore(), scopeOf });
        const filter = aliasing.filterClientMessage(() => null);
        expect(await filter({ clientId: 'c-guest', message: { userId: LEAD }, ctx: { userId: GUEST } })).toBeNull();
    });

    test('words that are not ids stay as they are, in every field, on every later frame (0.159.1)', async () => {
        const aliasing = createGuestAliasing({ store: new InMemoryGuestAliasStore(), scopeOf, keep: (id) => id.startsWith('agent:') });
        const filter = aliasing.filterClientMessage();
        const ctx = { userId: GUEST };
        // A host's own frames use generic keys for roles and states: none of these is a person.
        const states = { type: 'assistant', from: 'milo', to: 'running', by: 'system', user: 'panel', host: 'lead', callerId: LEAD };
        const out1 = await filter({ clientId: 'c', message: states, ctx }) as any;
        expect(out1).toMatchObject({ from: 'milo', to: 'running', by: 'system', user: 'panel', host: 'lead' });
        expect(out1.callerId).toMatch(/^p_/);
        // A later chat line by the assistant keeps its id, its metadata keys and its words.
        const line = { type: 'chat', channel: 'orgiq:huddle:call-1', message: { userId: 'agent:meeting-assistant', message: 'Ask milo when running', metadata: { miloLine: 'asked', by: 'system' } } };
        expect(await filter({ clientId: 'c', message: line, ctx })).toEqual(line);
        // Free text is never rewritten, even when it holds a word equal to an id.
        const said = { type: 'chat', message: { userId: LEAD, message: `ping ${PANEL}`, displayName: 'Hugo' } };
        const out2 = await filter({ clientId: 'c', message: said, ctx }) as any;
        expect(out2.message.message).toBe(`ping ${PANEL}`);
        expect(out2.message.userId).toMatch(/^p_/);
    });

    test('`keep` ids pass through as they are', async () => {
        const aliasing = createGuestAliasing({ store: new InMemoryGuestAliasStore(), scopeOf, keep: (id) => id.startsWith('agent:') });
        const out = await aliasing.filterClientMessage()({ clientId: 'c', message: { type: 'call', data: { participantUserIds: ['agent:milo', LEAD] } }, ctx: { userId: GUEST } });
        expect((out as any).data.participantUserIds[0]).toBe('agent:milo');
        expect(leaks(out)).toEqual([]);
    });
});

describe('guest aliasing: two nodes over one Redis', () => {
    test('concurrent mints on two nodes agree, and either node reverses the alias', async () => {
        const redis = new FakeRedis();
        const nodeA = new RedisGuestAliasStore(redis as any);
        const nodeB = new RedisGuestAliasStore(redis as any);
        const [a, b] = await Promise.all([nodeA.aliasFor('seat:g', LEAD), nodeB.aliasFor('seat:g', LEAD)]);
        expect(a).toEqual(b);
        expect(await nodeB.realFor('seat:g', a)).toBe(LEAD);
        expect(await nodeA.realFor('seat:g', a)).toBe(LEAD);
        expect(await nodeA.realFor('seat:other', a)).toBeNull();
        // Frames aliased on node A and reversed on node B round-trip.
        const aliasA = createGuestAliasing({ store: nodeA, scopeOf });
        const aliasB = createGuestAliasing({ store: nodeB, scopeOf });
        const sent = await aliasA.aliasFrame(`seat:${GUEST}`, GUEST, { data: { callerId: PANEL } });
        const back = await aliasB.unaliasFrame(`seat:${GUEST}`, sent);
        expect(back).toEqual({ data: { callerId: PANEL } });
    });
});

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
type Conn = { frames: any[]; send: (f: Record<string, unknown>) => void };

describe('guest aliasing over real sockets (attachRealtime + calls())', () => {
    let server: http.Server; let handle: RealtimeHandle; let port: number; const open: WebSocket[] = [];
    const store = new InMemoryGuestAliasStore();
    beforeAll(async () => {
        const aliasing = createGuestAliasing({ store, scopeOf });
        server = http.createServer();
        handle = attachRealtime(server, {
            insecureAllowAll: true,
            features: [calls({ stateStore: new InMemoryCallStateStore() })],
            path: '/realtime',
            filterClientMessage: aliasing.filterClientMessage(),
            transformInbound: aliasing.transformInbound,
            auth: async (req: http.IncomingMessage) => ({ userId: new URL(req.url ?? '', 'http://x').searchParams.get('sub') ?? '', org: 'acme' }),
        } as any);
        await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
        port = (server.address() as AddressInfo).port;
    });
    afterAll(async () => {
        for (const ws of open) ws.close();
        await handle.dispose();
        await new Promise<void>((r) => server.close(() => r()));
    });
    const connect = (sub: string) => new Promise<Conn>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/realtime?sub=${encodeURIComponent(sub)}`);
        const frames: any[] = [];
        ws.on('message', (raw) => { try { frames.push(JSON.parse(String(raw))); } catch { /* */ } });
        ws.on('open', () => { open.push(ws); resolve({ frames, send: (f) => ws.send(JSON.stringify({ service: 'call', ...f })) }); });
        ws.on('error', reject);
    });

    test('a guest in a call reads no staff id; its frame addressed to an alias reaches the real person', async () => {
        const lead = await connect(LEAD);
        const panel = await connect(PANEL);
        const guest = await connect(GUEST);
        await sleep(80);
        const callId = `call-${Math.random().toString(36).slice(2, 8)}`;
        const lobbyName = 'room:interview-1';
        lead.send({ action: 'invite', callId, lobbyName, callerId: LEAD, targetUserIds: [PANEL, GUEST] });
        await sleep(150);
        panel.send({ action: 'accepted', callId, lobbyName, callerId: PANEL, participantId: `${PANEL}-p1` });
        guest.send({ action: 'accepted', callId, lobbyName, callerId: GUEST, participantId: `${GUEST}-g1` });
        await sleep(150);
        lead.send({ action: 'participant-state', callId, lobbyName, callerId: LEAD, participantId: `${LEAD}-l1`, displayName: 'Hugo' });
        panel.send({ action: 'participant-state', callId, lobbyName, callerId: PANEL, participantId: `${PANEL}-p1`, displayName: 'Wen' });
        lead.send({ action: 'status', lobbyName });
        guest.send({ action: 'status', lobbyName });
        await sleep(150);
        panel.send({ action: 'user-status', callId, lobbyName, callerId: PANEL, userId: PANEL, status: 'left' });
        await sleep(150);

        // The guest heard the call: the invite, the roster, the states.
        const guestCallFrames = guest.frames.filter((f) => f.type === 'call');
        expect(guestCallFrames.map((f) => f.action)).toEqual(expect.arrayContaining(['invite', 'participant-state']));
        expect(guest.frames.flatMap(leaks)).toEqual([]);
        expect(JSON.stringify(guest.frames).match(GUEST_ALIAS_PATTERN)?.length ?? 0).toBeGreaterThan(0);
        // Staff are unchanged: they read real ids, including the guest's.
        expect(JSON.stringify(panel.frames)).toContain(LEAD);
        expect(JSON.stringify(lead.frames)).toContain(GUEST);
        expect(JSON.stringify(lead.frames).match(GUEST_ALIAS_PATTERN)).toBeNull();

        // The guest addresses the lead by the alias it was given; the lead receives real ids.
        const invite = guest.frames.find((f) => f.type === 'call' && f.action === 'invite');
        const leadAlias = invite.data.callerId as string;
        expect(leadAlias).toMatch(/^p_/);
        const second = `call-${Math.random().toString(36).slice(2, 8)}`;
        guest.send({ action: 'invite', callId: second, lobbyName: 'room:interview-2', callerId: GUEST, targetUserIds: [leadAlias] });
        await sleep(200);
        const rung = lead.frames.find((f) => f.type === 'call' && f.action === 'invite' && f.data?.callId === second);
        expect(rung).toBeDefined();
        expect(rung.data.targetUserIds).toEqual([LEAD]);
        expect(panel.frames.some((f) => f.data?.callId === second)).toBe(false);
    });
});

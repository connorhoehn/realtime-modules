// 0.157.0: a running call that rang people is joinable by anyone the host's
// authorize hook passes, unless its lobby is a DM; it closes at one seat
// (explicit leave or dropped connection); a ring carries a title; the
// service answers who is in a lobby's call and which lobbies are live.

import { CallService } from '../../src/call/CallService';
import { InMemoryCallStateStore } from '../../src/call/CallStateStore';
import type { CallMessageRouter } from '../../src/call/types';

class NoopLogger { debug() {} info() {} warn() {} error() {} }

const USERS: Record<string, string> = { 'c-alice': 'u-alice', 'c-bob': 'u-bob', 'c-carol': 'u-carol', 'c-oz': 'u-oz' };

function makeRouter() {
  const sent: Array<{ clientId: string; message: any }> = [];
  const router = {
    sent,
    sendToClient(clientId: string, message: any) { sent.push({ clientId, message }); return true; },
    broadcastToAll() { return undefined; },
    getClientsByUserId(userIds: string[]) {
      return Object.entries(USERS).filter(([, u]) => userIds.includes(u)).map(([clientId, userId]) => ({ clientId, userId }));
    },
    getUserIdForClient(clientId: string) { return USERS[clientId] ?? null; },
  } as unknown as CallMessageRouter & { sent: typeof sent };
  return router;
}

const GROUP = 'acme:initiative:I-1';
const DM = 'acme:dm:u-alice:u-bob';

async function rungCall(lobbyName: string, opts: { withStore?: boolean; authorize?: (c: string) => boolean } = {}) {
  const router = makeRouter();
  const svc = new CallService({
    messageRouter: router, logger: new NoopLogger() as any, rejoinGraceMs: 0,
    ...(opts.withStore ? { stateStore: new InMemoryCallStateStore() } : {}),
    ...(opts.authorize ? { config: { authorize: (c: string) => opts.authorize!(c) } } : { insecureAllowAll: true }),
  } as any);
  await svc.handleCallEvent('c-alice', 'invite', { callId: 'call-1', lobbyName, callerId: 'u-alice', targetUserIds: ['u-bob'], title: '  Q3 roadmap  ' });
  await svc.handleCallEvent('c-bob', 'accepted', { callId: 'call-1', lobbyName, callerId: 'u-alice', targetUserIds: ['u-alice'] });
  return { svc, router };
}

const errorsTo = (router: ReturnType<typeof makeRouter>, clientId: string) =>
  router.sent.filter((s) => s.clientId === clientId && s.message?.type === 'error').map((s) => s.message);

describe.each([false, true])('joining a running rung call (store: %s)', (withStore) => {
  it('an authorized outsider joins a rung call in a group lobby and all three seats see each other', async () => {
    const { svc, router } = await rungCall(GROUP, { withStore });
    router.sent.length = 0;
    await svc.handleCallEvent('c-carol', 'accepted', { callId: 'call-1', lobbyName: GROUP, callerId: 'u-carol', userId: 'u-carol', targetUserIds: ['u-alice', 'u-bob'] });
    expect(errorsTo(router, 'c-carol')).toEqual([]);
    const reached = router.sent.filter((s) => s.message?.action === 'accepted').map((s) => s.clientId);
    expect(reached).toEqual(expect.arrayContaining(['c-alice', 'c-bob']));
    const occ = await svc.lobbyOccupancy(GROUP);
    expect(occ).toMatchObject({ active: true, callId: 'call-1', participantCount: 3 });
    expect([...occ.participantUserIds].sort()).toEqual(['u-alice', 'u-bob', 'u-carol']);
    // The newcomer can now signal the call like any member.
    router.sent.length = 0;
    await svc.handleCallEvent('c-carol', 'participant-state', { callId: 'call-1', lobbyName: GROUP, callerId: 'u-carol', targetUserIds: ['u-alice', 'u-bob'] });
    expect(errorsTo(router, 'c-carol')).toEqual([]);
  });

  it('an outsider is still refused in a DM lobby', async () => {
    const { svc, router } = await rungCall(DM, { withStore });
    await svc.handleCallEvent('c-oz', 'accepted', { callId: 'call-1', lobbyName: DM, callerId: 'u-oz', userId: 'u-oz', targetUserIds: ['u-alice', 'u-bob'] });
    expect(errorsTo(router, 'c-oz')[0]).toMatchObject({ code: 'not-in-call', action: 'accepted', callId: 'call-1' });
    expect((await svc.lobbyOccupancy(DM)).participantCount).toBe(2);
  });

  it('a frame naming another lobby does not open the call', async () => {
    const { svc, router } = await rungCall(GROUP, { withStore });
    await svc.handleCallEvent('c-oz', 'accepted', { callId: 'call-1', lobbyName: 'acme:initiative:I-2', callerId: 'u-oz', targetUserIds: ['u-alice'] });
    expect(errorsTo(router, 'c-oz')[0]).toMatchObject({ code: 'not-in-call' });
  });

  it('someone the authorize hook refuses cannot join, and is told which call', async () => {
    const { svc, router } = await rungCall(GROUP, { withStore, authorize: (c) => c !== 'c-oz' });
    await svc.handleAction('c-oz', 'accepted', { callId: 'call-1', lobbyName: GROUP, callerId: 'u-oz', targetUserIds: ['u-alice'] });
    expect(errorsTo(router, 'c-oz')[0]).toMatchObject({ action: 'accepted', callId: 'call-1', lobbyName: GROUP });
    expect((await svc.lobbyOccupancy(GROUP)).participantCount).toBe(2);
  });

  it('a rung call closes when it drops to one seat, and the lobby is no longer live', async () => {
    const { svc } = await rungCall(GROUP, { withStore });
    await svc.handleCallEvent('c-carol', 'accepted', { callId: 'call-1', lobbyName: GROUP, callerId: 'u-carol', targetUserIds: ['u-alice', 'u-bob'] });
    expect(svc.liveLobbies()).toEqual([GROUP]);
    await svc.handleCallEvent('c-bob', 'ended', { callId: 'call-1', lobbyName: GROUP, callerId: 'u-bob', targetUserIds: ['u-bob'] });
    expect((await svc.lobbyOccupancy(GROUP)).participantCount).toBe(2);
    await svc.handleCallEvent('c-carol', 'ended', { callId: 'call-1', lobbyName: GROUP, callerId: 'u-carol', targetUserIds: ['u-carol'] });
    expect(await svc.lobbyOccupancy(GROUP)).toMatchObject({ active: false, callId: null });
    expect(svc.liveLobbies()).toEqual([]);
    expect(svc.activeCallCount()).toBe(0);
  });

  it('a dropped connection that leaves one seat closes the rung call', async () => {
    const { svc } = await rungCall(GROUP, { withStore });
    await svc.handleDisconnect('c-bob');
    expect((await svc.lobbyOccupancy(GROUP)).active).toBe(false);
    expect(svc.liveLobbies()).toEqual([]);
  });
});

describe('page huddles and ring titles', () => {
  it('a page huddle still holds one person', async () => {
    const router = makeRouter();
    const svc = new CallService({ insecureAllowAll: true, messageRouter: router, logger: new NoopLogger() as any, rejoinGraceMs: 0 } as any);
    await svc.handleCallEvent('c-alice', 'join', { callId: 'h-1', lobbyName: GROUP, callerId: 'u-alice' });
    await svc.handleCallEvent('c-bob', 'join', { callId: 'h-1', lobbyName: GROUP, callerId: 'u-bob' });
    await svc.handleCallEvent('c-bob', 'ended', { callId: 'h-1', lobbyName: GROUP, callerId: 'u-bob', targetUserIds: ['u-bob'] });
    expect(await svc.lobbyOccupancy(GROUP)).toMatchObject({ active: true, callId: 'h-1', participantCount: 1 });
    expect(svc.liveLobbies()).toEqual([GROUP]);
  });

  it('a ring carries a trimmed title to the people rung, and drops a non-string one', async () => {
    const { router } = await rungCall(GROUP);
    const ring = router.sent.find((s) => s.clientId === 'c-bob' && s.message?.action === 'invite');
    expect(ring?.message.data.title).toBe('Q3 roadmap');
    const r2 = makeRouter();
    const svc2 = new CallService({ insecureAllowAll: true, messageRouter: r2, logger: new NoopLogger() as any } as any);
    await svc2.handleCallEvent('c-alice', 'invite', { callId: 'call-2', lobbyName: GROUP, callerId: 'u-alice', targetUserIds: ['u-bob'], title: { x: 1 } as any });
    const ring2 = r2.sent.find((s) => s.clientId === 'c-bob' && s.message?.action === 'invite');
    expect(ring2).toBeDefined();
    expect('title' in ring2!.message.data).toBe(false);
  });
});

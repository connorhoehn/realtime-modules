/**
 * @jest-environment jsdom
 */
// 0.157.0: the last other person leaving tells the gateway the call is over;
// a refused join ends in a failed state with a reason; a ring carries a title.

import { describe, it, expect } from '@jest/globals';
import { act, renderHook } from '@testing-library/react';
import { useConversationCall } from '../../../src/client/video/useConversationCall';
import { useIncomingConversationCalls } from '../../../src/client/video/useIncomingConversationCalls';
import { makeFakeGateway, makeFakeMedia, makeFakePlatformApi } from './fakes';

const LOBBY = 'acme:initiative:I-1';
const alice = { userId: 'u-alice', displayName: 'Alice Chen' };

function setup() {
  const g = makeFakeGateway();
  const m = makeFakeMedia();
  const pa = makeFakePlatformApi();
  const hook = renderHook(() => useConversationCall({
    lobbyName: LOBBY, channel: 'initiative:I-1', self: alice, platformApi: pa.platformApi, gateway: g.gw,
    fetch: pa.fetchImpl, deviceStorage: null, useMedia: m.useFakeMedia, endedHoldMs: 50,
  }));
  return { g, m, hook };
}

describe('useConversationCall: joining and ending running calls', () => {
  it('the last other person leaving a rung call sends ended to the gateway, targeted at yourself', async () => {
    const { g, m, hook } = setup();
    await act(async () => { await hook.result.current.start([{ userId: 'u-bob' }], { title: '  Q3 roadmap ' }); });
    const callId = hook.result.current.call!.callId;
    expect(g.callFrames('invite')[0]).toMatchObject({ title: 'Q3 roadmap', targetUserIds: ['u-bob'] });
    act(() => { m.set({ isJoined: true, connectionState: 'connected' }); });
    act(() => { g.push('accepted', { callId, userId: 'u-bob', lobbyName: LOBBY }); });
    const before = g.callFrames('ended').length;
    act(() => { g.push('user-status', { callId, userId: 'u-bob', status: 'left', reason: 'hung-up', lobbyName: LOBBY }); });
    expect(hook.result.current.phase).toBe('ended');
    const ended = g.callFrames('ended').slice(before);
    expect(ended).toHaveLength(1);
    expect(ended[0]).toMatchObject({ callId, lobbyName: LOBBY, targetUserIds: ['u-alice'] });
  });

  it('a join the gateway refuses ends failed with a reason, not stuck connecting', async () => {
    const { g, hook } = setup();
    act(() => { g.push('active-call', { lobbyName: LOBBY, active: true, callId: 'call-live', participantUserIds: ['u-bob', 'u-carol'] }); });
    await act(async () => { await hook.result.current.rejoin(); });
    expect(g.callFrames('accepted')[0]).toMatchObject({ callId: 'call-live' });
    act(() => { g.pushRaw({ type: 'error', service: 'call', message: 'Not in this call', code: 'not-in-call', action: 'accepted', callId: 'call-live', lobbyName: LOBBY }); });
    expect(hook.result.current.phase).toBe('failed');
    expect(hook.result.current.error).toMatchObject({ code: 'not-in-call' });
    expect(hook.result.current.error!.message).toMatch(/could not join/i);
  });

  it('an incoming ring exposes its title', () => {
    const g = makeFakeGateway();
    const hook = renderHook(() => useIncomingConversationCalls({ gateway: g.gw as any, self: { userId: 'u-bob' } }));
    act(() => { g.push('invite', { callId: 'c-1', lobbyName: LOBBY, callerId: 'u-alice', callerName: 'Alice Chen', targetUserIds: ['u-bob'], title: 'Q3 roadmap' }); });
    expect(hook.result.current.rings[0]).toMatchObject({ callId: 'c-1', callerName: 'Alice Chen', title: 'Q3 roadmap' });
  });
});

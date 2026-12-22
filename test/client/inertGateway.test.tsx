/**
 * @jest-environment jsdom
 */
// inertGateway: a host with no socket mounts every client hook and nothing
// throws (agent-portal D-17). The hooks are found by reading what the package's
// `./client*` subpaths export, so a new hook fails here until it has a row in
// HOOK_ARGS and mounts.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { GatewayContext, inertGateway, useChat } from '../../src/client';
import { inertGateway as fromWs } from '../../src/client/ws';
import { LVSHangoutSessionProvider, LVSProvider } from '../../src/client/video';

type Hook = (...args: unknown[]) => unknown;
const root = join(__dirname, '../..');

/** Every `use*` function the package's `./client` and `./client/*` subpaths export, by name. */
function exportedHooks(): Map<string, Hook> {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { exports: Record<string, { default: string }> };
  const hooks = new Map<string, Hook>();
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    if (!/^\.\/client(\/|$)/.test(subpath)) continue;
    const module = require(join(root, target.default.replace('./dist/', 'src/').replace(/\.js$/, ''))) as Record<string, unknown>;
    for (const [name, value] of Object.entries(module)) {
      if (!/^use[A-Z]/.test(name) || typeof value !== 'function') continue;
      const known = hooks.get(name);
      if (known && known !== value) throw new Error(`${name} is two different hooks under ./client`);
      hooks.set(name, value as Hook);
    }
  }
  return hooks;
}

const never = () => new Promise<never>(() => {});
const token = () => 'token';
const live = { apiBaseUrl: '', idToken: null, transport: inertGateway };
const lvs = { baseUrl: '', getAuthToken: token };
const self = { userId: 'u-ana', displayName: 'Ana' };
const capture = { sampleContext: () => ({}), authToken: null };

/** What each hook is mounted with: a real channel or record and, where it takes a socket or transport, the inert one. */
const HOOK_ARGS: Record<string, unknown[]> = {
  useActivity: ['room'],
  useAgentLoopRun: ['run-1', live],
  useAgentStream: [{ url: '/agent' }],
  useAssistantFloor: [{ channel: 'room', read: never }],
  useAttachmentSrc: [],
  useAudioVideoSettings: [],
  useAwarenessState: [null, { ...self, color: '#123456', mode: 'editor', currentSectionId: null }],
  useCRDT: [{ sendMessage: inertGateway.sendMessage, onMessage: inertGateway.onMessage, currentChannel: 'doc:1', connectionState: 'disconnected' }],
  useCallMediaEffects: [],
  useCanvasCapture: [{ sources: () => [], enabled: true }],
  useCanvasDocument: [{ ydoc: null }],
  useCapabilities: [['chat', 'video']],
  useCapability: ['chat'],
  useChannel: ['room'],
  useChat: ['room'],
  useChatMembers: ['room'],
  useChatReadReceipts: ['room', { currentUserId: 'u-ana', active: true }],
  useConversationCall: [{ lobbyName: 'room', self, platformApi: { baseUrl: '', getIdToken: token }, gateway: inertGateway }],
  useCursor: ['room'],
  useDeckReviseStatus: ['doc-1', { transport: inertGateway }],
  useDevicePreferences: [],
  useDictation: [capture],
  useDocumentCall: [{ documentId: 'doc-1', platformApi: { baseUrl: '', getAuthHeaders: () => ({}) }, identity: self }],
  useDocumentFolders: [{ transport: inertGateway, currentUserId: 'u-ana' }],
  useDocumentHidden: [],
  useDocumentSearch: [{ apiBaseUrl: '', idToken: null, query: 'plan' }],
  useDocumentWork: ['doc-1', live],
  useFeatureFlag: ['beta'],
  useFeatures: [],
  useFileUpload: ['room'],
  useFollowMeetingLobby: ['room-2', { currentLobby: 'room', leave: () => {}, join: () => {} }],
  useGateway: [],
  useGatewayOptional: [],
  useHangoutRooms: [lvs],
  useIdleDetector: [],
  useIncomingConversationCalls: [{ gateway: inertGateway, self }],
  useIncomingDocumentCalls: [{ localUserId: 'u-ana' }],
  useLVSContext: [],
  useLVSHangout: [{ stageToken: null, participantId: null, userId: 'u-ana' }],
  useLVSHangoutShared: [],
  useLVSHlsPlayer: [{ channelArn: 'channel-1', fromIso: null, toIso: null }],
  useLVSLiveHls: [{ channelArn: 'channel-1' }],
  useLVSPublisher: [{ channelArn: 'channel-1', stream: null }],
  useLVSRecordings: [{ channelArn: 'channel-1' }],
  useLVSSubscriber: [{ channelArn: 'channel-1' }],
  useLVSViewerCount: [{ channelArn: 'channel-1' }],
  useLinkedDocumentWork: [['doc-1'], live],
  useLiveCaptions: [{ callId: 'call-1', subscribe: inertGateway.onMessage }],
  useLiveRefresh: [never, { channel: 'room', socket: null }],
  useLobbyCall: ['room'],
  useMediaDevices: [],
  useMediaEffects: [],
  useMeeting: ['meeting-1', { displayName: 'Ana' }],
  useNotifications: [],
  usePins: ['room'],
  usePipelineCatalog: [live],
  usePipelineRunStatus: [[{ runId: 'run-1', pipelineId: 'pipeline-1' }], live],
  usePresence: ['room'],
  usePresentationRevisions: [{ ...live, documentId: 'doc-1' }],
  useReactions: ['room'],
  useRoomMembers: ['room', lvs],
  useRoomOccupancy: ['room'],
  useRunDraft: ['doc-1', live],
  useRunEstimate: ['pipeline-1', 'model-1', live],
  useSharedSocket: [],
  useSharedSocketTransport: [inertGateway],
  useSharedWebSocket: [{ url: 'ws://gateway.invalid' }],
  useVideoHangout: ['room'],
  useVoiceCapture: [{ ...capture, subscribe: inertGateway.onMessage, sendMessage: inertGateway.sendMessage }],
  useWebSocket: [{ url: 'ws://gateway.invalid' }],
  useWorkGraph: [{ scope: { viewerId: 'u-ana', subject: 'show:1' }, transport: { fetchSnapshot: never, openWebSocket: () => new StillSocket() } }],
  useWorkList: ['scope-1', live],
  useYjsDoc: [{ documentId: 'doc-1', ws: inertGateway, onMessage: inertGateway.onMessage }],
};

/** A socket that never opens, for the hooks that own one instead of reading the gateway. */
class StillSocket {
  static opened = 0;
  readyState = 0;
  constructor() { StillSocket.opened += 1; }
  send() {}
  close() {}
  addEventListener() {}
  removeEventListener() {}
}

// The LVS context hooks ask for their own provider, gateway or not.
const wrapper = ({ children }: { children: ReactNode }) => (
  <GatewayContext.Provider value={inertGateway}>
    <LVSProvider baseUrl="" getAuthToken={token}>
      <LVSHangoutSessionProvider opts={{ stageToken: null, participantId: null, userId: 'u-ana' }}>{children}</LVSHangoutSessionProvider>
    </LVSProvider>
  </GatewayContext.Provider>
);

const hooks = exportedHooks();
const names = [...hooks.keys()].sort();
// jsdom has no canvas; it prints an error instead of answering null.
HTMLCanvasElement.prototype.getContext = (() => null) as never;
const real = { fetch: globalThis.fetch, WebSocket: globalThis.WebSocket };
beforeEach(() => {
  StillSocket.opened = 0;
  Object.assign(globalThis, { fetch: jest.fn(never), WebSocket: StillSocket });
});
afterEach(() => { Object.assign(globalThis, real); });

describe('inertGateway', () => {
  it('is one frozen, disconnected value whose every call does nothing', () => {
    expect(fromWs).toBe(inertGateway);
    expect(Object.isFrozen(inertGateway)).toBe(true);
    expect(inertGateway.connectionState).toBe('disconnected');
    const heard = jest.fn();
    const stop = inertGateway.onMessage(heard);
    const { onMessage: _onMessage, ...calls } = inertGateway;
    for (const call of Object.values(calls)) {
      if (typeof call === 'function') expect((call as Hook)('room', { service: 'chat' })).toBeUndefined();
    }
    expect(stop()).toBeUndefined();
    expect(heard).not.toHaveBeenCalled();
    expect(StillSocket.opened).toBe(0);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('every hook the client subpaths export has a row here', () => {
    expect(Object.keys(HOOK_ARGS).sort()).toEqual(names);
  });

  it.each(names)('%s mounts, updates and unmounts without a throw', async (name) => {
    const hook = hooks.get(name)!;
    const { rerender, unmount } = renderHook(() => hook(...(HOOK_ARGS[name] ?? [])), { wrapper });
    await Promise.resolve();
    rerender();
    unmount();
  });

  it('a feature hook still throws with no gateway at all', () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useChat('room'))).toThrow('useGateway() must be called inside');
    quiet.mockRestore();
  });
});

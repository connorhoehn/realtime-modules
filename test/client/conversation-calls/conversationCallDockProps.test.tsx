import { describe, it, expect, jest } from '@jest/globals';
import { createElement } from 'react';
import { conversationCallDockProps, type ConversationCallDockState } from '../../../src/client/video/conversationCallDockProps';
import type { ConversationCallParticipant } from '../../../src/client/video/conversationCallTypes';

const person = (p: Partial<ConversationCallParticipant> & { id: string }): ConversationCallParticipant => ({
  userId: p.id, displayName: p.id, isLocal: false, state: 'in-call', audioOn: true, cameraOn: true, screenSharing: false,
  participantId: p.id, stream: null, screenStream: null, ...p,
});

function state(over: Partial<ConversationCallDockState> = {}): ConversationCallDockState {
  return {
    phase: 'live',
    call: { participants: [person({ id: 'me', displayName: 'You', isLocal: true }), person({ id: 'bob', displayName: 'Bob Stone' })], participantCount: 2 },
    error: null,
    callingTo: null,
    elapsedMs: 65_000,
    activeSpeakerId: null,
    self: { audioOn: true, cameraOn: true, screenSharing: false },
    devices: {
      prefs: { microphoneId: 'mic-2' },
      set: jest.fn(),
      list: {
        microphones: [{ deviceId: 'mic-2', label: 'Headset', kind: 'audioinput' }],
        cameras: [{ deviceId: 'cam-1', label: 'FaceTime', kind: 'videoinput' }],
        permission: { microphone: 'granted', camera: 'granted' },
      },
    },
    toggleMic: jest.fn(), toggleCamera: jest.fn(), toggleScreenShare: jest.fn(),
    leave: jest.fn(async () => undefined), rejoin: jest.fn(async () => undefined),
    ...over,
  };
}

const ui = { title: 'Bob Stone', onOpenPeople: jest.fn(), onOpenSettings: jest.fn(), tile: (p: ConversationCallParticipant) => createElement('video', { 'data-id': p.id }) };

describe('conversationCallDockProps', () => {
  it('draws nothing while idle or ringing', () => {
    expect(conversationCallDockProps(state({ phase: 'idle' }), ui)).toBeNull();
    expect(conversationCallDockProps(state({ phase: 'ringing' }), ui)).toBeNull();
  });

  it('maps a live call: tiles, clock, devices, speaker ring never on you', () => {
    const s = state({ activeSpeakerId: 'me' });
    const d = conversationCallDockProps(s, { ...ui, peopleOpen: true, compact: true })!;
    expect(d).toMatchObject({ title: 'Bob Stone', phase: 'active', elapsedMs: 65_000, participantCount: 2, localParticipantId: 'me', activeSpeakerId: null, peopleOpen: true, compact: true });
    expect(d.participants.map((p) => [p.userId, p.isLocal, !!p.videoElement])).toEqual([['me', true, true], ['bob', false, true]]);
    expect(d.mic).toMatchObject({ on: true, selectedDeviceId: 'mic-2', permission: 'granted' });
    d.camera.onSelectDevice('cam-1');
    expect(s.devices.set).toHaveBeenCalledWith({ microphoneId: 'mic-2', cameraId: 'cam-1' });
    expect(conversationCallDockProps(state({ activeSpeakerId: 'bob' }), ui)!.activeSpeakerId).toBe('bob');
    expect(conversationCallDockProps(state({ activeSpeakerId: 'bob' }), { ...ui, activeSpeakerId: null })!.activeSpeakerId).toBeNull();
  });

  it('calling: no clock, the callee named, invitees are not tiles', () => {
    const d = conversationCallDockProps(state({
      phase: 'calling', callingTo: 'Bob Stone',
      call: { participants: [person({ id: 'me', isLocal: true }), person({ id: 'bob', state: 'ringing' })], participantCount: 1 },
    }), ui)!;
    expect(d).toMatchObject({ phase: 'calling', callingTo: 'Bob Stone', elapsedMs: null, participantCount: 1 });
    expect(d.participants).toHaveLength(1);
  });

  it('a remote screen share goes in their tile; their camera carries the audio; Share names them', () => {
    const screen = createElement('video', { 'data-screen': true });
    const s = state({ call: { participants: [person({ id: 'me', isLocal: true }), person({ id: 'bob', displayName: 'Bob Stone', screenSharing: true })], participantCount: 2 } });
    const d = conversationCallDockProps(s, { ...ui, screenTile: (p) => (p.id === 'bob' ? screen : undefined) })!;
    const bob = d.participants[1]!;
    expect(bob.videoElement).toBe(screen);
    expect(bob.audioElement).toBeDefined();
    expect(bob).toMatchObject({ screenSharing: true, cameraOn: true });
    expect(d.screenShare.disabledReason).toBe('Bob Stone is sharing');
  });

  it('failed → the Lost-the-call banner with Rejoin and Dismiss', () => {
    const s = state({ phase: 'failed', error: { message: 'SFU went away' } });
    const d = conversationCallDockProps(s, ui)!;
    expect(d.phase).toBe('error');
    expect(d.error).toMatchObject({ title: 'Lost the call', message: 'SFU went away', retryLabel: 'Rejoin' });
    d.error!.onRetry();
    d.onDismiss!();
    expect(s.rejoin).toHaveBeenCalled();
    expect(s.leave).toHaveBeenCalled();
  });

  it('camera menu extras pass through', () => {
    const onSelect = jest.fn();
    const d = conversationCallDockProps(state(), { ...ui, cameraMenuItems: [{ label: 'Blur background…', onSelect }] })!;
    expect(d.camera.extraItems).toEqual([{ label: 'Blur background…', onSelect }]);
  });

  it('a tile keeps the user id; the media id rides in its own field (M-10)', () => {
    const d = conversationCallDockProps(state({
      call: {
        ...state().call!,
        participants: [
          person({ id: 'me-171', userId: 'me', participantId: 'me-171', isLocal: true }),
          person({ id: 'bob-172', userId: 'bob', participantId: 'bob-172' }),
        ],
      },
    }), ui)!;
    expect(d.participants.map((p) => [p.id, p.userId, p.mediaParticipantId])).toEqual([
      ['me-171', 'me', 'me-171'],
      ['bob-172', 'bob', 'bob-172'],
    ]);
    expect(d.localParticipantId).toBe('me');
  });

  // ui-components' tile row (CallDock) takes the tile whose userId equals
  // localParticipantId as "You" and draws every other tile as remote; its
  // ring placeholders skip an invitee whose user id already has a tile.
  // ui-components' CallDock (2.562.1): "You" is the seat marked isLocal (else
  // the first whose userId is localParticipantId); every other seat is a tile,
  // the viewer's other devices included.
  const tileRow = (d: NonNullable<ReturnType<typeof conversationCallDockProps>>) => {
    const local =
      d.participants.find((p) => p.isLocal && p.userId === d.localParticipantId) ??
      d.participants.find((p) => p.userId === d.localParticipantId) ??
      null;
    return [
      ...(local ? [{ id: local.userId, isLocal: true }] : []),
      ...d.participants.filter((p) => p !== local).map((p) => ({ id: p.userId, isLocal: false })),
    ];
  };

  it('the viewer seated on two devices: both seats go out with one user id, only this device is isLocal (G-R3)', () => {
    const d = conversationCallDockProps(state({
      call: {
        participants: [
          person({ id: 'u-vera-171', userId: 'u-vera', participantId: 'u-vera-171', displayName: 'Vera Green', isLocal: false, cameraOn: false }),
          person({ id: 'u-vera-172', userId: 'u-vera', participantId: 'u-vera-172', displayName: 'Vera Green', isLocal: true }),
          person({ id: 'u-ana-173', userId: 'u-ana', participantId: 'u-ana-173', displayName: 'Ana Ruiz' }),
        ],
        participantCount: 3,
      },
    }), ui)!;
    expect(d.localParticipantId).toBe('u-vera');
    expect(d.participants.map((p) => [p.id, p.userId, p.isLocal])).toEqual([
      ['u-vera-171', 'u-vera', false],
      ['u-vera-172', 'u-vera', true],
      ['u-ana-173', 'u-ana', false],
    ]);
    // Three tiles: this device is You, the other device and Ana are remote.
    expect(tileRow(d)).toEqual([
      { id: 'u-vera', isLocal: true },
      { id: 'u-vera', isLocal: false },
      { id: 'u-ana', isLocal: false },
    ]);
  });

  it('a three-person gallery marks exactly the viewer\'s tile local, matched by user id (G1)', () => {
    const d = conversationCallDockProps(state({
      call: {
        participants: [
          person({ id: 'u-vera-171', userId: 'u-vera', participantId: 'u-vera-171', displayName: 'Vera Green', isLocal: true }),
          person({ id: 'u-ana-172', userId: 'u-ana', participantId: 'u-ana-172', displayName: 'Ana Ruiz' }),
          // Seated by signalling, no media yet: the user id is the tile key.
          person({ id: 'u-dev', userId: 'u-dev', participantId: null, displayName: 'Dev Patel' }),
        ],
        participantCount: 3,
      },
    }), ui)!;
    expect(d.localParticipantId).toBe('u-vera');
    expect(tileRow(d)).toEqual([
      { id: 'u-vera', isLocal: true },
      { id: 'u-ana', isLocal: false },
      { id: 'u-dev', isLocal: false },
    ]);
    // M-10: a ring placeholder for someone already seated is skipped by user id.
    const seated = new Set(d.participants.map((p) => p.userId));
    expect(['u-vera', 'u-ana', 'u-dev'].every((u) => seated.has(u))).toBe(true);
    expect(d.participants.map((p) => p.mediaParticipantId)).toEqual(['u-vera-171', 'u-ana-172', null]);
  });

  it('the speaking ring names the speaker by user id, and never the viewer, even when measured by media id', () => {
    const call = {
      participants: [
        person({ id: 'me-171', userId: 'me', participantId: 'me-171', isLocal: true }),
        person({ id: 'bob-172', userId: 'bob', participantId: 'bob-172' }),
      ],
      participantCount: 2,
    };
    expect(conversationCallDockProps(state({ call, activeSpeakerId: 'bob-172' }), ui)!.activeSpeakerId).toBe('bob');
    expect(conversationCallDockProps(state({ call }), { ...ui, activeSpeakerId: 'me-171' })!.activeSpeakerId).toBeNull();
    expect(conversationCallDockProps(state({ call }), { ...ui, activeSpeakerId: 'bob' })!.activeSpeakerId).toBe('bob');
  });
});

// 0.158.0: a moderator removes someone else's message (host-decided), the
// last owner of a channel can be protected, and ownership can be handed over.
import { describe, it, expect, jest } from '@jest/globals';
import { ChatService } from '../../src/chat/ChatService';
import { InMemoryChatStore } from '../../src/chat/ChatStore';
import { MemoryChatMembershipStore } from '../../src/chat/ChatMembershipStore';
import { messageModeration } from '../../src/chat/types';

class NoopLogger { info() {} warn() {} error() {} debug() {} }

function makeRouter() {
    const sentToClient: any[] = [];
    const sendToChannelCalls: any[] = [];
    const router: any = {
        redisAvailable: false,
        sendToClient: jest.fn((clientId: string, message: any) => { sentToClient.push({ clientId, message }); }),
        checkChannel: () => true,
        sendToChannel: jest.fn(async (channel: string, message: any, excludeClientId?: string | null, opts?: any) => {
            sendToChannelCalls.push({ channel, message, excludeClientId, opts });
        }),
        subscribeToChannel: jest.fn(async () => true),
        unsubscribeFromChannel: jest.fn(async () => undefined),
        getClientData: jest.fn(() => ({})),
    };
    return { router, sentToClient, sendToChannelCalls };
}

const IDS: Record<string, { userId: string; displayName: string }> = {
    eve: { userId: 'u-eve', displayName: 'Eve Thompson' },
    carol: { userId: 'u-carol', displayName: 'Carol Johnson' },
    mod: { userId: 'u-mod', displayName: 'Mo Derator' },
    bob: { userId: 'u-bob', displayName: 'Bob Martinez' },
};

function makeService(router: any, extra: Record<string, unknown> = {}) {
    const chatStore = new InMemoryChatStore();
    const changes: any[] = [];
    const svc = new ChatService({
        messageRouter: router,
        logger: new NoopLogger() as any,
        chatStore,
        identityResolver: (clientId: string) => IDS[clientId] ?? null,
        onMessageChanged: (info: any) => changes.push(info),
        ...extra,
    } as any);
    return { svc, chatStore, changes };
}

const errorsTo = (sent: any[], clientId: string) => sent.filter((s) => s.clientId === clientId && s.message.type === 'error').map((s) => s.message.error);
const frames = (calls: any[], action: string) => calls.filter((c) => c.message.action === action).map((c) => c.message);

async function postOne(svc: ChatService, calls: any[]): Promise<string> {
    await svc.handleAction('carol', 'join', { channel: 'general' });
    await svc.handleAction('eve', 'join', { channel: 'general' });
    await svc.handleAction('carol', 'send', { channel: 'general', message: 'something rude', metadata: { attachments: [] } });
    const posted = frames(calls, 'message')[0];
    calls.length = 0;
    return posted.message.id as string;
}

describe('ChatService moderator removal', () => {
    it('removeMessageAsModerator blanks the message, keeps who, when and why, and emits messageDeleted', async () => {
        const { router, sendToChannelCalls } = makeRouter();
        const { svc, chatStore, changes } = makeService(router);
        const id = await postOne(svc, sendToChannelCalls);

        const result = await svc.removeMessageAsModerator('general', id, { removedBy: 'u-mod', reason: '  off topic  ' });
        expect(result.ok).toBe(true);
        expect(frames(sendToChannelCalls, 'messageUpdated')).toEqual([]);
        const deleted = frames(sendToChannelCalls, 'messageDeleted');
        expect(deleted).toHaveLength(1);
        expect(deleted[0]).toMatchObject({ type: 'chat', channel: 'general', messageId: id, moderation: { removedBy: 'u-mod', reason: 'off topic' } });
        expect(deleted[0].deletedAt).toBe(deleted[0].moderation.removedAt);

        const stored = (await chatStore.listMessages('general', 10))[0];
        expect(stored).toMatchObject({ id, message: '', userId: 'u-carol' });
        expect(stored.metadata).toEqual({ deleted: true, moderation: deleted[0].moderation });
        expect(messageModeration(stored)).toEqual(deleted[0].moderation);
        expect(changes).toEqual([expect.objectContaining({ channel: 'general', kind: 'deleted', message: expect.objectContaining({ id }) })]);

        // Again: answered as it stands, not re-stamped.
        const again = await svc.removeMessageAsModerator('general', id, { removedBy: 'u-other' });
        expect(again.ok && messageModeration(again.message)?.removedBy).toBe('u-mod');
    });

    it('answers not-found and bad-request without broadcasting', async () => {
        const { router, sendToChannelCalls } = makeRouter();
        const { svc } = makeService(router);
        await postOne(svc, sendToChannelCalls);
        expect(await svc.removeMessageAsModerator('general', 'nope', { removedBy: 'u-mod' })).toEqual({ ok: false, code: 'not-found' });
        expect(await svc.removeMessageAsModerator('general', 'x', { removedBy: '' })).toEqual({ ok: false, code: 'bad-request' });
        expect(sendToChannelCalls).toEqual([]);
    });

    it('a store failure is reported and nothing is broadcast', async () => {
        const { router, sendToChannelCalls } = makeRouter();
        const { svc, chatStore } = makeService(router);
        const id = await postOne(svc, sendToChannelCalls);
        (chatStore as any).updateMessage = async () => { throw new Error('down'); };
        expect(await svc.removeMessageAsModerator('general', id, { removedBy: 'u-mod' })).toEqual({ ok: false, code: 'store-failed' });
        expect(frames(sendToChannelCalls, 'messageDeleted')).toEqual([]);
    });

    it('the removeMessage frame is refused without a host check', async () => {
        const { router, sentToClient, sendToChannelCalls } = makeRouter();
        const { svc } = makeService(router);
        const id = await postOne(svc, sendToChannelCalls);
        await svc.handleAction('mod', 'removeMessage', { channel: 'general', messageId: id });
        expect(errorsTo(sentToClient, 'mod')).toEqual([expect.objectContaining({ code: 'forbidden' })]);
        expect(frames(sendToChannelCalls, 'messageDeleted')).toEqual([]);
    });

    it('the removeMessage frame asks the host, and does what it says', async () => {
        const { router, sentToClient, sendToChannelCalls } = makeRouter();
        const asked: any[] = [];
        const { svc } = makeService(router, {
            authorizeModeration: (req: any) => { asked.push(req); return req.userId === 'u-mod'; },
        });
        const id = await postOne(svc, sendToChannelCalls);

        await svc.handleAction('eve', 'removeMessage', { channel: 'general', messageId: id, reason: 'no' });
        expect(errorsTo(sentToClient, 'eve')).toEqual([expect.objectContaining({ code: 'forbidden' })]);
        expect(frames(sendToChannelCalls, 'messageDeleted')).toEqual([]);

        await svc.handleAction('mod', 'removeMessage', { channel: 'general', messageId: id, reason: 'spam' });
        expect(errorsTo(sentToClient, 'mod')).toEqual([]);
        expect(asked.at(-1)).toMatchObject({ action: 'removeMessage', channel: 'general', clientId: 'mod', userId: 'u-mod', reason: 'spam', message: { id } });
        expect(frames(sendToChannelCalls, 'messageDeleted')[0]).toMatchObject({ messageId: id, moderation: { removedBy: 'u-mod', reason: 'spam' } });

        await svc.handleAction('mod', 'removeMessage', { channel: 'general', messageId: 'missing' });
        expect(errorsTo(sentToClient, 'mod')).toEqual([expect.objectContaining({ code: 'not-found' })]);
    });

    it('a host check that throws is a refusal', async () => {
        const { router, sentToClient, sendToChannelCalls } = makeRouter();
        const { svc } = makeService(router, { authorizeModeration: async () => { throw new Error('boom'); } });
        const id = await postOne(svc, sendToChannelCalls);
        await svc.handleAction('mod', 'removeMessage', { channel: 'general', messageId: id });
        expect(errorsTo(sentToClient, 'mod')).toEqual([expect.objectContaining({ code: 'forbidden' })]);
    });

    it('the author\'s own delete carries no moderation record', async () => {
        const { router, sendToChannelCalls } = makeRouter();
        const { svc } = makeService(router);
        const id = await postOne(svc, sendToChannelCalls);
        await svc.handleAction('carol', 'delete', { channel: 'general', messageId: id });
        const frame = frames(sendToChannelCalls, 'messageDeleted')[0];
        expect(frame.moderation).toBeUndefined();
        expect(messageModeration((await svc.getChannelHistory('general', 10))[0])).toBeNull();
    });
});

async function closedChannel(svc: ChatService) {
    // Eve adds Carol and Bob: Eve owns it.
    await svc.handleAction('eve', 'addMembers', { channel: 'team', userIds: ['u-carol', 'u-bob'], history: { mode: 'all' } });
}

describe('ChatService last-owner guard', () => {
    it('off by default: the last owner may still leave', async () => {
        const { router, sentToClient } = makeRouter();
        const store = new MemoryChatMembershipStore();
        const { svc } = makeService(router, { membershipStore: store });
        await closedChannel(svc);
        await svc.handleAction('eve', 'removeMember', { channel: 'team', userId: 'u-eve' });
        expect(errorsTo(sentToClient, 'eve').filter((e) => e.code === 'last-owner')).toEqual([]);
        expect((await store.getMember('team', 'u-eve'))?.removedAt).toEqual(expect.any(String));
    });

    it('with protectLastOwner the last owner can neither leave nor be removed; a second owner unlocks it', async () => {
        const { router, sentToClient } = makeRouter();
        const store = new MemoryChatMembershipStore();
        const { svc } = makeService(router, { membershipStore: store, protectLastOwner: true });
        await closedChannel(svc);

        await svc.handleAction('eve', 'removeMember', { channel: 'team', userId: 'u-eve' });
        expect(errorsTo(sentToClient, 'eve')).toEqual([expect.objectContaining({ code: 'last-owner' })]);
        expect((await store.getMember('team', 'u-eve'))?.removedAt).toBeNull();

        // A plain member may still leave.
        await svc.handleAction('bob', 'removeMember', { channel: 'team', userId: 'u-bob' });
        expect((await store.getMember('team', 'u-bob'))?.removedAt).toEqual(expect.any(String));

        await svc.handleAction('eve', 'transferOwnership', { channel: 'team', userId: 'u-carol', keepOwnership: true });
        await svc.handleAction('eve', 'removeMember', { channel: 'team', userId: 'u-eve' });
        expect(errorsTo(sentToClient, 'eve').filter((e) => e.code === 'last-owner')).toHaveLength(1);
        expect((await store.getMember('team', 'u-eve'))?.removedAt).toEqual(expect.any(String));
    });
});

describe('ChatService ownership transfer', () => {
    it('hands ownership over, records it in the thread and sends the roster', async () => {
        const { router, sentToClient, sendToChannelCalls } = makeRouter();
        const store = new MemoryChatMembershipStore();
        const { svc } = makeService(router, { membershipStore: store });
        await closedChannel(svc);
        sendToChannelCalls.length = 0;

        await svc.handleAction('eve', 'transferOwnership', { channel: 'team', userId: 'u-carol', name: 'Carol' });
        expect(errorsTo(sentToClient, 'eve')).toEqual([]);
        expect((await store.getMember('team', 'u-carol'))?.role).toBe('owner');
        expect((await store.getMember('team', 'u-eve'))?.role).toBe('member');
        const line = frames(sendToChannelCalls, 'message').map((m) => m.message).find((m) => m.metadata?.event === 'ownershipTransferred');
        expect(line).toMatchObject({ message: 'Eve Thompson handed ownership to Carol', metadata: { kind: 'membership', actorId: 'u-eve', userIds: ['u-carol'], keptOwnership: false, system: true } });
        expect(frames(sendToChannelCalls, 'membersUpdated').length).toBeGreaterThan(0);
    });

    it('refuses a non-owner, a non-member target, and a self transfer', async () => {
        const { router, sentToClient } = makeRouter();
        const store = new MemoryChatMembershipStore();
        const { svc } = makeService(router, { membershipStore: store });
        await closedChannel(svc);
        await svc.handleAction('bob', 'transferOwnership', { channel: 'team', userId: 'u-carol' });
        expect(errorsTo(sentToClient, 'bob')).toEqual([expect.objectContaining({ code: 'forbidden' })]);
        await svc.handleAction('eve', 'transferOwnership', { channel: 'team', userId: 'u-mod' });
        expect(errorsTo(sentToClient, 'eve')).toEqual([expect.objectContaining({ code: 'bad-request' })]);
        await svc.handleAction('mod', 'transferOwnership', { channel: 'team', userId: 'u-carol' });
        expect(errorsTo(sentToClient, 'mod')).toEqual([expect.objectContaining({ code: 'not-a-member' })]);
        expect(await svc.transferOwnership('team', 'u-eve', 'u-eve')).toEqual({ ok: false, code: 'bad-request' });
        expect((await store.getMember('team', 'u-eve'))?.role).toBe('owner');
    });

    it('server code may transfer directly and the roster still goes out', async () => {
        const { router, sendToChannelCalls } = makeRouter();
        const store = new MemoryChatMembershipStore();
        const { svc } = makeService(router, { membershipStore: store });
        await closedChannel(svc);
        sendToChannelCalls.length = 0;
        expect(await svc.transferOwnership('team', 'u-eve', 'u-bob', { actorName: 'Admin' })).toEqual({ ok: true });
        expect((await store.getMember('team', 'u-bob'))?.role).toBe('owner');
        expect(frames(sendToChannelCalls, 'membersUpdated')).toHaveLength(1);
    });
});

import { LRUCache } from 'lru-cache';
import { SubscriptionTracker } from './SubscriptionTracker';
import { type ChatStore } from './ChatStore';
import { type ChatReadReceipt, type ChatReadReceiptStore } from './ChatReadReceiptStore';
import { type ChatMember, type ChatMemberView, type ChatMembershipStore } from './ChatMembershipStore';
import type { ChatMessage } from './types';
import { type ResolveSender } from '../server-ws/senderIdentity';
import { type ChatUnreadInbox, type ChatUnreadOpts } from './unread';
import { type ChannelAccessRouter } from '../server-ws/channelAccess';
import { type AuthorityScope } from '../server-ws/authorityScope';
export interface ChatLogger {
    debug(...args: any[]): void;
    info(...args: any[]): void;
    warn(...args: any[]): void;
    error(...args: any[]): void;
}
export interface ChatMessageRouter {
    sendToClient(clientId: string, message: any): void;
    /**
     * Publish to a channel. `opts.publisherClientId` (M3 gap #9) names the
     * AUTHZ subject independently of `excludeClientId` (echo control), so the
     * router enforces CRD publisher restrictions even when the sender is NOT
     * excluded (sender-echo). Optional for back-compat with older routers.
     */
    sendToChannel(channel: string, message: any, excludeClientId?: string | null, opts?: {
        skipCoalesce?: boolean;
        publisherClientId?: string | null;
        /** The send's authority scope, shared with the fan-out's checks. */
        scope?: AuthorityScope;
    }): Promise<void> | void;
    /**
     * Subscribe a client to a channel. Returns `false` when operator-pushed
     * channel config denies the subscribe (the router has already emitted
     * AUTHZ_CHANNEL_DENIED). `void`/`true` ⇒ subscribed. handleJoinChannel
     * (M3 gap #10) honours a `false` return: no joined ack, no local sub.
     */
    subscribeToChannel?(clientId: string, channel: string, opts?: import('../server-ws/channelAccess').ChannelAccessOpts): Promise<boolean | void> | boolean | void;
    unsubscribeFromChannel?(clientId: string, channel: string): Promise<void> | void;
    /** The router's channel authz, asked before every channel read or write. Optional. */
    checkChannel?: ChannelAccessRouter['checkChannel'];
    getClientData?(clientId: string): any;
    /** Optional flag — when explicitly `false`, broadcast warns about Redis. */
    redisAvailable?: boolean;
}
/**
 * What `onDmMessage` / `onChannelMessage` receive. `scope` is the send's
 * authority scope: pass it to `router.isClientSubscribed(…, { scope })` (an
 * unread probe) so those checks share the send's per-channel proof. It stays
 * open until a returned promise settles, then closes; after that it is a
 * pass-through (fresh checks). Absent when the send had no scope.
 */
export interface ChatMessageHookInfo {
    channel: string;
    members: string[];
    message: ChatMessage;
    scope?: AuthorityScope;
}
/**
 * Sender identity as resolved from a connection id. `userId` is the
 * authenticated subject (stable across reconnects); displayName/avatarUrl
 * are presentation hints merged into message metadata where the sender
 * didn't already provide them.
 */
export interface ChatSenderIdentity {
    userId?: string;
    displayName?: string;
    avatarUrl?: string;
}
export type ChatIdentityResolver = (clientId: string) => ChatSenderIdentity | null | undefined;
/** 0.158.0: what `authorizeModeration` is asked about. */
export interface ChatModerationRequest {
    action: 'removeMessage';
    channel: string;
    /** The asking connection. */
    clientId: string;
    /** Its authenticated user id. */
    userId: string;
    /** The stored message it wants taken down. */
    message: ChatMessage;
    reason?: string;
}
/** 0.158.0: the answer of `removeMessageAsModerator` and `transferOwnership`. */
export type ChatModerationResult = {
    ok: true;
    message: ChatMessage;
} | {
    ok: false;
    code: 'bad-request' | 'not-found' | 'store-failed';
};
export type ChatOwnershipTransferResult = {
    ok: true;
} | {
    ok: false;
    code: 'bad-request' | 'not-a-member' | 'forbidden' | 'last-owner' | 'store-failed';
};
/** Longest moderation reason kept; longer ones are cut. */
export declare const MAX_MODERATION_REASON_LENGTH = 500;
export interface ChatServiceOpts {
    messageRouter: ChatMessageRouter;
    logger: ChatLogger;
    metricsCollector?: any;
    /**
     * Persistence backend. Defaults to `InMemoryChatStore` so the lifted
     * module is usable in tests / zero-config consumers. Gateway wires the
     * concrete DynamoDB adapter here.
     */
    chatStore?: ChatStore;
    /**
     * Who is in each channel and from when they may read it. Absent, every
     * channel is open (the pre-membership behaviour). See ChatMembershipStore.
     */
    membershipStore?: ChatMembershipStore;
    /**
     * Where read cursors live. Three states on purpose:
     *
     *   - absent  → `MemoryChatReadReceiptStore`, same zero-config default
     *     `chatStore` takes. Receipts work out of the box and die with the
     *     process. On a multi-node gateway that means the LIVE receipt still
     *     fans out (it goes through the router like any broadcast) but the
     *     replay a client gets when it asks is only this node's — wire a
     *     shared adapter in production.
     *   - a store → durable receipts.
     *   - `null`  → the feature is off: `read` is ignored and `receipts`
     *     answers `{enabled:false, reason:'disabled'}`.
     *
     * Note that a store alone does not switch receipts on for a channel —
     * see `receiptsMaxMembers` and `_receiptsAudience`. Receipts are only
     * kept where the audience is nameable and small.
     */
    readReceiptStore?: ChatReadReceiptStore | null;
    /**
     * Optional authz hook. Returns true if the client is permitted to
     * access the channel; false (after sending its own error message)
     * otherwise. Defaults to permissive — gateway swaps in a wrapper over
     * `enforceChannelPermission` from its authz middleware.
     */
    authz?: (clientId: string, channel: string, service: ChatService) => boolean;
    /**
     * Maps a CONNECTION id to the authenticated sender identity. When it
     * yields a `userId`, every sent message is stamped with
     * `message.userId`, and `displayName` / `avatarUrl` are written into
     * `message.metadata` in place of the frame's copies (see
     * `trustFrameSender`). The router's auth context
     * (`getClientData(clientId).userContext`) fills whatever this leaves
     * out. Neither ⇒ 0.147.0: the send is refused with `CHAT_UNAUTHENTICATED`
     * (before, it went out with the frame's metadata as the sender).
     *
     * Also the identity source for dm-membership enforcement — see
     * `enforceDmMembership`.
     */
    identityResolver?: (clientId: string) => {
        userId?: string;
        displayName?: string;
        avatarUrl?: string;
    } | null | undefined;
    /**
     * Enforce membership on dm channels — any channel with a `dm` or `dmg`
     * segment (`chat:dm:a:b`, `chat:acme:dm:a:b`, `chat:dmg:<hash>`; see
     * src/chat/dmChannels.ts). Every action on one (join, send, history,
     * edit, …) requires the sender's resolved userId to be a member;
     * otherwise it is rejected with a CHAT_DM_FORBIDDEN error frame.
     * FAIL-CLOSED: no resolvable identity ⇒ reject; a hashed `dmg` channel
     * whose members `resolveDmGroupMembers` does not return ⇒ reject; a
     * malformed dm name ⇒ reject. Non-dm channels are never affected.
     *
     * Default true since 0.146.0 (before: true only with an
     * `identityResolver`, and only for `chat:dm:` names). Pass false only
     * when an `authz` hook already gates dm channels.
     */
    enforceDmMembership?: boolean;
    /**
     * 0.146.0: the members of a hashed group dm channel (`…:dmg:<hash>`),
     * whose name cannot reveal them — from the host's conversations index.
     * Without it, or when it returns null, every action on a `dmg` channel is
     * refused.
     */
    resolveDmGroupMembers?: (channel: string) => string[] | null | undefined;
    /**
     * Map the connection's auth context (the gateway `auth` result, read
     * through `messageRouter.getClientData(clientId).userContext`) to the
     * sender. Default: `{ userId, displayName ?? name, avatarUrl ?? picture }`
     * straight off the context. Runs only for a connection whose context has
     * a `userId`; return null to treat it as unidentified.
     */
    resolveSender?: ResolveSender;
    /**
     * @deprecated 0.147.0: ignored. The frame never names the sender: the
     * frame's `metadata.userId` / `displayName` / `avatarUrl` are always
     * dropped and the authenticated identity stamped instead, on send and on
     * edit. (It used to restore the pre-0.98.5 rule, frame metadata wins.)
     */
    trustFrameSender?: boolean;
    /**
     * 0.146.0: the download URL for an attachment id. The server writes
     * `metadata.attachments[].url` from the id with this; a frame's own URL is
     * accepted only when it equals this (or the bare `/api/uploads/<id>`), and
     * anything else refuses the send with `CHAT_BAD_ATTACHMENT`. Default:
     * FileUploadService's URL (`${FILEUPLOAD_PUBLIC_BASE}/api/uploads/<id>`);
     * `attachRealtime`'s `chat()` uses the attached `fileUploads()` service's
     * `uploadUrlFor` when there is one.
     */
    attachmentUrlFor?: (id: string) => string;
    /**
     * Fire-and-forget observer invoked AFTER a successful send on a dm
     * chat channel (both `chat:dm:` and `chat:dmg:` forms). Exceptions
     * are swallowed (logged) — it can never fail or block the send path.
     * `members` is parsed from the channel name; for hashed `chat:dmg:`
     * channels it is `[]` (membership is non-reversible — consumers keep
     * their own index). The gateway uses this seam to maintain a
     * conversations index and fire notifications.
     */
    onDmMessage?: (info: ChatMessageHookInfo) => void | Promise<void>;
    /**
     * Fires after every stored message on a NON-dm channel, with who should
     * hear about it: a closed channel's current members, an open channel's
     * currently subscribed users — the sender excluded either way. The host
     * turns it into unread counts / notifications; dm channels stay on
     * `onDmMessage`. Exceptions never fail the send.
     */
    onChannelMessage?: (info: ChatMessageHookInfo) => void | Promise<void>;
    /**
     * A stored message changed after the fact — edited or deleted by its
     * author. The host keeps its previews (the conversations index) honest
     * with it; nothing here notifies, an edit is not new traffic.
     */
    onMessageChanged?: (info: {
        channel: string;
        kind: 'edited' | 'deleted';
        message: ChatMessage;
    }) => void;
    /**
     * Somebody's read cursor moved forward. Fires after the store write and
     * the broadcast, fire-and-forget like the others — an exception is logged
     * and never fails the read. This is the seam a host uses to keep its own
     * unread state honest (a conversations index, a badge count); the service
     * itself keeps no unread counts.
     */
    onReadReceipt?: (info: {
        channel: string;
        receipt: ChatReadReceipt;
    }) => void;
    /**
     * Fires when an identified user joins a NON-dm channel. The host records
     * it (a "who has ever been here" index) so an OPEN channel — one with no
     * membership rows — still has an audience for `onChannelMessage` when
     * those people are not subscribed at the moment a message lands.
     */
    onChannelJoin?: (info: {
        channel: string;
        userId: string;
    }) => void;
    /**
     * The audience of an OPEN channel beyond whoever is subscribed right
     * now: the host's answer from its join index. Union-ed with the current
     * subscribers, sender excluded. Closed channels never ask — their
     * members are the audience. Errors and a missing hook mean "no extra".
     */
    channelAudience?: (channel: string) => Promise<string[]> | string[];
    /**
     * 0.158.0: may this connection take down someone else's message? The
     * host's decision (a role, a channel owner, an admin list) — the module
     * hard-codes no roles. Absent, the `removeMessage` frame is always
     * refused; server code that has already decided calls
     * `removeMessageAsModerator` instead and never asks. A throw is a no.
     */
    authorizeModeration?: (request: ChatModerationRequest) => boolean | Promise<boolean>;
    /**
     * 0.158.0: refuse a `removeMember` (a removal or a member leaving) and a
     * `transferOwnership` that would leave a closed channel with no active
     * owner, with the `last-owner` error. Off by default, which keeps the
     * old behaviour: the last owner may leave and the channel goes ownerless.
     */
    protectLastOwner?: boolean;
    maxMessagesPerChannel?: number;
    maxMessageLength?: number;
    maxChannelNameLength?: number;
    maxMetadataKeys?: number;
    maxMetadataSize?: number;
    defaultHistoryLimit?: number;
    joinHistoryLimit?: number;
    cacheCleanupIntervalMs?: number;
    /** Largest channel that keeps read receipts. See DEFAULT_RECEIPTS_MAX_MEMBERS. */
    receiptsMaxMembers?: number;
    /**
     * Per-channel cursor mode (0.115). `'members'` (the default, and the only
     * behaviour before 0.115) keeps cursors where the roster is nameable and
     * small: a member-addressed dm or a closed channel. `'readers'` ALSO keeps
     * them on an OPEN channel (no membership rows) whose readers the host
     * decides per request — a page discussion whose audience is "whoever may
     * read the page right now", which no static roster describes. In that mode:
     *
     *   - `read` is admitted by the router's `subscribe` authority (a cursor is
     *     the reader's own state, not content), asked on every frame; a reader
     *     revoked mid-session is refused there, and is asked again after the
     *     store write so a revocation during it broadcasts nothing;
     *   - the `readReceipt` frame names no publisher: the router's per-recipient
     *     `subscribe` re-check at fan-out is what limits it to current readers;
     *   - the listed cursors are filtered through `currentReaders` (when given),
     *     so someone who lost access is not reported as "seen by";
     *   - there is no `too-many-members` cap — there is no roster to count.
     *
     * A channel that HAS membership rows is closed and keeps the members rule
     * whatever this returns. Never consulted for dm channels.
     */
    cursorMode?: (channel: string) => ChatCursorMode;
    /**
     * `'readers'` channels only: which of `userIds` (cursor holders) may read
     * `channel` NOW. Rows for anyone else are left in the store but never
     * listed. Errors and a missing hook list every row.
     */
    currentReaders?: (channel: string, userIds: readonly string[], scope?: AuthorityScope) => Promise<Iterable<string>> | Iterable<string>;
    /**
     * 0.118: the "new messages" notification item per cursor holder. Owned
     * here for every post — a client send and a server-side post
     * (`postSystemMessage`, `noteMessagePosted`) take the same path — and
     * cleared when the holder's read receipt passes it. Needs receipts on the
     * channel (`readReceiptStore`; `cursorMode` for open channels). A holder
     * gets an item only if they read the channel NOW: `currentReaders` (or the
     * member roster) is asked fresh for each recipient just before the item is
     * made. See `ChatUnreadOpts`.
     */
    unread?: ChatUnreadOpts;
}
/** See `ChatServiceOpts.cursorMode`. */
export type ChatCursorMode = 'members' | 'readers';
/** Who a channel's read receipts are kept for, and why not when they are off. */
export type ChatReceiptsAudience = {
    enabled: true;
    mode: 'members';
    members: string[];
} | {
    enabled: true;
    mode: 'readers';
    members: null;
} | {
    enabled: false;
    members: null;
    reason: 'disabled' | 'open-channel' | 'unknown-roster' | 'too-many-members';
};
export declare class ChatService {
    messageRouter: ChatMessageRouter;
    logger: ChatLogger;
    metricsCollector: any;
    chatStore: ChatStore;
    authz: (clientId: string, channel: string, service: ChatService) => boolean;
    identityResolver: ChatIdentityResolver | null;
    resolveSender: ResolveSender | null;
    readonly trustFrameSender: boolean;
    readonly attachmentUrlFor: (id: string) => string;
    membershipStore: ChatMembershipStore | null;
    readReceiptStore: ChatReadReceiptStore | null;
    readonly enforceDmMembership: boolean;
    readonly resolveDmGroupMembers: ((channel: string) => string[] | null | undefined) | null;
    onDmMessage: ((info: ChatMessageHookInfo) => void | Promise<void>) | null;
    onChannelMessage: ((info: ChatMessageHookInfo) => void | Promise<void>) | null;
    onMessageChanged: ((info: {
        channel: string;
        kind: 'edited' | 'deleted';
        message: ChatMessage;
    }) => void) | null;
    onReadReceipt: ((info: {
        channel: string;
        receipt: ChatReadReceipt;
    }) => void) | null;
    onChannelJoin: ((info: {
        channel: string;
        userId: string;
    }) => void) | null;
    channelAudience: ((channel: string) => Promise<string[]> | string[]) | null;
    authorizeModeration: ((request: ChatModerationRequest) => boolean | Promise<boolean>) | null;
    protectLastOwner: boolean;
    cursorMode: ((channel: string) => ChatCursorMode) | null;
    currentReaders: ((channel: string, userIds: readonly string[], scope?: AuthorityScope) => Promise<Iterable<string>> | Iterable<string>) | null;
    unread: ChatUnreadOpts | null;
    clientChannels: SubscriptionTracker;
    channelCaches: Map<string, LRUCache<string, ChatMessage>>;
    readonly maxMessagesPerChannel: number;
    readonly maxMessageLength: number;
    readonly maxChannelNameLength: number;
    readonly maxMetadataKeys: number;
    readonly maxMetadataSize: number;
    readonly defaultHistoryLimit: number;
    readonly joinHistoryLimit: number;
    readonly cacheCleanupIntervalMs: number;
    readonly receiptsMaxMembers: number;
    isDistributed: boolean;
    private readonly _cleanupSweep;
    constructor(opts: ChatServiceOpts);
    handleAction(clientId: string, action: string, data: any): Promise<void>;
    handleJoinChannel(clientId: string, frame: {
        channel: string;
        metadata?: any;
    }, scope?: AuthorityScope): Promise<void>;
    handleLeaveChannel(clientId: string, { channel }: {
        channel: string;
    }): Promise<void>;
    /**
     * Post a message that no connection sent.
     *
     * Something happened in the channel — a document was created in it, a call
     * started — and the thread is where people look for what happened. Every
     * other send path starts from a clientId, because every other message is
     * typed by somebody; this one has no connection behind it, so it takes the
     * store-and-broadcast path directly rather than pretending to be a client.
     *
     * It is persisted like any other message. An event that only live viewers
     * saw is not a record of anything, and the thread would disagree with
     * itself on the next reload.
     *
     * Returns the stored message, or null when the channel or text is missing.
     */
    postSystemMessage(channel: string, message: string, metadata?: Record<string, any>): Promise<ChatMessage | null>;
    /**
     * Change a message the server posted — a call card going from live to
     * ended, a run card getting its result. The text may change and the
     * metadata is MERGED (a key set to `undefined` is dropped), because the
     * caller usually knows the two fields that changed, not the whole record.
     *
     * Persisted first, then everyone on the channel gets `messageUpdated`
     * with the whole record, the same frame an author's edit produces — so a
     * client that already renders edits renders this without knowing the
     * difference, and a reload reads the same state back from the store.
     *
     * No `editedAt`: nobody edited anything, the thing the message describes
     * moved on. Returns the updated record, or null when the message is not
     * on this channel (or the store refused the write).
     */
    updateSystemMessage(channel: string, messageId: string, patch: {
        message?: string;
        metadata?: Record<string, unknown>;
    }): Promise<ChatMessage | null>;
    handleSendMessage(clientId: string, frame: {
        channel: string;
        message: string;
        metadata?: any;
    }, scope?: AuthorityScope): Promise<void>;
    /**
     * Fire-and-forget hook call that keeps the send's authority scope open
     * until a returned promise settles (its unread probes are the tail of the
     * same operation). Exceptions and rejections are logged, never thrown.
     */
    private _runMessageHook;
    /**
     * The stored message behind an edit or a delete: the channel cache
     * first, the store when the cache has turned over. Null when unknown.
     */
    _findMessage(channel: string, messageId: string): Promise<ChatMessage | null>;
    /**
     * The author may change or take back what they said; nobody else may.
     * Resolves the record when the caller is its author, having answered
     * the caller with the right refusal otherwise.
     */
    _ownMessage(clientId: string, channel: string, messageId: unknown, identity: ChatSenderIdentity | null): Promise<ChatMessage | null>;
    /**
     * Persists the patch before touching the cache, and throws on failure
     * instead of logging and continuing. Same discipline as
     * `handleSendMessage`'s persist-before-anything-else: an edit or delete
     * that never reached the store must not be believed by the local cache
     * either, or a client that asks for history right after would see a
     * change nobody else's store agrees happened.
     */
    _applyMessagePatch(channel: string, existing: ChatMessage, patch: {
        message?: string;
        metadata?: Record<string, unknown>;
        editedAt?: string;
        deletedAt?: string;
    }): Promise<ChatMessage>;
    /**
     * `{action:'edit', channel, messageId, message, metadata?}` — the author
     * changes the text (and may merge metadata: mentions, html); everyone on
     * the channel gets `messageUpdated` with the whole updated record.
     */
    handleEditMessage(clientId: string, frame: {
        channel: string;
        messageId?: unknown;
        message?: unknown;
        metadata?: unknown;
    }): Promise<void>;
    /**
     * `{action:'delete', channel, messageId}` — a soft delete: the record
     * keeps its id, author and time; the text goes, the metadata becomes
     * {deleted:true}. Everyone on the channel gets `messageDeleted`.
     */
    handleDeleteMessage(clientId: string, frame: {
        channel: string;
        messageId?: unknown;
    }): Promise<void>;
    /**
     * 0.158.0: take down someone else's message, from server code that has
     * already decided it may (the host's moderator check, an admin route).
     * Marks it deleted exactly as the author's own delete does — text blanked,
     * metadata replaced so its attachments go — and keeps
     * `metadata.moderation = {removedBy, removedAt, reason?}`. Persisted
     * first; then everyone on the channel gets `messageDeleted` (carrying the
     * same `moderation`), and `onMessageChanged` fires with kind `deleted`.
     *
     * A message already deleted is answered as it stands (the frame goes out
     * again, nothing is re-stamped). Never asks `authorizeModeration`.
     */
    removeMessageAsModerator(channel: string, messageId: string, opts: {
        removedBy: string;
        reason?: string;
    }): Promise<ChatModerationResult>;
    /**
     * `{action:'removeMessage', channel, messageId, reason?}` (0.158.0) — a
     * moderator takes down someone else's message. Refused unless the host's
     * `authorizeModeration` says yes for this connection and this message.
     */
    handleRemoveMessage(clientId: string, frame: {
        channel: string;
        messageId?: unknown;
        reason?: unknown;
    }): Promise<void>;
    _noteMessageChanged(channel: string, kind: 'edited' | 'deleted', message: ChatMessage): void;
    /** A chat frame to every subscriber of `channel`, the sender included, the way `broadcastMessage` sends. */
    _broadcastFrame(channel: string, frame: Record<string, unknown>, publisherClientId?: string): Promise<void>;
    handleGetHistory(clientId: string, frame: {
        channel: string;
        limit?: number;
    }): Promise<void>;
    getChannelCache(channelId: string): LRUCache<string, ChatMessage>;
    /**
     * A message the SERVER produced (a REST-originated thread post, a system
     * card): cached in the channel history, optionally persisted, then
     * broadcast through the router, so the router's plugins (`onMessage`,
     * `clientId: 'server'`, no `userId`) and every live subscriber see it the
     * way they see a socket send. `persist: true` also writes it to the
     * ChatStore; leave it off when the host already stored the row.
     */
    appendServerMessage(channel: string, message: ChatMessage, opts?: {
        persist?: boolean;
    }): Promise<ChatMessage>;
    addToChannelHistory(channel: string, messageData: ChatMessage): void;
    getChannelHistory(channel: string, limit?: number): Promise<ChatMessage[]>;
    sendChannelHistory(clientId: string, channel: string, userId?: string, scope?: AuthorityScope, frame?: unknown): Promise<void>;
    /** Refilter an already fetched tail when a leave/rejoin tightened its floor. */
    private historyForDelivery;
    /** Sensitive direct replies must not use a decision from before a store read. */
    private mayDeliverRead;
    /**
     * Who should hear about a message on a non-dm channel, sender excluded:
     * a closed channel's active members; an open channel's currently
     * subscribed users (the only ones this node can name — an open channel
     * keeps no roster).
     */
    _channelMessageRecipients(channel: string, senderUserId: string | undefined, scope?: AuthorityScope): Promise<string[]>;
    /** Every row for the channel; [] when there is no store or the channel is open. */
    _membershipRows(channel: string, scope?: AuthorityScope): Promise<ChatMember[]>;
    /**
     * The channel's members as the wire reports them. A dm channel's members
     * are in its name; a channel with no rows is open (everyone may read).
     */
    describeMembers(channel: string): Promise<{
        open: boolean;
        members: ChatMemberView[];
    }>;
    /**
     * Channel membership gate. True when the channel is open (no rows), is a
     * dm channel (the dm gate owns those), or the sender is an active member.
     * FAIL-CLOSED on a closed channel: no resolvable userId ⇒ refused.
     */
    _checkMembership(clientId: string, channel: string, identity: ChatSenderIdentity | null, scope?: AuthorityScope): Promise<boolean>;
    /**
     * History for a PERSON: what the channel holds, from their `historyFrom`
     * on. A closed channel shows a non-member nothing; an open channel and a
     * dm channel show everything (the dm gate has already run).
     */
    getChannelHistoryFor(userId: string | undefined, channel: string, limit?: number, scope?: AuthorityScope): Promise<ChatMessage[]>;
    private filterMemberHistory;
    /** `{action:'members', channel}` → who is in it, to the sender. */
    handleMembers(clientId: string, frame: {
        channel: string;
    }): Promise<void>;
    /**
     * `{action:'addMembers', channel, userIds, history:{mode,days?}, names?}`.
     * The requester must be a member, or the channel open — in which case
     * they become its owner and the channel closes. Each added person gets a
     * history floor from the choice; re-adding a removed person restores
     * them with the new floor. The thread is told, and every subscriber gets
     * the new roster.
     */
    handleAddMembers(clientId: string, { channel, userIds, history, names }: {
        channel: string;
        userIds?: unknown;
        history?: unknown;
        names?: unknown;
    }): Promise<void>;
    /** `{action:'removeMember', channel, userId}` — an owner may remove anyone; anyone may remove themselves. */
    handleRemoveMember(clientId: string, { channel, userId, name }: {
        channel: string;
        userId?: unknown;
        name?: unknown;
    }): Promise<void>;
    /**
     * `{action:'transferOwnership', channel, userId, keepOwnership?, name?}`
     * (0.158.0) — an active owner makes another active member an owner and,
     * unless `keepOwnership` is true, becomes a plain member. The thread gets
     * a stored membership line (`event: 'ownershipTransferred'`) and everyone
     * gets the new roster.
     */
    handleTransferOwnership(clientId: string, frame: {
        channel: string;
        userId?: unknown;
        keepOwnership?: unknown;
        name?: unknown;
    }): Promise<void>;
    /**
     * 0.158.0: make `toUserId` an owner of `channel` on `fromUserId`'s
     * authority. `fromUserId` must be an active owner and `toUserId` an active
     * member; `fromUserId` becomes a plain member unless `keepOwnership`.
     * Server code may call it directly (the host has decided who acts); the
     * `transferOwnership` frame calls it with the connection's own user id.
     * Recorded as a stored membership line and a roster broadcast.
     */
    transferOwnership(channel: string, fromUserId: string, toUserId: string, opts?: {
        keepOwnership?: boolean;
        name?: string;
        actorName?: string;
        clientId?: string;
    }): Promise<ChatOwnershipTransferResult>;
    /**
     * Unsubscribe every live connection of `userId` from `channel` and tell
     * each one `{type:'chat', action:'removed', channel, byUserId}` so the
     * client can say "You were removed from #x" and drop the thread. Runs on
     * this node's subscriptions; a multi-node deployment relies on the
     * membership row for the other nodes' next join/send (fail closed).
     */
    _evictFromChannel(channel: string, userId: string, byUserId: string): Promise<void>;
    /**
     * A membership change, as a stored message from the person who made it.
     * Not gated on a join: the owner adding people from a picker may not be
     * subscribed to the channel at that moment.
     */
    _postMembershipMessage(channel: string, clientId: string, identity: ChatSenderIdentity | null, text: string, metadata: Record<string, unknown>): Promise<ChatMessage>;
    /** The roster, to everyone in the channel and to the requester whether or not they are subscribed. */
    _broadcastMembers(channel: string, requesterClientId: string): Promise<void>;
    /**
     * May this channel keep read receipts, and who is the audience if so?
     *
     * Receipts are kept only where the roster is NAMEABLE and SMALL:
     *
     *   - a member-addressed dm (`chat:dm:a:b`) — two people, both in the
     *     channel id;
     *   - a closed channel with at most `receiptsMaxMembers` active members.
     *
     * Everything else is off, and each `off` says why so a client can
     * explain itself rather than silently rendering nothing:
     *
     *   - `disabled` — no store wired.
     *   - `open-channel` — a channel with no membership rows has no roster
     *     at all. "Seen by 3" against an unknown denominator means nothing,
     *     the audience is unbounded, and this is exactly the Teams line:
     *     receipts in chats, none in a channel anyone can walk into. The
     *     way to turn them on is to add members, which closes the channel.
     *   - `unknown-roster` — a hashed group dm (`chat:dmg:`). It IS a small
     *     private chat, but its members are not recoverable from the name,
     *     so the size cap cannot be enforced here. Erring towards not
     *     telling people who looked.
     *   - `too-many-members` — over the cap. Existing rows are left alone
     *     rather than deleted (nothing is served while the channel is over
     *     the line, and removing someone puts it honestly back).
     */
    _receiptsAudience(channel: string): Promise<ChatReceiptsAudience>;
    /** Does the host name `channel` a readers-mode channel? Never a dm; a throwing hook is `members`. */
    _readersModeName(channel: string): boolean;
    /**
     * The channel's cursors, newest reader first, filtered to people who are
     * still in the channel. The filter is belt-and-braces over
     * `_forgetReceipt` — a row written before a crash, or by another node
     * mid-removal, never outlives the membership it describes on the wire.
     */
    listReadReceipts(channel: string, scope?: AuthorityScope): Promise<ChatReadReceipt[]>;
    /**
     * `{action:'read', channel, messageId?, at?}` — "I have read up to here."
     *
     * The cursor the server stores is resolved in this order: the timestamp
     * of `messageId` when it names a message we can still find, else `at`
     * when it is a valid ISO time, else now. It is clamped to now (a client
     * cannot claim to have read the future) and the store refuses to move it
     * backwards, so a scroll upwards, a slow duplicate frame or a second tab
     * on an older view cannot un-read the channel. A cursor that does not
     * move broadcasts nothing — which is what keeps a chatty client from
     * turning a quiet channel into a fan-out storm.
     *
     * The membership gates run first and answer for themselves, so a
     * non-member gets `not-a-member` rather than a silent no-op. Unlike
     * `typing`, this does NOT require a prior `join` on the connection: the
     * gate that matters is membership, and a receipts hook mounted beside
     * the transcript may send its first `read` before the transcript's join
     * ack has come back.
     */
    handleReadReceipt(clientId: string, requestFrame: {
        channel: string;
        messageId?: unknown;
        at?: unknown;
    }): Promise<void>;
    /**
     * `{action:'receipts', channel}` → the channel's cursors, to the sender.
     * Always answers, including when receipts are off here — `enabled:false`
     * with a reason is what lets a client stop sending `read` and say why
     * instead of showing an empty list that looks like "nobody has read it".
     */
    handleReceipts(clientId: string, requestFrame: {
        channel: string;
    }): Promise<void>;
    /** The full-state receipts frame — the reply to `receipts` and the broadcast after a roster change. */
    _receiptsFrame(channel: string): Promise<Record<string, unknown>>;
    /**
     * The roster changed, so the receipts a client holds may be wrong in two
     * ways at once — a person is gone, and the channel may have crossed the
     * size line in either direction. Full state to everyone, like
     * `_broadcastMembers` beside it, rather than an incremental frame per
     * difference.
     */
    _broadcastReceipts(channel: string, requesterClientId: string): Promise<void>;
    /** Someone left or was removed: their cursor goes with them. Never fails the removal. */
    _forgetReceipt(channel: string, userId: string): Promise<void>;
    _persistMessage(messageData: ChatMessage): Promise<void>;
    _loadHistoryFromStore(channel: string, limit: number): Promise<ChatMessage[]>;
    /**
     * "Someone is typing" — relayed to the channel, never stored. Excluded
     * from the sender (their own composer knows), carried with the identity
     * the resolver gives the connection so the others can name them. A
     * connection that has not joined the channel is not in it, and may not
     * announce itself there.
     *
     * 0.108: typing is held to the same authority as a send. The dm and
     * channel membership gates run (a member removed while still subscribed
     * cannot announce themselves), and the fan-out names the typist as
     * publisher so the router rechecks `publish` at delivery — all within
     * the action's one authority scope, so it costs no extra proof.
     */
    handleTyping(clientId: string, frame: {
        channel: string;
        typing?: unknown;
    }, scope?: AuthorityScope): Promise<void>;
    broadcastMessage(channel: string, messageData: ChatMessage, publisherClientId?: string, scope?: AuthorityScope): Promise<void>;
    /**
     * 0.118 (`unread`): create the "new messages" item for each cursor holder
     * of `channel` that this message is new to. Called for every post by
     * `broadcastMessage`; a host that writes a message straight into the store
     * (a server-side post that does not broadcast) calls it itself. Holders
     * skipped: the sender, anyone `unread.live` names, anyone who is not a
     * reader of the channel at the moment their item would be made (asked
     * fresh, per recipient). One item per stretch since the cursor (`itemId`);
     * an existing item with that id is left alone. Resolves to the users given
     * an item; never throws.
     */
    noteMessagePosted(channel: string, message: ChatMessage, opts?: {
        sender?: string;
        senderName?: string;
        scope?: AuthorityScope;
    }): Promise<string[]>;
    /** The cursor moved: this holder's unread items for `channel` at or before `readAt` are read. */
    _clearUnread(channel: string, userId: string, readAt: string): Promise<string[]>;
    /** `unread.channels` (0.120.1): does this channel keep unread items? Default yes; a throw is no. */
    _unreadOptedIn(channel: string): boolean;
    _unreadInbox(): ChatUnreadInbox | null;
    /** Does `userId` read `channel` right now? Asked of the host every time; fails closed. */
    _readsNow(channel: string, userId: string, scope?: AuthorityScope): Promise<boolean>;
    /**
     * Resolve the sender identity for a connection, or null. A throwing
     * resolver is logged and treated as "no identity" — which the dm gate
     * below turns into a fail-closed rejection.
     */
    _resolveIdentity(clientId: string, frame?: unknown): ChatSenderIdentity | null;
    /**
     * DM membership gate. Returns true when the operation may proceed.
     * Only member-addressed dm channels (`chat:dm:` with parseable member
     * list) are enforced; hashed `chat:dmg:` and non-dm channels always
     * pass. FAIL-CLOSED: on an enforced channel, a sender with no
     * resolvable userId is rejected.
     */
    /**
     * `metadata.attachments` as issued upload ids with server-written URLs
     * (see ./attachments.ts). Returns the metadata to use, or null after
     * telling the client why the frame was refused.
     */
    _checkAttachments(clientId: string, channel: string, metadata: any): any | null;
    _checkDmMembership(clientId: string, channel: string, identity: ChatSenderIdentity | null): boolean;
    generateMessageId(): string;
    sendToClient(clientId: string, message: any): void;
    sendError(clientId: string, message: string, errorCode?: string, channel?: string, extra?: Record<string, any>): void;
    onClientConnect(clientId: string): Promise<void>;
    onClientDisconnect(clientId: string): Promise<void>;
    shutdown(): Promise<void>;
    getStats(): {
        connectedClients: number;
        activeChannels: number;
        totalMessages: number;
        isDistributed: boolean;
    };
}
export default ChatService;
//# sourceMappingURL=ChatService.d.ts.map
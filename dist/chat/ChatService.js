"use strict";
// realtime-modules/src/chat/ChatService.ts
//
// Chat service — lifted from gateway's src/realtime-fanout/chat-service.ts
// on a conservative basis (Wave 2 / Cut 2).
//
// Logic changes vs. the gateway original are isolated to the
// constructor wiring — handler bodies, validation thresholds, and wire
// envelopes are preserved verbatim:
//
//   - The `(messageRouter, logger, metricsCollector, dynamoClient)`
//     positional ctor is replaced with a single options-bag ctor that
//     takes a `ChatStore` (defaults to InMemoryChatStore) instead of a
//     `dynamoClient`. Gateway-specific DDB wiring is gone — the
//     concrete `DynamoChatStore` adapter stays in gateway.
//
//   - `enforceChannelPermission` (gateway authz middleware) becomes an
//     optional `authz` hook on the options bag, matching the convention
//     established by CRDT Cut 1. Defaults to permissive pass-through so
//     the lifted module is usable in tests / zero-config consumers.
//
//   - `ErrorCodes` / `createErrorResponse` from gateway/utils are
//     inlined as minimal constants so the lifted module has no
//     gateway-source imports.
//
//   - The ownership-cleanup-coordinator wiring (`_registerOwnershipHandlers`,
//     `_cleanupRoom`, and the `require('../services/ownership-cleanup-coordinator')`
//     side-effect import) is LEFT IN GATEWAY. It depends on the gateway's
//     Raft-eviction lifecycle and would re-introduce a gateway import here.
//
//   - Validation constants (CHAT_*, MAX_METADATA_*, MAX_CHANNEL_NAME_LENGTH)
//     are inlined with the same values gateway/src/config/constants.ts
//     ships today. Consumers can override via the options bag.
//
// Everything else — handleAction dispatch, channel-cache LRU,
// subscription tracking, DDB fallback on history reads, periodic
// channel-cache sweep, shutdown — is preserved verbatim.
//
// WIRE SURFACE (inbound action → outbound frames):
//   join | leave | send | history | typing | members | addMembers |
//   removeMember | edit | delete | read | receipts
// Read receipts are the last two; see the "Read receipts" section below for
// the model (a per-member cursor, not a row per message) and the rules on
// which channels keep them.
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatService = exports.MAX_MODERATION_REASON_LENGTH = void 0;
const lru_cache_1 = require("lru-cache");
const distributed_core_1 = require("distributed-core");
const SubscriptionTracker_1 = require("./SubscriptionTracker");
const ChatStore_1 = require("./ChatStore");
const ChatReadReceiptStore_1 = require("./ChatReadReceiptStore");
const dmChannels_1 = require("./dmChannels");
const attachments_1 = require("./attachments");
const ChatMembershipStore_1 = require("./ChatMembershipStore");
const senderIdentity_1 = require("../server-ws/senderIdentity");
const unread_1 = require("./unread");
const channelAccess_1 = require("../server-ws/channelAccess");
const authorityScope_1 = require("../server-ws/authorityScope");
// ---- Inlined config (gateway/config/constants.ts replacements) ------------
const DEFAULT_MAX_METADATA_KEYS = 20;
const DEFAULT_MAX_METADATA_SIZE = 4096;
const DEFAULT_MAX_MESSAGES_PER_CHANNEL = 100;
const DEFAULT_CACHE_CLEANUP_INTERVAL_MS = 300_000;
const DEFAULT_HISTORY_LIMIT = 50;
const DEFAULT_JOIN_HISTORY_LIMIT = 20;
const DEFAULT_MAX_MESSAGE_LENGTH = 1000;
// 0.119: 256 (was 50). Tenant- and team-prefixed names (`<tenant>:ch:<40-char slug>:General`) exceed 50.
const DEFAULT_MAX_CHANNEL_NAME_LENGTH = 256;
/**
 * Above this many people in a channel, read receipts are off.
 *
 * Teams draws the same line: receipts in chats, nothing in a channel with a
 * department in it. Two reasons, and the second is the one that matters.
 * The cheap one is volume — every person reading is a write and a broadcast,
 * so a 500-person channel turns one message into 500 fan-outs of no interest
 * to anyone. The real one is that a receipt tells people when you looked. In
 * a chat with three colleagues that is a courtesy; in a channel of two
 * hundred it is a log of your attention published to two hundred people who
 * did not ask for it and whom you cannot see. 20 is Teams' number and a
 * defensible one: it is about where a chat stops being a conversation.
 */
const DEFAULT_RECEIPTS_MAX_MEMBERS = 20;
// ---- Inlined error helpers (gateway/utils/error-codes.ts replacement) -----
const ErrorCodes = {
    SERVICE_INTERNAL_ERROR: 'SERVICE_INTERNAL_ERROR',
    /** Sender is not (or cannot be proven to be) a member of a dm channel. */
    CHAT_DM_FORBIDDEN: 'CHAT_DM_FORBIDDEN',
    /** The channel has members and the sender is not one of them (or was removed). */
    CHAT_NOT_A_MEMBER: 'not-a-member',
    /** A member may not do this — removing someone else without being an owner, say. */
    CHAT_FORBIDDEN: 'forbidden',
    /** The membership request itself was malformed. */
    CHAT_BAD_REQUEST: 'bad-request',
    /** Edit/delete: no such message on that channel. */
    CHAT_NOT_FOUND: 'not-found',
    /** Edit: the message was already deleted. */
    CHAT_GONE: 'gone',
    /**
     * Send: the message was validated and authorized but the store write
     * failed, so it was never acked `sent` and never broadcast. The client
     * should treat it like any other failed send (offer retry), not like a
     * delivered message that silently vanished.
     */
    CHAT_STORE_FAILED: 'store-failed',
    /**
     * Send/edit (0.146.0): `metadata.attachments` is not a list of issued
     * upload ids — most often an attachment carrying a URL the server did not
     * issue. Nothing is stored or broadcast.
     */
    CHAT_BAD_ATTACHMENT: 'CHAT_BAD_ATTACHMENT',
    /**
     * Send (0.147.0): the connection has no authenticated sender (no auth
     * context with a userId, no `identityResolver` userId). The frame's own
     * sender fields are never used instead, so nothing is stored or broadcast.
     */
    CHAT_UNAUTHENTICATED: 'CHAT_UNAUTHENTICATED',
    /**
     * removeMember / transferOwnership (0.158.0): with `protectLastOwner`
     * on, the change would leave a closed channel with no active owner.
     */
    CHAT_LAST_OWNER: 'last-owner',
};
function createErrorResponse(code, message, context = {}) {
    return { error: { code, message, ...context } };
}
/**
 * What each chat action asks of the router's channel authz. Reads that hand
 * channel state back are `subscribe`; anything that stores or fans out is
 * `publish`. `join` (asked through subscribeToChannel) and `leave` are absent.
 */
const CHAT_ACTION_ACCESS = {
    history: 'subscribe',
    members: 'subscribe',
    receipts: 'subscribe',
    send: 'publish',
    edit: 'publish',
    delete: 'publish',
    typing: 'publish',
    read: 'publish',
    addMembers: 'publish',
    removeMember: 'publish',
    transferOwnership: 'publish',
    // A moderator need not be able to post in the channel, only to read it;
    // the host's `authorizeModeration` is the real gate (0.158.0).
    removeMessage: 'subscribe',
};
/** Longest moderation reason kept; longer ones are cut. */
exports.MAX_MODERATION_REASON_LENGTH = 500;
// ---- Helpers --------------------------------------------------------------
function validateMetadata(metadata, logger, maxKeys, maxSize) {
    if (!metadata || typeof metadata !== 'object')
        return {};
    // Limit number of keys
    const keys = Object.keys(metadata);
    if (keys.length > maxKeys) {
        logger.warn(`Metadata exceeds key limit: ${keys.length}/${maxKeys}`);
        const truncated = {};
        for (let i = 0; i < maxKeys; i++) {
            truncated[keys[i]] = metadata[keys[i]];
        }
        metadata = truncated;
    }
    // Limit total serialized size.
    const serialized = JSON.stringify(metadata);
    if (serialized.length <= maxSize)
        return metadata;
    // Over budget. Shed the LARGEST keys until what remains fits, rather than
    // discarding the envelope.
    //
    // This used to return `{ _truncated: true, displayName }` — everything
    // else went in the bin. Attachments ride in `metadata.attachments`, and
    // each image attachment carries a base64 `preview` measured at
    // 1124-1376 characters, so three screenshots clear the 4096 default on
    // their own. The sender's text posted, their files ceased to exist, and
    // the @mentions and the reply they were answering went with them. The
    // send reported success, so nothing anywhere said a word.
    //
    // Size order is what makes this worth doing: the keys that blow the
    // budget are big, and the ones that carry the envelope — mentions,
    // replyTo, displayName — are tiny. Dropping the biggest first almost
    // always costs exactly the attachment payload and keeps the rest.
    //
    // `_droppedKeys` is the other half. A client that knows attachments were
    // dropped can say so; a client handed a bare `_truncated` can only
    // pretend the message was always plain text.
    const bySize = Object.keys(metadata)
        .map((key) => ({ key, size: JSON.stringify(metadata[key] ?? null).length }))
        .sort((a, b) => b.size - a.size);
    const kept = { ...metadata };
    const droppedKeys = [];
    for (const { key } of bySize) {
        // Identity survives: it is what names the sender in the transcript,
        // and it is never the reason the budget blew.
        if (key === 'displayName')
            continue;
        delete kept[key];
        droppedKeys.push(key);
        const candidate = { ...kept, _truncated: true, _droppedKeys: droppedKeys };
        if (JSON.stringify(candidate).length <= maxSize) {
            logger.warn(`Metadata exceeds size limit: ${serialized.length}/${maxSize} — dropped ${droppedKeys.join(', ')}`);
            return candidate;
        }
    }
    // Irreducible: a single oversized displayName. Cap it rather than return
    // something that still does not fit.
    logger.warn(`Metadata exceeds size limit: ${serialized.length}/${maxSize} — irreducible`);
    return {
        _truncated: true,
        _droppedKeys: droppedKeys,
        displayName: String(metadata.displayName || 'unknown').slice(0, 128),
    };
}
// ---- ChatService ----------------------------------------------------------
class ChatService {
    messageRouter;
    logger;
    metricsCollector;
    chatStore;
    authz;
    identityResolver;
    resolveSender;
    trustFrameSender;
    attachmentUrlFor;
    membershipStore;
    readReceiptStore;
    enforceDmMembership;
    resolveDmGroupMembers;
    onDmMessage;
    onChannelMessage;
    onMessageChanged;
    onReadReceipt;
    onChannelJoin;
    channelAudience;
    authorizeModeration;
    protectLastOwner;
    cursorMode;
    currentReaders;
    unread;
    clientChannels;
    channelCaches;
    maxMessagesPerChannel;
    maxMessageLength;
    maxChannelNameLength;
    maxMetadataKeys;
    maxMetadataSize;
    defaultHistoryLimit;
    joinHistoryLimit;
    cacheCleanupIntervalMs;
    receiptsMaxMembers;
    isDistributed;
    _cleanupSweep;
    constructor(opts) {
        if (!opts || !opts.messageRouter) {
            throw new Error('ChatService: messageRouter is required');
        }
        if (!opts.logger) {
            throw new Error('ChatService: logger is required');
        }
        this.messageRouter = opts.messageRouter;
        this.logger = opts.logger;
        this.metricsCollector = opts.metricsCollector ?? null;
        this.chatStore = opts.chatStore ?? new ChatStore_1.InMemoryChatStore();
        this.membershipStore = opts.membershipStore ?? null;
        // `undefined` ⇒ zero-config in-memory (as chatStore does); an
        // explicit `null` ⇒ receipts off.
        this.readReceiptStore = opts.readReceiptStore === undefined
            ? new ChatReadReceiptStore_1.MemoryChatReadReceiptStore()
            : opts.readReceiptStore;
        this.authz = opts.authz ?? (() => true);
        this.identityResolver = opts.identityResolver ?? null;
        this.resolveSender = opts.resolveSender ?? null;
        // 0.147.0: kept for API stability only; the frame never names the sender.
        this.trustFrameSender = false;
        this.attachmentUrlFor = opts.attachmentUrlFor ?? attachments_1.defaultAttachmentUrlFor;
        // DM enforcement is ON unless switched off explicitly (0.146.0).
        this.enforceDmMembership = opts.enforceDmMembership ?? true;
        this.resolveDmGroupMembers = opts.resolveDmGroupMembers ?? null;
        this.onDmMessage = opts.onDmMessage ?? null;
        this.onChannelMessage = opts.onChannelMessage ?? null;
        this.onMessageChanged = opts.onMessageChanged ?? null;
        this.onReadReceipt = opts.onReadReceipt ?? null;
        this.onChannelJoin = opts.onChannelJoin ?? null;
        this.channelAudience = opts.channelAudience ?? null;
        this.authorizeModeration = opts.authorizeModeration ?? null;
        this.protectLastOwner = opts.protectLastOwner === true;
        this.maxMessagesPerChannel = opts.maxMessagesPerChannel ?? DEFAULT_MAX_MESSAGES_PER_CHANNEL;
        this.maxMessageLength = opts.maxMessageLength ?? DEFAULT_MAX_MESSAGE_LENGTH;
        this.maxChannelNameLength = opts.maxChannelNameLength ?? DEFAULT_MAX_CHANNEL_NAME_LENGTH;
        this.maxMetadataKeys = opts.maxMetadataKeys ?? DEFAULT_MAX_METADATA_KEYS;
        this.maxMetadataSize = opts.maxMetadataSize ?? DEFAULT_MAX_METADATA_SIZE;
        this.defaultHistoryLimit = opts.defaultHistoryLimit ?? DEFAULT_HISTORY_LIMIT;
        this.joinHistoryLimit = opts.joinHistoryLimit ?? DEFAULT_JOIN_HISTORY_LIMIT;
        this.cacheCleanupIntervalMs = opts.cacheCleanupIntervalMs ?? DEFAULT_CACHE_CLEANUP_INTERVAL_MS;
        this.receiptsMaxMembers = opts.receiptsMaxMembers ?? DEFAULT_RECEIPTS_MAX_MEMBERS;
        this.cursorMode = opts.cursorMode ?? null;
        this.currentReaders = opts.currentReaders ?? null;
        this.unread = opts.unread ?? null;
        // Local state management
        this.clientChannels = new SubscriptionTracker_1.SubscriptionTracker();
        this.channelCaches = new Map();
        // Configuration — distributed iff the router exposes the
        // subscribe/unsubscribe helpers (gateway always does).
        this.isDistributed = typeof this.messageRouter.subscribeToChannel === 'function';
        this._cleanupSweep = new distributed_core_1.PeriodicSweep({
            intervalMs: this.cacheCleanupIntervalMs,
            fn: () => {
                for (const [channelId, cache] of this.channelCaches.entries()) {
                    if (cache.size === 0) {
                        this.channelCaches.delete(channelId);
                    }
                }
            },
            onError: (err) => this.logger.error('Chat cache cleanup error', err),
        });
        this._cleanupSweep.start();
    }
    async handleAction(clientId, action, data) {
        const startTime = Date.now();
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        // One authority scope per inbound action: the router pre-check, the
        // membership gate, the post-persist publish rechecks, the fan-out and
        // the unread probes of one send all name the same operation.
        const scope = (0, authorityScope_1.createAuthorityScope)(`chat.${action}`);
        try {
            // The router's channel authz, for every action that reads or
            // writes a named channel. `join` asks through subscribeToChannel;
            // `leave` needs no permission. A refusal has told the client.
            const channel = data?.channel;
            let kind = Object.prototype.hasOwnProperty.call(CHAT_ACTION_ACCESS, action) ? CHAT_ACTION_ACCESS[action] : undefined;
            // A readers-mode cursor is the reader's own state: `read` asks the
            // read authority, not the content-publish one (cursorMode, 0.115).
            if (action === 'read' && typeof channel === 'string' && this._readersModeName(channel))
                kind = 'subscribe';
            if (kind && typeof channel === 'string' && channel.length > 0
                && !(await (0, channelAccess_1.routerPermits)(this.messageRouter, kind, clientId, channel, { service: 'chat', clientChannel: channel, scope }))) {
                return;
            }
            if (this.messageRouter.getClientData && this.messageRouter.getClientData(clientId)?.userContext !== context)
                return;
            switch (action) {
                case 'join':
                    await this.handleJoinChannel(clientId, data, scope);
                    return;
                case 'leave':
                    await this.handleLeaveChannel(clientId, data);
                    return;
                case 'send':
                    await this.handleSendMessage(clientId, data, scope);
                    return;
                case 'history':
                    await this.handleGetHistory(clientId, data);
                    return;
                case 'typing':
                    await this.handleTyping(clientId, data, scope);
                    return;
                case 'members':
                    await this.handleMembers(clientId, data);
                    return;
                case 'addMembers':
                    await this.handleAddMembers(clientId, data);
                    return;
                case 'removeMember':
                    await this.handleRemoveMember(clientId, data);
                    return;
                case 'edit':
                    await this.handleEditMessage(clientId, data);
                    return;
                case 'delete':
                    await this.handleDeleteMessage(clientId, data);
                    return;
                case 'removeMessage':
                    await this.handleRemoveMessage(clientId, data);
                    return;
                case 'transferOwnership':
                    await this.handleTransferOwnership(clientId, data);
                    return;
                case 'read':
                    await this.handleReadReceipt(clientId, data);
                    return;
                case 'receipts':
                    await this.handleReceipts(clientId, data);
                    return;
                default:
                    this.sendError(clientId, `Unknown chat action: ${action}`);
            }
        }
        catch (error) {
            this.logger.error(`Error handling chat action ${action} for client ${clientId}:`, error);
            this.sendError(clientId, 'Internal server error');
        }
        finally {
            scope.close();
            const duration = Date.now() - startTime;
            this.logger.info(`[chat] ${action}`, { clientId, channel: data?.channel, duration });
            if (duration > 500) {
                this.logger.warn(`Slow message handler: chat/${action} took ${duration}ms`, { clientId });
            }
        }
    }
    async handleJoinChannel(clientId, frame, scope) {
        const { channel, metadata: _metadata = {} } = frame;
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        if (!channel) {
            this.sendError(clientId, 'Channel name is required');
            return;
        }
        if (typeof channel !== 'string' || channel.length === 0 || channel.length > this.maxChannelNameLength) {
            this.sendError(clientId, `Channel name must be a string between 1 and ${this.maxChannelNameLength} characters`);
            return;
        }
        try {
            if (!this.authz(clientId, channel, this)) {
                return;
            }
            // DM membership gate (v0.23.0) — fail-closed on member-addressed
            // dm channels. Runs before the router subscribe so a forbidden
            // client never acquires a distributed subscription.
            const joinIdentity = this._resolveIdentity(clientId, frame);
            if (!this._checkDmMembership(clientId, channel, joinIdentity)) {
                return;
            }
            // Channel membership gate: a closed channel admits only its
            // active members. Runs before the router subscribe, like the dm
            // gate, so a refused client never holds a subscription.
            if (!(await this._checkMembership(clientId, channel, joinIdentity, scope))) {
                return;
            }
            // M3 gap #10: respect the router's subscribe authz decision.
            // subscribeToChannel returns `false` when operator-pushed channel
            // config (RealtimeChannel/ChatRoom CRD) denies the subscribe — it
            // has ALREADY emitted AUTHZ_CHANNEL_DENIED to the client. Previously
            // we ignored that return, registered a local subscription anyway,
            // and acked `{type:'chat',action:'joined'}` — telling the client it
            // had joined a channel the gateway refused. On denial: register no
            // local subscription, send no joined ack, skip history.
            if (this.isDistributed && this.messageRouter.subscribeToChannel) {
                const subscribed = await this.messageRouter.subscribeToChannel(clientId, channel, { service: 'chat', clientChannel: channel, ...(scope ? { scope } : {}) });
                if (subscribed === false) {
                    this.logger.info(`Client ${clientId} subscribe to chat channel ${channel} denied by router authz`);
                    return;
                }
            }
            this.clientChannels.addSubscription(clientId, channel);
            // The join index: an open channel's audience is everyone who has
            // ever joined it, not just whoever is here now. dm channels have
            // their audience in their name. The hook never fails the join.
            if (this.onChannelJoin && joinIdentity?.userId && !(0, dmChannels_1.isDmChatChannel)(channel)) {
                try {
                    this.onChannelJoin({ channel, userId: joinIdentity.userId });
                }
                catch (hookErr) {
                    this.logger.error('onChannelJoin hook threw (ignored):', hookErr);
                }
            }
            if (!(await this.mayDeliverRead(clientId, channel, context, scope, frame)))
                return;
            this.sendToClient(clientId, {
                type: 'chat',
                action: 'joined',
                channel,
                timestamp: new Date().toISOString(),
            });
            await this.sendChannelHistory(clientId, channel, joinIdentity?.userId, scope, frame);
            this.logger.info(`Client ${clientId} joined chat channel: ${channel}`);
        }
        catch (error) {
            this.logger.error(`Error joining channel ${channel} for client ${clientId}:`, error);
            this.sendError(clientId, 'Failed to join channel');
        }
    }
    async handleLeaveChannel(clientId, { channel }) {
        if (!channel) {
            this.sendError(clientId, 'Channel name is required');
            return;
        }
        try {
            if (this.isDistributed && this.messageRouter.unsubscribeFromChannel) {
                await this.messageRouter.unsubscribeFromChannel(clientId, channel);
            }
            this.clientChannels.removeSubscription(clientId, channel);
            this.sendToClient(clientId, {
                type: 'chat',
                action: 'left',
                channel,
                timestamp: new Date().toISOString(),
            });
            this.logger.info(`Client ${clientId} left chat channel: ${channel}`);
        }
        catch (error) {
            this.logger.error(`Error leaving channel ${channel} for client ${clientId}:`, error);
            this.sendError(clientId, 'Failed to leave channel');
        }
    }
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
    async postSystemMessage(channel, message, metadata = {}) {
        if (!channel || !message)
            return null;
        const messageData = {
            id: this.generateMessageId(),
            // No connection to attribute it to. `system` is a reserved
            // clientId rather than an empty string so a renderer can tell
            // "the server said this" from "we lost the sender".
            clientId: 'system',
            channel,
            message,
            metadata: { ...metadata, system: true },
            timestamp: new Date().toISOString(),
        };
        try {
            await this._persistMessage(messageData);
        }
        catch (err) {
            this.logger.error('Failed to persist system message:', err && err.message);
            return null;
        }
        this.addToChannelHistory(channel, messageData);
        // No sender to exclude and none to authorize as: this is the server
        // talking to the channel.
        await this.broadcastMessage(channel, messageData);
        return messageData;
    }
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
    async updateSystemMessage(channel, messageId, patch) {
        if (!channel || !messageId)
            return null;
        const existing = await this._findMessage(channel, messageId);
        if (!existing || existing.deletedAt)
            return null;
        const merged = { ...(existing.metadata ?? {}) };
        for (const [k, v] of Object.entries(patch.metadata ?? {})) {
            if (v === undefined)
                delete merged[k];
            else
                merged[k] = v;
        }
        const fields = { metadata: merged };
        if (typeof patch.message === 'string' && patch.message.length > 0)
            fields.message = patch.message;
        let updated;
        try {
            updated = await this._applyMessagePatch(channel, existing, fields);
        }
        catch (err) {
            this.logger.error('Failed to persist a system message update:', err && err.message);
            return null;
        }
        await this._broadcastFrame(channel, {
            type: 'chat',
            action: 'messageUpdated',
            channel,
            message: updated,
            timestamp: new Date().toISOString(),
        });
        this._noteMessageChanged(channel, 'edited', updated);
        return updated;
    }
    async handleSendMessage(clientId, frame, scope) {
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        const sameContext = () => !this.messageRouter.getClientData || this.messageRouter.getClientData(clientId)?.userContext === context;
        const { channel, message } = frame;
        let { metadata = {} } = frame;
        if (!channel) {
            this.sendError(clientId, 'Channel is required');
            return;
        }
        // A message with no text but an attachment is a message.
        //
        // Sending a photo with no caption is the ordinary case in every chat
        // product, and the old length check rejected it: the file uploaded,
        // the composer cleared, an error the sender's UI does not render was
        // returned, and nothing appeared in the channel. The file was stored
        // and unreachable, which is worse than a refusal the user can see.
        const hasAttachments = !!metadata &&
            Array.isArray(metadata.attachments) &&
            metadata.attachments.length > 0;
        if (typeof message !== 'string') {
            this.sendError(clientId, 'Message must be a string');
            return;
        }
        if (message.length === 0 && !hasAttachments) {
            this.sendError(clientId, 'A message needs text or an attachment');
            return;
        }
        if (message.length > this.maxMessageLength) {
            this.sendError(clientId, `Message must be a string between 1 and ${this.maxMessageLength} characters`);
            return;
        }
        // Attachments are ids; the URL is the server's (0.146.0). Checked
        // before the size budget so a refused URL is never silently shed.
        const attachmentsChecked = this._checkAttachments(clientId, channel, metadata);
        if (!attachmentsChecked)
            return;
        metadata = attachmentsChecked;
        metadata = validateMetadata(metadata, this.logger, this.maxMetadataKeys, this.maxMetadataSize);
        // Resolve identity ONCE — feeds both the dm-membership gate and
        // the userId stamp below.
        const identity = this._resolveIdentity(clientId, frame);
        // 0.147.0: the sender is the authenticated principal, never the
        // frame. A connection without one cannot send.
        if (!identity || !identity.userId) {
            this.sendError(clientId, 'Sending needs an authenticated user', ErrorCodes.CHAT_UNAUTHENTICATED, channel);
            return;
        }
        // Membership before subscription: a person the owner just removed
        // was also unsubscribed, and "you must join first" would send them
        // off to join — which is refused — when the true answer is that they
        // are no longer a member.
        // DM membership gate (v0.23.0) — send is checked independently of
        // join (subscriptions can predate enforcement being enabled).
        if (!this._checkDmMembership(clientId, channel, identity)) {
            return;
        }
        if (!(await this._checkMembership(clientId, channel, identity, scope))) {
            return;
        }
        if (!sameContext())
            return;
        if (!this.clientChannels.hasSubscription(clientId, channel)) {
            this.sendError(clientId, 'You must join the channel before sending messages');
            return;
        }
        try {
            // The server names the sender. The frame's copies of the sender
            // fields are dropped — otherwise any socket could post under
            // anybody's name.
            metadata = (0, senderIdentity_1.stampSender)(metadata, identity);
            const messageData = {
                id: this.generateMessageId(),
                clientId,
                ...(identity && identity.userId ? { userId: identity.userId } : {}),
                channel,
                message,
                metadata,
                timestamp: new Date().toISOString(),
            };
            // Persist BEFORE acking or broadcasting. This used to be
            // fire-and-forget: the cache was updated and the message handed
            // to every subscriber before the store write even started, so a
            // store outage looked exactly like a successful send — the ack
            // said `sent`, everyone's screen showed the message, and it was
            // never actually written anywhere durable. A message that never
            // reached the store has not been sent, no matter what the local
            // cache and the other participants' screens say, so nothing else
            // happens until this resolves.
            // The stored record gates every visible success: a failed write
            // must not enter the cache, fan out, or tell observers it was sent.
            if (!sameContext() || !(await (0, channelAccess_1.routerPermits)(this.messageRouter, 'publish', clientId, channel, { service: 'chat', clientChannel: channel, scope })) || !sameContext())
                return;
            try {
                await this._persistMessage(messageData);
            }
            catch (err) {
                this.logger.error('Failed to persist chat message:', err && err.message);
                if (!sameContext())
                    return;
                this.sendError(clientId, 'Message could not be stored. Your message was not sent.', ErrorCodes.CHAT_STORE_FAILED, channel, { messageId: messageData.id });
                return;
            }
            // Authority may have changed while storage was pending. The
            // committed record remains durable; publication and its receipt
            // still require the author's current write authority.
            if (!sameContext() || !(await (0, channelAccess_1.routerPermits)(this.messageRouter, 'publish', clientId, channel, { service: 'chat', clientChannel: channel, scope })) || !sameContext())
                return;
            this.addToChannelHistory(channel, messageData);
            await this.broadcastMessage(channel, messageData, clientId, scope);
            if (!sameContext() || !(await (0, channelAccess_1.routerPermits)(this.messageRouter, 'publish', clientId, channel, { service: 'chat', clientChannel: channel, scope })) || !sameContext())
                return;
            this.sendToClient(clientId, {
                type: 'chat', action: 'sent', messageId: messageData.id,
                channel, timestamp: messageData.timestamp,
            });
            // DM activity seam (v0.23.0) — fire-and-forget observer after a
            // successful dm send. Exceptions never fail the send path.
            if (this.onDmMessage && (0, dmChannels_1.isDmChatChannel)(channel)) {
                const hook = this.onDmMessage;
                this._runMessageHook('onDmMessage', scope, (hookScope) => hook({
                    channel,
                    // Hashed chat:dmg: channels are non-reversible → [].
                    members: (0, dmChannels_1.dmChannelMembers)(channel) ?? [],
                    message: messageData,
                    ...(hookScope ? { scope: hookScope } : {}),
                }));
            }
            // Channel activity seam — the same idea for rooms and named
            // channels, so a member who is not looking gets an unread count.
            if (this.onChannelMessage && !(0, dmChannels_1.isDmChatChannel)(channel)) {
                const hook = this.onChannelMessage;
                try {
                    const members = await this._channelMessageRecipients(channel, messageData.userId, scope);
                    this._runMessageHook('onChannelMessage', scope, (hookScope) => hook({
                        channel, members, message: messageData,
                        ...(hookScope ? { scope: hookScope } : {}),
                    }));
                }
                catch (hookErr) {
                    this.logger.error('onChannelMessage hook threw (ignored):', hookErr);
                }
            }
            this.logger.info(`Message sent by client ${clientId} to channel ${channel}`);
        }
        catch (error) {
            this.logger.error(`Error sending message to channel ${channel} for client ${clientId}:`, error);
            this.sendError(clientId, 'Failed to send message');
        }
    }
    /**
     * Fire-and-forget hook call that keeps the send's authority scope open
     * until a returned promise settles (its unread probes are the tail of the
     * same operation). Exceptions and rejections are logged, never thrown.
     */
    _runMessageHook(name, scope, call) {
        const release = scope?.active ? scope.retain() : null;
        const hookScope = release ? scope : undefined;
        try {
            const result = call(hookScope);
            if (result && typeof result.then === 'function') {
                result.then(() => release?.(), (err) => { release?.(); this.logger.error(`${name} hook rejected (ignored):`, err); });
                return;
            }
        }
        catch (hookErr) {
            this.logger.error(`${name} hook threw (ignored):`, hookErr);
        }
        release?.();
    }
    /**
     * The stored message behind an edit or a delete: the channel cache
     * first, the store when the cache has turned over. Null when unknown.
     */
    async _findMessage(channel, messageId) {
        const cached = this.getChannelCache(channel).get(messageId);
        if (cached)
            return cached;
        try {
            const stored = await this._loadHistoryFromStore(channel, this.maxMessagesPerChannel);
            return stored.find((m) => m.id === messageId) ?? null;
        }
        catch (err) {
            this.logger.error('Failed to read a message for edit/delete:', err && err.message);
            return null;
        }
    }
    /**
     * The author may change or take back what they said; nobody else may.
     * Resolves the record when the caller is its author, having answered
     * the caller with the right refusal otherwise.
     */
    async _ownMessage(clientId, channel, messageId, identity) {
        if (typeof messageId !== 'string' || !messageId) {
            this.sendError(clientId, 'messageId is required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return null;
        }
        const existing = await this._findMessage(channel, messageId);
        if (!existing) {
            this.sendError(clientId, 'No such message', ErrorCodes.CHAT_NOT_FOUND, channel);
            return null;
        }
        if (!identity?.userId || existing.userId !== identity.userId) {
            this.sendError(clientId, 'Only the author may change this message', ErrorCodes.CHAT_FORBIDDEN, channel);
            return null;
        }
        return existing;
    }
    /**
     * Persists the patch before touching the cache, and throws on failure
     * instead of logging and continuing. Same discipline as
     * `handleSendMessage`'s persist-before-anything-else: an edit or delete
     * that never reached the store must not be believed by the local cache
     * either, or a client that asks for history right after would see a
     * change nobody else's store agrees happened.
     */
    async _applyMessagePatch(channel, existing, patch) {
        const updated = { ...existing, ...patch };
        await this.chatStore.updateMessage(channel, updated.id, patch);
        this.getChannelCache(channel).set(updated.id, updated);
        return updated;
    }
    /**
     * `{action:'edit', channel, messageId, message, metadata?}` — the author
     * changes the text (and may merge metadata: mentions, html); everyone on
     * the channel gets `messageUpdated` with the whole updated record.
     */
    async handleEditMessage(clientId, frame) {
        const { channel, messageId, message, metadata } = frame;
        if (!channel || typeof channel !== 'string') {
            this.sendError(clientId, 'Channel is required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        if (typeof message !== 'string' || message.length === 0) {
            this.sendError(clientId, 'An edit needs text', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        if (message.length > this.maxMessageLength) {
            this.sendError(clientId, `Message must be between 1 and ${this.maxMessageLength} characters`, ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const identity = this._resolveIdentity(clientId, frame);
        if (!this._checkDmMembership(clientId, channel, identity))
            return;
        if (!(await this._checkMembership(clientId, channel, identity)))
            return;
        const existing = await this._ownMessage(clientId, channel, messageId, identity);
        if (!existing)
            return;
        if (existing.deletedAt) {
            this.sendError(clientId, 'That message was deleted', ErrorCodes.CHAT_GONE, channel);
            return;
        }
        let patchMeta = metadata && typeof metadata === 'object' ? { ...metadata } : null;
        if (patchMeta) {
            const checked = this._checkAttachments(clientId, channel, patchMeta);
            if (!checked)
                return;
            patchMeta = checked;
        }
        if (patchMeta && !this.trustFrameSender) {
            // An edit may change what was said, never who said it: the
            // stored sender fields stay, the frame's copies are dropped.
            delete patchMeta.userId;
            delete patchMeta.displayName;
            delete patchMeta.avatarUrl;
        }
        const merged = patchMeta
            ? validateMetadata({ ...(existing.metadata ?? {}), ...patchMeta }, this.logger, this.maxMetadataKeys, this.maxMetadataSize)
            : existing.metadata;
        const editedAt = new Date().toISOString();
        let updated;
        try {
            updated = await this._applyMessagePatch(channel, existing, { message, ...(merged !== undefined ? { metadata: merged } : {}), editedAt });
        }
        catch (err) {
            this.logger.error('Failed to persist a message edit:', err && err.message);
            this.sendError(clientId, 'Message could not be stored', ErrorCodes.CHAT_STORE_FAILED, channel, { messageId: existing.id });
            return;
        }
        await this._broadcastFrame(channel, { type: 'chat', action: 'messageUpdated', channel, message: updated, timestamp: editedAt }, clientId);
        this._noteMessageChanged(channel, 'edited', updated);
        this.logger.info(`Message ${updated.id} edited by client ${clientId} on channel ${channel}`);
    }
    /**
     * `{action:'delete', channel, messageId}` — a soft delete: the record
     * keeps its id, author and time; the text goes, the metadata becomes
     * {deleted:true}. Everyone on the channel gets `messageDeleted`.
     */
    async handleDeleteMessage(clientId, frame) {
        const { channel, messageId } = frame;
        if (!channel || typeof channel !== 'string') {
            this.sendError(clientId, 'Channel is required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const identity = this._resolveIdentity(clientId, frame);
        if (!this._checkDmMembership(clientId, channel, identity))
            return;
        if (!(await this._checkMembership(clientId, channel, identity)))
            return;
        const existing = await this._ownMessage(clientId, channel, messageId, identity);
        if (!existing)
            return;
        const deletedAt = existing.deletedAt ?? new Date().toISOString();
        let updated;
        if (existing.deletedAt) {
            updated = existing;
        }
        else {
            try {
                updated = await this._applyMessagePatch(channel, existing, { message: '', metadata: { deleted: true }, deletedAt });
            }
            catch (err) {
                this.logger.error('Failed to persist a message delete:', err && err.message);
                this.sendError(clientId, 'Message could not be stored', ErrorCodes.CHAT_STORE_FAILED, channel, { messageId: existing.id });
                return;
            }
        }
        await this._broadcastFrame(channel, { type: 'chat', action: 'messageDeleted', channel, messageId: updated.id, deletedAt, timestamp: new Date().toISOString() }, clientId);
        this._noteMessageChanged(channel, 'deleted', updated);
        this.logger.info(`Message ${updated.id} deleted by client ${clientId} on channel ${channel}`);
    }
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
    async removeMessageAsModerator(channel, messageId, opts) {
        if (!channel || typeof channel !== 'string' || !messageId || typeof messageId !== 'string'
            || !opts || typeof opts.removedBy !== 'string' || !opts.removedBy) {
            return { ok: false, code: 'bad-request' };
        }
        const existing = await this._findMessage(channel, messageId);
        if (!existing)
            return { ok: false, code: 'not-found' };
        let updated;
        if (existing.deletedAt) {
            updated = existing;
        }
        else {
            const removedAt = new Date().toISOString();
            const reason = typeof opts.reason === 'string' ? opts.reason.trim().slice(0, exports.MAX_MODERATION_REASON_LENGTH) : '';
            const moderation = { removedBy: opts.removedBy, removedAt, ...(reason ? { reason } : {}) };
            try {
                updated = await this._applyMessagePatch(channel, existing, { message: '', metadata: { deleted: true, moderation }, deletedAt: removedAt });
            }
            catch (err) {
                this.logger.error('Failed to persist a moderator removal:', err && err.message);
                return { ok: false, code: 'store-failed' };
            }
            this.logger.info(`Message ${updated.id} removed by moderator ${opts.removedBy} on channel ${channel}`);
        }
        const moderation = updated.metadata?.moderation;
        await this._broadcastFrame(channel, {
            type: 'chat',
            action: 'messageDeleted',
            channel,
            messageId: updated.id,
            deletedAt: updated.deletedAt,
            ...(moderation ? { moderation } : {}),
            timestamp: new Date().toISOString(),
        });
        this._noteMessageChanged(channel, 'deleted', updated);
        return { ok: true, message: updated };
    }
    /**
     * `{action:'removeMessage', channel, messageId, reason?}` (0.158.0) — a
     * moderator takes down someone else's message. Refused unless the host's
     * `authorizeModeration` says yes for this connection and this message.
     */
    async handleRemoveMessage(clientId, frame) {
        const { channel, messageId } = frame ?? {};
        if (!channel || typeof channel !== 'string' || typeof messageId !== 'string' || !messageId) {
            this.sendError(clientId, 'channel and messageId are required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const reason = typeof frame.reason === 'string' ? frame.reason.trim().slice(0, exports.MAX_MODERATION_REASON_LENGTH) : undefined;
        const userId = this._resolveIdentity(clientId)?.userId;
        if (!userId || !this.authorizeModeration) {
            this.sendError(clientId, 'You may not remove this message', ErrorCodes.CHAT_FORBIDDEN, channel);
            return;
        }
        const existing = await this._findMessage(channel, messageId);
        if (!existing) {
            this.sendError(clientId, 'No such message', ErrorCodes.CHAT_NOT_FOUND, channel);
            return;
        }
        let allowed = false;
        try {
            allowed = (await this.authorizeModeration({ action: 'removeMessage', channel, clientId, userId, message: existing, ...(reason ? { reason } : {}) })) === true;
        }
        catch (err) {
            this.logger.error('authorizeModeration threw (treated as a refusal):', err && err.message);
        }
        if (!allowed) {
            this.sendError(clientId, 'You may not remove this message', ErrorCodes.CHAT_FORBIDDEN, channel);
            return;
        }
        const result = await this.removeMessageAsModerator(channel, messageId, { removedBy: userId, ...(reason ? { reason } : {}) });
        if (!result.ok) {
            const code = result.code === 'store-failed' ? ErrorCodes.CHAT_STORE_FAILED : result.code === 'not-found' ? ErrorCodes.CHAT_NOT_FOUND : ErrorCodes.CHAT_BAD_REQUEST;
            this.sendError(clientId, result.code === 'store-failed' ? 'Message could not be stored' : 'Could not remove that message', code, channel, { messageId });
        }
    }
    _noteMessageChanged(channel, kind, message) {
        if (!this.onMessageChanged)
            return;
        try {
            this.onMessageChanged({ channel, kind, message });
        }
        catch (hookErr) {
            this.logger.error('onMessageChanged hook threw (ignored):', hookErr);
        }
    }
    /** A chat frame to every subscriber of `channel`, the sender included, the way `broadcastMessage` sends. */
    async _broadcastFrame(channel, frame, publisherClientId) {
        if (publisherClientId != null) {
            await this.messageRouter.sendToChannel(channel, frame, null, { publisherClientId });
        }
        else {
            await this.messageRouter.sendToChannel(channel, frame);
        }
    }
    async handleGetHistory(clientId, frame) {
        const { channel, limit } = frame;
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        if (!channel) {
            this.sendError(clientId, 'Channel name is required');
            return;
        }
        const identity = this._resolveIdentity(clientId, frame);
        if (!this._checkDmMembership(clientId, channel, identity)) {
            return;
        }
        if (!(await this._checkMembership(clientId, channel, identity))) {
            return;
        }
        try {
            const fetched = await this.getChannelHistoryFor(identity?.userId, channel, limit ?? this.defaultHistoryLimit);
            const history = await this.historyForDelivery(clientId, channel, fetched, context, identity?.userId, undefined, frame);
            if (history === null)
                return;
            this.sendToClient(clientId, {
                type: 'chat',
                action: 'history',
                channel,
                messages: history,
                timestamp: new Date().toISOString(),
            });
            this.logger.debug(`Sent message history for channel ${channel} to client ${clientId}`);
        }
        catch (error) {
            this.logger.error(`Error getting history for channel ${channel}:`, error);
            this.sendError(clientId, 'Failed to get message history');
        }
    }
    getChannelCache(channelId) {
        if (!this.channelCaches.has(channelId)) {
            const cache = new lru_cache_1.LRUCache({
                max: this.maxMessagesPerChannel,
                updateAgeOnGet: false,
                updateAgeOnHas: false,
            });
            this.channelCaches.set(channelId, cache);
        }
        return this.channelCaches.get(channelId);
    }
    /**
     * A message the SERVER produced (a REST-originated thread post, a system
     * card): cached in the channel history, optionally persisted, then
     * broadcast through the router, so the router's plugins (`onMessage`,
     * `clientId: 'server'`, no `userId`) and every live subscriber see it the
     * way they see a socket send. `persist: true` also writes it to the
     * ChatStore; leave it off when the host already stored the row.
     */
    async appendServerMessage(channel, message, opts = {}) {
        this.addToChannelHistory(channel, message);
        if (opts.persist)
            await this._persistMessage(message);
        await this.broadcastMessage(channel, message);
        return message;
    }
    addToChannelHistory(channel, messageData) {
        const cache = this.getChannelCache(channel);
        cache.set(messageData.id, messageData);
    }
    async getChannelHistory(channel, limit) {
        const effectiveLimit = limit ?? this.defaultHistoryLimit;
        const cache = this.getChannelCache(channel);
        const cached = Array.from(cache.values());
        // The cache is what this process has seen — after a restart, only the
        // messages that arrived since. It used to answer from the cache alone
        // the moment it held anything, so one new message on a channel with
        // days of stored history made history two messages long for everyone
        // (measured on room:table-test: 13 stored, 2 served). When the cache
        // cannot fill the request, the store's tail is merged in by id.
        let merged = cached;
        if (cached.length < effectiveLimit) {
            const storeMessages = await this._loadHistoryFromStore(channel, effectiveLimit);
            if (storeMessages.length > 0) {
                const byId = new Map();
                for (const msg of storeMessages)
                    byId.set(msg.id, msg);
                // The cache is the more recent view of a message this process
                // changed (an edit whose store write is still in flight).
                for (const msg of cached)
                    byId.set(msg.id, msg);
                merged = Array.from(byId.values());
                for (const msg of storeMessages)
                    if (!cache.has(msg.id))
                        cache.set(msg.id, msg);
            }
        }
        merged.sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0));
        return merged.slice(-effectiveLimit);
    }
    async sendChannelHistory(clientId, channel, userId, scope, frame) {
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        const originalUserId = userId ?? this._resolveIdentity(clientId, frame)?.userId;
        const fetched = await this.getChannelHistoryFor(originalUserId, channel, this.joinHistoryLimit, scope);
        const history = await this.historyForDelivery(clientId, channel, fetched, context, originalUserId, scope, frame);
        if (history === null)
            return;
        if (history.length > 0) {
            this.sendToClient(clientId, {
                type: 'chat',
                action: 'history',
                channel,
                messages: history,
                timestamp: new Date().toISOString(),
            });
        }
    }
    /** Refilter an already fetched tail when a leave/rejoin tightened its floor. */
    async historyForDelivery(clientId, channel, history, context, userId, scope, frame) {
        if (!(await this.mayDeliverRead(clientId, channel, context, scope, frame)))
            return null;
        const sameIdentity = () => (!this.messageRouter.getClientData || this.messageRouter.getClientData(clientId)?.userContext === context)
            && this._resolveIdentity(clientId, frame)?.userId === userId;
        if (!sameIdentity())
            return null;
        if (!this.membershipStore || (0, dmChannels_1.isDmChatChannel)(channel))
            return history;
        let rows;
        try {
            // This last authority read is intentionally fail-closed. A store
            // outage cannot turn a closed channel into an unrestricted tail.
            // It is also deliberately OUTSIDE any authority scope: the final
            // history filter always reads fresh rows.
            rows = await this.membershipStore.listMembers(channel);
        }
        catch (err) {
            this.logger.error('ChatMembershipStore final history check failed:', err && err.message);
            return null;
        }
        if (!sameIdentity())
            return null;
        return this.filterMemberHistory(userId, rows, history);
    }
    /** Sensitive direct replies must not use a decision from before a store read. */
    async mayDeliverRead(clientId, channel, context, scope, frame) {
        const sameContext = () => !this.messageRouter.getClientData || this.messageRouter.getClientData(clientId)?.userContext === context;
        if (!sameContext())
            return false;
        const identity = this._resolveIdentity(clientId, frame);
        const allowed = this.authz(clientId, channel, this)
            && this._checkDmMembership(clientId, channel, identity)
            && await this._checkMembership(clientId, channel, identity, scope)
            && await (0, channelAccess_1.routerPermits)(this.messageRouter, 'subscribe', clientId, channel, { service: 'chat', clientChannel: channel, ...(scope ? { scope } : {}) });
        if (!sameContext())
            return false;
        if (!allowed) {
            this.clientChannels.removeSubscription(clientId, channel);
            await this.messageRouter.unsubscribeFromChannel?.(clientId, channel);
        }
        return allowed;
    }
    // ---- Membership ------------------------------------------------------
    /**
     * Who should hear about a message on a non-dm channel, sender excluded:
     * a closed channel's active members; an open channel's currently
     * subscribed users (the only ones this node can name — an open channel
     * keeps no roster).
     */
    async _channelMessageRecipients(channel, senderUserId, scope) {
        const rows = await this._membershipRows(channel, scope);
        const out = new Set();
        if (rows.length > 0) {
            for (const r of rows)
                if (!r.removedAt)
                    out.add(r.userId);
        }
        else {
            for (const clientId of this.clientChannels.getClientsFor(channel)) {
                const id = this._resolveIdentity(clientId);
                if (id?.userId)
                    out.add(id.userId);
            }
            // Plus everyone the host has seen join this open channel: the
            // person on another page still gets the unread, as in Teams.
            if (this.channelAudience) {
                try {
                    for (const userId of await this.channelAudience(channel))
                        if (userId)
                            out.add(userId);
                }
                catch (err) {
                    this.logger.error('channelAudience hook failed (ignored):', err && err.message);
                }
            }
        }
        if (senderUserId)
            out.delete(senderUserId);
        return Array.from(out);
    }
    /** Every row for the channel; [] when there is no store or the channel is open. */
    async _membershipRows(channel, scope) {
        if (!this.membershipStore)
            return [];
        try {
            return await (scope?.active
                ? this.membershipStore.listMembers(channel, { scope })
                : this.membershipStore.listMembers(channel));
        }
        catch (err) {
            this.logger.error('ChatMembershipStore list failed:', err && err.message);
            // Fail closed on a closed channel we cannot read? We cannot tell
            // whether it is closed. Treat as open so an outage does not lock
            // every conversation, and log it loudly.
            return [];
        }
    }
    /**
     * The channel's members as the wire reports them. A dm channel's members
     * are in its name; a channel with no rows is open (everyone may read).
     */
    async describeMembers(channel) {
        if ((0, dmChannels_1.isDmChatChannel)(channel)) {
            const ids = (0, dmChannels_1.dmChannelMembers)(channel);
            if (ids) {
                return {
                    open: false,
                    members: ids.map((userId) => ({ userId, role: 'member', addedBy: userId, addedAt: '', historyFrom: null })),
                };
            }
            // Hashed group dm: members are not derivable from the name.
            return { open: true, members: [] };
        }
        const rows = await this._membershipRows(channel);
        if (rows.length === 0)
            return { open: true, members: [] };
        return { open: false, members: rows.filter((r) => r.removedAt == null).map(ChatMembershipStore_1.memberView) };
    }
    /**
     * Channel membership gate. True when the channel is open (no rows), is a
     * dm channel (the dm gate owns those), or the sender is an active member.
     * FAIL-CLOSED on a closed channel: no resolvable userId ⇒ refused.
     */
    async _checkMembership(clientId, channel, identity, scope) {
        if (!this.membershipStore || (0, dmChannels_1.isDmChatChannel)(channel))
            return true;
        const rows = await this._membershipRows(channel, scope);
        if (rows.length === 0)
            return true;
        const userId = identity?.userId;
        const row = userId ? rows.find((r) => r.userId === userId) : undefined;
        if (!row || row.removedAt != null) {
            this.sendError(clientId, 'You are not a member of this channel', ErrorCodes.CHAT_NOT_A_MEMBER, channel);
            return false;
        }
        return true;
    }
    /**
     * History for a PERSON: what the channel holds, from their `historyFrom`
     * on. A closed channel shows a non-member nothing; an open channel and a
     * dm channel show everything (the dm gate has already run).
     */
    async getChannelHistoryFor(userId, channel, limit, scope) {
        const history = await this.getChannelHistory(channel, limit);
        if (!this.membershipStore || (0, dmChannels_1.isDmChatChannel)(channel))
            return history;
        const rows = await this._membershipRows(channel, scope);
        return this.filterMemberHistory(userId, rows, history);
    }
    filterMemberHistory(userId, rows, history) {
        if (rows.length === 0)
            return history;
        const row = userId ? rows.find((r) => r.userId === userId) : undefined;
        if (!row || row.removedAt != null)
            return [];
        if (!row.historyFrom)
            return history;
        const floor = Date.parse(row.historyFrom);
        if (!Number.isFinite(floor))
            return history;
        // Strictly after the floor, not at it. `mode: 'none'` sets the floor to
        // the instant of the add, so a message stamped that same millisecond
        // already existed when they were added — which is the one thing that
        // mode is for hiding. An inclusive compare handed it to them whenever
        // the channel was busy enough for the two to land in the same
        // millisecond, and the cost of the other edge is symmetrical and
        // smaller: a message sent in that same millisecond is not shown, where
        // showing history nobody granted is a permission leak.
        return history.filter((m) => {
            const t = Date.parse(m.timestamp);
            return Number.isFinite(t) && t > floor;
        });
    }
    /** `{action:'members', channel}` → who is in it, to the sender. */
    async handleMembers(clientId, frame) {
        const { channel } = frame;
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        if (!channel || typeof channel !== 'string') {
            this.sendError(clientId, 'Channel is required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const { open, members } = await this.describeMembers(channel);
        if (!(await this.mayDeliverRead(clientId, channel, context, undefined, frame)))
            return;
        this.sendToClient(clientId, {
            type: 'chat',
            action: 'members',
            channel,
            open,
            members,
            timestamp: new Date().toISOString(),
        });
    }
    /**
     * `{action:'addMembers', channel, userIds, history:{mode,days?}, names?}`.
     * The requester must be a member, or the channel open — in which case
     * they become its owner and the channel closes. Each added person gets a
     * history floor from the choice; re-adding a removed person restores
     * them with the new floor. The thread is told, and every subscriber gets
     * the new roster.
     */
    async handleAddMembers(clientId, { channel, userIds, history, names }) {
        if (!channel || typeof channel !== 'string') {
            this.sendError(clientId, 'Channel is required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        if (!this.membershipStore) {
            this.sendError(clientId, 'Membership is not enabled on this gateway', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        if ((0, dmChannels_1.isDmChatChannel)(channel)) {
            this.sendError(clientId, 'A direct message has fixed members; start a group chat instead', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const ids = Array.isArray(userIds)
            ? Array.from(new Set(userIds.filter((u) => typeof u === 'string' && u.length > 0 && u.length <= 200)))
            : [];
        if (ids.length === 0 || ids.length > 50) {
            this.sendError(clientId, 'userIds must name between 1 and 50 people', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const choice = (0, ChatMembershipStore_1.parseHistoryChoice)(history);
        if (!choice) {
            this.sendError(clientId, 'history must be {mode:"none"|"days"|"all", days?}', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const identity = this._resolveIdentity(clientId);
        const actorId = identity?.userId;
        if (!actorId) {
            this.sendError(clientId, 'You are not a member of this channel', ErrorCodes.CHAT_NOT_A_MEMBER, channel);
            return;
        }
        const rows = await this._membershipRows(channel);
        const now = new Date().toISOString();
        const nameOf = (id) => {
            const given = names && typeof names === 'object' ? names[id] : undefined;
            return typeof given === 'string' && given ? given.slice(0, 120) : id;
        };
        try {
            if (rows.length === 0) {
                // First rows close the channel; the requester owns it.
                await this.membershipStore.putMember({ channel, userId: actorId, role: 'owner', addedBy: actorId, addedAt: now, historyFrom: null, removedAt: null });
            }
            else {
                const me = rows.find((r) => r.userId === actorId);
                if (!me || me.removedAt != null) {
                    this.sendError(clientId, 'You are not a member of this channel', ErrorCodes.CHAT_NOT_A_MEMBER, channel);
                    return;
                }
            }
            const floor = (0, ChatMembershipStore_1.historyFloorFor)(choice);
            const added = [];
            for (const userId of ids) {
                if (userId === actorId)
                    continue;
                const existing = rows.find((r) => r.userId === userId);
                if (existing && existing.removedAt == null)
                    continue; // already in
                await this.membershipStore.putMember({
                    channel,
                    userId,
                    role: existing?.role === 'owner' ? 'owner' : 'member',
                    addedBy: actorId,
                    addedAt: now,
                    historyFrom: floor,
                    removedAt: null,
                });
                added.push(userId);
            }
            if (added.length > 0) {
                const actorName = identity?.displayName ?? actorId;
                const list = added.map(nameOf);
                const text = `${actorName} added ${list.length <= 3 ? list.join(', ') : `${list.slice(0, 2).join(', ')} and ${list.length - 2} others`}`;
                await this._postMembershipMessage(channel, clientId, identity, text, {
                    kind: 'membership',
                    event: 'added',
                    actorId,
                    actorName,
                    userIds: added,
                    names: Object.fromEntries(added.map((id) => [id, nameOf(id)])),
                    history: choice,
                });
            }
            await this._broadcastMembers(channel, clientId);
            // Adding people moves the receipts line: the first add closes an
            // open channel and turns them ON, and a big enough add takes the
            // channel over the cap and turns them off again.
            await this._broadcastReceipts(channel, clientId);
        }
        catch (err) {
            this.logger.error(`addMembers failed on ${channel}:`, err && err.message);
            this.sendError(clientId, 'Failed to add members', ErrorCodes.SERVICE_INTERNAL_ERROR, channel);
        }
    }
    /** `{action:'removeMember', channel, userId}` — an owner may remove anyone; anyone may remove themselves. */
    async handleRemoveMember(clientId, { channel, userId, name }) {
        if (!channel || typeof channel !== 'string' || typeof userId !== 'string' || !userId) {
            this.sendError(clientId, 'channel and userId are required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        if (!this.membershipStore || (0, dmChannels_1.isDmChatChannel)(channel)) {
            this.sendError(clientId, 'This channel has fixed members', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const identity = this._resolveIdentity(clientId);
        const actorId = identity?.userId;
        if (!actorId) {
            this.sendError(clientId, 'You are not a member of this channel', ErrorCodes.CHAT_NOT_A_MEMBER, channel);
            return;
        }
        const rows = await this._membershipRows(channel);
        const me = rows.find((r) => r.userId === actorId);
        if (rows.length === 0 || !me || me.removedAt != null) {
            this.sendError(clientId, 'You are not a member of this channel', ErrorCodes.CHAT_NOT_A_MEMBER, channel);
            return;
        }
        if (userId !== actorId && me.role !== 'owner') {
            this.sendError(clientId, 'Only an owner can remove someone else', ErrorCodes.CHAT_FORBIDDEN, channel);
            return;
        }
        const target = rows.find((r) => r.userId === userId);
        if (!target || target.removedAt != null) {
            this.sendError(clientId, 'That person is not in this channel', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        if (this.protectLastOwner && target.role === 'owner'
            && !rows.some((r) => r.userId !== userId && r.removedAt == null && r.role === 'owner')) {
            this.sendError(clientId, userId === actorId ? 'Hand ownership to someone else before leaving' : 'A channel must keep an owner', ErrorCodes.CHAT_LAST_OWNER, channel);
            return;
        }
        try {
            await this.membershipStore.putMember({ ...target, removedAt: new Date().toISOString() });
            // Their live connections go first: a removed person must not see
            // the "removed" line or anything after it. The row alone only
            // stopped their NEXT join; a connection already subscribed kept
            // receiving every broadcast until it reconnected.
            await this._evictFromChannel(channel, userId, actorId);
            // Their cursor goes with them: a receipt is a statement about a
            // member of the channel, and someone who has left should not go
            // on telling the room when they last looked at it. (A socket
            // `leave` is NOT this — that is a closed tab, and the cursor
            // survives it.)
            await this._forgetReceipt(channel, userId);
            const actorName = identity?.displayName ?? actorId;
            const targetName = typeof name === 'string' && name ? name.slice(0, 120) : userId;
            const text = userId === actorId ? `${actorName} left` : `${actorName} removed ${targetName}`;
            await this._postMembershipMessage(channel, clientId, identity, text, {
                kind: 'membership',
                event: 'removed',
                actorId,
                actorName,
                userIds: [userId],
                names: { [userId]: targetName },
            });
            await this._broadcastMembers(channel, clientId);
            await this._broadcastReceipts(channel, clientId);
        }
        catch (err) {
            this.logger.error(`removeMember failed on ${channel}:`, err && err.message);
            this.sendError(clientId, 'Failed to remove member', ErrorCodes.SERVICE_INTERNAL_ERROR, channel);
        }
    }
    /**
     * `{action:'transferOwnership', channel, userId, keepOwnership?, name?}`
     * (0.158.0) — an active owner makes another active member an owner and,
     * unless `keepOwnership` is true, becomes a plain member. The thread gets
     * a stored membership line (`event: 'ownershipTransferred'`) and everyone
     * gets the new roster.
     */
    async handleTransferOwnership(clientId, frame) {
        const { channel, userId } = frame ?? {};
        if (!channel || typeof channel !== 'string' || typeof userId !== 'string' || !userId) {
            this.sendError(clientId, 'channel and userId are required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const identity = this._resolveIdentity(clientId);
        if (!identity?.userId) {
            this.sendError(clientId, 'You are not a member of this channel', ErrorCodes.CHAT_NOT_A_MEMBER, channel);
            return;
        }
        const result = await this.transferOwnership(channel, identity.userId, userId, {
            keepOwnership: frame.keepOwnership === true,
            ...(typeof frame.name === 'string' && frame.name ? { name: frame.name } : {}),
            clientId,
            actorName: identity.displayName,
        });
        if (!result.ok) {
            const messages = {
                'bad-request': 'That person is not in this channel',
                'not-a-member': 'You are not a member of this channel',
                forbidden: 'Only an owner can hand over ownership',
                'store-failed': 'Failed to transfer ownership',
            };
            const code = result.code === 'store-failed' ? ErrorCodes.SERVICE_INTERNAL_ERROR : result.code;
            this.sendError(clientId, messages[result.code] ?? 'Failed to transfer ownership', code, channel);
        }
    }
    /**
     * 0.158.0: make `toUserId` an owner of `channel` on `fromUserId`'s
     * authority. `fromUserId` must be an active owner and `toUserId` an active
     * member; `fromUserId` becomes a plain member unless `keepOwnership`.
     * Server code may call it directly (the host has decided who acts); the
     * `transferOwnership` frame calls it with the connection's own user id.
     * Recorded as a stored membership line and a roster broadcast.
     */
    async transferOwnership(channel, fromUserId, toUserId, opts = {}) {
        if (!channel || !fromUserId || !toUserId || fromUserId === toUserId || !this.membershipStore || (0, dmChannels_1.isDmChatChannel)(channel)) {
            return { ok: false, code: 'bad-request' };
        }
        const rows = await this._membershipRows(channel);
        const from = rows.find((r) => r.userId === fromUserId && r.removedAt == null);
        if (!from)
            return { ok: false, code: 'not-a-member' };
        if (from.role !== 'owner')
            return { ok: false, code: 'forbidden' };
        const to = rows.find((r) => r.userId === toUserId && r.removedAt == null);
        if (!to)
            return { ok: false, code: 'bad-request' };
        const clientId = opts.clientId ?? 'system';
        try {
            if (to.role !== 'owner')
                await this.membershipStore.putMember({ ...to, role: 'owner' });
            if (!opts.keepOwnership)
                await this.membershipStore.putMember({ ...from, role: 'member' });
            const actorName = opts.actorName ?? fromUserId;
            const targetName = typeof opts.name === 'string' && opts.name ? opts.name.slice(0, 120) : toUserId;
            await this._postMembershipMessage(channel, clientId, { userId: fromUserId, ...(opts.actorName ? { displayName: opts.actorName } : {}) }, opts.keepOwnership ? `${actorName} made ${targetName} an owner` : `${actorName} handed ownership to ${targetName}`, {
                kind: 'membership',
                event: 'ownershipTransferred',
                actorId: fromUserId,
                actorName,
                userIds: [toUserId],
                names: { [toUserId]: targetName },
                keptOwnership: opts.keepOwnership === true,
            });
            if (opts.clientId) {
                await this._broadcastMembers(channel, opts.clientId);
            }
            else {
                const { open, members } = await this.describeMembers(channel);
                await this.messageRouter.sendToChannel(channel, { type: 'chat', action: 'membersUpdated', channel, open, members, timestamp: new Date().toISOString() });
            }
        }
        catch (err) {
            this.logger.error(`transferOwnership failed on ${channel}:`, err && err.message);
            return { ok: false, code: 'store-failed' };
        }
        return { ok: true };
    }
    /**
     * Unsubscribe every live connection of `userId` from `channel` and tell
     * each one `{type:'chat', action:'removed', channel, byUserId}` so the
     * client can say "You were removed from #x" and drop the thread. Runs on
     * this node's subscriptions; a multi-node deployment relies on the
     * membership row for the other nodes' next join/send (fail closed).
     */
    async _evictFromChannel(channel, userId, byUserId) {
        const timestamp = new Date().toISOString();
        for (const victim of this.clientChannels.getClientsFor(channel)) {
            if (this._resolveIdentity(victim)?.userId !== userId)
                continue;
            try {
                if (this.messageRouter.unsubscribeFromChannel)
                    await this.messageRouter.unsubscribeFromChannel(victim, channel);
            }
            catch (err) {
                this.logger.error(`unsubscribe on removal failed for ${victim} on ${channel}:`, err && err.message);
            }
            this.clientChannels.removeSubscription(victim, channel);
            this.sendToClient(victim, { type: 'chat', action: 'removed', channel, byUserId, timestamp });
        }
    }
    /**
     * A membership change, as a stored message from the person who made it.
     * Not gated on a join: the owner adding people from a picker may not be
     * subscribed to the channel at that moment.
     */
    async _postMembershipMessage(channel, clientId, identity, text, metadata) {
        const messageData = {
            id: this.generateMessageId(),
            clientId,
            ...(identity?.userId ? { userId: identity.userId } : {}),
            channel,
            message: text,
            metadata: {
                ...metadata,
                // A membership line is a RECORD of what happened, not words
                // somebody wrote, so it carries the same `system` mark every
                // other server-posted notice does. It was the one exception,
                // and it stamps the actor's `userId` as well — so the only
                // thing keeping "Eve added Carol" from rendering as Eve's own
                // editable message was a renderer that happens to check
                // `metadata.kind === 'membership'` first. That is a
                // coincidence to rely on, not a contract.
                system: true,
                ...(identity?.displayName !== undefined ? { displayName: identity.displayName } : {}),
                ...(identity?.avatarUrl !== undefined ? { avatarUrl: identity.avatarUrl } : {}),
            },
            timestamp: new Date().toISOString(),
        };
        this.addToChannelHistory(channel, messageData);
        this._persistMessage(messageData).catch((err) => this.logger.error('Failed to persist membership message:', err && err.message));
        await this.broadcastMessage(channel, messageData);
        return messageData;
    }
    /** The roster, to everyone in the channel and to the requester whether or not they are subscribed. */
    async _broadcastMembers(channel, requesterClientId) {
        const context = this.messageRouter.getClientData?.(requesterClientId)?.userContext;
        const { open, members } = await this.describeMembers(channel);
        const frame = { type: 'chat', action: 'membersUpdated', channel, open, members, timestamp: new Date().toISOString() };
        if (await this.mayDeliverRead(requesterClientId, channel, context))
            this.sendToClient(requesterClientId, frame);
        await this.messageRouter.sendToChannel(channel, frame, requesterClientId);
    }
    // ---- Read receipts ---------------------------------------------------
    //
    // A receipt is a CURSOR: "this person has seen everything up to time T".
    // See ChatReadReceiptStore for why that rather than a row per
    // (message, reader).
    //
    // Two things follow from the cursor being a TIME and not a message id,
    // and both are the answer to "what happens when the message a receipt
    // points at changes":
    //
    //   - An EDIT changes nothing. The cursor does not name the message, so
    //     there is no dangling pointer to repair, and nobody is marked
    //     unread by it: an edit is a change to what was said, not new
    //     traffic (the same judgement `onMessageChanged` already records for
    //     the conversations index). Teams behaves the same way — an edited
    //     message does not come back unread.
    //   - A DELETE changes nothing either, for the same reason. The soft
    //     delete keeps the record's timestamp anyway, and even a hard delete
    //     would leave "read through 09:06" true. Compare a per-message
    //     receipt table, where every delete orphans N rows that must be
    //     swept or filtered forever.
    //
    // Leaving is the one event that DOES clear a receipt — see
    // `_forgetReceipt`, called from `handleRemoveMember`. Note the
    // distinction from `handleLeaveChannel`, which is a socket unsubscribe
    // (a closed tab, a navigation) and must NOT clear anything: that person
    // is still a member and still read what they read.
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
    async _receiptsAudience(channel) {
        if (!this.readReceiptStore)
            return { enabled: false, members: null, reason: 'disabled' };
        if ((0, dmChannels_1.isDmChatChannel)(channel)) {
            const ids = (0, dmChannels_1.dmChannelMembers)(channel);
            if (!ids)
                return { enabled: false, members: null, reason: 'unknown-roster' };
            if (ids.length > this.receiptsMaxMembers)
                return { enabled: false, members: null, reason: 'too-many-members' };
            return { enabled: true, mode: 'members', members: ids };
        }
        const rows = await this._membershipRows(channel);
        const active = rows.filter((r) => r.removedAt == null).map((r) => r.userId);
        if (active.length === 0) {
            // An open channel whose host decides its readers per request (cursorMode).
            if (rows.length === 0 && this._readersModeName(channel))
                return { enabled: true, mode: 'readers', members: null };
            return { enabled: false, members: null, reason: 'open-channel' };
        }
        if (active.length > this.receiptsMaxMembers)
            return { enabled: false, members: null, reason: 'too-many-members' };
        return { enabled: true, mode: 'members', members: active };
    }
    /** Does the host name `channel` a readers-mode channel? Never a dm; a throwing hook is `members`. */
    _readersModeName(channel) {
        if (!this.cursorMode || (0, dmChannels_1.isDmChatChannel)(channel))
            return false;
        try {
            return this.cursorMode(channel) === 'readers';
        }
        catch (err) {
            this.logger.error('cursorMode hook threw (members assumed):', err && err.message);
            return false;
        }
    }
    /**
     * The channel's cursors, newest reader first, filtered to people who are
     * still in the channel. The filter is belt-and-braces over
     * `_forgetReceipt` — a row written before a crash, or by another node
     * mid-removal, never outlives the membership it describes on the wire.
     */
    async listReadReceipts(channel, scope) {
        const audience = await this._receiptsAudience(channel);
        if (!audience.enabled || !this.readReceiptStore)
            return [];
        let rows;
        try {
            rows = await this.readReceiptStore.listReceipts(channel);
        }
        catch (err) {
            this.logger.error('ChatReadReceiptStore list failed:', err && err.message);
            return [];
        }
        let allowed;
        if (audience.mode === 'members') {
            allowed = new Set(audience.members);
        }
        else if (!this.currentReaders || rows.length === 0) {
            allowed = null;
        }
        else {
            try {
                allowed = new Set(await this.currentReaders(channel, [...new Set(rows.map((r) => r.userId))], scope));
            }
            catch (err) {
                // Fail closed: a host that cannot say who reads now lists nobody.
                this.logger.error('currentReaders hook failed (no cursors listed):', err && err.message);
                return [];
            }
        }
        return rows
            .filter((r) => allowed === null || allowed.has(r.userId))
            .sort((a, b) => (a.readAt === b.readAt ? (a.userId < b.userId ? -1 : 1) : a.readAt < b.readAt ? 1 : -1));
    }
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
    async handleReadReceipt(clientId, requestFrame) {
        const { channel, messageId, at } = requestFrame;
        if (!channel || typeof channel !== 'string') {
            this.sendError(clientId, 'Channel is required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const identity = this._resolveIdentity(clientId, requestFrame);
        if (!this._checkDmMembership(clientId, channel, identity))
            return;
        if (!(await this._checkMembership(clientId, channel, identity)))
            return;
        const audience = await this._receiptsAudience(channel);
        if (!audience.enabled || !this.readReceiptStore) {
            // Not an error frame: a client scrolling a big channel would get
            // one on every frame, and the `receipts` reply already tells it
            // (with a reason) that receipts are off here.
            this.logger.debug(`[chat] read ignored on ${channel}: ${audience.enabled ? 'no store' : audience.reason}`);
            return;
        }
        const userId = identity?.userId;
        // Readers mode: the router's `subscribe` check in handleAction admitted
        // this reader; an anonymous connection has no cursor to keep.
        if (!userId || (audience.mode === 'members' && !audience.members.includes(userId))) {
            this.sendError(clientId, 'You are not a member of this channel', ErrorCodes.CHAT_NOT_A_MEMBER, channel);
            return;
        }
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        const now = new Date();
        const namedMessage = typeof messageId === 'string' && messageId.length > 0;
        const fallback = typeof at === 'string' && Number.isFinite(Date.parse(at)) ? at : null;
        let readAt = null;
        if (namedMessage) {
            const target = await this._findMessage(channel, messageId);
            if (target)
                readAt = target.timestamp;
        }
        if (readAt === null)
            readAt = fallback;
        if (readAt === null) {
            if (namedMessage) {
                // They named a message nobody can find and offered no usable
                // fallback time. Stamping `now` would silently mark the
                // channel read to this instant, which is the one wrong
                // answer here.
                this.sendError(clientId, 'No such message', ErrorCodes.CHAT_NOT_FOUND, channel);
                return;
            }
            readAt = now.toISOString();
        }
        // No cursors in the future, however the clock on the client is set.
        if (Date.parse(readAt) > now.getTime())
            readAt = now.toISOString();
        const receipt = {
            channel,
            userId,
            readAt,
            updatedAt: now.toISOString(),
            ...(identity?.displayName ? { displayName: identity.displayName } : {}),
        };
        let stored;
        try {
            stored = await this.readReceiptStore.advance(receipt);
        }
        catch (err) {
            this.logger.error('ChatReadReceiptStore advance failed:', err && err.message);
            return;
        }
        if (!stored)
            return; // already at or past this point — nothing happened
        const frame = {
            type: 'chat',
            action: 'readReceipt',
            channel,
            userId: stored.userId,
            ...(stored.displayName ? { displayName: stored.displayName } : {}),
            readAt: stored.readAt,
            updatedAt: stored.updatedAt,
            timestamp: stored.updatedAt,
        };
        if (audience.mode === 'readers') {
            // The store write can outlive a revocation: ask the reader's read
            // authority once more, then fan out with no publisher — every
            // recipient (the reader's own tabs included) is re-checked by the
            // router, so a "seen by" never reaches someone who lost access.
            if (this.messageRouter.getClientData && this.messageRouter.getClientData(clientId)?.userContext !== context)
                return;
            if (!(await (0, channelAccess_1.routerPermits)(this.messageRouter, 'subscribe', clientId, channel, { service: 'chat', clientChannel: channel })))
                return;
            await this.messageRouter.sendToChannel(channel, frame);
        }
        else {
            // To the whole channel INCLUDING the reader, the way an edit goes
            // out: their other tabs need the accepted (clamped, monotonic) value
            // rather than whatever each of them believed it sent.
            await this._broadcastFrame(channel, frame, clientId);
        }
        if (this.onReadReceipt) {
            try {
                this.onReadReceipt({ channel, receipt: stored });
            }
            catch (hookErr) {
                this.logger.error('onReadReceipt hook threw (ignored):', hookErr);
            }
        }
        if (this.unread)
            await this._clearUnread(channel, stored.userId, stored.readAt);
    }
    /**
     * `{action:'receipts', channel}` → the channel's cursors, to the sender.
     * Always answers, including when receipts are off here — `enabled:false`
     * with a reason is what lets a client stop sending `read` and say why
     * instead of showing an empty list that looks like "nobody has read it".
     */
    async handleReceipts(clientId, requestFrame) {
        const { channel } = requestFrame;
        const context = this.messageRouter.getClientData?.(clientId)?.userContext;
        if (!channel || typeof channel !== 'string') {
            this.sendError(clientId, 'Channel is required', ErrorCodes.CHAT_BAD_REQUEST, channel);
            return;
        }
        const identity = this._resolveIdentity(clientId, requestFrame);
        if (!this._checkDmMembership(clientId, channel, identity))
            return;
        if (!(await this._checkMembership(clientId, channel, identity)))
            return;
        const frame = await this._receiptsFrame(channel);
        if (await this.mayDeliverRead(clientId, channel, context, undefined, requestFrame))
            this.sendToClient(clientId, frame);
    }
    /** The full-state receipts frame — the reply to `receipts` and the broadcast after a roster change. */
    async _receiptsFrame(channel) {
        const audience = await this._receiptsAudience(channel);
        return {
            type: 'chat',
            action: 'receipts',
            channel,
            enabled: audience.enabled,
            ...(audience.enabled ? {} : { reason: audience.reason }),
            ...(audience.enabled && audience.mode === 'readers' ? { mode: 'readers' } : {}),
            limit: this.receiptsMaxMembers,
            receipts: audience.enabled
                ? (await this.listReadReceipts(channel)).map((r) => ({
                    userId: r.userId,
                    ...(r.displayName ? { displayName: r.displayName } : {}),
                    readAt: r.readAt,
                    updatedAt: r.updatedAt,
                }))
                : [],
            timestamp: new Date().toISOString(),
        };
    }
    /**
     * The roster changed, so the receipts a client holds may be wrong in two
     * ways at once — a person is gone, and the channel may have crossed the
     * size line in either direction. Full state to everyone, like
     * `_broadcastMembers` beside it, rather than an incremental frame per
     * difference.
     */
    async _broadcastReceipts(channel, requesterClientId) {
        const context = this.messageRouter.getClientData?.(requesterClientId)?.userContext;
        if (!this.readReceiptStore)
            return;
        const frame = await this._receiptsFrame(channel);
        if (await this.mayDeliverRead(requesterClientId, channel, context))
            this.sendToClient(requesterClientId, frame);
        await this.messageRouter.sendToChannel(channel, frame, requesterClientId);
    }
    /** Someone left or was removed: their cursor goes with them. Never fails the removal. */
    async _forgetReceipt(channel, userId) {
        if (!this.readReceiptStore)
            return;
        try {
            await this.readReceiptStore.deleteReceipt(channel, userId);
        }
        catch (err) {
            this.logger.error('ChatReadReceiptStore delete failed:', err && err.message);
        }
    }
    async _persistMessage(messageData) {
        await this.chatStore.putMessage(messageData);
    }
    async _loadHistoryFromStore(channel, limit) {
        try {
            return await this.chatStore.listMessages(channel, limit);
        }
        catch (err) {
            this.logger.error('ChatStore history load failed:', err && err.message);
            return [];
        }
    }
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
    async handleTyping(clientId, frame, scope) {
        const { channel, typing } = frame;
        if (!channel) {
            this.sendError(clientId, 'Channel is required');
            return;
        }
        if (!this.clientChannels.hasSubscription(clientId, channel)) {
            this.sendError(clientId, 'You must join the channel before typing in it');
            return;
        }
        const identity = this._resolveIdentity(clientId, frame);
        if (!this._checkDmMembership(clientId, channel, identity))
            return;
        if (!(await this._checkMembership(clientId, channel, identity, scope)))
            return;
        const out = {
            type: 'chat',
            action: 'typing',
            channel,
            clientId,
            userId: identity?.userId,
            displayName: identity?.displayName,
            typing: typing === true,
            timestamp: new Date().toISOString(),
        };
        await this.messageRouter.sendToChannel(channel, out, clientId, scope?.active ? { publisherClientId: clientId, scope } : { publisherClientId: clientId });
    }
    async broadcastMessage(channel, messageData, publisherClientId, scope) {
        const broadcastMessage = {
            type: 'chat',
            action: 'message',
            channel,
            message: messageData,
            timestamp: new Date().toISOString(),
        };
        const redisAvailable = this.messageRouter.redisAvailable !== false;
        // M3 gap #9: name the publisher so the router enforces CRD publisher
        // authz. excludeClientId stays null → the sender still gets the echo.
        // Older routers (sendToChannel arity < 4) ignore the extra arg
        // harmlessly; new routers run AUTHZ whenever publisherClientId is set.
        if (publisherClientId != null) {
            await this.messageRouter.sendToChannel(channel, broadcastMessage, null, scope?.active ? { publisherClientId, scope } : { publisherClientId });
        }
        else {
            await this.messageRouter.sendToChannel(channel, broadcastMessage);
        }
        if (!redisAvailable) {
            this.logger.debug(`Redis unavailable, message delivered to local clients only`);
        }
        // One path for every post: a client send, postSystemMessage, a host call.
        if (this.unread) {
            const sender = messageData.userId ?? (publisherClientId != null ? this._resolveIdentity(publisherClientId)?.userId : undefined);
            await this.noteMessagePosted(channel, messageData, { ...(sender ? { sender } : {}), ...(scope ? { scope } : {}) });
        }
    }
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
    async noteMessagePosted(channel, message, opts = {}) {
        const cfg = this.unread;
        if (!cfg || !this._unreadOptedIn(channel))
            return [];
        try {
            const inbox = this._unreadInbox();
            if (!inbox)
                return [];
            const sender = opts.sender ?? message.userId;
            const cursors = (await this.listReadReceipts(channel, opts.scope)).filter((c) => c.userId !== sender);
            if (!cursors.length)
                return [];
            const live = cfg.live ? await cfg.live(channel, cursors.map((c) => c.userId), opts.scope) : null;
            const window = cfg.window ?? unread_1.DEFAULT_UNREAD_WINDOW;
            const recent = await this.getChannelHistory(channel, window);
            const messages = recent.some((m) => m.id === message.id) ? recent : [...recent, message];
            const given = [];
            for (const cursor of cursors) {
                if (live?.has(cursor.userId))
                    continue;
                const unseen = messages.filter((m) => (m.userId ?? m.clientId) !== cursor.userId && m.timestamp > cursor.readAt && !m.deletedAt).length;
                if (unseen < 1)
                    continue;
                const id = cfg.itemId(channel, cursor.readAt);
                if ((await inbox.listForUser(cursor.userId)).some((n) => n.id === id))
                    continue;
                const content = await cfg.describe({ channel, message, ...(opts.senderName ? { senderName: opts.senderName } : {}), recipient: cursor.userId });
                if (!content)
                    continue;
                // READ ADMISSION: the verdict is made now, for this recipient, and not
                // taken from the listing above (which may be a moment old).
                if (!await this._readsNow(channel, cursor.userId, opts.scope))
                    continue;
                await inbox.notifyUser(cursor.userId, {
                    id,
                    type: content.type ?? 'message',
                    title: content.title,
                    ...(content.body !== undefined ? { body: content.body } : {}),
                    timestamp: message.timestamp,
                    channel,
                    payload: { ...(content.payload ?? {}), [unread_1.CHAT_UNREAD_MARKER]: channel },
                    ...(content.action ? { action: content.action } : {}),
                });
                given.push(cursor.userId);
            }
            return given;
        }
        catch (err) {
            this.logger.error('unread items failed (ignored):', err && err.message);
            return [];
        }
    }
    /** The cursor moved: this holder's unread items for `channel` at or before `readAt` are read. */
    async _clearUnread(channel, userId, readAt) {
        const cfg = this.unread;
        if (!cfg || !this._unreadOptedIn(channel))
            return [];
        try {
            const inbox = this._unreadInbox();
            if (!inbox)
                return [];
            const isItem = cfg.isItem ?? unread_1.defaultIsItem;
            const ids = (await inbox.listForUser(userId))
                .filter((n) => !n.read && isItem(n, channel) && (n.timestamp ?? '') <= readAt)
                .map((n) => n.id);
            if (ids.length)
                await inbox.markReadForUser(userId, ids);
            return ids;
        }
        catch (err) {
            this.logger.error('unread clear failed (ignored):', err && err.message);
            return [];
        }
    }
    /** `unread.channels` (0.120.1): does this channel keep unread items? Default yes; a throw is no. */
    _unreadOptedIn(channel) {
        const pick = this.unread?.channels;
        if (!pick)
            return true;
        try {
            return pick(channel) === true;
        }
        catch (err) {
            this.logger.error('unread.channels hook threw (channel skipped):', err && err.message);
            return false;
        }
    }
    _unreadInbox() {
        const n = this.unread?.notify;
        const inbox = typeof n === 'function' ? n() : n;
        return inbox && typeof inbox.notifyUser === 'function' ? inbox : null;
    }
    /** Does `userId` read `channel` right now? Asked of the host every time; fails closed. */
    async _readsNow(channel, userId, scope) {
        const audience = await this._receiptsAudience(channel);
        if (!audience.enabled)
            return false;
        if (audience.mode === 'members')
            return audience.members.includes(userId);
        if (!this.currentReaders)
            return true;
        try {
            return new Set(await this.currentReaders(channel, [userId], scope)).has(userId);
        }
        catch {
            return false;
        }
    }
    /**
     * Resolve the sender identity for a connection, or null. A throwing
     * resolver is logged and treated as "no identity" — which the dm gate
     * below turns into a fail-closed rejection.
     */
    _resolveIdentity(clientId, frame) {
        let base = null;
        if (this.identityResolver) {
            try {
                base = this.identityResolver(clientId) ?? null;
            }
            catch (err) {
                this.logger.error(`identityResolver threw for client ${clientId}:`, err);
                base = null;
            }
        }
        // The connection's auth context (attachRealtime's `auth` result):
        // an explicit `resolveSender` decides outright; otherwise it fills
        // whatever the identityResolver left out (attach's default resolver
        // yields only a userId, so this is where the name comes from).
        const auth = (0, senderIdentity_1.resolveAuthSender)(this.messageRouter, clientId, frame, this.resolveSender, (err) => this.logger.error(`resolveSender threw for client ${clientId}:`, err));
        if (!auth)
            return base;
        if (this.resolveSender) {
            return { userId: auth.userId, displayName: auth.displayName, avatarUrl: auth.avatarUrl };
        }
        const out = { userId: base?.userId ?? auth.userId };
        const displayName = base?.displayName ?? auth.displayName;
        const avatarUrl = base?.avatarUrl ?? auth.avatarUrl;
        if (displayName !== undefined)
            out.displayName = displayName;
        if (avatarUrl !== undefined)
            out.avatarUrl = avatarUrl;
        return out;
    }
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
    _checkAttachments(clientId, channel, metadata) {
        if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata))
            return metadata;
        if (!Object.prototype.hasOwnProperty.call(metadata, 'attachments'))
            return metadata;
        const checked = (0, attachments_1.normalizeChatAttachments)(metadata.attachments, this.attachmentUrlFor);
        if (!checked.ok) {
            this.sendError(clientId, checked.reason, ErrorCodes.CHAT_BAD_ATTACHMENT, channel);
            return null;
        }
        return { ...metadata, attachments: checked.attachments };
    }
    _checkDmMembership(clientId, channel, identity) {
        if (!this.enforceDmMembership)
            return true;
        if (!(0, dmChannels_1.isDmChatChannel)(channel))
            return true;
        // Hashed groups name no members: the host's index must, or nobody is
        // let in (0.146.0 — they used to be open to anyone). A malformed
        // member-addressed name is refused the same way.
        let members = (0, dmChannels_1.dmChannelMembers)(channel);
        if (!members && (0, dmChannels_1.dmChannelKind)(channel) === 'dmg' && this.resolveDmGroupMembers) {
            try {
                const resolved = this.resolveDmGroupMembers(channel);
                members = Array.isArray(resolved) ? resolved.filter((u) => typeof u === 'string' && u.length > 0) : null;
            }
            catch (err) {
                this.logger.error(`resolveDmGroupMembers threw for ${channel}; refusing`, err);
                members = null;
            }
        }
        const userId = identity?.userId;
        if (!members || !userId || !members.includes(userId)) {
            this.sendError(clientId, 'You are not a member of this direct-message channel', ErrorCodes.CHAT_DM_FORBIDDEN, channel);
            return false;
        }
        return true;
    }
    generateMessageId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }
    sendToClient(clientId, message) {
        if (!this.messageRouter)
            throw new Error('ChatService: messageRouter is required');
        this.messageRouter.sendToClient(clientId, message);
    }
    sendError(clientId, message, errorCode = ErrorCodes.SERVICE_INTERNAL_ERROR, channel, extra = {}) {
        const errorResponse = createErrorResponse(errorCode, message, {
            service: 'chat',
            clientId,
            ...(channel ? { channel } : {}),
            ...extra,
        });
        this.sendToClient(clientId, {
            type: 'error',
            service: 'chat',
            ...(channel ? { channel } : {}),
            ...errorResponse,
        });
        if (this.metricsCollector && typeof this.metricsCollector.recordError === 'function') {
            this.metricsCollector.recordError(errorCode);
        }
    }
    // Client lifecycle methods
    async onClientConnect(clientId) {
        this.logger.debug(`Client ${clientId} connected to chat service`);
    }
    async onClientDisconnect(clientId) {
        const channels = this.clientChannels.removeClient(clientId);
        for (const channel of channels) {
            if (this.isDistributed && this.messageRouter.unsubscribeFromChannel) {
                try {
                    await this.messageRouter.unsubscribeFromChannel(clientId, channel);
                }
                catch (error) {
                    this.logger.error(`Error unsubscribing client ${clientId} from channel ${channel}:`, error);
                }
            }
        }
        this.logger.debug(`Client ${clientId} disconnected from chat service`);
    }
    // Service lifecycle methods
    async shutdown() {
        await this._cleanupSweep.stop();
        this.clientChannels.clear();
        this.channelCaches.clear();
        this.logger.info('Chat service shut down');
    }
    // Utility methods for debugging/monitoring
    getStats() {
        let totalMessages = 0;
        for (const cache of this.channelCaches.values()) {
            totalMessages += cache.size;
        }
        return {
            connectedClients: this.clientChannels.size,
            activeChannels: this.channelCaches.size,
            totalMessages,
            isDistributed: this.isDistributed,
        };
    }
}
exports.ChatService = ChatService;
exports.default = ChatService;
//# sourceMappingURL=ChatService.js.map
// realtime-modules/src/chat/types.ts
//
// Wire-shape types for the chat feature. These are the canonical envelope
// shapes the lifted ChatService emits/consumes — adapters in consumer
// services must round-trip them byte-for-byte.

/**
 * Persisted chat message. Lifted from the implicit shape gateway's
 * chat-service.ts has been writing/reading for ~6 months:
 *
 *   - `id` is the application-generated message id (see
 *     `ChatService.generateMessageId`); doubles as the DynamoDB sort key
 *     (`messageId` attribute) in the gateway DDB adapter.
 *   - `clientId` is the connection id of the sender, NOT the user id. The
 *     gateway authz layer maps it to a user upstream of the service.
 *   - `userId` (added v0.23.0) is the AUTHENTICATED SUBJECT of the sender
 *     (e.g. `dev-hank`) — stable across reconnects, unlike `clientId`
 *     which is minted per WebSocket connection. It is stamped by
 *     ChatService at send time when an `identityResolver` is configured;
 *     messages sent without a resolver (and all pre-v0.23.0 history)
 *     simply lack the field, so it is optional everywhere.
 *   - `channel` is the DDB partition key (`channelId` attribute).
 *   - `metadata` is JSON-stringified at the storage boundary and
 *     truncated by `validateMetadata` (key count + serialized size caps).
 *   - `timestamp` is an ISO-8601 string for human readability; the DDB
 *     TTL field is computed at persist time and is NOT part of the
 *     message envelope.
 */
export interface ChatMessage {
    id: string;
    clientId: string;
    /**
     * Authenticated user id of the sender (the auth subject, e.g.
     * `dev-hank`). Distinct from `clientId`, which is a per-CONNECTION id
     * that changes on every reconnect. Present only when the owning
     * ChatService was configured with an `identityResolver` that yielded
     * a userId for the sending connection.
     */
    userId?: string;
    channel: string;
    message: string;
    metadata?: Record<string, unknown>;
    timestamp: string;
    /** ISO: the author changed the text after sending (Teams "Edited"). */
    editedAt?: string;
    /** ISO: the author took it back. The record stays, text empty, metadata {deleted:true}. */
    deletedAt?: string;
}

/**
 * 0.158.0: who took a message down when it was not its author. Stored on the
 * removed message's `metadata.moderation` (beside `deleted: true`) and carried
 * on the `messageDeleted` frame, so a UI can say "Removed by a moderator".
 */
export interface ChatModeration {
    /** The host's id for whoever removed it. */
    removedBy: string;
    /** ISO. */
    removedAt: string;
    /** Free text the moderator gave, at most 500 characters. */
    reason?: string;
}

/** The moderation record on a message, or null when its author deleted it (or nobody did). */
export function messageModeration(message: { metadata?: Record<string, unknown> } | null | undefined): ChatModeration | null {
    const m = message?.metadata?.moderation;
    if (!m || typeof m !== 'object') return null;
    const r = m as Record<string, unknown>;
    if (typeof r.removedBy !== 'string' || typeof r.removedAt !== 'string') return null;
    return { removedBy: r.removedBy, removedAt: r.removedAt, ...(typeof r.reason === 'string' ? { reason: r.reason } : {}) };
}

/** What an edit or a delete changes on a stored message. */
export interface ChatMessagePatch {
    message?: string;
    metadata?: Record<string, unknown>;
    editedAt?: string;
    deletedAt?: string;
}

/**
 * Query parameters for retrieving channel history.
 *
 * `limit` is a soft cap — implementations may return fewer (e.g. the LRU
 * cache only holds CHAT_MAX_MESSAGES_PER_CHANNEL entries; an empty DDB
 * table returns 0). Returned messages are chronological (oldest first).
 */
export interface ChatHistoryQuery {
    channel: string;
    limit?: number;
}

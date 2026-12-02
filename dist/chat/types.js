"use strict";
// realtime-modules/src/chat/types.ts
//
// Wire-shape types for the chat feature. These are the canonical envelope
// shapes the lifted ChatService emits/consumes — adapters in consumer
// services must round-trip them byte-for-byte.
Object.defineProperty(exports, "__esModule", { value: true });
exports.messageModeration = messageModeration;
/** The moderation record on a message, or null when its author deleted it (or nobody did). */
function messageModeration(message) {
    const m = message?.metadata?.moderation;
    if (!m || typeof m !== 'object')
        return null;
    const r = m;
    if (typeof r.removedBy !== 'string' || typeof r.removedAt !== 'string')
        return null;
    return { removedBy: r.removedBy, removedAt: r.removedAt, ...(typeof r.reason === 'string' ? { reason: r.reason } : {}) };
}
//# sourceMappingURL=types.js.map
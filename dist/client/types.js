"use strict";
// realtime-modules/src/client/types.ts
//
// Minimal contract types the client hooks (useCRDT / useYjsDoc) consume.
// These mirror the subset of gateway types the originals depend on
// (frontend/src/types/gateway.ts and frontend/src/hooks/useWebSocket.ts).
// Consumers passing their own WebSocket wiring should satisfy these shapes.
Object.defineProperty(exports, "__esModule", { value: true });
exports.removedByModerator = removedByModerator;
/**
 * 0.158.0: the moderation record of a removed message, or null when its author
 * deleted it (or it stands). A UI says "Removed by a moderator" when non-null.
 */
function removedByModerator(message) {
    const m = message?.metadata?.moderation;
    if (!m || typeof m !== 'object')
        return null;
    const r = m;
    if (typeof r.removedBy !== 'string' || typeof r.removedAt !== 'string')
        return null;
    return { removedBy: r.removedBy, removedAt: r.removedAt, ...(typeof r.reason === 'string' ? { reason: r.reason } : {}) };
}
//# sourceMappingURL=types.js.map
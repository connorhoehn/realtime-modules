"use strict";
// realtime-modules/src/client/useChat.ts
//
// useChat(channel) — React hook for gateway chat.
//
// Returns:
//   messages    — accumulated ChatMessage[] for the channel (newest last)
//   sendMessage — post a text message to the channel
//   loadHistory — explicitly re-request message history over the WS
//
// WIRE CONTRACT (gateway-real, verified against the gateway's installed
// ChatService.handleAction — hub#1497): the chat verbs are
// join | leave | send | history. The previously sent 'subscribe' was NEVER
// accepted ("Unknown chat action: subscribe"), and `send` requires a prior
// `join` on the channel ("You must join the channel before sending
// messages"). The hook therefore joins its channel on mount / channel
// change and leaves on cleanup. `join` auto-pushes recent channel history
// (chat/history frame) when any exists, so no explicit history request is
// sent on join — loadHistory remains for explicit re-fetch.
//
// Inbound frame shapes (gateway ChatService send-backs):
//   { type: 'chat', action: 'message', channel, message: ChatMessage }
//   { type: 'chat', action: 'history', channel, messages: ChatMessage[] }
//   { type: 'chat', action: 'joined'|'left'|'sent', channel }  // acks — ignored
// Legacy flat shapes ({ type: 'chat:message' } / { type: 'chat:history' })
// are still parsed as a fallback for non-gateway servers.
//
// Outbound frames (canonical declarations: @connorhoehn/event-catalog
// client-frames v0.3.56 — client.chat.join / client.chat.send /
// client.chat.history; `leave` is the verified gateway verb but has no EC
// declaration yet, so its send-site carries no `satisfies` annotation):
//   { service: 'chat', action: 'join',    channel }
//   { service: 'chat', action: 'leave',   channel }
//   { service: 'chat', action: 'send',    channel, message: string }
//   { service: 'chat', action: 'history', channel, limit?: number }
//     (limit omitted → gateway falls back to its configured default)
Object.defineProperty(exports, "__esModule", { value: true });
exports.useChat = useChat;
const react_1 = require("react");
const GatewaySocketProvider_1 = require("./GatewaySocketProvider");
/** How long a peer stays "typing" after their last signal. */
const TYPING_TTL_MS = 4_000;
/** How often a composing client re-announces itself. Under the TTL, so a steady typist never lapses. */
const TYPING_RESEND_MS = 2_500;
function useChat(channel) {
    const { send, onMessage, sessionEpoch } = (0, GatewaySocketProvider_1.useGateway)();
    const [messages, setMessages] = (0, react_1.useState)([]);
    // Peers composing: connection id → { name, expiresAt }. Keyed by the
    // CONNECTION, so two tabs of one person count once each and each lapses
    // on its own.
    const typingRef = (0, react_1.useRef)(new Map());
    const [typingUsers, setTypingUsers] = (0, react_1.useState)([]);
    const publishTyping = (0, react_1.useCallback)(() => {
        const now = Date.now();
        const names = [];
        const seen = new Set();
        for (const [id, entry] of typingRef.current) {
            if (entry.expiresAt <= now) {
                typingRef.current.delete(id);
                continue;
            }
            if (seen.has(entry.name))
                continue;
            seen.add(entry.name);
            names.push(entry.name);
        }
        setTypingUsers((prev) => (prev.length === names.length && prev.every((n, i) => n === names[i]) ? prev : names));
    }, []);
    // Lapse on a timer, since no frame announces "stopped" when a tab closes.
    (0, react_1.useEffect)(() => {
        const t = setInterval(publishTyping, 1_000);
        return () => clearInterval(t);
    }, [publishTyping]);
    // Keep channel in a ref so the message handler always sees the latest value
    // without needing to be re-registered on every channel change.
    const channelRef = (0, react_1.useRef)(channel);
    (0, react_1.useEffect)(() => {
        channelRef.current = channel;
    }, [channel]);
    // Register inbound handler once; channel filtering uses channelRef.
    (0, react_1.useEffect)(() => {
        const unsubscribe = onMessage((msg) => {
            if (msg.channel !== channelRef.current)
                return;
            const raw = msg;
            // Gateway-real envelopes: { type: 'chat', action: 'message'|'history' }.
            if (msg.type === 'chat') {
                if (msg.action === 'message') {
                    // Broadcast — the ChatMessage is nested under `message`.
                    const entry = asChatMessageRaw(raw.message);
                    if (entry) {
                        setMessages((prev) => [...prev, entry]);
                    }
                }
                else if (msg.action === 'history') {
                    // History payload (explicit request OR auto-push on join) —
                    // replace current state with the ordered list.
                    const list = Array.isArray(raw.messages) ? raw.messages : [];
                    const parsed = list.map(asChatMessageRaw).filter(Boolean);
                    setMessages(parsed);
                }
                else if (msg.action === 'messageUpdated') {
                    const entry = asChatMessageRaw(raw.message);
                    if (entry) {
                        setMessages((prev) => prev.map((m) => (m.id === entry.id ? entry : m)));
                    }
                }
                else if (msg.action === 'messageDeleted') {
                    const id = typeof raw.messageId === 'string' ? raw.messageId : null;
                    const deletedAt = typeof raw.deletedAt === 'string' ? raw.deletedAt : new Date().toISOString();
                    const moderation = raw.moderation && typeof raw.moderation === 'object' ? raw.moderation : null;
                    if (id) {
                        const metadata = moderation ? { deleted: true, moderation } : { deleted: true };
                        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, message: '', metadata, deletedAt } : m)));
                    }
                }
                else if (msg.action === 'typing') {
                    // A peer composing (or done). The server never echoes our own.
                    const id = typeof raw.clientId === 'string' ? raw.clientId : null;
                    if (id) {
                        if (raw.typing === true) {
                            const name = (typeof raw.displayName === 'string' && raw.displayName)
                                || (typeof raw.userId === 'string' && raw.userId)
                                || 'Someone';
                            typingRef.current.set(id, { name, expiresAt: Date.now() + TYPING_TTL_MS });
                        }
                        else {
                            typingRef.current.delete(id);
                        }
                        publishTyping();
                    }
                }
                // 'joined' / 'left' / 'sent' acks need no state change.
                return;
            }
            // Legacy flat shapes (non-gateway servers) — kept as a fallback.
            if (msg.type === 'chat:message') {
                const entry = asChatMessage(msg);
                if (entry) {
                    setMessages((prev) => [...prev, entry]);
                }
            }
            else if (msg.type === 'chat:history') {
                const list = Array.isArray(raw.messages) ? raw.messages : [];
                const parsed = list.map(asChatMessageRaw).filter(Boolean);
                setMessages(parsed);
            }
        });
        return unsubscribe;
    }, [onMessage]);
    // Join / leave the chat channel when it changes. The gateway requires a
    // join before send, and the join auto-pushes recent history (arriving as
    // a chat/history frame), so no explicit history request is needed here.
    // The channel this effect last ran for, so a re-run can tell a channel
    // change from a reconnect. A different channel starts fresh; the same
    // channel on a new session should come back the way the reader left it.
    const joinedChannelRef = (0, react_1.useRef)(null);
    (0, react_1.useEffect)(() => {
        const reconnected = joinedChannelRef.current === channel;
        joinedChannelRef.current = channel;
        if (!reconnected) {
            loadedHistoryRef.current = false;
            lastHistoryLimitRef.current = undefined;
        }
        setMessages([]);
        typingRef.current.clear();
        setTypingUsers([]);
        typingSentRef.current = { typing: false, at: 0 };
        send({
            service: 'chat',
            action: 'join',
            channel,
        });
        // Join auto-pushes the server's joinHistoryLimit — 20 by default — and a
        // history frame REPLACES the list. So a reader who had asked for more
        // than that would silently drop back to 20 on every reconnect, losing
        // whatever they were reading, with nothing to tell them it happened.
        // Ask again for the depth they chose.
        if (reconnected && loadedHistoryRef.current) {
            const frame = {
                service: 'chat',
                action: 'history',
                channel,
            };
            if (lastHistoryLimitRef.current !== undefined) {
                frame.limit = lastHistoryLimitRef.current;
            }
            send(frame);
        }
        return () => {
            send({
                service: 'chat',
                action: 'leave',
                channel,
            });
        };
        // sessionEpoch: a reconnect is a NEW server-side connection that has
        // joined nothing. Keyed only on `send` — a stable callback — this effect
        // would never fire again, and the hook would sit silently unsubscribed
        // while connectionState reads 'connected'.
    }, [channel, send, sessionEpoch]);
    // What the caller last asked loadHistory for, so a reconnect can ask again
    // for the same depth rather than dropping back to the join push.
    const loadedHistoryRef = (0, react_1.useRef)(false);
    const lastHistoryLimitRef = (0, react_1.useRef)(undefined);
    // What this connection last told the channel about its own composing.
    const typingSentRef = (0, react_1.useRef)({ typing: false, at: 0 });
    const setTyping = (0, react_1.useCallback)((typing) => {
        const now = Date.now();
        const last = typingSentRef.current;
        if (typing) {
            if (last.typing && now - last.at < TYPING_RESEND_MS)
                return;
        }
        else if (!last.typing) {
            return;
        }
        typingSentRef.current = { typing, at: now };
        send({
            service: 'chat',
            action: 'typing',
            channel: channelRef.current,
            typing,
        });
    }, [send]);
    const sendMessage = (0, react_1.useCallback)((text, metadata) => {
        send({
            service: 'chat',
            action: 'send',
            channel: channelRef.current,
            message: text,
            ...(metadata ? { metadata } : {}),
        });
        // A sent message ends the composing, and the others should not wait
        // out the lapse to see that.
        if (typingSentRef.current.typing) {
            typingSentRef.current = { typing: false, at: Date.now() };
            send({ service: 'chat', action: 'typing', channel: channelRef.current, typing: false });
        }
    }, [send]);
    const loadHistory = (0, react_1.useCallback)((limit) => {
        // limit is optional pass-through — when omitted the gateway falls
        // back to its configured default history limit.
        const frame = {
            service: 'chat',
            action: 'history',
            channel: channelRef.current,
        };
        if (limit !== undefined)
            frame.limit = limit;
        // Remembered so a reconnect can restore the same depth — see the join
        // effect. A history frame REPLACES the list, and join pushes only the
        // server's joinHistoryLimit (20 by default), so without this a reader
        // who had loaded 200 messages is silently cut back to 20 the moment
        // the network blips.
        lastHistoryLimitRef.current = limit;
        loadedHistoryRef.current = true;
        send(frame);
    }, [send]);
    const editMessage = (0, react_1.useCallback)((messageId, text, metadata) => {
        send({
            service: 'chat',
            action: 'edit',
            channel: channelRef.current,
            messageId,
            message: text,
            ...(metadata ? { metadata } : {}),
        });
    }, [send]);
    const deleteMessage = (0, react_1.useCallback)((messageId) => {
        send({
            service: 'chat',
            action: 'delete',
            channel: channelRef.current,
            messageId,
        });
    }, [send]);
    const removeMessage = (0, react_1.useCallback)((messageId, reason) => {
        // No event-catalog declaration yet, so no `satisfies` (like `leave`).
        send({
            service: 'chat',
            action: 'removeMessage',
            channel: channelRef.current,
            messageId,
            ...(reason ? { reason } : {}),
        });
    }, [send]);
    return { messages, sendMessage, loadHistory, typingUsers, setTyping, editMessage, deleteMessage, removeMessage };
}
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/** Cast a GatewayMessage (typed as index type) to a ChatMessage, or null. */
function asChatMessage(msg) {
    return asChatMessageRaw(msg);
}
function asChatMessageRaw(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const m = raw;
    if (typeof m.id !== 'string' || typeof m.clientId !== 'string')
        return null;
    if (typeof m.channel !== 'string' || typeof m.message !== 'string')
        return null;
    if (typeof m.timestamp !== 'string')
        return null;
    return {
        id: m.id,
        clientId: m.clientId,
        userId: typeof m.userId === 'string' ? m.userId : undefined,
        channel: m.channel,
        message: m.message,
        metadata: typeof m.metadata === 'object' && m.metadata !== null
            ? m.metadata
            : undefined,
        timestamp: m.timestamp,
        ...(typeof m.editedAt === 'string' ? { editedAt: m.editedAt } : {}),
        ...(typeof m.deletedAt === 'string' ? { deletedAt: m.deletedAt } : {}),
    };
}
//# sourceMappingURL=useChat.js.map
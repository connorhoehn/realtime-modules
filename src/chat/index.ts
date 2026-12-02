// realtime-modules/src/chat/index.ts
//
// Subpath entry — `@connorhoehn/realtime-modules/chat`.
//
// Lifted from gateway/src/realtime-fanout/chat-service.ts in Wave 2 / Cut 2.
// Consumers wire a `ChatStore` (defaults to InMemoryChatStore) and a
// `ChatMessageRouter` and get a ready-to-go ChatService.

import ChatService, {
    type ChatServiceOpts,
    type ChatMessageRouter,
    type ChatLogger,
    type ChatSenderIdentity,
    type ChatMessageHookInfo,
    type ChatIdentityResolver,
    type ChatCursorMode,
    type ChatReceiptsAudience,
} from './ChatService';
import { ChatManifest } from './manifest';
import { InMemoryChatStore } from './ChatStore';
import { MemoryChatReadReceiptStore } from './ChatReadReceiptStore';
import { MemoryChatMembershipStore, historyFloorFor, parseHistoryChoice, memberView, MAX_HISTORY_DAYS } from './ChatMembershipStore';
import { SubscriptionTracker } from './SubscriptionTracker';
import {
    isDmChatChannel,
    dmChatChannelFor,
    dmChannelMembers,
    dmChannelKind,
    DM_CHANNEL_PREFIX,
    DM_GROUP_CHANNEL_PREFIX,
    DM_CHANNEL_NAME_MAX_LENGTH,
} from './dmChannels';

export {
    ChatService,
    ChatManifest,
    InMemoryChatStore,
    MemoryChatReadReceiptStore,
    MemoryChatMembershipStore,
    historyFloorFor,
    parseHistoryChoice,
    memberView,
    MAX_HISTORY_DAYS,
    SubscriptionTracker,
    // dm channel naming helpers (v0.23.0)
    isDmChatChannel,
    dmChatChannelFor,
    dmChannelMembers,
    dmChannelKind,
    DM_CHANNEL_PREFIX,
    DM_GROUP_CHANNEL_PREFIX,
    DM_CHANNEL_NAME_MAX_LENGTH,
};

export type { ChatServiceOpts, ChatMessageRouter, ChatLogger, ChatSenderIdentity, ChatIdentityResolver, ChatMessageHookInfo, ChatCursorMode, ChatReceiptsAudience };
export type { ChatStore } from './ChatStore';
export type { ChatReadReceipt, ChatReadReceiptStore } from './ChatReadReceiptStore';
export type { ChatMembershipStore, ChatMember, ChatMemberRole, ChatMemberView, ChatHistoryChoice } from './ChatMembershipStore';
export type { ChatMessage, ChatHistoryQuery, ChatMessagePatch, ChatModeration } from './types';
export { messageModeration } from './types';
export { MAX_MODERATION_REASON_LENGTH } from './ChatService';
export type { ChatModerationRequest, ChatModerationResult, ChatOwnershipTransferResult } from './ChatService';
export { MemoryChatPinsStore, PIN_PREVIEW_MAX } from './ChatPinsStore';
export type { ChatPinInput, ChatPinsStore, PinnedMessage } from './ChatPinsStore';

export { parseChatPluginMessage } from './pluginMessage';
export type { ChatPluginInput, ParsedChatPluginMessage, ChatPluginFrameMessage } from './pluginMessage';

export default ChatService;
export type { ChatUnreadOpts, ChatUnreadInbox, ChatUnreadItem, ChatUnreadContent } from './unread';

// 0.146.0: attachments are issued upload ids; the server writes the URL.
export { normalizeChatAttachments, defaultAttachmentUrlFor, MAX_CHAT_ATTACHMENTS } from './attachments';
export type { ChatAttachmentRecord, AttachmentCheck } from './attachments';

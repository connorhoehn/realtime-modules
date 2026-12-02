"use strict";
// realtime-modules/src/chat/index.ts
//
// Subpath entry — `@connorhoehn/realtime-modules/chat`.
//
// Lifted from gateway/src/realtime-fanout/chat-service.ts in Wave 2 / Cut 2.
// Consumers wire a `ChatStore` (defaults to InMemoryChatStore) and a
// `ChatMessageRouter` and get a ready-to-go ChatService.
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_CHAT_ATTACHMENTS = exports.defaultAttachmentUrlFor = exports.normalizeChatAttachments = exports.parseChatPluginMessage = exports.PIN_PREVIEW_MAX = exports.MemoryChatPinsStore = exports.MAX_MODERATION_REASON_LENGTH = exports.messageModeration = exports.DM_CHANNEL_NAME_MAX_LENGTH = exports.DM_GROUP_CHANNEL_PREFIX = exports.DM_CHANNEL_PREFIX = exports.dmChannelKind = exports.dmChannelMembers = exports.dmChatChannelFor = exports.isDmChatChannel = exports.SubscriptionTracker = exports.MAX_HISTORY_DAYS = exports.memberView = exports.parseHistoryChoice = exports.historyFloorFor = exports.MemoryChatMembershipStore = exports.MemoryChatReadReceiptStore = exports.InMemoryChatStore = exports.ChatManifest = exports.ChatService = void 0;
const ChatService_1 = __importDefault(require("./ChatService"));
exports.ChatService = ChatService_1.default;
const manifest_1 = require("./manifest");
Object.defineProperty(exports, "ChatManifest", { enumerable: true, get: function () { return manifest_1.ChatManifest; } });
const ChatStore_1 = require("./ChatStore");
Object.defineProperty(exports, "InMemoryChatStore", { enumerable: true, get: function () { return ChatStore_1.InMemoryChatStore; } });
const ChatReadReceiptStore_1 = require("./ChatReadReceiptStore");
Object.defineProperty(exports, "MemoryChatReadReceiptStore", { enumerable: true, get: function () { return ChatReadReceiptStore_1.MemoryChatReadReceiptStore; } });
const ChatMembershipStore_1 = require("./ChatMembershipStore");
Object.defineProperty(exports, "MemoryChatMembershipStore", { enumerable: true, get: function () { return ChatMembershipStore_1.MemoryChatMembershipStore; } });
Object.defineProperty(exports, "historyFloorFor", { enumerable: true, get: function () { return ChatMembershipStore_1.historyFloorFor; } });
Object.defineProperty(exports, "parseHistoryChoice", { enumerable: true, get: function () { return ChatMembershipStore_1.parseHistoryChoice; } });
Object.defineProperty(exports, "memberView", { enumerable: true, get: function () { return ChatMembershipStore_1.memberView; } });
Object.defineProperty(exports, "MAX_HISTORY_DAYS", { enumerable: true, get: function () { return ChatMembershipStore_1.MAX_HISTORY_DAYS; } });
const SubscriptionTracker_1 = require("./SubscriptionTracker");
Object.defineProperty(exports, "SubscriptionTracker", { enumerable: true, get: function () { return SubscriptionTracker_1.SubscriptionTracker; } });
const dmChannels_1 = require("./dmChannels");
Object.defineProperty(exports, "isDmChatChannel", { enumerable: true, get: function () { return dmChannels_1.isDmChatChannel; } });
Object.defineProperty(exports, "dmChatChannelFor", { enumerable: true, get: function () { return dmChannels_1.dmChatChannelFor; } });
Object.defineProperty(exports, "dmChannelMembers", { enumerable: true, get: function () { return dmChannels_1.dmChannelMembers; } });
Object.defineProperty(exports, "dmChannelKind", { enumerable: true, get: function () { return dmChannels_1.dmChannelKind; } });
Object.defineProperty(exports, "DM_CHANNEL_PREFIX", { enumerable: true, get: function () { return dmChannels_1.DM_CHANNEL_PREFIX; } });
Object.defineProperty(exports, "DM_GROUP_CHANNEL_PREFIX", { enumerable: true, get: function () { return dmChannels_1.DM_GROUP_CHANNEL_PREFIX; } });
Object.defineProperty(exports, "DM_CHANNEL_NAME_MAX_LENGTH", { enumerable: true, get: function () { return dmChannels_1.DM_CHANNEL_NAME_MAX_LENGTH; } });
var types_1 = require("./types");
Object.defineProperty(exports, "messageModeration", { enumerable: true, get: function () { return types_1.messageModeration; } });
var ChatService_2 = require("./ChatService");
Object.defineProperty(exports, "MAX_MODERATION_REASON_LENGTH", { enumerable: true, get: function () { return ChatService_2.MAX_MODERATION_REASON_LENGTH; } });
var ChatPinsStore_1 = require("./ChatPinsStore");
Object.defineProperty(exports, "MemoryChatPinsStore", { enumerable: true, get: function () { return ChatPinsStore_1.MemoryChatPinsStore; } });
Object.defineProperty(exports, "PIN_PREVIEW_MAX", { enumerable: true, get: function () { return ChatPinsStore_1.PIN_PREVIEW_MAX; } });
var pluginMessage_1 = require("./pluginMessage");
Object.defineProperty(exports, "parseChatPluginMessage", { enumerable: true, get: function () { return pluginMessage_1.parseChatPluginMessage; } });
exports.default = ChatService_1.default;
// 0.146.0: attachments are issued upload ids; the server writes the URL.
var attachments_1 = require("./attachments");
Object.defineProperty(exports, "normalizeChatAttachments", { enumerable: true, get: function () { return attachments_1.normalizeChatAttachments; } });
Object.defineProperty(exports, "defaultAttachmentUrlFor", { enumerable: true, get: function () { return attachments_1.defaultAttachmentUrlFor; } });
Object.defineProperty(exports, "MAX_CHAT_ATTACHMENTS", { enumerable: true, get: function () { return attachments_1.MAX_CHAT_ATTACHMENTS; } });
//# sourceMappingURL=index.js.map
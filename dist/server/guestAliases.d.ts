import type { WsAuthContext } from '../server-ws/types';
import type { ClientMessageFilter } from './router';
/** The opaque shape: `p_` and 22 base64url characters (16 random bytes). */
export declare const GUEST_ALIAS_PATTERN: RegExp;
export declare function mintGuestAlias(): string;
/** The shared map: one alias per (scope, real id), and the way back. */
export interface GuestAliasStore {
    /** The alias of `realId` in `scope`, minted on first use. Every caller in the cluster gets the same answer. */
    aliasFor(scope: string, realId: string): Promise<string>;
    /** The real id behind `alias` in `scope`, or null for an alias this scope never minted. */
    realFor(scope: string, alias: string): Promise<string | null>;
    /** Every real id already aliased in `scope` (real id → alias). */
    entries(scope: string): Promise<Record<string, string>>;
}
export declare class InMemoryGuestAliasStore implements GuestAliasStore {
    private fwd;
    private rev;
    aliasFor(scope: string, realId: string): Promise<string>;
    realFor(scope: string, alias: string): Promise<string | null>;
    entries(scope: string): Promise<Record<string, string>>;
}
/** The Redis commands the shared store needs (ioredis or node-redis casing). */
export interface GuestAliasRedis {
    hset(key: string, field: string, value: string): Promise<unknown>;
    hsetnx?(key: string, field: string, value: string): Promise<unknown>;
    hSetNX?(key: string, field: string, value: string): Promise<unknown>;
    hget?(key: string, field: string): Promise<string | null | undefined>;
    hgetall(key: string): Promise<Record<string, string>>;
    expire(key: string, seconds: number): Promise<unknown>;
}
/** Twelve hours: longer than any call; refreshed on every mint. */
export declare const GUEST_ALIAS_TTL_SECONDS: number;
export declare class RedisGuestAliasStore implements GuestAliasStore {
    private redis;
    private ttlSeconds;
    private prefix;
    constructor(redis: GuestAliasRedis, ttlSeconds?: number, prefix?: string);
    private fwdKey;
    private revKey;
    private hget;
    aliasFor(scope: string, realId: string): Promise<string>;
    realFor(scope: string, alias: string): Promise<string | null>;
    entries(scope: string): Promise<Record<string, string>>;
}
export interface GuestAliasingOptions {
    store: GuestAliasStore;
    /** The guest's alias scope, or null for a socket that is not a guest (it then sees real ids). */
    scopeOf(ctx: WsAuthContext | null | undefined): string | null;
    /** Ids never aliased (e.g. a bot's public id). Default: none. */
    keep?(id: string): boolean;
}
export interface GuestAliasing {
    readonly store: GuestAliasStore;
    /** Wrap the host's own last-mile filter (or none): the host's filter runs first, then the aliasing. */
    filterClientMessage(inner?: ClientMessageFilter): ClientMessageFilter;
    /** For `attachRealtime({ transformInbound })`. */
    transformInbound: InboundTransform;
    /** Alias a frame for one guest scope (exported for hosts that send outside the router, and for tests). */
    aliasFrame<T>(scope: string, selfId: string | undefined, frame: T): Promise<T>;
    /** Reverse a guest's frame. */
    unaliasFrame<T>(scope: string, frame: T): Promise<T>;
}
/** Inbound hook: return the (possibly rewritten) frame; throw or return null to drop it. */
export type InboundTransform = (args: {
    clientId: string;
    ctx: WsAuthContext | null;
    message: Record<string, unknown>;
}) => Record<string, unknown> | null | Promise<Record<string, unknown> | null>;
export declare function createGuestAliasing(opts: GuestAliasingOptions): GuestAliasing;
//# sourceMappingURL=guestAliases.d.ts.map
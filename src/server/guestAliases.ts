// Guest aliasing (0.159.0): a guest's socket never reads another person's real user id.
//
// A host admits outsiders (an interview candidate, a visitor) to a call or channel. Every
// frame the library sends names people by their real user id: the caller, the host, a
// participant's media id, a chat author, a presenter. A guest needs to tell those people
// apart, never to learn who they are inside the host's directory.
//
// `createGuestAliasing` gives the host two hooks:
//   - `filterClientMessage` (last-mile, on the node that holds the guest's socket): every
//     real id in a frame bound for a guest is swapped for an opaque alias, in values, inside
//     compound ids (`<userId>-<stamp>`, `<userId>:screen`) and in object keys. The
//     recipient's own id is left alone.
//   - `transformInbound` (before a guest's frame reaches a service): every alias the guest
//     sends back (a target, a `callerId` it echoes) is swapped back for the real id, so the
//     services see real ids exactly as they do today.
// A socket that is not a guest passes through both hooks untouched.
//
// The map lives in a `GuestAliasStore`, scoped by whatever the host's `scopeOf(ctx)` answers
// for the guest (one scope per guest seat, e.g. `interview:<id>:<invite>`). The Redis store
// mints with HSETNX, so every node agrees on one alias per (scope, real id) without talking
// to each other. Aliases are random (16 bytes, base64url, prefix `p_`), never derived from
// the real id, and stable for the scope's life (the TTL is refreshed on every mint).
import { randomBytes } from 'crypto';
import type { WsAuthContext } from '../server-ws/types';
import type { ClientMessageFilter } from './router';

/** The opaque shape: `p_` and 22 base64url characters (16 random bytes). */
export const GUEST_ALIAS_PATTERN = /p_[A-Za-z0-9_-]{22}/g;
const isAlias = (s: string): boolean => /^p_[A-Za-z0-9_-]{22}$/.test(s);

export function mintGuestAlias(): string {
    return `p_${randomBytes(16).toString('base64url')}`;
}

/** The shared map: one alias per (scope, real id), and the way back. */
export interface GuestAliasStore {
    /** The alias of `realId` in `scope`, minted on first use. Every caller in the cluster gets the same answer. */
    aliasFor(scope: string, realId: string): Promise<string>;
    /** The real id behind `alias` in `scope`, or null for an alias this scope never minted. */
    realFor(scope: string, alias: string): Promise<string | null>;
    /** Every real id already aliased in `scope` (real id → alias). */
    entries(scope: string): Promise<Record<string, string>>;
}

export class InMemoryGuestAliasStore implements GuestAliasStore {
    private fwd = new Map<string, Map<string, string>>();
    private rev = new Map<string, Map<string, string>>();
    async aliasFor(scope: string, realId: string): Promise<string> {
        let f = this.fwd.get(scope);
        if (!f) { f = new Map(); this.fwd.set(scope, f); }
        let alias = f.get(realId);
        if (!alias) {
            alias = mintGuestAlias();
            f.set(realId, alias);
            let r = this.rev.get(scope);
            if (!r) { r = new Map(); this.rev.set(scope, r); }
            r.set(alias, realId);
        }
        return alias;
    }
    async realFor(scope: string, alias: string): Promise<string | null> {
        return this.rev.get(scope)?.get(alias) ?? null;
    }
    async entries(scope: string): Promise<Record<string, string>> {
        return Object.fromEntries(this.fwd.get(scope) ?? []);
    }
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
export const GUEST_ALIAS_TTL_SECONDS = 12 * 60 * 60;

export class RedisGuestAliasStore implements GuestAliasStore {
    constructor(private redis: GuestAliasRedis, private ttlSeconds: number = GUEST_ALIAS_TTL_SECONDS, private prefix = 'guest-alias') {}
    private fwdKey(scope: string): string { return `${this.prefix}:fwd:${scope}`; }
    private revKey(scope: string): string { return `${this.prefix}:rev:${scope}`; }
    private async hget(key: string, field: string): Promise<string | null> {
        if (typeof this.redis.hget === 'function') return (await this.redis.hget(key, field)) ?? null;
        return (await this.redis.hgetall(key))?.[field] ?? null;
    }
    async aliasFor(scope: string, realId: string): Promise<string> {
        const fwd = this.fwdKey(scope);
        const existing = await this.hget(fwd, realId);
        if (existing) return existing;
        const minted = mintGuestAlias();
        if (typeof this.redis.hsetnx === 'function') await this.redis.hsetnx(fwd, realId, minted);
        else if (typeof this.redis.hSetNX === 'function') await this.redis.hSetNX(fwd, realId, minted);
        else throw new Error('RedisGuestAliasStore needs HSETNX');
        // Whoever won the race, every node reads the one stored alias back.
        const winner = (await this.hget(fwd, realId)) ?? minted;
        const rev = this.revKey(scope);
        await this.redis.hset(rev, winner, realId);
        await this.redis.expire(fwd, this.ttlSeconds);
        await this.redis.expire(rev, this.ttlSeconds);
        return winner;
    }
    async realFor(scope: string, alias: string): Promise<string | null> {
        return this.hget(this.revKey(scope), alias);
    }
    async entries(scope: string): Promise<Record<string, string>> {
        return (await this.redis.hgetall(this.fwdKey(scope))) ?? {};
    }
}

/**
 * Keys whose string value (or array of strings) is a user id, matched case-insensitively, plus any key ending in
 * `userId` / `userIds`. Only named id fields: a generic word (`from`, `to`, `user`, `host`) also carries states and
 * names (`to: 'running'`, `from: 'milo'`), and aliasing such a word would rewrite every field that holds it.
 */
const ID_KEYS = new Set([
    'userid', 'userids', 'callerid', 'hostuserid', 'targetuserid', 'targetuserids', 'senderid', 'senderuserid',
    'authorid', 'actorid', 'actoruserid', 'ownerid', 'participantid', 'participantids', 'memberid', 'memberids',
    'speakerid', 'activespeakerid', 'inviterid', 'invitedby', 'removedby', 'mutedby', 'presenterid', 'peerid',
    'publisherid', 'subscriberid', 'createdby', 'updatedby', 'deletedby', 'pinnedby', 'resolvedby', 'requestedby',
    'admittedby', 'addedby', 'participantuserids',
]);
/** `by` is a user id in the call module's own frames (an invite's sender, who removed or muted someone); elsewhere it may be a role or a state. */
const CALL_ONLY_ID_KEYS = new Set(['by']);
const isIdKey = (k: string, callFrame: boolean): boolean =>
    ID_KEYS.has(k) || k.endsWith('userid') || k.endsWith('userids') || (callFrame && CALL_ONLY_ID_KEYS.has(k));
/** Objects whose KEYS are user ids. */
const ID_KEYED = new Set(['invites', 'readby']);
/**
 * Fields that may hold a user id inside a longer string (a media id `<userId>-<stamp>:screen`, a channel or lobby
 * named after a person): a known id is replaced inside these as well. Free text (a message, a display name) is
 * never rewritten, so a word that happens to equal an id is left alone.
 */
const isIdBearingKey = (k: string, callFrame: boolean): boolean =>
    isIdKey(k, callFrame) || k.endsWith('id') || k.endsWith('ids') || k === 'channel' || k === 'lobbyname' || k === 'room';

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
export type InboundTransform = (args: { clientId: string; ctx: WsAuthContext | null; message: Record<string, unknown> }) =>
    Record<string, unknown> | null | Promise<Record<string, unknown> | null>;

function collectIds(value: unknown, key: string, out: Set<string>, callFrame: boolean): void {
    if (value == null) return;
    const k = key.toLowerCase();
    if (typeof value === 'string') { if (isIdKey(k, callFrame) && value) out.add(value); return; }
    if (Array.isArray(value)) {
        for (const v of value) {
            if (typeof v === 'string') { if (isIdKey(k, callFrame) && v) out.add(v); }
            else collectIds(v, key, out, callFrame);
        }
        return;
    }
    if (typeof value === 'object') {
        for (const [ck, cv] of Object.entries(value as Record<string, unknown>)) {
            if (ID_KEYED.has(k) && ck) out.add(ck);
            collectIds(cv, ck, out, callFrame);
        }
    }
}

function replaceIn(s: string, pairs: Array<[string, string]>): string {
    let out = s;
    for (const [from, to] of pairs) if (out.includes(from)) out = out.split(from).join(to);
    return out;
}

/** Replace known ids inside id-bearing fields only: whole or inside a compound id; keys only of id-keyed maps. */
function rewrite(value: unknown, pairs: Array<[string, string]>, key: string, callFrame: boolean, idField = false): unknown {
    const k = key.toLowerCase();
    const bearing = idField || isIdBearingKey(k, callFrame);
    if (typeof value === 'string') return bearing ? replaceIn(value, pairs) : value;
    if (Array.isArray(value)) return value.map((v) => rewrite(v, pairs, key, callFrame, bearing));
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        const keyed = ID_KEYED.has(k);
        for (const [ck, cv] of Object.entries(value as Record<string, unknown>)) out[keyed ? replaceIn(ck, pairs) : ck] = rewrite(cv, pairs, ck, callFrame);
        return out;
    }
    return value;
}

/** Longest first, so a compound id is not cut by a shorter id inside it. Ids under 3 characters are matched whole only. */
function orderPairs(map: Map<string, string>): Array<[string, string]> {
    return [...map.entries()].sort((a, b) => b[0].length - a[0].length);
}

export function createGuestAliasing(opts: GuestAliasingOptions): GuestAliasing {
    const { store, scopeOf } = opts;
    const keep = opts.keep ?? (() => false);

    async function aliasFrame<T>(scope: string, selfId: string | undefined, frame: T): Promise<T> {
        const callFrame = !!frame && typeof frame === 'object' && (frame as Record<string, unknown>).type === 'call';
        const found = new Set<string>();
        collectIds(frame, '', found, callFrame);
        const known = await store.entries(scope);
        const pairs = new Map<string, string>();
        for (const [real, alias] of Object.entries(known)) if (real !== selfId) pairs.set(real, alias);
        // Shortest first: a compound id (`<userId>-<stamp>`, `<userId>:screen`) whose person is already paired keeps its
        // shape (`<alias>-<stamp>`), so the guest's client can still tie a media tile to the roster entry.
        for (const id of [...found].sort((a, b) => a.length - b.length)) {
            if (id === selfId || isAlias(id) || keep(id) || pairs.has(id)) continue;
            if ([...pairs.keys()].some((real) => real.length >= 3 && id.includes(real))) continue;
            if (selfId && selfId.length >= 3 && id.includes(selfId)) continue;
            pairs.set(id, await store.aliasFor(scope, id));
        }
        if (pairs.size === 0) return frame;
        // A short id (one or two characters) would cut ordinary words; such an id is swapped only where it is a whole value.
        const long = orderPairs(new Map([...pairs].filter(([real]) => real.length >= 3)));
        const short = new Map([...pairs].filter(([real]) => real.length < 3));
        const swapped = rewrite(frame, long, '', callFrame);
        return short.size ? swapWhole(swapped, short, '', callFrame) as T : swapped as T;
    }

    async function unaliasFrame<T>(scope: string, frame: T): Promise<T> {
        const text = JSON.stringify(frame);
        const seen = new Set(text.match(GUEST_ALIAS_PATTERN) ?? []);
        if (seen.size === 0) return frame;
        const pairs = new Map<string, string>();
        for (const alias of seen) {
            const real = await store.realFor(scope, alias);
            if (real) pairs.set(alias, real);
        }
        return pairs.size ? unrewrite(frame, orderPairs(pairs)) as T : frame;
    }

    return {
        store,
        aliasFrame,
        unaliasFrame,
        filterClientMessage(inner?: ClientMessageFilter): ClientMessageFilter {
            return async (args) => {
                const message = inner ? await inner(args) : args.message;
                if (message == null) return message;
                const scope = scopeOf(args.ctx);
                if (!scope) return message;
                return aliasFrame(scope, typeof args.ctx?.userId === 'string' ? args.ctx.userId : undefined, message);
            };
        },
        transformInbound: async ({ ctx, message }) => {
            const scope = scopeOf(ctx);
            return scope ? unaliasFrame(scope, message) : message;
        },
    };
}

function swapWhole(value: unknown, pairs: Map<string, string>, key: string, callFrame: boolean, idField = false): unknown {
    const k = key.toLowerCase();
    const bearing = idField || isIdKey(k, callFrame);
    if (typeof value === 'string') return bearing ? pairs.get(value) ?? value : value;
    if (Array.isArray(value)) return value.map((v) => swapWhole(v, pairs, key, callFrame, bearing));
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        const keyed = ID_KEYED.has(k);
        for (const [ck, cv] of Object.entries(value as Record<string, unknown>)) out[keyed ? pairs.get(ck) ?? ck : ck] = swapWhole(cv, pairs, ck, callFrame);
        return out;
    }
    return value;
}

/** A guest's frame: an alias is unmistakable (`p_` + 22 random characters), so it is turned back wherever it appears. */
function unrewrite(value: unknown, pairs: Array<[string, string]>): unknown {
    if (typeof value === 'string') return replaceIn(value, pairs);
    if (Array.isArray(value)) return value.map((v) => unrewrite(v, pairs));
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[replaceIn(k, pairs)] = unrewrite(v, pairs);
        return out;
    }
    return value;
}

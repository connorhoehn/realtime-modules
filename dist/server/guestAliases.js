"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisGuestAliasStore = exports.GUEST_ALIAS_TTL_SECONDS = exports.InMemoryGuestAliasStore = exports.GUEST_ALIAS_PATTERN = void 0;
exports.mintGuestAlias = mintGuestAlias;
exports.createGuestAliasing = createGuestAliasing;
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
const crypto_1 = require("crypto");
/** The opaque shape: `p_` and 22 base64url characters (16 random bytes). */
exports.GUEST_ALIAS_PATTERN = /p_[A-Za-z0-9_-]{22}/g;
const isAlias = (s) => /^p_[A-Za-z0-9_-]{22}$/.test(s);
function mintGuestAlias() {
    return `p_${(0, crypto_1.randomBytes)(16).toString('base64url')}`;
}
class InMemoryGuestAliasStore {
    fwd = new Map();
    rev = new Map();
    async aliasFor(scope, realId) {
        let f = this.fwd.get(scope);
        if (!f) {
            f = new Map();
            this.fwd.set(scope, f);
        }
        let alias = f.get(realId);
        if (!alias) {
            alias = mintGuestAlias();
            f.set(realId, alias);
            let r = this.rev.get(scope);
            if (!r) {
                r = new Map();
                this.rev.set(scope, r);
            }
            r.set(alias, realId);
        }
        return alias;
    }
    async realFor(scope, alias) {
        return this.rev.get(scope)?.get(alias) ?? null;
    }
    async entries(scope) {
        return Object.fromEntries(this.fwd.get(scope) ?? []);
    }
}
exports.InMemoryGuestAliasStore = InMemoryGuestAliasStore;
/** Twelve hours: longer than any call; refreshed on every mint. */
exports.GUEST_ALIAS_TTL_SECONDS = 12 * 60 * 60;
class RedisGuestAliasStore {
    redis;
    ttlSeconds;
    prefix;
    constructor(redis, ttlSeconds = exports.GUEST_ALIAS_TTL_SECONDS, prefix = 'guest-alias') {
        this.redis = redis;
        this.ttlSeconds = ttlSeconds;
        this.prefix = prefix;
    }
    fwdKey(scope) { return `${this.prefix}:fwd:${scope}`; }
    revKey(scope) { return `${this.prefix}:rev:${scope}`; }
    async hget(key, field) {
        if (typeof this.redis.hget === 'function')
            return (await this.redis.hget(key, field)) ?? null;
        return (await this.redis.hgetall(key))?.[field] ?? null;
    }
    async aliasFor(scope, realId) {
        const fwd = this.fwdKey(scope);
        const existing = await this.hget(fwd, realId);
        if (existing)
            return existing;
        const minted = mintGuestAlias();
        if (typeof this.redis.hsetnx === 'function')
            await this.redis.hsetnx(fwd, realId, minted);
        else if (typeof this.redis.hSetNX === 'function')
            await this.redis.hSetNX(fwd, realId, minted);
        else
            throw new Error('RedisGuestAliasStore needs HSETNX');
        // Whoever won the race, every node reads the one stored alias back.
        const winner = (await this.hget(fwd, realId)) ?? minted;
        const rev = this.revKey(scope);
        await this.redis.hset(rev, winner, realId);
        await this.redis.expire(fwd, this.ttlSeconds);
        await this.redis.expire(rev, this.ttlSeconds);
        return winner;
    }
    async realFor(scope, alias) {
        return this.hget(this.revKey(scope), alias);
    }
    async entries(scope) {
        return (await this.redis.hgetall(this.fwdKey(scope))) ?? {};
    }
}
exports.RedisGuestAliasStore = RedisGuestAliasStore;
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
const isIdKey = (k, callFrame) => ID_KEYS.has(k) || k.endsWith('userid') || k.endsWith('userids') || (callFrame && CALL_ONLY_ID_KEYS.has(k));
/** Objects whose KEYS are user ids. */
const ID_KEYED = new Set(['invites', 'readby']);
/**
 * Fields that may hold a user id inside a longer string (a media id `<userId>-<stamp>:screen`, a channel or lobby
 * named after a person): a known id is replaced inside these as well. Free text (a message, a display name) is
 * never rewritten, so a word that happens to equal an id is left alone.
 */
const isIdBearingKey = (k, callFrame) => isIdKey(k, callFrame) || k.endsWith('id') || k.endsWith('ids') || k === 'channel' || k === 'lobbyname' || k === 'room';
function collectIds(value, key, out, callFrame) {
    if (value == null)
        return;
    const k = key.toLowerCase();
    if (typeof value === 'string') {
        if (isIdKey(k, callFrame) && value)
            out.add(value);
        return;
    }
    if (Array.isArray(value)) {
        for (const v of value) {
            if (typeof v === 'string') {
                if (isIdKey(k, callFrame) && v)
                    out.add(v);
            }
            else
                collectIds(v, key, out, callFrame);
        }
        return;
    }
    if (typeof value === 'object') {
        for (const [ck, cv] of Object.entries(value)) {
            if (ID_KEYED.has(k) && ck)
                out.add(ck);
            collectIds(cv, ck, out, callFrame);
        }
    }
}
function replaceIn(s, pairs) {
    let out = s;
    for (const [from, to] of pairs)
        if (out.includes(from))
            out = out.split(from).join(to);
    return out;
}
/** Replace known ids inside id-bearing fields only: whole or inside a compound id; keys only of id-keyed maps. */
function rewrite(value, pairs, key, callFrame, idField = false) {
    const k = key.toLowerCase();
    const bearing = idField || isIdBearingKey(k, callFrame);
    if (typeof value === 'string')
        return bearing ? replaceIn(value, pairs) : value;
    if (Array.isArray(value))
        return value.map((v) => rewrite(v, pairs, key, callFrame, bearing));
    if (value && typeof value === 'object') {
        const out = {};
        const keyed = ID_KEYED.has(k);
        for (const [ck, cv] of Object.entries(value))
            out[keyed ? replaceIn(ck, pairs) : ck] = rewrite(cv, pairs, ck, callFrame);
        return out;
    }
    return value;
}
/** Longest first, so a compound id is not cut by a shorter id inside it. Ids under 3 characters are matched whole only. */
function orderPairs(map) {
    return [...map.entries()].sort((a, b) => b[0].length - a[0].length);
}
function createGuestAliasing(opts) {
    const { store, scopeOf } = opts;
    const keep = opts.keep ?? (() => false);
    async function aliasFrame(scope, selfId, frame) {
        const callFrame = !!frame && typeof frame === 'object' && frame.type === 'call';
        const found = new Set();
        collectIds(frame, '', found, callFrame);
        const known = await store.entries(scope);
        const pairs = new Map();
        for (const [real, alias] of Object.entries(known))
            if (real !== selfId)
                pairs.set(real, alias);
        // Shortest first: a compound id (`<userId>-<stamp>`, `<userId>:screen`) whose person is already paired keeps its
        // shape (`<alias>-<stamp>`), so the guest's client can still tie a media tile to the roster entry.
        for (const id of [...found].sort((a, b) => a.length - b.length)) {
            if (id === selfId || isAlias(id) || keep(id) || pairs.has(id))
                continue;
            if ([...pairs.keys()].some((real) => real.length >= 3 && id.includes(real)))
                continue;
            if (selfId && selfId.length >= 3 && id.includes(selfId))
                continue;
            pairs.set(id, await store.aliasFor(scope, id));
        }
        if (pairs.size === 0)
            return frame;
        // A short id (one or two characters) would cut ordinary words; such an id is swapped only where it is a whole value.
        const long = orderPairs(new Map([...pairs].filter(([real]) => real.length >= 3)));
        const short = new Map([...pairs].filter(([real]) => real.length < 3));
        const swapped = rewrite(frame, long, '', callFrame);
        return short.size ? swapWhole(swapped, short, '', callFrame) : swapped;
    }
    async function unaliasFrame(scope, frame) {
        const text = JSON.stringify(frame);
        const seen = new Set(text.match(exports.GUEST_ALIAS_PATTERN) ?? []);
        if (seen.size === 0)
            return frame;
        const pairs = new Map();
        for (const alias of seen) {
            const real = await store.realFor(scope, alias);
            if (real)
                pairs.set(alias, real);
        }
        return pairs.size ? unrewrite(frame, orderPairs(pairs)) : frame;
    }
    return {
        store,
        aliasFrame,
        unaliasFrame,
        filterClientMessage(inner) {
            return async (args) => {
                const message = inner ? await inner(args) : args.message;
                if (message == null)
                    return message;
                const scope = scopeOf(args.ctx);
                if (!scope)
                    return message;
                return aliasFrame(scope, typeof args.ctx?.userId === 'string' ? args.ctx.userId : undefined, message);
            };
        },
        transformInbound: async ({ ctx, message }) => {
            const scope = scopeOf(ctx);
            return scope ? unaliasFrame(scope, message) : message;
        },
    };
}
function swapWhole(value, pairs, key, callFrame, idField = false) {
    const k = key.toLowerCase();
    const bearing = idField || isIdKey(k, callFrame);
    if (typeof value === 'string')
        return bearing ? pairs.get(value) ?? value : value;
    if (Array.isArray(value))
        return value.map((v) => swapWhole(v, pairs, key, callFrame, bearing));
    if (value && typeof value === 'object') {
        const out = {};
        const keyed = ID_KEYED.has(k);
        for (const [ck, cv] of Object.entries(value))
            out[keyed ? pairs.get(ck) ?? ck : ck] = swapWhole(cv, pairs, ck, callFrame);
        return out;
    }
    return value;
}
/** A guest's frame: an alias is unmistakable (`p_` + 22 random characters), so it is turned back wherever it appears. */
function unrewrite(value, pairs) {
    if (typeof value === 'string')
        return replaceIn(value, pairs);
    if (Array.isArray(value))
        return value.map((v) => unrewrite(v, pairs));
    if (value && typeof value === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(value))
            out[replaceIn(k, pairs)] = unrewrite(v, pairs);
        return out;
    }
    return value;
}
//# sourceMappingURL=guestAliases.js.map
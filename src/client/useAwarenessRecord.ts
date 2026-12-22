// realtime-modules/src/client/useAwarenessRecord.ts
//
// One feature's live presence over a shared document: publish this person's
// record, read everybody else's. The diagram canvas and the shared sheet are
// both built on it.
//
// ---------------------------------------------------------------------------
// A sibling key, never nested under `user`
// ---------------------------------------------------------------------------
// `useAwarenessState` is the single writer of the `user` awareness field and
// flushes it as a WHOLE OBJECT, so anything merged into `user` from elsewhere
// gets clobbered on the next identity change. A feature's presence therefore
// lives under its own top-level key (`diagram`, `sheet`), exactly as document
// carets live under `cursor` and call state lives under `call`.
//
// This reuses the ONE awareness channel the document already has. No second
// presence path, no second socket. And it stays on the JSON-envelope wire the
// gateway forces: `GatewayProvider` base64s the awareness update into a string
// field, because the gateway coerces every frame to UTF-8 and a binary
// awareness protocol cannot survive that.
//
// ---------------------------------------------------------------------------
// One record, merged locally, written whole
// ---------------------------------------------------------------------------
// `setLocalStateField` REPLACES the value at a key. Every writer therefore has
// to supply the complete record, which is what `recordRef` below is for.
// Publishing partial records is not a style question: a pointer handler and a
// selection handler that each wrote their own fields erased each other several
// times a second.

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Structural view of a `y-protocols` Awareness instance.
 *
 * Typed structurally so the modules that take one compile (and ship) without
 * `y-protocols` installed: it is an optional peer, and a consumer using a
 * binding headlessly should not be forced to install it.
 */
export interface AwarenessLike {
    clientID: number;
    getStates(): Map<number, Record<string, unknown>>;
    getLocalState(): Record<string, unknown> | null;
    setLocalStateField(field: string, value: unknown): void;
    on(event: 'change' | 'update', cb: (...args: unknown[]) => void): void;
    off(event: 'change' | 'update', cb: (...args: unknown[]) => void): void;
}

/**
 * Publish interval: 50ms, i.e. 20 frames/second.
 *
 * Chosen to MATCH the transport rather than to be as fast as possible:
 * `GatewayProvider` debounces its awareness send by 50ms, so a local write
 * faster than this cannot produce a faster wire rate — the extra writes are
 * coalesced away before they reach the socket and only cost React renders.
 *
 * The ceiling above is the gateway's 60 crdt-frames/second per client. Pointer
 * frames are one of three things sharing that budget on a document page (text
 * carets and document updates are the others), so taking a third of it is the
 * point. 20fps is also roughly where a moving cursor stops reading as stepped
 * — below ~15 it visibly stutters, above ~25 nobody can tell.
 *
 * Leading-edge with a trailing flush: the first move of a gesture publishes
 * immediately (so a cursor never lags into motion) and the last one is never
 * dropped (so a cursor never parks a frame short of where it stopped).
 */
const PUBLISH_THROTTLE_MS = 50;

/**
 * Liveness heartbeat — republish presence this often even when nothing moved.
 *
 * 4s is 0.25 frames/second, which is noise next to the pointer budget, and it
 * gives three chances to be heard before `PRESENCE_STALE_MS` expires.
 */
const HEARTBEAT_MS = 4_000;

/**
 * Drop a peer whose presence has not been refreshed in this long.
 *
 * ## Why this exists at all
 *
 * Nothing tells us promptly that a peer is gone. The gateway does NOT broadcast
 * an awareness removal when a socket drops — `CRDTService.onClientDisconnect`
 * clears `presenceService` and the awareness coalescer's buffer, both of which
 * are its OWN bookkeeping, and never emits a frame to the remaining clients.
 *
 * So on a hard tab close the departed client's state simply sits in every
 * surviving peer's `awareness.getStates()` until y-protocols' internal sweep
 * notices, and that sweep runs on a hard-coded 30s `outdatedTimeout`. Half a
 * minute of a dead cursor and a dead avatar is not "presence".
 *
 * A clean unmount (SPA navigation, closing the block) still clears instantly
 * via the effect cleanup below — the socket is alive, so the null publish gets
 * out. This timeout is only the backstop for the case where it cannot.
 *
 * ## Why 12s, and why it is measured locally
 *
 * Three missed heartbeats. Two is within normal jitter for a debounced,
 * coalesced, server-fanned-out frame; three is a real absence.
 *
 * Staleness is measured against the LOCAL clock from when a peer's record last
 * *changed*, never by comparing their `t` to our `Date.now()`. Two browsers on
 * two machines have no shared clock, and a few seconds of skew either way would
 * otherwise evict a live peer or keep a dead one forever.
 */
const PRESENCE_STALE_MS = 12_000;

/** Peer-list recompute coalesce window. Keeps React renders bounded. */
const PEERS_COALESCE_MS = 60;

/** Per-peer liveness bookkeeping. Local clock only — see PRESENCE_STALE_MS. */
interface PeerSighting {
    /** Serialised presence record, to detect an actual change. */
    sig: string;
    /** LOCAL time we first saw that exact record. */
    at: number;
}

export interface UseAwarenessRecordOptions<R extends { t?: number }, P> {
    awareness: AwarenessLike | null | undefined;
    /** Top-level awareness key. Every feature has its own. */
    key: string;
    /**
     * What on the page the record belongs to. One awareness channel serves
     * several diagrams or sheets, so a peer in another one is not a peer here.
     */
    scope: string;
    /** Reads the scope back out of a peer's record. Module-level: a new function each render re-subscribes. */
    scopeOf: (record: R) => string;
    /** The fields every published record carries: its scope and who it is. Memoise it. */
    base: R;
    /** Turns a peer's record (and its whole awareness state) into what the host draws. Module-level. */
    toPeer: (clientId: number, record: R, state: Record<string, unknown>) => P;
    /** Whether two readings of a peer look the same, so a heartbeat does not re-render the host. Module-level. */
    samePeer: (a: P, b: P) => boolean;
}

export interface UseAwarenessRecordReturn<R, P> {
    /**
     * Publish local presence. Fields are MERGED over the last published
     * record, so a pointer update does not erase the selection and vice versa.
     * Throttled.
     */
    publish: (patch: Partial<R>) => void;
    /** Everyone else in this scope, this client excluded. */
    peers: P[];
}

export function useAwarenessRecord<R extends { t?: number }, P>(
    options: UseAwarenessRecordOptions<R, P>,
): UseAwarenessRecordReturn<R, P> {
    const { awareness, key, scope, scopeOf, base, toPeer, samePeer } = options;

    const [peers, setPeers] = useState<P[]>([]);

    // Read through a ref by everything that publishes, so identity is never a
    // dependency of an effect that TEARS DOWN presence. See the announce
    // effect below for what that cost.
    const baseRef = useRef(base);

    // The single source of truth for what we publish. Patches merge into this;
    // the whole thing goes onto awareness. See the header note.
    const recordRef = useRef<R>(base);

    const lastSentAtRef = useRef(0);
    const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const awarenessRef = useRef(awareness);
    awarenessRef.current = awareness;

    /** Write the CURRENT record to awareness. Always the complete object. */
    const flush = useCallback(() => {
        flushTimerRef.current = null;
        const aw = awarenessRef.current;
        if (!aw) return;
        lastSentAtRef.current = Date.now();
        recordRef.current = { ...recordRef.current, t: lastSentAtRef.current };
        aw.setLocalStateField(key, recordRef.current);
    }, [key]);

    const publish = useCallback(
        (patch: Partial<R>) => {
            if (!awarenessRef.current) return;
            // Merge, never replace. The whole point.
            recordRef.current = { ...recordRef.current, ...patch, ...baseRef.current };

            const since = Date.now() - lastSentAtRef.current;
            if (since >= PUBLISH_THROTTLE_MS) {
                if (flushTimerRef.current) {
                    clearTimeout(flushTimerRef.current);
                    flushTimerRef.current = null;
                }
                flush();
                return;
            }
            if (flushTimerRef.current) return; // trailing flush already queued
            flushTimerRef.current = setTimeout(flush, PUBLISH_THROTTLE_MS - since);
        },
        [flush],
    );

    // ---- Announce on arrival, then heartbeat -------------------------------
    //
    // The announce is not a nicety. Presence used to be published ONLY from the
    // pointer and change handlers, so a peer who opened the board and did not
    // touch their mouse existed on nobody's screen — the participant list was
    // empty until everyone wiggled. Publishing on mount is what makes "who is
    // here" answer the question it is asking.
    //
    // The heartbeat then keeps that record fresh so peers can tell "idle" from
    // "gone"; see PRESENCE_STALE_MS for why nothing else can tell them.
    // ## Why identity is NOT a dependency here
    //
    // It was, and the cleanup below resets the presence record — so every time
    // the host's identity settled (a display name arriving a beat after mount,
    // a colour resolving) this effect tore down and rebuilt, and a live pointer
    // was silently wiped in between. Caught on the document surface, where the
    // page re-renders far more than a standalone board does: a peer's record
    // arrived carrying `selectedElementIds` with `pointer: undefined`, which is
    // the same broken picture the whole-record clobber used to produce.
    //
    // Identity now updates through `baseRef` in its own non-destructive
    // effect, and this one turns over only when the CHANNEL does.
    useEffect(() => {
        baseRef.current = base;
        if (!awarenessRef.current) return;
        // Republish so peers relabel immediately — merged, so a pointer or
        // selection in flight survives the rename.
        recordRef.current = { ...recordRef.current, ...base };
        flush();
    }, [base, flush]);

    useEffect(() => {
        if (!awareness) return;

        recordRef.current = { ...recordRef.current, ...baseRef.current };
        flush();

        const beat = setInterval(flush, HEARTBEAT_MS);

        return () => {
            clearInterval(beat);
            if (flushTimerRef.current) {
                clearTimeout(flushTimerRef.current);
                flushTimerRef.current = null;
            }
            // Clean exit: on an unmount the socket is still up, so this null
            // reaches peers within a frame and the cursor goes at once. Only a
            // hard tab close has to wait for the staleness sweep.
            try {
                awareness.setLocalStateField(key, null);
            } catch {
                /* provider already destroyed — nothing to clear */
            }
            recordRef.current = baseRef.current;
            lastSentAtRef.current = 0;
        };
    }, [awareness, key, scope, flush]);

    // ---- Reading peers off awareness ---------------------------------------
    useEffect(() => {
        if (!awareness) {
            setPeers([]);
            return;
        }

        const sightings = new Map<number, PeerSighting>();
        let timer: ReturnType<typeof setTimeout> | null = null;

        const recompute = () => {
            timer = null;
            const now = Date.now();
            const next: P[] = [];
            const live = new Set<number>();

            awareness.getStates().forEach((state, clientId) => {
                if (clientId === awareness.clientID) return;
                const record = state?.[key] as R | null | undefined;
                if (!record || scopeOf(record) !== scope) return;
                live.add(clientId);

                // Liveness by local clock. A peer is "seen" whenever their
                // record CHANGES; the heartbeat guarantees it changes every
                // HEARTBEAT_MS while they are connected.
                let sig: string;
                try {
                    sig = JSON.stringify(record);
                } catch {
                    sig = String(record.t ?? '');
                }
                const prior = sightings.get(clientId);
                if (!prior || prior.sig !== sig) {
                    sightings.set(clientId, { sig, at: now });
                } else if (
                    // Only peers that actually heartbeat are held to the
                    // deadline. A client on an older build never sends `t`, and
                    // evicting it at 12s would invent an absence that is not
                    // real — it falls back to y-protocols' own 30s sweep.
                    typeof record.t === 'number' &&
                    now - prior.at > PRESENCE_STALE_MS
                ) {
                    return;
                }

                next.push(toPeer(clientId, record, state));
            });

            // Forget peers that left, so the map cannot grow without bound
            // across a long session of joins and departures.
            for (const id of Array.from(sightings.keys())) {
                if (!live.has(id)) sightings.delete(id);
            }

            // The sweep runs every HEARTBEAT_MS whether or not anything
            // changed, and each peer heartbeat is an awareness event. Keeping
            // the previous array when nothing meaningful moved stops those
            // ticks from re-rendering the whole host.
            setPeers((prev) =>
                prev.length === next.length && prev.every((peer, i) => samePeer(peer, next[i]!)) ? prev : next,
            );
        };

        const schedule = () => {
            if (timer) return;
            timer = setTimeout(recompute, PEERS_COALESCE_MS);
        };

        recompute();
        awareness.on('change', schedule);
        // A departure produces NO awareness event — that is the whole problem
        // PRESENCE_STALE_MS solves — so the deadline needs its own clock.
        const sweep = setInterval(recompute, HEARTBEAT_MS);

        return () => {
            awareness.off('change', schedule);
            clearInterval(sweep);
            if (timer) clearTimeout(timer);
        };
    }, [awareness, key, scope, scopeOf, toPeer, samePeer]);

    return { publish, peers };
}

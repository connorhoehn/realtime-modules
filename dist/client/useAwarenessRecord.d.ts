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
export interface UseAwarenessRecordOptions<R extends {
    t?: number;
}, P> {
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
export declare function useAwarenessRecord<R extends {
    t?: number;
}, P>(options: UseAwarenessRecordOptions<R, P>): UseAwarenessRecordReturn<R, P>;
//# sourceMappingURL=useAwarenessRecord.d.ts.map
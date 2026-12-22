import type { GatewayContextValue } from './GatewaySocketProvider';
/**
 * The gateway context of a host with no socket: `connectionState` stays
 * `disconnected`, every outbound call does nothing and no message ever arrives.
 * It never opens a connection, and `rest` is null, so no REST call leaves
 * either (capabilities and flags take their fallback values).
 *
 * One frozen object, so `useGatewayOptional() === inertGateway` tells a page
 * that no realtime gateway is configured, as opposed to one that is down.
 */
export declare const inertGateway: GatewayContextValue;
//# sourceMappingURL=inertGateway.d.ts.map
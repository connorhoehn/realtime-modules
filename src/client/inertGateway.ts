// realtime-modules/src/client/inertGateway.ts
//
// A gateway that is not there. A host that runs without a realtime deployment
// still renders pages that mount the feature hooks, and `useGateway()` throws
// without a provider. This is the value to mount in its place:
//
//   <GatewayContext.Provider value={inertGateway}>{children}</GatewayContext.Provider>
//
// It behaves like GatewaySocketProvider's own closed socket. Hooks send frames
// as they mount, connected or not, so an outbound call must drop its frame,
// never throw. `test/client/inertGateway.test.tsx` mounts every hook the client
// subpaths export under it.

import type { GatewayContextValue } from './GatewaySocketProvider';

const noop = (): void => {};

/**
 * The gateway context of a host with no socket: `connectionState` stays
 * `disconnected`, every outbound call does nothing and no message ever arrives.
 * It never opens a connection, and `rest` is null, so no REST call leaves
 * either (capabilities and flags take their fallback values).
 *
 * One frozen object, so `useGatewayOptional() === inertGateway` tells a page
 * that no realtime gateway is configured, as opposed to one that is down.
 */
export const inertGateway: GatewayContextValue = Object.freeze({
  connectionState: 'disconnected',
  lastError: null,
  sessionToken: null,
  clientId: null,
  currentChannel: '',
  httpBase: null,
  rest: null,
  switchChannel: noop,
  sendMessage: noop,
  send: noop,
  publish: noop,
  subscribe: noop,
  unsubscribe: noop,
  disconnect: noop,
  reconnect: noop,
  onMessage: () => noop,
});

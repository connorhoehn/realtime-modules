# @connorhoehn/realtime-modules

realtime-modules adds chat, presence, reactions, notifications, collaborative
documents, calls and meeting rooms to a web app you already have. The server half
attaches a WebSocket gateway to your Node HTTP server, and the browser half is a
React provider and hooks. It is for teams building collaborative apps who want to
own the server. It is a library, not a hosted service, and every feature starts
with in-memory storage, so you need no infrastructure to try it.

## Paste this into Claude or Codex

```text
Add realtime chat and presence to this project with @connorhoehn/realtime-modules.

1. Check that Node is 20 or newer, and find this project's HTTP server, its login
   check and its React entry point. If one is missing, tell me before you add it.
2. Run: npm install github:connorhoehn/realtime-modules ws express react react-dom yjs y-protocols
   Skip the ones already in package.json. The first install can take several minutes.
   No GitHub account or token is needed; do not add an .npmrc registry line.
3. In tsconfig.json set "skipLibCheck": true and "moduleResolution" to "bundler",
   "node16" or "nodenext".
4. Read node_modules/@connorhoehn/realtime-modules/README.md for the server and
   browser examples, and docs/recipes/README.md next to it for other features.
5. Call attachRealtime on the server with this project's own token check in `auth`
   and its own rules in `authorize`. Do not use insecureAllowAll unless I ask.
6. Mount GatewaySocketProvider and add one component that uses useChat and usePresence.
7. Typecheck, start the app, open it in two tabs, and check that a message sent in
   one appears in the other and that a socket with no token is refused.
8. Report the files you changed, who may read and write each channel, and what you
   saw in the two tabs.

Don't deploy anything or create cloud resources.
```

## By hand

```bash
npm install github:connorhoehn/realtime-modules ws express react react-dom yjs y-protocols
```

To run the demo app instead, on http://localhost:5173:

```bash
git clone https://github.com/connorhoehn/realtime-modules
cd realtime-modules
npm ci
npm --prefix demo ci
npm run demo
```

The API can change between minor releases, so pin a tag
(`github:connorhoehn/realtime-modules#v0.162.0`) once it works.

## Example

The server. `verifyToken` and `canUse` are yours; `verifyToken` returns the
token's claims, including `userId` and `exp` in seconds.

```ts
import http from 'http';
import { attachRealtime, chat, presence, bearerSubprotocolAuth } from '@connorhoehn/realtime-modules/server';

const httpServer = http.createServer(app);
attachRealtime(httpServer, {
    features: [chat(), presence()],
    path: '/realtime',
    auth: bearerSubprotocolAuth({ verify: async (token) => verifyToken(token) }),
    authorize: ({ channel, ctx }) => !!ctx?.userId && canUse(ctx.userId, channel),
    allowedOrigins: ['https://app.example.com'],
});
httpServer.listen(3000);
```

The browser:

```tsx
import { GatewaySocketProvider, useChat, usePresence } from '@connorhoehn/realtime-modules/client';

function Room({ channel }: { channel: string }) {
    const { messages, sendMessage } = useChat(channel);
    const { roster } = usePresence(channel);
    return <button onClick={() => sendMessage('hi')}>{roster.length} online, {messages.length} messages</button>;
}

export function App({ token }: { token: string }) {
    return (
        <GatewaySocketProvider url="wss://app.example.com/realtime" token={token} features={['chat', 'presence']}>
            <Room channel="chat:general" />
        </GatewaySocketProvider>
    );
}
```

The server refuses to start without `auth`, `authorize` and `allowedOrigins`. Every
entry point and hook is in [docs/API-REFERENCE.md](./docs/API-REFERENCE.md). The
matching React components are in
[ui-components](https://github.com/connorhoehn/ui-components).

## License

MIT. See [LICENSE](./LICENSE).

The deck engine bundles icons from [Lucide](https://lucide.dev) 0.460.0 (ISC licence, with portions from Feather under MIT; see [assets/icons/LUCIDE-LICENSE](./assets/icons/LUCIDE-LICENSE)), redrawn as path data in `src/deck/layout/icon-data.ts`, and the Gelasio, Carlito and Liberation fonts under their own licences in `assets/fonts`.

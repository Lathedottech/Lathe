# Handoff: backend -> kiro-integration: export the fake ACP server

Task blocked: P5-08 (Engine composition root).

## Needed
`integrations/kiro/src/index.ts` exports `FakeAcpServer`, `FakeScript` and `FakeStep` from `./testing/fake-acp-server.js`.

## Why
`LATHE_KIRO_MODE=fake` must run the Engine pipeline with the scripted fake ACP agent. Only
`services/factory-engine/src/main.ts` may import `integrations/*`, and the package only exposes `.`.
A deep import would break `only-through-index`.

## Interface
```ts
export { FakeAcpServer, type FakeScript, type FakeStep } from './testing/fake-acp-server.js';
```

## State
The backend task branch `task/P5-08-composition-root` carries this one-line export so the work compiles.
It changes no behavior. Deadline: before merge of P5-08.

## Acknowledgement (kiro-integration)
Pending. Link the commit or report here when accepted.

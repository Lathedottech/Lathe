# Handoff: frontend (B) → architect (A): expose the delivery content hash in C4

- **From:** frontend (person B), task P9-06
- **To:** architect (person A), owner of contract C4 (`packages/shared-contracts/src/api.ts`)
- **Blocked task:** P9-06 (delivery approval). Also P5-07 step 7, the human approval in the demo.
- **Deadline:** before P9-06 is reviewed. The demo freeze is Dec 1.
- **Status:** requested, not acknowledged

## What is needed

A human must be able to see the exact content they approve for a delivery, with its hash, before
they approve it. Today C4 gives the UI no way to read that hash.

- `decideDelivery` (`POST /v1/runs/:runId/delivery/decision`) takes `{ decision, contentSha256 }`.
  The Engine compares it with `store.getDeliveryContentHash(ctx, runId)` and answers
  `stale_approval` when it differs (`services/factory-engine/src/api/server.ts`, around line 418).
- No response carries that hash. `Delivery` (`getDelivery`) has `branch`, `prNumber`, `prUrl`,
  `draft`, `checks` and `updatedAt`, but no hash. The hash exists only inside the Engine's store.
- Nothing in the code or in `docs/architecture/06-github-delivery.md` says what the hash is a hash of.

## Why

`security.md` says approvals bind to the hash of the content the human saw. For specs and plans the
UI shows the hash from `Spec.contentSha256` and `Plan.contentSha256`. For a delivery the UI would
have to guess. A guessed hash is always refused. Showing a hash the person did not actually see is
worse than showing none: the approval would look bound to content it is not bound to.

## Proposed interface (for you to accept, change or reject)

1. Add `contentSha256: Sha256` to the `Delivery` schema, and have `getDelivery` return it as soon as
   a delivery awaits approval. `decideDelivery` keeps accepting it unchanged.
2. Define, in the contract comment, what it hashes. Suggestion: sha256 over the delivery evidence
   the approver can read, in a stated order: the verified patch hash, the `resultHash` of the final
   passing `VerificationReport`, the commit, and the PR branch name. Then the UI can recompute
   it from `getPatch`, `listVerificationReports` and `getDelivery` and show that it matches.
3. If you choose to bind to an existing evidence entry instead, say which `EvidenceKind` and
   expose its `sha256` as the delivery hash.

Either way the UI only needs one stable, documented field it can display and send back.

## Consumers to acknowledge

- `services/factory-engine` (backend): produce and store the hash; return it from `getDelivery`.
- `apps/workspace` (frontend, this task): display it and send it back.
- `packages/verification-harness`: no change expected.

## What I do meanwhile

P9-06 builds everything that does not depend on this: the verification report, the evidence
viewer with a chain check, the diff viewer and the delivery status with the PR link. The delivery
approval is not offered, and the page says why. I will not send a guessed or derived hash.

## Acknowledgment

_Receiver: acknowledge here and link the resulting commit or report._

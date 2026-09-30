---
id: T-PS-22
title: "specs-wiring SIGKILL test kills before owner.json is written under a loaded `pnpm check`"
phase: PS
lane: smt
status: claimed
owner: claude-impl-ps18
claimed_at: 2026-09-30T15:03:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs-wiring.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-PS-22 — specs-wiring SIGKILL test kills before owner.json is written under a loaded `pnpm check`

## Goal

The test "SIGKILL cannot be caught: the next extraction of the root sweeps the dead owner's directory" gives the same result under load.

## Why

The test failed once in the T-PS-20 review, in a full `pnpm check` (2026-09-30) run while other agents' checks were loading the machine. The same file passed 3 of 3 times when run alone:

```
FAIL packages/front/test/specs-wiring.test.ts > … SIGKILL cannot be caught …
Error: ENOENT: … /tslean-specs-qTPnah/.ts-lean-specs-o3nPxj/owner.json
```

`interruptedExtraction` kills the child as soon as a `.ts-lean-specs-*` directory appears. The pass writes `owner.json` right after `mkdtemp` (`packages/front/src/specs.ts`, the lifetime comment above `SPEC_DIR_PREFIX`). A SIGKILL can land between those two calls. It then leaves an empty directory with no owner file, which by design is only swept after a minute (`OWNERLESS_STALE_MS`). The product is correct here. The test does not wait for the state it asserts.

## Deliverables

- For SIGKILL, the test waits until `owner.json` exists in the new directory (not just the directory) before it kills the child. The SIGINT/SIGTERM cases can keep waiting on the directory alone.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/specs-wiring.test.ts` passes 20 runs in a row while a parallel `pnpm check` runs
- [ ] `pnpm check` exits 0

## Pitfalls

- Do not lengthen `OWNERLESS_STALE_MS` or weaken the sweep rule. The ownerless-directory rule is a reviewed safety property (T-PS-13).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-ps20 · created
- Filed from the T-PS-20 review. The flake is unrelated to T-PS-20's files. The review re-ran `pnpm check` for a green result.
